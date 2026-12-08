/**
 * QuickBase reports — database side (read-only). Calculations: ./qbReportsCore.ts.
 *   GET /report/qb/estimate-vs-actual?from=YYYY-MM-DD&to=YYYY-MM-DD[&scope=all]
 *   GET /report/qb/sla?from=YYYY-MM-DD&to=YYYY-MM-DD
 */
import Task from "../../models/taskModel/task.model";
import { QbRecord } from "../../models/quickbaseModel/quickbase.model";
import {
    estimateRow, groupVariance, groupByEmployee, estimateSummary,
    slaRow, slaSummary, slaGroups, slaWeekly, worstLate,
} from "./qbReportsCore";

const DONE = ["Completed", "Delivered"];
const FIELDS =
    "_id qb project.projectNumber project.projectName orderType draftingStatus completedAt assignedDate createdAt " +
    "dueDateByClient revisedDueDate taskType draftingHours qcHours employee._id employee.name employee.firstName " +
    "employee.lastName employee.workLogs.hours employee.workLogs.qcHours";

/** Range in IST calendar days; default: the last 90 days. */
export function parseRange(from?: unknown, to?: unknown) {
    const ok = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
    const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const t = ok(to) ? String(to) : today;
    const f = ok(from) ? String(from) : new Date(new Date(`${t}T00:00:00Z`).getTime() - 89 * 86_400_000).toISOString().slice(0, 10);
    const start = new Date(`${f}T00:00:00+05:30`);
    const end = new Date(`${t}T23:59:59.999+05:30`);
    if (start > end) return { from: t, to: f, start: new Date(`${t}T00:00:00+05:30`), end: new Date(`${f}T23:59:59.999+05:30`) };
    return { from: f, to: t, start, end };
}

async function linkedTotals() {
    const [linked, auto] = await Promise.all([
        Task.countDocuments({ "qb.rid": { $exists: true } }),
        Task.countDocuments({ "qb.source": "auto" }),
    ]);
    return { linkedTasks: linked, autoAdded: auto };
}

export async function estimateVsActualReport(q: { from?: unknown; to?: unknown; scope?: unknown }) {
    const r = parseRange(q.from, q.to);
    const includeOpen = q.scope === "all";
    const filter: any = includeOpen
        ? { "qb.rid": { $exists: true }, $or: [{ completedAt: { $gte: r.start, $lte: r.end } }, { assignedDate: { $gte: r.start, $lte: r.end } }] }
        : { "qb.rid": { $exists: true }, draftingStatus: { $in: DONE }, completedAt: { $gte: r.start, $lte: r.end } };
    const tasks: any[] = await Task.find(filter).select(FIELDS).limit(5000).lean();
    const rows = tasks.map(estimateRow).sort((a, b) => (b.variancePct ?? -1e9) - (a.variancePct ?? -1e9));
    return {
        range: { from: r.from, to: r.to },
        scope: includeOpen ? "all" : "completed",
        ...(await linkedTotals()),
        summary: estimateSummary(rows),
        byTaskType: groupVariance(rows, (x) => x.taskType),
        byScope: groupVariance(rows, (x) => x.scopeKey),
        byOrderType: groupVariance(rows, (x) => x.orderType),
        byCoordinator: groupVariance(rows, (x) => x.coordinator),
        byEmployee: groupByEmployee(rows),
        rows,
    };
}

/** QuickBase "Date Created" per task record (from the sync copy). */
async function qbCreatedDates(rids: number[]) {
    if (!rids.length) return new Map<number, any>();
    const recs: any[] = await (QbRecord as any).find({ table: "tasks", rid: { $in: rids } }).select("rid dateCreated").lean();
    return new Map(recs.map((x) => [x.rid, x?.dateCreated ?? null]));
}

export async function slaReport(q: { from?: unknown; to?: unknown }) {
    const r = parseRange(q.from, q.to);
    const tasks: any[] = await Task.find({ "qb.rid": { $exists: true }, draftingStatus: { $in: DONE }, completedAt: { $gte: r.start, $lte: r.end } })
        .select(FIELDS)
        .limit(5000)
        .lean();
    const rids = [...new Set(tasks.map((t) => Number(t.qb?.rid)).filter((n) => Number.isFinite(n)))];
    const [created, all] = await Promise.all([
        qbCreatedDates(rids),
        rids.length ? Task.find({ "qb.rid": { $in: rids } }).select("qb.rid qb.cycle taskType").lean() : Promise.resolve([] as any[]),
    ]);
    const allLinked = (all as any[]).map((t) => ({ rid: Number(t.qb?.rid), cycle: Number(t.qb?.cycle) || 0, isRevision: Number(t.qb?.cycle) > 0 || t.taskType === "Revision" }));
    const rows = tasks.map((t) => slaRow(t, created.get(Number(t.qb?.rid))));
    return {
        range: { from: r.from, to: r.to },
        ...(await linkedTotals()),
        summary: slaSummary(rows, allLinked),
        byCoordinator: slaGroups(rows, allLinked, (x) => x.coordinator),
        byBranch: slaGroups(rows, allLinked, (x) => x.branch),
        byTaskType: slaGroups(rows, allLinked, (x) => x.taskType),
        weekly: slaWeekly(rows, allLinked),
        worstLate: worstLate(rows, 5),
        rows,
    };
}
