/**
 * QuickBase → ProSync automation. Runs after each QuickBase sync (cron/index.ts), never inside it.
 *
 *   Auto-add (Phase 1): every open QB task created on/after the go-live date that has no linked ProSync
 *   task becomes a ProSync task through the normal createTask() path (same audit log, live update and
 *   cache refresh as a task added by hand): Not Started, nobody assigned, due = QB due date, highlighted
 *   "NEW · QB" until a Super user opens or assigns it, Super users notified.
 *   If someone already typed the task in by hand, the existing task is linked instead (no duplicate).
 *
 * Safety:
 *   - every switch is off by default and Dry run starts on (Settings → Integrations → QuickBase);
 *   - dry run only writes to qb_automation_log;
 *   - each QB task is imported once (task.qb.rid is checked right before creating);
 *   - any failure is logged and swallowed — it never stops the sync, the cron or task saving;
 *   - QuickBase is never written to.
 */
import mongoose from "mongoose";
import Task from "../../models/taskModel/task.model";
import Employee from "../../models/employeeModel/employee.model";
import Coordinator from "../../models/coordinatorModel/coordinator.model";
import { QbChange, QbComment, QbRecord } from "../../models/quickbaseModel/quickbase.model";
import { QbAutomationLog, QbAutomationSettingsDoc, QbUnlink } from "../../models/quickbaseModel/qbAutomation.model";
import { getAutomationSettings, mapQbTask, orderFamily } from "./mapping";
import { loadClientProjects, pickProject, ProjectLite } from "./match";
import { buildQbLink, pairTasks } from "./link";
import { buildAutoTaskData, coordinatorDisplayName, dueDecision, isOpenQbStatus, matchCoordinator, newProjectNumber, resolveCoordinator, revisionDecision } from "./plan";
import { buildRevisionPayload } from "../task/clonePayload";
import { qbDueChange } from "../task/revisedDue";

const HOUR = 3600000;
const DAY = 24 * HOUR;
const MAX_PER_RUN = 25;
const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The automation acts as this pseudo user (no _id, so live updates reach every open browser, Super users included). */
const AUTOMATION_USER = { firstName: "QuickBase", lastName: "Sync", email: "quickbase-sync@prosync.local" };

export interface AutomationSummary {
    ran: boolean;
    dryRun: boolean;
    added: number;
    linked: number;
    wouldAdd: number;
    wouldLink: number;
    revisions: number;
    dueChanges: number;
    commentAlerts: number;
    skipped: number;
    reminders: number;
    errors: number;
    message?: string;
    /** Plain-language reasons why nothing (or little) happened — shown after "Run now". */
    notes?: string[];
}

let running = false;

async function log(entry: { action: string; rid?: number; dryRun: boolean; ok?: boolean; message: string; taskId?: string | null; projectId?: string | null; detail?: any }) {
    try {
        await QbAutomationLog.create({ ok: true, ...entry, at: new Date() });
    } catch (e) {
        console.error("[quickbase-automation] log write failed:", (e as any)?.message || e);
    }
}

/** createdBy / updatedBy for automatic tasks: the longest-serving Super account (required ObjectId fields). */
async function actorId(): Promise<string | null> {
    const su: any = await Employee.findOne({ userRole: "Super", isDeleted: { $ne: true } }, { _id: 1 }).sort({ createdAt: 1 }).lean();
    return su?._id ? String(su._id) : null;
}

async function superIds(): Promise<string[]> {
    const list: any[] = await Employee.find({ userRole: { $in: ["Super", "Super Developer"] }, isDeleted: { $ne: true } }, { _id: 1 }).lean();
    return list.map((e) => String(e._id));
}

async function notifySupers(title: string, message: string, taskId: string | undefined, metadata: Record<string, any>) {
    try {
        const { createNotification } = await import("../notificationService");
        const ids = await superIds();
        await Promise.allSettled(
            ids.map((userId) =>
                createNotification({ userId, type: "system", title, message, taskId, metadata: { ...metadata, actionUrl: taskId ? `/super-admin/taskScheduleV2?taskId=${taskId}` : undefined } })
            )
        );
    } catch (e) {
        console.error("[quickbase-automation] notify failed:", (e as any)?.message || e);
    }
}

const fmtDay = (d: any) => {
    const x = d ? new Date(d) : null;
    return x && !Number.isNaN(x.getTime()) ? x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }) : "";
};

