/**
 * QuickBase panel inside a ProSync task — database side. Read-only except linkTaskToQb (Super, manual link).
 *   qbForTask(taskId)          → { applicable, linked, candidates, summary }
 *   qbHistory(rid, before)     → History tab (qb_changes)
 *   linkTaskToQb(taskId, rid)  → writes task.qb (source "manual"); never touches QuickBase
 */
import mongoose from "mongoose";
import Task from "../../models/taskModel/task.model";
import Project from "../../models/projectModel/project.model";
import Coordinator from "../../models/coordinatorModel/coordinator.model";
import { QbChange, QbComment, QbRecord } from "../../models/quickbaseModel/quickbase.model";
import { pickProject, THERMAL_CLIENT_RX, ProjectLite } from "./match";
import { buildQbLink } from "./link";
import { coordinatorDisplayName, resolveCoordinator } from "./plan";
import { QbUnlink } from "../../models/quickbaseModel/qbAutomation.model";
import { getAutomationSettings, mapQbTask, orderFamily } from "./mapping";
import { tasksDbid } from "./queryService";
import { extraFamily, historyEntries, rankTaskCandidates, ForTaskQb } from "./forTask";
import { taskActualHours } from "../reports/qbReportsCore";

const DAY = 86_400_000;
export const isObjectId = (s: string) => /^[a-f0-9]{24}$/i.test(s);

export async function qbTaskUrl(rid: number) {
    return `https://${process.env.QB_REALM || "smarthub.quickbase.com"}/nav/app/${process.env.QB_APP_ID || "bhu4x55f5"}/table/${await tasksDbid()}/action/dr?rid=${rid}`;
}

/** Header + Summary tab for one QuickBase task, compared with the ProSync task when given. */
async function summaryFor(rid: number, task?: any) {
    const [rec, count, last, coordinators] = await Promise.all([
        QbRecord.findOne({ table: "tasks", rid }, { task: 1, dateCreated: 1, dateModified: 1, syncedAt: 1, deletedAt: 1 }).lean() as Promise<any>,
        QbComment.countDocuments({ table: "tasks", rid, deletedAt: null }),
        QbComment.findOne({ table: "tasks", rid, deletedAt: null }, { at: 1, author: 1 }).sort({ at: -1 }).lean() as Promise<any>,
        Coordinator.find({ isDeleted: { $ne: true } }, { fullName: 1, email: 1 }).lean() as Promise<any[]>,
    ]);
    const t = rec?.task || {};
    const rawC1 = t.coordinator || task?.qb?.coordinator || "";
    const rawC2 = t.coordinator2 || task?.qb?.coordinator2 || "";
    const c1 = resolveCoordinator(rawC1, coordinators);
    const c2 = resolveCoordinator(rawC2, coordinators);
    const missingCoordinators = [
        rawC1 && !c1.inProsync ? c1.name : null,
        rawC2 && !c2.inProsync ? c2.name : null,
    ].filter(Boolean) as string[];
    return {
        rid,
        url: await qbTaskUrl(rid),
        inLocalCopy: !!rec,
        deleted: !!rec?.deletedAt,
        jobName: t.jobName || task?.qb?.jobName || "",
        billingNumber: t.billingNumber || task?.qb?.billingNumber || "",
        projectNumber: t.projectNumber || "",
        taskType: t.taskType || task?.qb?.taskType || "",
        scope: t.scope || task?.qb?.scope || "",
        status: t.status || task?.qb?.status || "",
        priority: t.priority || "",
        newRevised: t.newRevised || "",
        coordinator: c1.name,
        coordinator2: c2.name,
        coordinatorInProsync: !rawC1 || c1.inProsync,
        coordinator2InProsync: !rawC2 || c2.inProsync,
        missingCoordinators,
        branch: t.coordinatorDepartment ?? task?.qb?.branch ?? "",
        resource: t.assignedResource || "",
        teamLead: t.taskTeamLead || "",
        startDate: t.startDate || null,
        dueDate: t.dueDate || task?.qb?.due || null,
        originalDue: task?.dueDateByClient || null,
        revisedDue: task?.revisedDueDate || null,
        estHours: t.estimatedTotalHours ?? task?.qb?.estHours ?? null,
        bookedHours: task ? taskActualHours(task) : null,
        percentComplete: t.percentComplete ?? null,
        dateCreated: rec?.dateCreated || null,
        dateModified: rec?.dateModified || null,
        syncedAt: rec?.syncedAt || null,
        comments: { count, lastAt: last?.at || null, lastAuthor: last?.author || "" },
        cycle: task?.qb?.cycle ?? 0,
        source: task?.qb?.source || "",
    };
}

const TASK_FIELDS =
    "_id taskNo project createdAt orderType taskType qb dueDateByClient revisedDueDate draftingHours qcHours employee._id employee.workLogs.hours employee.workLogs.qcHours";

