import mongoose from "mongoose";
import moment from "moment-timezone";
import Task from "../../models/taskModel/task.model";
import Client from "../../models/clientModel/client.model";
import TaskReviewForm from "../../models/taskModel/taskReviewForm.model";
import { canManageCompletedTasks } from "../../utils/completedTaskAccess";
import { createAuditLog } from "../auditLogService";
import { TEMPLATE_VERSION, getTemplate } from "./template";
import { reviewerRole, headerFor, validateReview, ReviewInput } from "./rules";

/**
 * Task Review Form (2nd QC – Rework Cause Verification).
 *  - Client mode "mandatory" → the form is REQUIRED to set draftingStatus "Completed".
 *  - "optional" (default)     → shown; can be skipped, but a submitted form must be complete.
 *  - "off"                    → not shown.
 *  - Only QC / Task Leader on the task, an Admin, or a Super Admin may fill it.
 *  - After completion the form is read-only; only the completed-task override
 *    accounts may edit it, and every edit is kept in `revisions` + the audit log.
 */

export class ReviewError extends Error {
    constructor(public code: "TASK_REVIEW_REQUIRED" | "TASK_REVIEW_INVALID" | "TASK_REVIEW_FORBIDDEN" | "TASK_REVIEW_LOCKED" | "TASK_REVIEW_NOT_FOUND", message: string, public status = 400, public fields?: Record<string, string>) {
        super(message);
    }
}

const userName = (u: any) => `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email || "User";
const isCompleted = (t: any) => t?.draftingStatus === "Completed";

// ── Client flag (cached briefly — checked on every completion) ────────────
const flagCache = new Map<string, { at: number; value: { mode: ReviewMode; enabled: boolean; clientId: any; clientName: string } }>();
export const clearReviewFlagCache = () => flagCache.clear();

export type ReviewMode = "mandatory" | "optional" | "off";
export const REVIEW_MODES: ReviewMode[] = ["mandatory", "optional", "off"];

/** A client's mode; clients saved before the field existed fall back to the old on/off flag (off → optional). */
export function reviewModeOf(client: any): ReviewMode {
    if (REVIEW_MODES.includes(client?.taskReviewFormMode)) return client.taskReviewFormMode;
    return client?.taskReviewFormEnabled ? "mandatory" : "optional";
}

export async function clientReviewFlag(task: any): Promise<{ mode: ReviewMode; enabled: boolean; clientId: any; clientName: string }> {
    const cid = task?.project?.clientId ? String(task.project.clientId) : "";
    const cname = String(task?.project?.clientName || "").trim();
    const key = cid || `name:${cname.toLowerCase()}`;
    const hit = flagCache.get(key);
    if (hit && Date.now() - hit.at < 60_000) return hit.value;

    let client: any = null;
    if (cid && mongoose.isValidObjectId(cid)) client = await Client.findById(cid).select("name taskReviewFormMode taskReviewFormEnabled").lean();
    if (!client && cname) {
        const rx = new RegExp(`^${cname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
        client = await Client.findOne({ name: rx, isDeleted: { $ne: true } }).select("name taskReviewFormMode taskReviewFormEnabled").lean();
    }
    // A task with no matching client record gets the default (optional).
    const mode = reviewModeOf(client);
    const value = { mode, enabled: mode === "mandatory", clientId: client?._id || task?.project?.clientId || null, clientName: client?.name || cname };
    flagCache.set(key, { at: Date.now(), value });
    return value;
}