/** Most used team for an order type among the client's recent tasks (fallback when the rule has no team). */
async function usualTeam(orderType: string, clientRx: RegExp, cache: Map<string, string | null>): Promise<string | null> {
    if (cache.has(orderType)) return cache.get(orderType)!;
    const r: any[] = await Task.aggregate([
        { $match: { "project.clientName": clientRx, orderType, createdAt: { $gte: new Date(Date.now() - 180 * DAY) } } },
        { $project: { team: { $arrayElemAt: ["$teams", 0] } } },
        { $match: { team: { $ne: null } } },
        { $group: { _id: "$team", n: { $sum: 1 } } },
        { $sort: { n: -1 } },
        { $limit: 1 },
    ]);
    const id = r[0]?._id ? String(r[0]._id) : null;
    cache.set(orderType, id);
    return id;
}

async function autoAdd(s: QbAutomationSettingsDoc, out: AutomationSummary) {
    if (!s.goLiveDate) {
        out.message = "Auto-add is on but no go-live date is set";
        return;
    }
    const now = Date.now();
    const recs: any[] = await QbRecord.find(
        { table: "tasks", deletedAt: null, dateCreated: { $gte: new Date(s.goLiveDate) } },
        { rid: 1, task: 1, dateCreated: 1 }
    )
        .sort({ dateCreated: 1 })
        .limit(500)
        .lean();
    const open = recs.filter((r) => r.task && isOpenQbStatus(r.task.status));
    const goLive = fmtDay(s.goLiveDate);
    if (!open.length) {
        note(out, recs.length
            ? `${recs.length} QuickBase task(s) created since go-live ${goLive}, none still open`
            : `No QuickBase task created since go-live ${goLive} yet — older work is linked by the backfill`);
        return;
    }
    const rids = open.map((r) => r.rid);

    const linkedDocs: any[] = await Task.find({ "qb.rid": { $in: rids } }, { "qb.rid": 1 }).lean();
    const linked = new Set(linkedDocs.map((t) => t.qb?.rid));
    // QuickBase tasks someone unlinked on purpose are never re-added as new tasks
    for (const u of await QbUnlink.find({ rid: { $in: rids } }, { rid: 1 }).lean()) linked.add((u as any).rid);
    // dry run: report each QB task once; skips are retried daily (a mapping rule may have been added); errors hourly
    const dryDone = s.dryRun ? new Set(await QbAutomationLog.distinct("rid", { action: { $in: ["add", "link"] }, dryRun: true, rid: { $in: rids } })) : new Set();
    const skipped = new Set(await QbAutomationLog.distinct("rid", { action: "skip", rid: { $in: rids }, at: { $gte: new Date(now - DAY) } }));
    const errored = new Set(await QbAutomationLog.distinct("rid", { action: "error", rid: { $in: rids }, at: { $gte: new Date(now - HOUR) } }));
    const todo = open.filter((r) => !linked.has(r.rid) && !dryDone.has(r.rid) && !skipped.has(r.rid) && !errored.has(r.rid)).slice(0, MAX_PER_RUN);
    if (!todo.length) {
        const parts = [
            linked.size ? `${linked.size} already in ProSync` : "",
            dryDone.size ? `${dryDone.size} already listed in the activity log (dry run reports each task once)` : "",
            skipped.size ? `${skipped.size} skipped — no mapping rule` : "",
            errored.size ? `${errored.size} failed in the last hour` : "",
        ].filter(Boolean);
        note(out, `${open.length} open QuickBase task(s) since go-live ${goLive}: ${parts.join(" · ") || "nothing to do"}`);
        return;
    }

    const clientRx = new RegExp(escapeRx(s.clientName.trim() || "Thermal System"), "i");
    const projects: ProjectLite[] = await loadClientProjects(clientRx);
    const coordinators: any[] = await Coordinator.find({ isDeleted: { $ne: true } }, { fullName: 1, email: 1 }).lean();
    const actor = await actorId();
    if (!actor) {
        out.message = "No Super account found to own automatic tasks";
        return;
    }
    const teamCache = new Map<string, string | null>();

    for (const r of todo) {
        const t = r.task;
        const label = `#${r.rid} ${t.jobName || ""} · ${t.taskType || ""}`.trim();
        try {
            const rule = mapQbTask(t, s.mapping);
            if (!rule) {
                out.skipped++;
                await log({ action: "skip", rid: r.rid, dryRun: s.dryRun, message: `${label}: no mapping rule for task type "${t.taskType || "(blank)"}" — add one in Settings` });
                continue;
            }
            const match = pickProject(t, projects);

            // Typed in by hand already? Link that task instead of creating a duplicate.
            if (match) {
                const existing: any[] = await Task.find(
                    { "project._id": match.project._id, createdAt: { $gte: new Date(new Date(r.dateCreated).getTime() - 3 * DAY) }, "qb.rid": { $exists: false } },
                    { _id: 1, createdAt: 1, orderType: 1, taskType: 1 }
                ).lean();
                const { pairs } = pairTasks(
                    [{ rid: r.rid, dateCreated: r.dateCreated, task: t, projectId: String(match.project._id), orderFamily: orderFamily(t.taskType, s.mapping) }],
                    existing.map((x) => ({ _id: String(x._id), createdAt: x.createdAt, projectId: String(match.project._id), orderType: x.orderType || [], taskType: x.taskType }))
                );
                if (pairs.length) {
                    const taskId = pairs[0].taskId;
                    if (s.dryRun) {
                        out.wouldLink++;
                        await log({ action: "link", rid: r.rid, dryRun: true, message: `${label}: would link to the existing ProSync task (added by hand)`, taskId, projectId: String(match.project._id) });
                    } else {
                        const link = { ...buildQbLink(r.rid, t, "auto", 0), seenAt: new Date() };
                        const u = await Task.updateOne({ _id: taskId, "qb.rid": { $exists: false } }, { $set: { qb: link, taskNo: r.rid } });
                        if (u.modifiedCount) {
                            out.linked++;
                            await log({ action: "link", rid: r.rid, dryRun: false, message: `${label}: linked to the existing ProSync task`, taskId, projectId: String(match.project._id) });
                        }
                    }
                    continue;
                }
            }

            // Project: matched, or a new one under the client
            let project: any = match?.project || null;
            const projectBody = !project
                ? {
                      projectDate: new Date(),
                      projectName: String(t.jobName || "").trim() || `QuickBase task ${r.rid}`,
                      projectNumber: newProjectNumber(r.rid, t),
                      clientName: s.clientName,
                      clientDepartment: rule.department || "",
                      clientId: s.clientId,
                      projectType: rule.projectType || "General",
                      isDeleted: false,
                  }
                : null;
            const teamId = rule.teamId || (await usualTeam(rule.orderType, clientRx, teamCache));
            const c1 = resolveCoordinator(t.coordinator, coordinators);
            const c2 = resolveCoordinator(t.coordinator2, coordinators);
            const coordinatorId = c1.coordinatorId;
            const coordinator2Id = c2.coordinatorId;

            if (s.dryRun) {
                out.wouldAdd++;
                await log({
                    action: "add",
                    rid: r.rid,
                    dryRun: true,
                    message: `${label}: would add a ${rule.orderType} task${project ? ` on ${project.projectNumber}` : ` and create project ${projectBody!.projectNumber}`}${t.dueDate ? `, due ${fmtDay(t.dueDate)}` : ""}`,
                    projectId: project ? String(project._id) : null,
                    detail: { orderType: rule.orderType, department: rule.department, teamId, coordinatorId, newProject: projectBody, projectMatchedBy: match?.how || null },
                });
                continue;
            }

            if (!project) {
                const { createProject } = await import("../projectService");
                const created = await createProject(projectBody as any, new mongoose.Types.ObjectId(actor));
                if (created === "Project already exists") {
                    project = await (await import("../../models/projectModel/project.model")).default
                        .findOne({ projectNumber: projectBody!.projectNumber, projectType: projectBody!.projectType })
                        .lean();
                } else if (typeof created === "string") {
                    throw new Error(`Project could not be created: ${created}`);
                } else {
                    project = { _id: created, ...projectBody };
                }
                if (!project) throw new Error("Project could not be created");
                projects.push({ ...project, qbKeys: [] });
                await log({ action: "project", rid: r.rid, dryRun: false, message: `Created project ${project.projectNumber} · ${project.projectName}`, projectId: String(project._id) });
            }

            // last-moment duplicate guard (another process may have imported it)
            if (await Task.exists({ "qb.rid": r.rid })) continue;

            const { createTask } = await import("../taskServices");
            const data = buildAutoTaskData({ rid: r.rid, task: t, project, rule, teamId, coordinatorId, coordinator2Id, actorId: actor });
            const result: any = await createTask(data, AUTOMATION_USER);
            if (!result || typeof result === "string") throw new Error(`Task could not be created: ${result || "unknown error"}`);
            const taskId = String(result);
            out.added++;
            await log({ action: "add", rid: r.rid, dryRun: false, message: `${label}: added as ${rule.orderType} on ${project.projectNumber}`, taskId, projectId: String(project._id) });
            const coordLine = t.coordinator
                ? `\nCoordinator: ${c1.name || coordinatorDisplayName(t.coordinator)}${!c1.inProsync ? " (not added in ProSync — please add in Coordinators)" : ""}`
                : "";
            await notifySupers(
                "New Thermal task from QuickBase",
                `${project.projectNumber} · ${project.projectName}\n${rule.orderType}${t.dueDate ? ` · due ${fmtDay(t.dueDate)}` : ""}${coordLine}\nNot assigned yet.`,
                taskId,
                { kind: "qb_new", rid: r.rid, projectNumber: project.projectNumber }
            );
        } catch (e: any) {
            out.errors++;
            await log({ action: "error", rid: r.rid, dryRun: s.dryRun, ok: false, message: `${label}: ${e?.message || e}` });
        }
    }
}