/** Can this user see the QuickBase panel of this ProSync task? Admin/Super roles, quickbase.view, or assigned to it. */
export async function canSeeTaskPanel(user: any, taskId: string): Promise<boolean> {
    if (!user || !isObjectId(taskId)) return false;
    if (["admin", "super", "super developer"].includes(String(user.userRole || "").toLowerCase())) return true;
    if (Array.isArray(user.permissions) && user.permissions.includes("quickbase.view")) return true;
    return !!(await Task.exists({ _id: taskId, "employee._id": user._id }));
}

export async function qbForTask(taskId: string) {
    let task: any = await Task.findById(taskId).select(TASK_FIELDS).lean();
    if (!task) return null;
    if (!task.qb?.rid && task.taskNo) {
        // A Task No was typed: link now if QuickBase's copy already has that task.
        if (await applyTaskNo(taskId)) task = await Task.findById(taskId).select(TASK_FIELDS).lean();
    }
    if (task.qb?.rid) {
        return { applicable: true, linked: true, summary: await summaryFor(Number(task.qb.rid), task), candidates: [] };
    }
    const isThermal = THERMAL_CLIENT_RX.test(String(task.project?.clientName || ""));
    if (!isThermal) return { applicable: false, linked: false, summary: null, candidates: [] };

    const hasData = await QbRecord.exists({ table: "tasks" });
    if (!hasData) return { applicable: true, linked: false, summary: null, candidates: [], noData: true };

    // the task's project (with its saved qbKeys) is the only candidate project
    const project: ProjectLite | null = task.project?._id
        ? ((await Project.findById(task.project._id, { projectNumber: 1, projectName: 1, clientName: 1, qbKeys: 1, createdAt: 1 }).lean()) as any)
        : null;
    const proj: ProjectLite = project || { _id: task.project?._id, projectNumber: task.project?.projectNumber, projectName: task.project?.projectName };

    const tc = new Date(task.createdAt || Date.now()).getTime();
    const recs: any[] = await QbRecord.find(
        { table: "tasks", deletedAt: null, dateCreated: { $gte: new Date(tc - 60 * DAY), $lte: new Date(tc + 15 * DAY) } },
        { rid: 1, task: 1, dateCreated: 1 }
    )
        .limit(5000)
        .lean();
    const sameProject = recs.filter((r) => pickProject(r.task || {}, [proj]));
    const rids = sameProject.map((r) => r.rid);
    const linkedElsewhere: any[] = rids.length
        ? await Task.find({ "qb.rid": { $in: rids }, _id: { $ne: task._id } }, { "qb.rid": 1 }).lean()
        : [];
    const linkedMap = new Map(linkedElsewhere.map((t) => [Number(t.qb.rid), String(t._id)]));
    const settings = await getAutomationSettings();
    const qb: ForTaskQb[] = sameProject.map((r) => ({
        rid: r.rid,
        dateCreated: r.dateCreated,
        task: r.task || {},
        family: [
            ...orderFamily(r.task?.taskType, settings.mapping),
            ...(mapQbTask(r.task || {}, settings.mapping)?.orderType ? [mapQbTask(r.task || {}, settings.mapping)!.orderType] : []),
            ...extraFamily(r.task?.taskType),
        ],
        linkedTo: linkedMap.get(r.rid) || null,
    }));
    const candidates = rankTaskCandidates({ createdAt: task.createdAt, orderType: task.orderType, taskType: task.taskType }, qb);
    const best = candidates[0];
    return {
        applicable: true,
        linked: false,
        candidates,
        // a confident guess is previewed so comments show even before the link is saved
        summary: best && best.confidence === "high" ? await summaryFor(best.rid, task) : null,
        guessed: !!(best && best.confidence === "high"),
    };
}

export async function qbHistory(rid: number, before?: string, limit = 20) {
    const q: any = { table: "tasks", rid };
    if (before) {
        const b = new Date(before);
        if (!Number.isNaN(b.getTime())) q.detectedAt = { $lt: b };
    }
    const rows: any[] = await QbChange.find(q, { _id: 0 }).sort({ detectedAt: -1 }).limit(limit + 1).lean();
    const page = rows.slice(0, limit);
    return {
        items: historyEntries(page),
        hasMore: rows.length > limit,
        nextBefore: page.length ? page[page.length - 1].detectedAt : null,
    };
}

export class LinkError extends Error {
    status: number;
    constructor(message: string, status = 400) {
        super(message);
        this.status = status;
    }
}

/** Manual link (Super). Revisions may share a QuickBase task with the original; the round number goes up. */
export async function linkTaskToQb(taskId: string, rid: number, opts: { replace?: boolean } = {}) {
    if (!isObjectId(taskId)) throw new LinkError("Invalid task id");
    if (!Number.isInteger(rid) || rid <= 0) throw new LinkError("Invalid QuickBase record id");
    const task: any = await Task.findById(taskId).select("_id qb taskType").lean();
    if (!task) throw new LinkError("Task not found", 404);
    if (task.qb?.rid && !opts.replace) throw new LinkError(`Already linked to QuickBase #${task.qb.rid}`, 409);
    const rec: any = await QbRecord.findOne({ table: "tasks", rid }, { task: 1 }).lean();
    if (!rec) throw new LinkError("This QuickBase task is not in the local copy yet — run Sync first", 404);
    const others: any[] = await Task.find({ "qb.rid": rid, _id: { $ne: new mongoose.Types.ObjectId(taskId) } }, { "qb.cycle": 1 }).lean();
    const cycle = others.length ? Math.max(...others.map((o) => Number(o.qb?.cycle) || 0)) + 1 : 0;
    const link = buildQbLink(rid, rec.task || {}, "manual", cycle, cycle ? `manual-${taskId}` : "");
    await Task.updateOne({ _id: taskId }, { $set: { qb: link, taskNo: rid } });
    await QbUnlink.deleteOne({ rid }).catch(() => undefined);
    return Task.findById(taskId).lean();
}