/** Build a validated form document for this task and user (does not save). */
async function buildForm(task: any, user: any, input: ReviewInput, required: boolean) {
    const who = reviewerRole(user, task);
    if (!who.ok) throw new ReviewError("TASK_REVIEW_FORBIDDEN", "Only the task's QC / Task Leader, an Admin, or a Super Admin can fill the review form and mark this task Completed.", 403);
    const v = validateReview(input);
    if (!v.ok) throw new ReviewError("TASK_REVIEW_INVALID", "Please complete the review form.", 400, v.errors);
    const flag = await clientReviewFlag(task);
    const header = headerFor(task, user);
    // The filler may pick which QC member did the 1st QC.
    if (v.clean!.firstQcIds.length) {
        const ids = new Set(v.clean!.firstQcIds);
        const picked = (task.employee || []).filter((e: any) => ids.has(String(e._id))).map((e: any) => ({ _id: e._id, name: e.name }));
        if (picked.length) header.firstQc = picked;
    }
    return {
        taskId: task._id,
        clientId: flag.clientId,
        clientName: flag.clientName,
        projectNumber: task.project?.projectNumber,
        projectName: task.project?.projectName,
        templateVersion: TEMPLATE_VERSION,
        header,
        answers: v.clean!.answers,
        causes: v.clean!.causes,
        noRework: v.clean!.noRework,
        totalPercent: v.clean!.totalPercent,
        remarks: v.clean!.remarks,
        required,
        submittedBy: user._id,
        submittedByName: userName(user),
        submittedByRole: who.role,
        submittedAt: new Date(),
        status: "active",
    };
}

/**
 * Called by editTask when draftingStatus becomes "Completed".
 * Returns the saved form id (or null when optional and not provided).
 * Throws ReviewError to block the completion.
 */
export async function prepareCompletion(task: any, user: any, input: ReviewInput | undefined) {
    const flag = await clientReviewFlag(task);
    // off → no form; anyone who may edit the task can complete it (any form sent is ignored).
    if (flag.mode === "off") return { required: false, doc: null };
    const who = reviewerRole(user, task);
    // mandatory → only the task's QC / Task Leader, an Admin, or a Super Admin can complete, and the form must come with it.
    if (flag.mode === "mandatory") {
        if (!who.ok) throw new ReviewError("TASK_REVIEW_FORBIDDEN", "Only the task's QC / Task Leader, an Admin, or a Super Admin can mark this task Completed.", 403);
        if (!input) throw new ReviewError("TASK_REVIEW_REQUIRED", `Fill in the Task Review Form before completing tasks for ${flag.clientName || "this client"}.`, 409);
    }
    // optional → the form may be skipped by anyone; if one IS sent, only QC / TL / Admin / Super Admin may submit it, and it must be complete.
    if (!input) return { required: false, doc: null };
    if (!who.ok) throw new ReviewError("TASK_REVIEW_FORBIDDEN", "Only the task's QC / Task Leader, an Admin, or a Super Admin can submit the Task Review Form.", 403);
    const doc = await buildForm(task, user, input, flag.mode === "mandatory");
    return { required: flag.mode === "mandatory", doc };
}

export async function saveCompletionForm(doc: any, user: any) {
    // One active form per task: an older active one (shouldn't exist) is superseded.
    await TaskReviewForm.updateMany({ taskId: doc.taskId, status: "active" }, { $set: { status: "superseded", supersededAt: new Date() } });
    const form = await TaskReviewForm.create(doc);
    createAuditLog({
        entityType: "task", entityId: doc.taskId, entityName: doc.projectNumber || doc.projectName,
        action: "TASK_REVIEW_SUBMITTED",
        actionDescription: `Task Review Form submitted by ${userName(user)} (${doc.submittedByRole})${doc.required ? "" : " — optional"}`,
        userId: user?._id, userName: userName(user), userEmail: user?.email || "", userRole: user?.userRole,
        metadata: { reviewFormId: form._id, totalPercent: doc.totalPercent, noRework: doc.noRework } as any,
    }).catch(() => undefined);
    return form;
}

export async function discardForm(formId: any) {
    if (formId) await TaskReviewForm.deleteOne({ _id: formId }).catch(() => undefined);
}

/** A completed task was reopened (override accounts only): keep the form as history. */
export async function supersedeForTask(taskId: any, user: any) {
    const res = await TaskReviewForm.updateMany({ taskId, status: "active" }, { $set: { status: "superseded", supersededAt: new Date() } });
    if (res.modifiedCount) {
        createAuditLog({
            entityType: "task", entityId: taskId, action: "TASK_REVIEW_SUPERSEDED",
            actionDescription: `Task reopened by ${userName(user)} — the Task Review Form was kept as history`,
            userId: user?._id, userName: userName(user), userEmail: user?.email || "", userRole: user?.userRole,
        }).catch(() => undefined);
    }
}