/** One reminder per auto-added task still unassigned after N hours. */
async function remindUnassigned(s: QbAutomationSettingsDoc, out: AutomationSummary) {
    const cutoff = new Date(Date.now() - s.reminderHours * HOUR);
    const due: any[] = await Task.find(
        { "qb.source": "auto", "qb.linkedAt": { $lte: cutoff, $gte: new Date(Date.now() - 7 * DAY) }, "qb.remindedAt": null, "employee.0": { $exists: false }, draftingStatus: "Not Started" },
        { _id: 1, "project.projectNumber": 1, "project.projectName": 1, orderType: 1, dueDateByClient: 1, "qb.rid": 1 }
    )
        .limit(20)
        .lean();
    for (const t of due) {
        const u = await Task.updateOne({ _id: t._id, "qb.remindedAt": null }, { $set: { "qb.remindedAt": new Date() } });
        if (!u.modifiedCount) continue;
        out.reminders++;
        await notifySupers(
            "Reminder: QuickBase task not assigned",
            `${t.project?.projectNumber} · ${t.project?.projectName}\n${(t.orderType || []).join(" + ")}${t.dueDateByClient ? ` · due ${fmtDay(t.dueDateByClient)}` : ""}\nStill nobody assigned after ${s.reminderHours} h.`,
            String(t._id),
            { kind: "qb_reminder", rid: t.qb?.rid }
        );
    }
}