/**
 * Remove the QuickBase link AND the Task No (Super). Everything QuickBase-related on the task goes; QuickBase itself is
 * never touched. The QuickBase task is remembered so automatic add does not re-create it as a duplicate ProSync task.
 */
export async function unlinkTaskFromQb(taskId: string, by = "") {
    if (!isObjectId(taskId)) throw new LinkError("Invalid task id");
    const task: any = await Task.findById(taskId).select("_id qb taskNo").lean();
    if (!task) throw new LinkError("Task not found", 404);
    const rid = Number(task.qb?.rid || task.taskNo);
    if (Number.isInteger(rid) && rid > 0) {
        await QbUnlink.updateOne({ rid }, { $set: { taskId, by, at: new Date() } }, { upsert: true });
    }
    await Task.updateOne({ _id: taskId }, { $unset: { qb: 1, taskNo: 1 } });
    return Task.findById(taskId).lean();
}


/**
 * Link a task to the QuickBase task its Task No names (source "manual"). Only when the task has no link yet and the
 * local QuickBase copy has that task. Returns true when a link was saved. Never touches QuickBase.
 */
export async function applyTaskNo(taskId: string): Promise<boolean> {
    if (!isObjectId(taskId)) return false;
    const task: any = await Task.findById(taskId).select("_id taskNo qb").lean();
    const rid = Number(task?.taskNo);
    if (!task || !Number.isInteger(rid) || rid <= 0 || task.qb?.rid) return false;
    const rec: any = await QbRecord.findOne({ table: "tasks", rid, deletedAt: null }, { task: 1 }).lean();
    if (!rec) return false;
    const others: any[] = await Task.find({ "qb.rid": rid, _id: { $ne: task._id } }, { "qb.cycle": 1 }).lean();
    const cycle = others.length ? Math.max(...others.map((o) => Number(o.qb?.cycle) || 0)) + 1 : 0;
    const link = buildQbLink(rid, rec.task || {}, "manual", cycle, cycle ? `taskno-${taskId}` : "");
    const r = await Task.updateOne({ _id: task._id, "qb.rid": { $exists: false } }, { $set: { qb: link } });
    if ((r.modifiedCount || 0) > 0) await QbUnlink.deleteOne({ rid }).catch(() => undefined);
    return (r.modifiedCount || 0) > 0;
}

/** After each sync: link tasks whose Task No was typed before QuickBase's copy had that task. */
export async function syncTaskNoLinks(limit = 200): Promise<number> {
    const waiting: any[] = await Task.find({ taskNo: { $gt: 0 }, "qb.rid": { $exists: false } }, { _id: 1 }).sort({ createdAt: -1 }).limit(limit).lean();
    let linked = 0;
    for (const t of waiting) if (await applyTaskNo(String(t._id)).catch(() => false)) linked++;
    return linked;
}

/** What QuickBase has for a Task No — for the check shown next to the field while typing. */
export async function lookupTaskNo(no: number, excludeTaskId?: string) {
    const rec: any = await QbRecord.findOne({ table: "tasks", rid: no, deletedAt: null }, { task: 1, dateCreated: 1 }).lean();
    const hasData = await QbRecord.exists({ table: "tasks" });
    const used: any[] = await Task.find(
        { $or: [{ taskNo: no }, { "qb.rid": no }], ...(excludeTaskId && isObjectId(excludeTaskId) ? { _id: { $ne: excludeTaskId } } : {}) },
        { "project.projectNumber": 1, "project.projectName": 1, taskType: 1, revisionNumber: 1, draftingStatus: 1 }
    ).limit(5).lean();
    const t = rec?.task || {};
    return {
        found: !!rec,
        noData: !hasData,
        task: rec
            ? { rid: no, jobName: t.jobName || "", billingNumber: t.billingNumber || "", taskType: t.taskType || "", status: t.status || "", dueDate: t.dueDate || null, coordinator: coordinatorDisplayName(t.coordinator), scope: String(t.scope || "").slice(0, 200), dateCreated: rec.dateCreated || null }
            : null,
        usedBy: used.map((u) => ({ _id: String(u._id), projectNumber: u.project?.projectNumber || "", projectName: u.project?.projectName || "", taskType: u.taskType || "", revisionNumber: u.revisionNumber ?? null, status: u.draftingStatus || "" })),
    };
}