// ── Read ────────────────────────────────────────────────────────────────
export async function getForTask(taskId: string, user: any) {
    if (!mongoose.isValidObjectId(taskId)) throw new ReviewError("TASK_REVIEW_NOT_FOUND", "Invalid task.", 400);
    const task: any = await Task.findById(taskId).select("project employee draftingStatus").lean();
    if (!task) throw new ReviewError("TASK_REVIEW_NOT_FOUND", "Task not found.", 404);
    const [flag, forms] = await Promise.all([
        clientReviewFlag(task),
        TaskReviewForm.find({ taskId }).sort({ submittedAt: -1 }).lean(),
    ]);
    const who = reviewerRole(user, task);
    const active = (forms as any[]).find((f) => f.status === "active") || null;
    return {
        template: getTemplate(),
        project: { projectNumber: task.project?.projectNumber, projectName: task.project?.projectName, clientName: flag.clientName },
        required: flag.mode === "mandatory",
        mode: flag.mode,
        clientName: flag.clientName,
        completed: isCompleted(task),
        canFill: who.ok && (!isCompleted(task) || !active),
        canOverrideEdit: !!active && canManageCompletedTasks(user),
        reviewerRole: who.role,
        header: headerFor(task, user),
        qcCandidates: (task.employee || []).filter((e: any) => String(e._id) !== String(user?._id)).map((e: any) => ({ _id: e._id, name: e.name, workType: e.workType })),
        active,
        history: (forms as any[]).filter((f) => f.status !== "active"),
    };
}

/** Override accounts only: edit a submitted form; every change is recorded. */
export async function overrideEdit(formId: string, user: any, input: ReviewInput, reason: string) {
    if (!canManageCompletedTasks(user)) throw new ReviewError("TASK_REVIEW_LOCKED", "Submitted review forms are locked.", 403);
    if (!String(reason || "").trim()) throw new ReviewError("TASK_REVIEW_INVALID", "Give a reason for editing a submitted form.", 400, { reason: "Required." });
    const form: any = await TaskReviewForm.findById(formId);
    if (!form) throw new ReviewError("TASK_REVIEW_NOT_FOUND", "Review form not found.", 404);
    const v = validateReview(input);
    if (!v.ok) throw new ReviewError("TASK_REVIEW_INVALID", "Please complete the review form.", 400, v.errors);

    const changes: { field: string; before: any; after: any }[] = [];
    const cmp = (field: string, before: any, after: any) => { if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ field, before, after }); };
    for (const a of v.clean!.answers) {
        const old = (form.answers || []).find((x: any) => x.key === a.key);
        cmp(`answers.${a.key}`, old ? { answer: old.answer, comment: old.comment } : null, { answer: a.answer, comment: a.comment });
    }
    cmp("causes", (form.causes || []).map((c: any) => ({ key: c.key, percent: c.percent, remarks: c.remarks, otherText: c.otherText })), v.clean!.causes.map((c) => ({ key: c.key, percent: c.percent, remarks: c.remarks, otherText: c.otherText })));
    cmp("noRework", form.noRework, v.clean!.noRework);
    cmp("remarks", form.remarks, v.clean!.remarks);
    if (!changes.length) return form;

    form.answers = v.clean!.answers;
    form.causes = v.clean!.causes;
    form.noRework = v.clean!.noRework;
    form.totalPercent = v.clean!.totalPercent;
    form.remarks = v.clean!.remarks;
    form.revisions.push({ at: new Date(), by: user._id, byName: userName(user), reason: String(reason).trim().slice(0, 500), changes });
    await form.save();

    createAuditLog({
        entityType: "task", entityId: form.taskId, entityName: form.projectNumber || form.projectName,
        action: "TASK_REVIEW_FORM_EDITED",
        actionDescription: `Task Review Form edited by ${userName(user)} (${changes.length} change${changes.length === 1 ? "" : "s"}): ${String(reason).trim().slice(0, 200)}`,
        changes: changes.map((c) => ({ field: c.field, fieldLabel: c.field, previousValue: c.before, newValue: c.after, changeType: "modified" })) as any,
        userId: user?._id, userName: userName(user), userEmail: user?.email || "", userRole: user?.userRole,
        metadata: { reviewFormId: form._id } as any,
    }).catch(() => undefined);
    return form;
}