const CLOSED_PS = ["Completed", "Delivered", "Cancelled", "Canceled"];
const istYmd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const fmtIst = (d: any) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" }) : "none");

/** Broadcast a changed task so every open Task Schedule updates live. */
async function broadcastUpdated(taskId: string) {
    try {
        const doc = await Task.findById(taskId).lean();
        const WebSocketService = (await import("../../utils/webSocket")).default;
        if (doc) await WebSocketService.broadcastTaskEvent("task_updated", doc);
    } catch (e) {
        console.error("[quickbase-automation] broadcast failed:", (e as any)?.message || e);
    }
}

async function notifyPeople(userIds: string[], title: string, message: string, taskId: string, metadata: Record<string, any>) {
    try {
        const { createNotification } = await import("../notificationService");
        const unique = [...new Set(userIds.filter((id) => /^[a-f0-9]{24}$/i.test(id)))];
        await Promise.allSettled(
            unique.map((userId) => createNotification({ userId, type: "system", title, message, taskId, metadata: { ...metadata, actionUrl: `/super-admin/taskScheduleV2?taskId=${taskId}` } }))
        );
    } catch (e) {
        console.error("[quickbase-automation] notify failed:", (e as any)?.message || e);
    }
}

/** Phase 2.1 — "Corrections Required" in QuickBase → a revision task built exactly like Clone. */
async function revisions(s: QbAutomationSettingsDoc, out: AutomationSummary) {
    if (!s.goLiveDate) return;
    const recs: any[] = await QbRecord.find(
        { table: "tasks", deletedAt: null, "task.status": /correction/i, dateModified: { $gte: new Date(s.goLiveDate) } },
        { rid: 1, task: 1 }
    )
        .limit(200)
        .lean();
    if (!recs.length) return;
    const linked: any[] = await Task.find({ "qb.rid": { $in: recs.map((r) => r.rid) } }).sort({ createdAt: -1 }).lean();
    const byRid = new Map<number, any[]>();
    for (const t of linked) byRid.set(t.qb.rid, [...(byRid.get(t.qb.rid) || []), t]);
    const actor = await actorId();
    if (!actor) return;

    for (const r of recs) {
        const list = byRid.get(r.rid) || [];
        if (!list.length) continue; // not linked yet: auto-add / backfill links it first
        const change: any = await QbChange.findOne({ table: "tasks", rid: r.rid, changes: { $elemMatch: { label: "Status", to: /correction/i } } }, { detectedAt: 1 })
            .sort({ detectedAt: -1 })
            .lean();
        const d = revisionDecision(list, change);
        if (!d.create) continue;
        const latest = list[0];
        const label = `#${r.rid} ${latest.project?.projectNumber || ""} ${latest.project?.projectName || ""}`.trim();
        try {
            if (s.dryRun) {
                if (await QbAutomationLog.exists({ action: "revision", rid: r.rid, "detail.key": d.key })) continue;
                out.revisions++;
                await log({ action: "revision", rid: r.rid, dryRun: true, message: `${label}: would create the next revision (clone of the latest task)`, taskId: String(latest._id), detail: { key: d.key } });
                continue;
            }
            if (await Task.exists({ "qb.rid": r.rid, "qb.cycleKey": d.key })) continue;
            const qbDue = r.task?.dueDate ? new Date(r.task.dueDate) : null;
            const today = istYmd(new Date());
            const dueYmd = qbDue && !Number.isNaN(qbDue.getTime()) && istYmd(qbDue) >= today ? istYmd(qbDue) : null;
            const payload: any = buildRevisionPayload(latest, { assignedDate: today, dueDateByClient: dueYmd, createdBy: actor });
            const lastComment: any = await QbComment.findOne({ table: "tasks", rid: r.rid, deletedAt: null }).sort({ at: -1 }).lean();
            payload.updatedBy = actor;
            payload.logSheetLink = '|||DATA|||{"breakdown":{},"classification":"paid"}';
            payload.qb = buildQbLink(r.rid, r.task, "auto", (latest.qb?.cycle || 0) + 1, d.key);
            payload.taskNo = r.rid;
            const note = lastComment?.text ? `Latest Thermal note${lastComment.author ? ` (${lastComment.author})` : ""}:\n${String(lastComment.text).slice(0, 1500)}` : "";
            payload.comments = [{ text: [`Corrections requested in QuickBase task #${r.rid}.`, note].filter(Boolean).join("\n"), userId: actor, userName: "QuickBase", userRole: "System" }];
            const { createTask } = await import("../taskServices");
            const res: any = await createTask(payload, AUTOMATION_USER);
            if (!res || typeof res === "string") throw new Error(`Revision could not be created: ${res || "unknown error"}`);
            out.revisions++;
            await log({ action: "revision", rid: r.rid, dryRun: false, message: `${label}: revision created`, taskId: String(res), detail: { key: d.key, from: String(latest._id) } });
            await notifySupers(
                "Corrections requested in QuickBase",
                `${latest.project?.projectNumber} · ${latest.project?.projectName}\nA revision task was created (same people and setup as the last task).`,
                String(res),
                { kind: "qb_revision", rid: r.rid }
            );
        } catch (e: any) {
            out.errors++;
            await log({ action: "error", rid: r.rid, dryRun: s.dryRun, ok: false, message: `${label}: ${e?.message || e}` });
        }
    }
}

