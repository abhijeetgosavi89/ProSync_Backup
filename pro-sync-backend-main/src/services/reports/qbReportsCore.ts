import { coordinatorDisplayName } from "../quickbase/plan";

/**
 * QuickBase reports — pure calculations (unit tested in scripts/tests/qbReports.test.ts).
 *
 *  Estimate vs Actual: QuickBase "New Total Estimated Time" vs hours booked in ProSync, per linked task.
 *  Client SLA (Thermal): on-time %, turnaround, corrections rate, first-time-right — per coordinator / branch / week.
 *
 * Works on tasks that carry a QuickBase link (task.qb), i.e. auto-added tasks and tasks linked by the backfill.
 */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY = 86_400_000;

/** Calendar day in IST as YYYY-MM-DD (how ProSync compares deadlines). */
export const istDay = (d: any): string | null => {
    if (!d) return null;
    const x = new Date(d);
    if (Number.isNaN(x.getTime())) return null;
    return new Date(x.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
};

/** Monday of the IST week, YYYY-MM-DD. */
export const istWeek = (d: any): string | null => {
    const day = istDay(d);
    if (!day) return null;
    const x = new Date(`${day}T00:00:00Z`);
    const dow = (x.getUTCDay() + 6) % 7; // Mon = 0
    return new Date(x.getTime() - dow * DAY).toISOString().slice(0, 10);
};

const num = (v: any) => {
    const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
    return Number.isFinite(n) ? n : 0;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Hours booked on a task: work logs (drafting + QC); falls back to the task totals when there are no logs. */
export function taskActualHours(t: any): number {
    let logged = 0;
    for (const e of t?.employee || []) for (const l of e?.workLogs || []) logged += num(l?.hours) + num(l?.qcHours);
    if (logged > 0) return round1(logged);
    return round1(num(t?.draftingHours) + num(t?.qcHours));
}

/** Hours per person on a task. */
export function hoursByEmployee(t: any): { id: string; name: string; hours: number }[] {
    const out: { id: string; name: string; hours: number }[] = [];
    for (const e of t?.employee || []) {
        let h = 0;
        for (const l of e?.workLogs || []) h += num(l?.hours) + num(l?.qcHours);
        if (h > 0) out.push({ id: String(e._id), name: e.name || `${e.firstName || ""} ${e.lastName || ""}`.trim() || "Employee", hours: round1(h) });
    }
    return out;
}

const SCOPE_KEYS: [RegExp, string][] = [
    [/drywall|gwb|gypsum/i, "Drywall"],
    [/roof/i, "Roofing"],
    [/panel\s*count/i, "Panel count"],
    [/module/i, "Module"],
    [/component/i, "Component"],
    [/shop/i, "Shop drawings"],
    [/\b3d\b/i, "3D layout"],
    [/card/i, "Cards"],
    [/layout/i, "Layout"],
    [/take\s*-?off/i, "Takeoff"],
];
/** A short keyword for a QuickBase scope text. */
export function scopeKeyword(scope: unknown): string {
    const s = String(scope ?? "");
    for (const [rx, k] of SCOPE_KEYS) if (rx.test(s)) return k;
    return s.trim() ? "Other" : "Not set";
}

export interface EstimateRow {
    taskId: string;
    rid: number;
    cycle: number;
    projectNumber: string;
    projectName: string;
    taskType: string;
    scope: string;
    scopeKey: string;
    orderType: string;
    coordinator: string;
    branch: string;
    status: string;
    completedAt: any;
    est: number;
    actual: number;
    varianceH: number | null;
    variancePct: number | null;
    over25: boolean;
    people: { id: string; name: string; hours: number }[];
}

/** One row per linked task. Variance is only computed when QuickBase has an estimate. */
export function estimateRow(t: any): EstimateRow {
    const est = num(t?.qb?.estHours);
    const actual = taskActualHours(t);
    const has = est > 0;
    const varianceH = has ? round1(actual - est) : null;
    const variancePct = has ? Math.round(((actual - est) / est) * 1000) / 10 : null;
    return {
        taskId: String(t._id),
        rid: num(t?.qb?.rid),
        cycle: num(t?.qb?.cycle),
        projectNumber: String(t?.project?.projectNumber || ""),
        projectName: String(t?.project?.projectName || ""),
        taskType: String(t?.qb?.taskType || "Not set"),
        scope: String(t?.qb?.scope || ""),
        scopeKey: scopeKeyword(t?.qb?.scope),
        orderType: String((t?.orderType || [])[0] || "Not set"),
        coordinator: coordinatorDisplayName(t?.qb?.coordinator) || "Not set",
        branch: String(t?.qb?.branch || "Not set"),
        status: String(t?.draftingStatus || ""),
        completedAt: t?.completedAt || null,
        est,
        actual,
        varianceH,
        variancePct,
        over25: has && variancePct !== null && variancePct > 25,
        people: hoursByEmployee(t),
    };
}

export interface VarianceGroup {
    key: string;
    tasks: number;
    withEstimate: number;
    est: number;
    actual: number;
    varianceH: number;
    variancePct: number | null;
    over25: number;
}

/** Totals per group; estimate totals only count tasks that have an estimate (so they compare like with like). */
export function groupVariance(rows: EstimateRow[], keyOf: (r: EstimateRow) => string): VarianceGroup[] {
    const m = new Map<string, VarianceGroup>();
    for (const r of rows) {
        const k = keyOf(r) || "Not set";
        const g = m.get(k) || { key: k, tasks: 0, withEstimate: 0, est: 0, actual: 0, varianceH: 0, variancePct: null, over25: 0 };
        g.tasks++;
        if (r.est > 0) {
            g.withEstimate++;
            g.est += r.est;
            g.actual += r.actual;
        }
        if (r.over25) g.over25++;
        m.set(k, g);
    }
    return [...m.values()]
        .map((g) => ({
            ...g,
            est: round1(g.est),
            actual: round1(g.actual),
            varianceH: round1(g.actual - g.est),
            variancePct: g.est > 0 ? Math.round(((g.actual - g.est) / g.est) * 1000) / 10 : null,
        }))
        .sort((a, b) => b.tasks - a.tasks);
}

/** Per employee: their share of each task's estimate (by their share of the booked hours) vs their hours. */
export function groupByEmployee(rows: EstimateRow[]): VarianceGroup[] {
    const m = new Map<string, VarianceGroup>();
    for (const r of rows) {
        if (!(r.est > 0) || !(r.actual > 0)) continue;
        for (const p of r.people) {
            const g = m.get(p.name) || { key: p.name, tasks: 0, withEstimate: 0, est: 0, actual: 0, varianceH: 0, variancePct: null, over25: 0 };
            g.tasks++;
            g.withEstimate++;
            g.est += r.est * (p.hours / r.actual);
            g.actual += p.hours;
            if (r.over25) g.over25++;
            m.set(p.name, g);
        }
    }
    return [...m.values()]
        .map((g) => ({ ...g, est: round1(g.est), actual: round1(g.actual), varianceH: round1(g.actual - g.est), variancePct: g.est > 0 ? Math.round(((g.actual - g.est) / g.est) * 1000) / 10 : null }))
        .sort((a, b) => b.actual - a.actual);
}

export function estimateSummary(rows: EstimateRow[]) {
    const withEst = rows.filter((r) => r.est > 0);
    const est = withEst.reduce((s, r) => s + r.est, 0);
    const actual = withEst.reduce((s, r) => s + r.actual, 0);
    return {
        tasks: rows.length,
        withEstimate: withEst.length,
        est: round1(est),
        actual: round1(actual),
        varianceH: round1(actual - est),
        variancePct: est > 0 ? Math.round(((actual - est) / est) * 1000) / 10 : null,
        over25: rows.filter((r) => r.over25).length,
    };
}

// ─── SLA ───────────────────────────────────────────────────────────────────────

export interface SlaRow {
    taskId: string;
    rid: number;
    cycle: number;
    isRevision: boolean;
    projectNumber: string;
    projectName: string;
    taskType: string;
    coordinator: string;
    branch: string;
    qbCreated: any;
    assignedDate: any;
    completedAt: any;
    originalDue: any;
    effectiveDue: any;
    onTimeOriginal: boolean | null;
    onTimeRevised: boolean | null;
    lateDays: number | null;
    turnaroundDays: number | null;
}

const dayDiff = (a: string, b: string) => Math.round((new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime()) / DAY);

/** One row per completed linked task. Days are calendar days in IST; "on time" = completed on or before the due day. */
export function slaRow(t: any, qbCreated?: any): SlaRow {
    const originalDue = t?.dueDateByClient || t?.qb?.due || null;
    const effectiveDue = t?.revisedDueDate || originalDue;
    const done = istDay(t?.completedAt);
    const od = istDay(originalDue);
    const ed = istDay(effectiveDue);
    const start = istDay(qbCreated) || istDay(t?.assignedDate) || istDay(t?.createdAt);
    return {
        taskId: String(t._id),
        rid: num(t?.qb?.rid),
        cycle: num(t?.qb?.cycle),
        isRevision: num(t?.qb?.cycle) > 0 || t?.taskType === "Revision",
        projectNumber: String(t?.project?.projectNumber || ""),
        projectName: String(t?.project?.projectName || ""),
        taskType: String(t?.qb?.taskType || "Not set"),
        coordinator: coordinatorDisplayName(t?.qb?.coordinator) || "Not set",
        branch: String(t?.qb?.branch || "Not set"),
        qbCreated: qbCreated || null,
        assignedDate: t?.assignedDate || null,
        completedAt: t?.completedAt || null,
        originalDue,
        effectiveDue,
        onTimeOriginal: done && od ? done <= od : null,
        onTimeRevised: done && ed ? done <= ed : null,
        lateDays: done && ed ? Math.max(0, dayDiff(done, ed)) : null,
        turnaroundDays: done && start ? Math.max(0, dayDiff(done, start)) : null,
    };
}

/** Percentile (nearest-rank) of a list of numbers. */
export function percentile(values: number[], p: number): number | null {
    const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    if (!v.length) return null;
    const rank = Math.max(1, Math.ceil((p / 100) * v.length));
    return v[Math.min(rank, v.length) - 1];
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);

/**
 * Summary for a set of completed rows. `allLinked` = every linked task (any status) of the same QuickBase
 * tasks, used for the corrections rate and first-time-right (an original is "right first time" when no
 * corrections round exists for its QuickBase task).
 */
export function slaSummary(rows: SlaRow[], allLinked: { rid: number; cycle: number; isRevision: boolean }[]) {
    const dueKnown = rows.filter((r) => r.onTimeOriginal !== null);
    const revKnown = rows.filter((r) => r.onTimeRevised !== null);
    const turn = rows.map((r) => r.turnaroundDays).filter((x): x is number => x !== null);
    const originals = rows.filter((r) => !r.isRevision);
    const corrected = new Set(allLinked.filter((x) => x.cycle > 0 || x.isRevision).map((x) => x.rid));
    const revisions = rows.filter((r) => r.isRevision).length;
    return {
        completed: rows.length,
        originals: originals.length,
        revisions,
        onTimePct: pct(dueKnown.filter((r) => r.onTimeOriginal).length, dueKnown.length),
        onTimeRevisedPct: pct(revKnown.filter((r) => r.onTimeRevised).length, revKnown.length),
        withDue: dueKnown.length,
        medianTurnaround: percentile(turn, 50),
        p90Turnaround: percentile(turn, 90),
        correctionsRate: originals.length ? Math.round((revisions / originals.length) * 100) / 100 : null,
        firstTimeRightPct: pct(originals.filter((r) => !corrected.has(r.rid)).length, originals.length),
    };
}

/** Summary per group (coordinator, branch, task type…). */
export function slaGroups(rows: SlaRow[], allLinked: { rid: number; cycle: number; isRevision: boolean }[], keyOf: (r: SlaRow) => string) {
    const m = new Map<string, SlaRow[]>();
    for (const r of rows) {
        const k = keyOf(r) || "Not set";
        if (!m.has(k)) m.set(k, []);
        m.get(k)!.push(r);
    }
    return [...m.entries()]
        .map(([key, list]) => {
            const rids = new Set(list.map((r) => r.rid));
            return { key, ...slaSummary(list, allLinked.filter((x) => rids.has(x.rid))) };
        })
        .sort((a, b) => b.completed - a.completed);
}

/** Weekly trend (IST weeks, Monday first). */
export function slaWeekly(rows: SlaRow[], allLinked: { rid: number; cycle: number; isRevision: boolean }[]) {
    return slaGroups(rows, allLinked, (r) => istWeek(r.completedAt) || "").sort((a, b) => a.key.localeCompare(b.key));
}

/** The latest deliveries (most days past the current due date). */
export function worstLate(rows: SlaRow[], n = 5) {
    return rows
        .filter((r) => (r.lateDays || 0) > 0)
        .sort((a, b) => (b.lateDays || 0) - (a.lateDays || 0))
        .slice(0, n);
}
