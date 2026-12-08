/**
 * Reads over the local Quickbase copy (qb_* collections). Never calls Quickbase.
 */
import Task from "../../models/taskModel/task.model";
import { QbChange, QbComment, QbField, QbRecord, QbSyncState } from "../../models/quickbaseModel/quickbase.model";
import { quickbaseConfigProblem, readQuickbaseConfig, TASK_CLOSED_STATUSES } from "./config";
import { getAutomationSettings } from "./mapping";
import { inSyncWindow, nextWindowOpen, resolveWindow, windowSummary } from "./window";

const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const norm = (s: any) => String(s ?? "").trim().toLowerCase();

async function getWindowState() {
    const w = resolveWindow(((await getAutomationSettings().catch(() => null)) as any)?.syncWindow);
    return { ...w, openNow: inSyncWindow(w), summary: windowSummary(w), nextOpen: nextWindowOpen(w) };
}

export async function getSyncStatus() {
    const states: any[] = await QbSyncState.find({}, { lockOwner: 0 }).sort({ key: 1 }).lean();
    const global = states.find((s) => s.key === "__global__") || {};
    const tables = states
        .filter((s) => s.key !== "__global__")
        .map((s) => ({
            table: s.key,
            name: s.label,
            initialized: !!s.initialized,
            copyInProgress: !!s.pass,
            localCount: s.localCount ?? null,
            remoteCount: s.remoteCount ?? null,
            lastSuccessAt: s.lastSuccessAt ?? null,
            lastRunAt: s.lastRunAt ?? null,
            lastFetched: s.lastFetched ?? 0,
            lastError: s.lastError ?? null,
            lastErrorAt: s.lastErrorAt ?? null,
            lastReconcileAt: s.lastReconcileAt ?? null,
            lastOpenRefreshAt: s.lastOpenRefreshAt ?? null,
        }));
    const lastSuccess = global.lastSuccessAt ? new Date(global.lastSuccessAt).getTime() : 0;
    return {
        configured: !quickbaseConfigProblem(readQuickbaseConfig()),
        // the 5-minute copy runs only when both switches are on in this server's .env
        syncWindow: await getWindowState(),
        syncEnabled: process.env.CRON_ENABLED === "true" && process.env.CRON_QUICKBASE_SYNC === "true",
        recordCounts: {
            records: await QbRecord.estimatedDocumentCount().catch(() => 0),
            comments: await QbComment.estimatedDocumentCount().catch(() => 0),
        },
        running: !!(global.lockUntil && new Date(global.lockUntil).getTime() > Date.now()),
        lastRunAt: global.lastRunAt ?? null,
        lastSuccessAt: global.lastSuccessAt ?? null,
        minutesSinceSuccess: lastSuccess ? Math.round((Date.now() - lastSuccess) / 60000) : null,
        lastError: global.lastError ?? null,
        lastRun: global.lastRun ?? null,
        lastReconcileAt: global.lastReconcileAt ?? null,
        tables,
    };
}

export async function getChanges(opts: { since?: Date; table?: string; limit?: number }) {
    const q: any = {};
    if (opts.since) q.detectedAt = { $gt: opts.since };
    if (opts.table) q.table = opts.table;
    return QbChange.find(q, { _id: 0 }).sort({ detectedAt: -1 }).limit(Math.min(500, opts.limit || 100)).lean();
}

/**
 * Match Quickbase tasks to existing ProSync tasks on the job / billing / project number or the job name.
 * Returns rid → matching ProSync task ids.
 */
async function matchProsync(qbTasks: any[]): Promise<Map<number, { _id: string; projectNumber: string; projectName: string }[]>> {
    const keys = new Set<string>();
    for (const t of qbTasks) [t.task?.billingNumber, t.task?.projectNumber, t.task?.relatedJob, t.task?.jobName].forEach((k) => k && keys.add(norm(k)));
    const result = new Map<number, any[]>();
    if (!keys.size) return result;
    const rx = [...keys].map((k) => new RegExp(`^${escapeRx(k)}$`, "i"));
    const found: any[] = await Task.find(
        { $or: [{ "project.projectNumber": { $in: rx } }, { "project.projectName": { $in: rx } }] },
        { "project.projectNumber": 1, "project.projectName": 1 }
    )
        .limit(2000)
        .lean();
    for (const t of qbTasks) {
        const mine = new Set([t.task?.billingNumber, t.task?.projectNumber, t.task?.relatedJob, t.task?.jobName].filter(Boolean).map(norm));
        const hits = found
            .filter((p) => mine.has(norm(p.project?.projectNumber)) || mine.has(norm(p.project?.projectName)))
            .map((p) => ({ _id: String(p._id), projectNumber: p.project?.projectNumber, projectName: p.project?.projectName }));
        result.set(t.rid, hits);
    }
    return result;
}

/** Quickbase tasks created in the last N days, newest first, flagged with whether ProSync already has them. */
export async function getNewTasks(opts: { days?: number; onlyUnmatched?: boolean; limit?: number }) {
    const days = Math.min(90, Math.max(1, opts.days || 7));
    const since = new Date(Date.now() - days * 86400000);
    const docs: any[] = await QbRecord.find({ table: "tasks", deletedAt: null, dateCreated: { $gte: since } }, { rid: 1, task: 1, dateCreated: 1, dateModified: 1, firstSeenAt: 1 })
        .sort({ dateCreated: -1 })
        .limit(Math.min(500, opts.limit || 200))
        .lean();
    const matches = await matchProsync(docs);
    const rows = docs.map((d) => ({
        rid: d.rid,
        ...d.task,
        dateCreated: d.dateCreated,
        dateModified: d.dateModified,
        firstSeenAt: d.firstSeenAt,
        prosyncMatches: matches.get(d.rid) || [],
        inProsync: (matches.get(d.rid) || []).length > 0,
    }));
    return opts.onlyUnmatched ? rows.filter((r) => !r.inProsync) : rows;
}