/** Phase 2.2 — QuickBase due date changed → the task's Due Date follows it (history kind "qb"). The ProSync End Date is never touched. Also keeps qb.status current. */
async function dueDates(s: QbAutomationSettingsDoc, out: AutomationSummary) {
    const open: any[] = await Task.find(
        { "qb.rid": { $exists: true }, draftingStatus: { $nin: CLOSED_PS } },
        { qb: 1, dueDateByClient: 1, revisedDueDate: 1, "employee._id": 1, "project.projectNumber": 1, "project.projectName": 1, draftingStatus: 1 }
    )
        .limit(3000)
        .lean();
    if (!open.length) return;
    const recs: any[] = await QbRecord.find({ table: "tasks", rid: { $in: [...new Set(open.map((t) => t.qb.rid))] } }, { rid: 1, "task.dueDate": 1, "task.status": 1 }).lean();
    const byRid = new Map(recs.map((r) => [r.rid, r.task || {}]));
    const actor = await actorId();
    for (const t of open) {
        const q: any = byRid.get(t.qb.rid);
        if (!q) continue;
        const label = `#${t.qb.rid} ${t.project?.projectNumber || ""} ${t.project?.projectName || ""}`.trim();
        try {
            const set: any = {};
            if (q.status && q.status !== t.qb.status) set["qb.status"] = q.status;
            const decision = dueDecision(t, q.dueDate);
            if (decision === "record") set["qb.due"] = new Date(q.dueDate);
            if (decision === "revise") {
                const before = t.dueDateByClient;
                if (s.dryRun) {
                    if (!(await QbAutomationLog.exists({ action: "due", taskId: String(t._id), "detail.to": new Date(q.dueDate) }))) {
                        out.dueChanges++;
                        await log({ action: "due", rid: t.qb.rid, dryRun: true, message: `${label}: would move the Due Date ${fmtIst(before)} → ${fmtIst(q.dueDate)}`, taskId: String(t._id), detail: { to: new Date(q.dueDate) } });
                    }
                    continue;
                }
                const change = qbDueChange(t, q.dueDate, { _id: actor, firstName: "QuickBase", lastName: "" });
                const updates: any = change?.set || {};
                const push = change?.push;
                const u = await Task.updateOne(
                    { _id: t._id },
                    { $set: { ...updates, ...set, "qb.due": new Date(q.dueDate), "qb.lastSyncedAt": new Date(), updatedAt: new Date() }, ...(push ? { $push: push } : {}) }
                );
                if (u.modifiedCount) {
                    out.dueChanges++;
                    await log({ action: "due", rid: t.qb.rid, dryRun: false, message: `${label}: Due Date ${fmtIst(before)} → ${fmtIst(q.dueDate)} (changed in QuickBase)`, taskId: String(t._id) });
                    await broadcastUpdated(String(t._id));
                    // The client's date is for Super users only. The people on the task are told only when it is also THEIR due date
                    // (no ProSync Due Date set); otherwise their due date has not changed.
                    const people = t.revisedDueDate ? [] : (t.employee || []).map((e: any) => String(e._id));
                    await notifyPeople(
                        [...people, ...(await superIds())],
                        t.revisedDueDate ? "Client End Date changed in QuickBase" : "Due date changed in QuickBase",
                        `${t.project?.projectNumber} · ${t.project?.projectName}\n${t.revisedDueDate ? "New Client End Date" : "New deadline"}: ${fmtIst(q.dueDate)} (was ${fmtIst(before)}).`,
                        String(t._id),
                        { kind: "qb_due", rid: t.qb.rid }
                    );
                }
                continue;
            }
            if (!s.dryRun && Object.keys(set).length) await Task.updateOne({ _id: t._id }, { $set: { ...set, "qb.lastSyncedAt": new Date() } });
        } catch (e: any) {
            out.errors++;
            await log({ action: "error", rid: t.qb.rid, dryRun: s.dryRun, ok: false, message: `${label}: due date: ${e?.message || e}` });
        }
    }
}

