/**
 * The `task.qb` link (see qbLinkSchema in task.model.ts): building it from a QuickBase task, and the
 * conservative rule for pairing existing ProSync tasks with QuickBase tasks (used by the backfill).
 * Pure functions — no DB access — so they are unit tested.
 */
import { normName, normNo } from "./match";

/** A QuickBase task in the named shape stored in qb_records.task (TASK_FIELD_LABELS keys). */
export interface QbNamedTask {
    jobName?: string;
    billingNumber?: string;
    projectNumber?: string;
    relatedJob?: string;
    scope?: string;
    taskType?: string;
    status?: string;
    priority?: string;
    newRevised?: string;
    coordinator?: string;
    coordinator2?: string;
    coordinatorDepartment?: string | number;
    assignedResource?: string;
    taskTeamLead?: string;
    startDate?: Date | string | null;
    dueDate?: Date | string | null;
    estimatedTotalHours?: number | string | null;
}

const asDate = (v: any): Date | null => {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
};
const asNum = (v: any): number | null => {
    const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
    return Number.isFinite(n) ? n : null;
};
const s = (v: any, max = 300) => (v === null || v === undefined ? "" : String(v).trim().slice(0, max));

/** Builds the `task.qb` sub-document for a QuickBase task. */
export function buildQbLink(rid: number, t: QbNamedTask, source: "auto" | "backfill" | "manual", cycle = 0, cycleKey = "") {
    const now = new Date();
    return {
        rid,
        cycle,
        cycleKey,
        source,
        jobName: s(t.jobName),
        billingNumber: s(t.billingNumber),
        taskType: s(t.taskType),
        scope: s(t.scope, 1000),
        status: s(t.status),
        due: asDate(t.dueDate),
        estHours: asNum(t.estimatedTotalHours),
        coordinator: s(t.coordinator),
        coordinator2: s(t.coordinator2),
        branch: s(t.coordinatorDepartment),
        resource: s(t.assignedResource),
        teamLead: s(t.taskTeamLead),
        linkedAt: now,
        lastSyncedAt: now,
        seenAt: source === "auto" ? null : now, // backfilled / manual links are not "new"
        lastCommentAt: null,
    };
}

export interface QbCandidate {
    rid: number;
    dateCreated: Date | string;
    task: QbNamedTask;
    projectId: string;         // matched ProSync project _id (as string)
    orderType?: string;        // mapped order type ("" = unknown)
    orderFamily?: string[];    // every order type the QB task type can mean (e.g. all takeoff kinds); overrides orderType
}

export interface PsCandidate {
    _id: string;
    createdAt: Date | string;
    projectId: string;         // project._id (string)
    orderType: string[];
    taskType?: string;         // "New" | "Revision" | ...
    linkedRid?: number | null; // already linked
}

export interface Pairing {
    rid: number;
    taskId: string;
    how: string;
}

const DAY = 86400000;

/**
 * Pairs QuickBase tasks with ProSync tasks — conservative, one-to-one, originals only:
 *  - same ProSync project;
 *  - ProSync task created between 3 days before and 10 days after the QB task;
 *  - not a Revision task, not already linked;
 *  - if both sides know the order type, they must be of the same family (any takeoff kind for a QB Takeoff);
 *  - when several QB tasks compete for one ProSync task (or vice versa), the closest in time wins and the
 *    others are reported as ambiguous instead of guessed.
 */
export function pairTasks(qb: QbCandidate[], ps: PsCandidate[]): { pairs: Pairing[]; ambiguous: { rid: number; reason: string }[]; unmatched: number[] } {
    const byProject = new Map<string, PsCandidate[]>();
    for (const t of ps) {
        if (t.linkedRid || /revision/i.test(t.taskType || "")) continue;
        const list = byProject.get(t.projectId) || [];
        list.push(t);
        byProject.set(t.projectId, list);
    }
    // all candidate edges with their time distance
    const edges: { rid: number; taskId: string; dist: number }[] = [];
    const ridsWithCands = new Set<number>();
    for (const q of qb) {
        const qc = new Date(q.dateCreated).getTime();
        if (!q.projectId || !Number.isFinite(qc)) continue;
        for (const t of byProject.get(q.projectId) || []) {
            const tc = new Date(t.createdAt).getTime();
            if (tc < qc - 3 * DAY || tc > qc + 10 * DAY) continue;
            const family = (q.orderFamily?.length ? q.orderFamily : q.orderType ? [q.orderType] : []).map(normName);
            if (family.length && t.orderType?.length && !t.orderType.some((o) => family.includes(normName(o)))) continue;
            edges.push({ rid: q.rid, taskId: String(t._id), dist: Math.abs(tc - qc) });
            ridsWithCands.add(q.rid);
        }
    }
    edges.sort((a, b) => a.dist - b.dist || a.rid - b.rid);
    const usedRid = new Set<number>();
    const usedTask = new Set<string>();
    const pairs: Pairing[] = [];
    const ambiguous: { rid: number; reason: string }[] = [];
    for (const e of edges) {
        if (usedRid.has(e.rid) || usedTask.has(e.taskId)) continue;
        // a tie (another unused edge for the same task or rid at the same distance) is ambiguous
        const tie = edges.some((o) => o !== e && o.dist === e.dist && !usedRid.has(o.rid) && !usedTask.has(o.taskId) && (o.taskId === e.taskId || o.rid === e.rid));
        if (tie) continue;
        usedRid.add(e.rid);
        usedTask.add(e.taskId);
        pairs.push({ rid: e.rid, taskId: e.taskId, how: "project + created date" });
    }
    for (const rid of ridsWithCands) if (!usedRid.has(rid)) ambiguous.push({ rid, reason: "ProSync task already taken by a closer QuickBase task, or a tie" });
    const unmatched = qb.filter((q) => !ridsWithCands.has(q.rid)).map((q) => q.rid);
    return { pairs, ambiguous, unmatched };
}

/** Same QB reference on both sides? (cheap sanity check used in reports) */
export const sameRef = (a: unknown, b: unknown) => !!normNo(a) && normNo(a) === normNo(b);
