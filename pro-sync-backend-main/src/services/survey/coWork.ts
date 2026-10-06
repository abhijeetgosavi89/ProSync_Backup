import mongoose from "mongoose";
import moment from "moment-timezone";
import Task from "../../models/taskModel/task.model";

/**
 * "Worked together" for 360° surveys.
 *
 * A SHARED TASK for (A, B) in a rating period [from, to] (IST days, inclusive) is a
 * LIVE task where both A and B are on the team AND at least one of them logged
 * hours (drafting or QC) on a day inside the period. Every such task is counted —
 * there is no cap.
 *
 * Hours are each person's own logged hours on shared tasks inside the period.
 * Roles are each person's role on the task (employee.workType).
 */

const IST = "Asia/Kolkata";
const MAX_PERIOD_DAYS = 366;

export class CoWorkError extends Error {
    constructor(message: string, public status = 400) { super(message); }
}

export interface Period { from: Date; to: Date }

/** "YYYY-MM-DD" pair → IST start of `from` … IST end of `to`; validated. */
export function parsePeriod(fromIn: any, toIn: any, opts: { allowFuture?: boolean } = {}): Period {
    const f = moment.tz(String(fromIn || "").slice(0, 10), "YYYY-MM-DD", true, IST);
    const t = moment.tz(String(toIn || "").slice(0, 10), "YYYY-MM-DD", true, IST);
    if (!f.isValid() || !t.isValid()) throw new CoWorkError("Choose a valid rating period.");
    if (t.isBefore(f)) throw new CoWorkError("The rating period ends before it starts.");
    if (t.diff(f, "days") + 1 > MAX_PERIOD_DAYS) throw new CoWorkError("The rating period can be at most 12 months.");
    if (!opts.allowFuture && f.isAfter(moment.tz(IST).endOf("day"))) throw new CoWorkError("The rating period can't start in the future.");
    return { from: f.startOf("day").toDate(), to: t.endOf("day").toDate() };
}

/** Compact per-task line kept on the assignment and shown to the rater. */
export interface SharedTask {
    taskId: string;
    projectName: string;
    projectNumber: string;
    clientName: string;
    revision: string;
    status: string;
    raterRole: string;
    subjectRole: string;
    raterHours: number;
    subjectHours: number;
    firstDate: Date | null;
    lastDate: Date | null;
}