/** Phase 2.3 — new Thermal comments → one alert to the task's people, at most every 15 minutes per task. */
async function comments(s: QbAutomationSettingsDoc, out: AutomationSummary) {
    if (!s.goLiveDate) return;
    const now = Date.now();
    // only comments written after go-live and seen in the last 2 days (the first full copy never alerts)
    const since = new Date(Math.max(new Date(s.goLiveDate).getTime(), now - 2 * DAY));
    const fresh: any[] = await QbComment.aggregate([
        { $match: { table: "tasks", deletedAt: null, firstSeenAt: { $gte: since }, at: { $gte: since } } },
        { $sort: { at: -1 } },
        { $group: { _id: "$rid", n: { $sum: 1 }, lastSeen: { $max: "$firstSeenAt" }, author: { $first: "$author" }, text: { $first: "$text" } } },
        { $limit: 300 },
    ]);
    if (!fresh.length) return;
    const tasks: any[] = await Task.find(
        { "qb.rid": { $in: fresh.map((f) => f._id) }, draftingStatus: { $nin: CLOSED_PS } },
        { qb: 1, "employee._id": 1, "project.projectNumber": 1, "project.projectName": 1 }
    ).lean();
    const byRid = new Map(fresh.map((f) => [f._id, f]));
    for (const t of tasks) {
        const f: any = byRid.get(t.qb.rid);
        const last = t.qb.lastCommentAt ? new Date(t.qb.lastCommentAt).getTime() : 0;
        if (!f || new Date(f.lastSeen).getTime() <= last) continue; // nothing new since the last alert
        if (now - last < 15 * 60000) continue; // batch: at most one alert per task per 15 min
        const people = (t.employee || []).map((e: any) => String(e._id));
        const label = `${t.project?.projectNumber || ""} · ${t.project?.projectName || ""}`;
        if (s.dryRun) {
            if (!(await QbAutomationLog.exists({ action: "comment", taskId: String(t._id), "detail.lastSeen": f.lastSeen }))) {
                out.commentAlerts++;
                await log({ action: "comment", rid: t.qb.rid, dryRun: true, message: `${label}: would alert ${people.length} people about ${f.n} new Thermal comment(s)`, taskId: String(t._id), detail: { lastSeen: f.lastSeen } });
            }
            continue;
        }
        const u = await Task.updateOne(
            { _id: t._id, $or: [{ "qb.lastCommentAt": null }, { "qb.lastCommentAt": { $lte: new Date(now - 15 * 60000) } }] },
            { $set: { "qb.lastCommentAt": new Date(now) } }
        );
        if (!u.modifiedCount) continue;
        out.commentAlerts++;
        if (people.length) {
            const more = f.n > 1 ? `\n(+${f.n - 1} more)` : "";
            await notifyPeople(people, "New Thermal comment (QuickBase)", `${label}\n${f.author ? `${f.author}: ` : ""}${String(f.text || "").slice(0, 200)}${more}`, String(t._id), { kind: "qb_comment", rid: t.qb.rid });
        }
        await log({ action: "comment", rid: t.qb.rid, dryRun: false, message: `${label}: alerted ${people.length} people about ${f.n} new Thermal comment(s)`, taskId: String(t._id) });
    }
}