// ── Client toggle ───────────────────────────────────────────────────────
export async function setClientReviewForm(clientId: string, mode: ReviewMode, user: any) {
    if (!mongoose.isValidObjectId(clientId)) throw new ReviewError("TASK_REVIEW_NOT_FOUND", "Invalid client.", 400);
    if (!REVIEW_MODES.includes(mode)) throw new ReviewError("TASK_REVIEW_INVALID", "Choose Mandatory, Optional or Off.", 400);
    const client: any = await Client.findByIdAndUpdate(
        clientId,
        { $set: { taskReviewFormMode: mode, taskReviewFormEnabled: mode === "mandatory", updatedBy: user?._id } },
        { new: true }
    ).select("name taskReviewFormMode").lean();
    if (!client) throw new ReviewError("TASK_REVIEW_NOT_FOUND", "Client not found.", 404);
    clearReviewFlagCache();
    const label = { mandatory: "Mandatory", optional: "Optional", off: "Off" }[mode];
    createAuditLog({
        entityType: "client", entityId: client._id, entityName: client.name,
        action: "CLIENT_REVIEW_FORM_TOGGLED",
        actionDescription: `Task Review Form set to ${label} for ${client.name} by ${userName(user)}`,
        userId: user?._id, userName: userName(user), userEmail: user?.email || "", userRole: user?.userRole,
    }).catch(() => undefined);
    return client;
}

// ── Report: rework causes (filters shared with the Excel export) ─────────
export interface ReviewFilter { from?: string; to?: string; clientIds?: string[]; reviewerIds?: string[] }

const ids = (list?: string[]) => (list || []).filter((x) => mongoose.isValidObjectId(x)).map((x) => new mongoose.Types.ObjectId(x));

/** Active forms submitted within [from, to] (IST calendar days), optionally by client / reviewer. */
export function reviewMatch(filter: ReviewFilter) {
    const match: any = { status: "active" };
    if (filter.from || filter.to) {
        match.submittedAt = {};
        if (filter.from) match.submittedAt.$gte = moment.tz(filter.from, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").toDate();
        if (filter.to) match.submittedAt.$lte = moment.tz(filter.to, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").toDate();
    }
    const c = ids(filter.clientIds);
    if (c.length) match.clientId = { $in: c };
    const r = ids(filter.reviewerIds);
    if (r.length) match.submittedBy = { $in: r };
    return match;
}

export async function reworkReport(filter: ReviewFilter) {
    const match = reviewMatch(filter);
    const [byCause, byQuestion, byClient, byReviewer, total, noRework] = await Promise.all([
        TaskReviewForm.aggregate([{ $match: match }, { $unwind: "$causes" }, { $group: { _id: "$causes.label", forms: { $sum: 1 }, avgPercent: { $avg: "$causes.percent" }, weight: { $sum: "$causes.percent" } } }, { $sort: { weight: -1 } }]),
        TaskReviewForm.aggregate([{ $match: match }, { $unwind: "$answers" }, { $group: { _id: { key: "$answers.key", q: "$answers.question" }, no: { $sum: { $cond: [{ $eq: ["$answers.answer", "no"] }, 1, 0] } }, yes: { $sum: { $cond: [{ $eq: ["$answers.answer", "yes"] }, 1, 0] } }, na: { $sum: { $cond: [{ $eq: ["$answers.answer", "na"] }, 1, 0] } } } }, { $sort: { "_id.key": 1 } }]),
        TaskReviewForm.aggregate([{ $match: match }, { $group: { _id: "$clientName", forms: { $sum: 1 }, noRework: { $sum: { $cond: ["$noRework", 1, 0] } } } }, { $sort: { forms: -1 } }]),
        TaskReviewForm.aggregate([{ $match: match }, { $group: { _id: "$submittedByName", forms: { $sum: 1 } } }, { $sort: { forms: -1 } }, { $limit: 10 }]),
        TaskReviewForm.countDocuments(match),
        TaskReviewForm.countDocuments({ ...match, noRework: true }),
    ]);
    return { total, noRework, byCause, byQuestion, byClient, byReviewer };
}