export interface PairSummary {
    sharedTasks: number;
    raterHours: number;
    subjectHours: number;
    hours: number;
    raterRoles: string[];
    subjectRoles: string[];
    firstWorked: Date | null;
    lastWorked: Date | null;
    tasks: SharedTask[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Hours and first/last day of one person's logs inside the period. */
function logsIn(emp: any, from: Date, to: Date) {
    let hours = 0, first: Date | null = null, last: Date | null = null;
    for (const log of emp?.workLogs || []) {
        const d = log?.date ? new Date(log.date) : null;
        if (!d || isNaN(d.getTime()) || d < from || d > to) continue;
        const h = (Number(log.hours) || 0) + (Number(log.qcHours) || 0);
        if (h <= 0) continue;
        hours += h;
        if (!first || d < first) first = d;
        if (!last || d > last) last = d;
    }
    return { hours, first, last };
}

/** A task can list the same person twice (re-assignments) — merge their logs and roles. */
function teamOf(task: any) {
    const team = new Map<string, { id: string; roles: Set<string>; workLogs: any[] }>();
    for (const e of task?.employee || []) {
        const id = e?._id ? String(e._id) : "";
        if (!id) continue;
        const cur = team.get(id) || { id, roles: new Set<string>(), workLogs: [] };
        if (e.workType) cur.roles.add(String(e.workType));
        cur.workLogs.push(...(e.workLogs || []));
        team.set(id, cur);
    }
    return team;
}

const revisionOf = (t: any) => (t?.revisionNumber ? `Rev${t.revisionNumber}` : String(t?.taskType || "").trim() || "New");

/**
 * Pure core: every (rater → subject) pair in `tasks` with its shared-task summary.
 * `onlyRater` limits the output to one rater. Exported for tests.
 */
export function buildPairs(tasks: any[], from: Date, to: Date, onlyRater?: string): Map<string, Map<string, PairSummary>> {
    const out = new Map<string, Map<string, PairSummary>>();
    for (const task of tasks) {
        const team = teamOf(task);
        if (team.size < 2) continue;
        const inWindow = new Map<string, ReturnType<typeof logsIn>>();
        for (const m of team.values()) inWindow.set(m.id, logsIn(m, from, to));
        const raters = onlyRater ? (team.has(onlyRater) ? [team.get(onlyRater)!] : []) : [...team.values()];
        for (const r of raters) {
            const rl = inWindow.get(r.id)!;
            for (const s of team.values()) {
                if (s.id === r.id) continue;
                const sl = inWindow.get(s.id)!;
                if (rl.hours <= 0 && sl.hours <= 0) continue; // neither worked on it in the period
                let byRater = out.get(r.id);
                if (!byRater) out.set(r.id, (byRater = new Map()));
                let p = byRater.get(s.id);
                if (!p) byRater.set(s.id, (p = { sharedTasks: 0, raterHours: 0, subjectHours: 0, hours: 0, raterRoles: [], subjectRoles: [], firstWorked: null, lastWorked: null, tasks: [] }));
                const first = [rl.first, sl.first].filter(Boolean).sort((a: any, b: any) => a - b)[0] || null;
                const last = [rl.last, sl.last].filter(Boolean).sort((a: any, b: any) => b - a)[0] || null;
                p.sharedTasks += 1;
                p.raterHours += rl.hours;
                p.subjectHours += sl.hours;
                for (const x of r.roles) if (!p.raterRoles.includes(x)) p.raterRoles.push(x);
                for (const x of s.roles) if (!p.subjectRoles.includes(x)) p.subjectRoles.push(x);
                if (first && (!p.firstWorked || first < p.firstWorked)) p.firstWorked = first;
                if (last && (!p.lastWorked || last > p.lastWorked)) p.lastWorked = last;
                p.tasks.push({
                    taskId: String(task._id),
                    projectName: task.project?.projectName || "",
                    projectNumber: task.project?.projectNumber || "",
                    clientName: task.project?.clientName || "",
                    revision: revisionOf(task),
                    status: task.draftingStatus || "",
                    raterRole: [...r.roles].join(" / "),
                    subjectRole: [...s.roles].join(" / "),
                    raterHours: round1(rl.hours),
                    subjectHours: round1(sl.hours),
                    firstDate: first,
                    lastDate: last,
                });
            }
        }
    }
    for (const byRater of out.values()) {
        for (const p of byRater.values()) {
            p.raterHours = round1(p.raterHours);
            p.subjectHours = round1(p.subjectHours);
            p.hours = round1(p.raterHours + p.subjectHours);
            p.tasks.sort((a, b) => (b.lastDate?.getTime() || 0) - (a.lastDate?.getTime() || 0));
        }
    }
    return out;
}

const TASK_FIELDS = [
    "project.projectName", "project.projectNumber", "project.clientName",
    "taskType", "revisionNumber", "draftingStatus", "scheduleType",
    "employee._id", "employee.workType", "employee.workLogs.date", "employee.workLogs.hours", "employee.workLogs.qcHours",
].join(" ");

/** Live tasks with any work logged inside the period (optionally only ones a person is on). */
async function loadTasks(period: Period, personIds?: string[]) {
    const q: any = {
        "employee.workLogs": { $elemMatch: { date: { $gte: period.from, $lte: period.to } } },
        $or: [{ scheduleType: "live" }, { scheduleType: { $exists: false } }, { scheduleType: null }],
    };
    if (personIds?.length) q["employee._id"] = { $in: personIds.filter((x) => mongoose.isValidObjectId(x)).map((x) => new mongoose.Types.ObjectId(x)) };
    return Task.find(q).select(TASK_FIELDS).lean();
}

// Short cache — the wizard asks for the same period repeatedly while you click around.
const cache = new Map<string, { at: number; value: Map<string, Map<string, PairSummary>> }>();
const CACHE_MS = 60_000;

/** Every pair for a period (used by the pair picker and auto-suggest). */
export async function pairsForPeriod(period: Period) {
    const key = `${period.from.toISOString()}|${period.to.toISOString()}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
    const value = buildPairs(await loadTasks(period), period.from, period.to);
    cache.set(key, { at: Date.now(), value });
    if (cache.size > 20) cache.delete(cache.keys().next().value as string);
    return value;
}

/** Fresh (uncached) summaries for specific pairs — used when freezing them at launch. */
export async function summariesFor(period: Period, pairs: { raterId: string; subjectId: string }[]) {
    const raterIds = [...new Set(pairs.map((p) => String(p.raterId)))];
    const all = buildPairs(await loadTasks(period, raterIds), period.from, period.to);
    const out = new Map<string, PairSummary | null>();
    for (const p of pairs) out.set(`${p.raterId}|${p.subjectId}`, all.get(String(p.raterId))?.get(String(p.subjectId)) || null);
    return out;
}

/** Compact matrix for the wizard: rater → subject → numbers (no task lines). */
export async function matrix(period: Period) {
    const all = await pairsForPeriod(period);
    const out: Record<string, Record<string, any>> = {};
    for (const [r, byRater] of all) {
        out[r] = {};
        for (const [s, p] of byRater) {
            out[r][s] = { t: p.sharedTasks, h: p.hours, rh: p.raterHours, sh: p.subjectHours, rr: p.raterRoles, sr: p.subjectRoles, lw: p.lastWorked };
        }
    }
    return out;
}

/** Task list for one pair (manager drawer). */
export async function pairTasks(period: Period, raterId: string, subjectId: string) {
    const all = await pairsForPeriod(period);
    return all.get(String(raterId))?.get(String(subjectId)) || null;
}

/** What we freeze on an assignment. */
export function toContext(period: Period, p: PairSummary | null) {
    return {
        from: period.from,
        to: period.to,
        sharedTasks: p?.sharedTasks || 0,
        hours: p?.hours || 0,
        raterHours: p?.raterHours || 0,
        subjectHours: p?.subjectHours || 0,
        raterRoles: p?.raterRoles || [],
        subjectRoles: p?.subjectRoles || [],
        firstWorked: p?.firstWorked || null,
        lastWorked: p?.lastWorked || null,
        tasks: p?.tasks || [],
        computedAt: new Date(),
    };
}

/** Human label for a period, e.g. "September 2026" or "1 Sep – 15 Oct 2026". */
export function periodLabel(from: Date, to: Date) {
    const f = moment.tz(from, IST), t = moment.tz(to, IST);
    if (f.date() === 1 && t.isSame(t.clone().endOf("month"), "day")) {
        if (f.isSame(t, "month")) return f.format("MMMM YYYY");
        return f.isSame(t, "year") ? `${f.format("MMM")} – ${t.format("MMM YYYY")}` : `${f.format("MMM YYYY")} – ${t.format("MMM YYYY")}`;
    }
    return f.isSame(t, "year") ? `${f.format("D MMM")} – ${t.format("D MMM YYYY")}` : `${f.format("D MMM YYYY")} – ${t.format("D MMM YYYY")}`;
}