/**
 * Runs the switched-on automations once. Safe to call after every sync: it returns quickly when everything
 * is off, never runs twice at the same time, and never throws.
 */
function note(out: AutomationSummary, text: string) {
    (out.notes ||= []).push(text);
}

export async function processQuickbaseChanges(): Promise<AutomationSummary> {
    const out: AutomationSummary = { ran: false, dryRun: true, added: 0, linked: 0, wouldAdd: 0, wouldLink: 0, revisions: 0, dueChanges: 0, commentAlerts: 0, skipped: 0, reminders: 0, errors: 0 };
    if (running) return { ...out, message: "already running" };
    running = true;
    try {
        const s = await getAutomationSettings();
        out.dryRun = s.dryRun;
        if (!s.autoAdd && !s.revisions && !s.dueDates && !s.comments) return { ...out, notes: ["All automations are switched off"] };
        // nothing copied from QuickBase yet: say so instead of "would add 0"
        if (!(await QbRecord.exists({ table: "tasks" }))) {
            return {
                ...out,
                message: "No QuickBase data yet",
                notes: ["The QuickBase sync has not copied anything yet. Press “Sync now”, or switch on CRON_QUICKBASE_SYNC on the server."],
            };
        }
        out.ran = true;
        const step = async (name: string, fn: () => Promise<void>) => {
            try {
                await fn();
            } catch (e: any) {
                out.errors++;
                await log({ action: "error", dryRun: s.dryRun, ok: false, message: `${name} failed: ${e?.message || e}` });
            }
        };
        if (s.autoAdd) await step("Auto-add", () => autoAdd(s, out));
        if (s.autoAdd && !s.dryRun && s.reminderHours > 0) await step("Reminders", () => remindUnassigned(s, out));
        if (s.revisions) await step("Revisions", () => revisions(s, out));
        if (s.dueDates) await step("Due dates", () => dueDates(s, out));
        if (s.comments) await step("Comments", () => comments(s, out));
        return out;
    } catch (e: any) {
        console.error("[quickbase-automation] crashed:", e?.message || e);
        return { ...out, errors: out.errors + 1, message: String(e?.message || e) };
    } finally {
        running = false;
    }
}