/**
 * Suggestions for the task editor: Quickbase tasks whose job name / billing number / project number /
 * scope / task type contains every word typed. Open tasks first, then most recently changed.
 */
export async function suggestTasks(q: string, limit = 10) {
    const words = norm(q).split(/\s+/).filter(Boolean).slice(0, 6);
    if (!words.length) return [];
    const docs: any[] = await QbRecord.find(
        { table: "tasks", deletedAt: null, $and: words.map((w) => ({ search: { $regex: escapeRx(w) } })) },
        { rid: 1, task: 1, dateCreated: 1, dateModified: 1 }
    )
        .sort({ dateModified: -1 })
        .limit(200)
        .lean();
    const closed = new Set(TASK_CLOSED_STATUSES.map(norm));
    docs.sort((a, b) => Number(closed.has(norm(a.task?.status))) - Number(closed.has(norm(b.task?.status))));
    const top = docs.slice(0, Math.min(50, limit));
    const lastComments: any[] = await QbComment.aggregate([
        { $match: { table: "tasks", rid: { $in: top.map((d) => d.rid) }, deletedAt: null } },
        { $sort: { at: -1 } },
        { $group: { _id: "$rid", at: { $first: "$at" }, author: { $first: "$author" }, text: { $first: "$text" }, count: { $sum: 1 } } },
    ]);
    const byRid = new Map(lastComments.map((c) => [c._id, c]));
    const matches = await matchProsync(top);
    return top.map((d) => {
        const c = byRid.get(d.rid);
        return {
            rid: d.rid,
            ...d.task,
            dateCreated: d.dateCreated,
            dateModified: d.dateModified,
            commentCount: c?.count || 0,
            lastComment: c ? { at: c.at, author: c.author, text: String(c.text || "").slice(0, 400) } : null,
            prosyncMatches: matches.get(d.rid) || [],
        };
    });
}

/** Everything known about one Quickbase task: all fields by label, comments, and linked records from every child table. */
export async function getTaskDetail(rid: number) {
    const doc: any = await QbRecord.findOne({ table: "tasks", rid }).lean();
    if (!doc) return null;

    const fieldDefs: any[] = await QbField.find({ stored: true }, { table: 1, fid: 1, label: 1, appendOnly: 1, _id: 0 }).lean();
    const labels = new Map<string, Map<string, any>>();
    for (const f of fieldDefs) {
        if (!labels.has(f.table)) labels.set(f.table, new Map());
        labels.get(f.table)!.set(String(f.fid), f);
    }
    /** Field id → label. Comment logs are left out here; they're returned split into entries under `comments`. */
    const named = (table: string, f: Record<string, any>) => {
        const defs = labels.get(table) || new Map();
        const out: Record<string, any> = {};
        for (const [fid, v] of Object.entries(f || {})) {
            const def = defs.get(fid);
            if (def?.appendOnly && table === "tasks") continue;
            out[def?.label || `Field ${fid}`] = v;
        }
        return out;
    };

    // Direct children (Related Task) and documents' children (Related Task Document).
    const children: any[] = await QbRecord.find({ "parents.tasks": rid, deletedAt: null }, { table: 1, rid: 1, f: 1, dateModified: 1, _id: 0 }).lean();
    const docRids = children.filter((c) => c.table === "task_documents").map((c) => c.rid);
    const grandChildren: any[] = docRids.length
        ? await QbRecord.find({ "parents.task_documents": { $in: docRids }, "parents.tasks": { $ne: rid }, deletedAt: null }, { table: 1, rid: 1, f: 1, dateModified: 1, _id: 0 }).lean()
        : [];

    const related: Record<string, any[]> = {};
    for (const c of [...children, ...grandChildren]) {
        (related[c.table] ||= []).push({ rid: c.rid, dateModified: c.dateModified, fields: named(c.table, c.f) });
    }

    const comments = await QbComment.find({ table: "tasks", rid, deletedAt: null }, { _id: 0, hash: 0, table: 0, rid: 0 }).sort({ at: -1 }).lean();
    const changes = await QbChange.find({ table: "tasks", rid }, { _id: 0 }).sort({ detectedAt: -1 }).limit(50).lean();
    const match = (await matchProsync([doc])).get(rid) || [];

    return {
        rid,
        quickbaseUrl: `https://${process.env.QB_REALM || "smarthub.quickbase.com"}/nav/app/${process.env.QB_APP_ID || "bhu4x55f5"}/table/${await tasksDbid()}/action/dr?rid=${rid}`,
        task: doc.task,
        fields: named("tasks", doc.f),
        comments,
        changes,
        related: Object.fromEntries(Object.entries(related).map(([k, v]) => [k, { count: v.length, records: v.slice(0, 200) }])),
        prosyncMatches: match,
        dateCreated: doc.dateCreated,
        dateModified: doc.dateModified,
        syncedAt: doc.syncedAt,
        deletedAt: doc.deletedAt,
    };
}

export async function tasksDbid(): Promise<string> {
    const s: any = await QbSyncState.findOne({ key: "tasks" }, { dbid: 1 }).lean();
    return s?.dbid || "bhu4x55h6";
}
