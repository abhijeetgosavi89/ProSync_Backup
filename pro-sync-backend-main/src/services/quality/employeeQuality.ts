import mongoose from "mongoose";
import moment from "moment-timezone";
import Task from "../../models/taskModel/task.model";
import Employee from "../../models/employeeModel/employee.model";
import ErrorType from "../../models/errorModel/errorModel";
import ErrorCategory from "../../models/errorCategoryModel/errorCategory.model";
import { errorInRange, errorPeriodTaskFilter } from "./errorPeriod";

/**
 * Employee quality stats for a date range — the ONE source of truth for the Quality Hub
 * Employees cards, the Excel export and the PDF report.
 *
 * Counting rules (work logged inside the range, India time):
 *   tasks worked     task where the employee logged hours (drafting + QC) > 0 on a day in the range
 *   tasks completed  of those, the task is now Completed / Delivered
 *   hours            drafting / QC hours logged on days in the range
 *   errors           errors against the employee on tasks that ENDED in the range — delivery date,
 *                    else completion date, else the date marked (shared rule: ./errorPeriod.ts)
 *   on time          completed tasks delivered (taskDeliveryDate, else completedAt) on or before
 *                    the client due date (dueDateByClient), compared as IST days
 *   employees are matched by id only (never initials)
 */

const IST = "Asia/Kolkata";
export interface Range { from: Date; to: Date }
export interface ErrorInfo { name: string; category: string }

const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);
const isDone = (t: any) => ["Completed", "Delivered"].includes(t?.draftingStatus) || t?.isTaskDelivered === true;
const inRange = (d: any, r: Range) => { if (!d) return false; const x = new Date(d); return !isNaN(x.getTime()) && x >= r.from && x <= r.to; };
const istDay = (d: any) => moment.tz(d, IST).format("YYYY-MM-DD");

/** Score 0–100 (same idea as the cards; on-time is neutral when there's no delivery data). */
export function scoreOf(s: { completionRate: number | null; errorsPerTask: number; onTimeRate: number | null; totalHours: number }) {
    let score = 70;
    score += ((s.completionRate ?? 50) - 50) * 0.2;
    score -= s.errorsPerTask * 100 * 2;
    score += ((s.onTimeRate ?? 50) - 50) * 0.1;
    if (s.totalHours > 40) score += 5;
    return Math.max(0, Math.min(100, Math.round(score)));
}
export const SCORE_FORMULA = "Score = 70 + (completion% − 50) × 0.2 − (errors per task × 100) × 2 + (on-time% − 50) × 0.1 + 5 if more than 40 hours; limited to 0–100. When there is no delivery data, on-time counts as 50 (neutral).";

/** Monday-start weeks (IST) covering the range. */
export function weeksOf(range: Range) {
    const out: string[] = [];
    let w = moment.tz(range.from, IST).startOf("isoWeek");
    const end = moment.tz(range.to, IST);
    while (w.isSameOrBefore(end)) { out.push(w.format("YYYY-MM-DD")); w = w.clone().add(1, "week"); }
    return out;
}

export interface EmpStats {
    employeeId: string; name: string; initials: string; color: string; designation?: string;
    tasksWorked: number; tasksCompleted: number; completionRate: number | null;
    draftingHours: number; qcHours: number; totalHours: number; avgHoursPerTask: number;
    errors: number; errorsRectified: number; errorsVerified: number; errorsOpen: number;
    errorsPer10Tasks: number; errorsPer100h: number;
    completedWithDue: number; completedOnTime: number; onTimeRate: number | null;
    score: number;
    roles: { role: string; count: number; hours: number }[];
    difficulty: { Easy: number; Moderate: number; Complex: number };
    clients: { name: string; count: number; hours: number }[];
    orderTypes: { name: string; count: number }[];
    errorTypes: { code: string; name: string; category: string; count: number }[];
    weekly: { week: string; hours: number }[];
    tasks: any[]; errorList: any[];
}

/** Pure: per-employee stats from tasks. `onlyIds` limits who is returned (team average still uses everyone). */
export function computeEmployeeQuality(tasks: any[], range: Range, errorInfo: Map<string, ErrorInfo> = new Map()) {
    const weeks = weeksOf(range);
    const acc = new Map<string, any>();
    const get = (e: any) => {
        const id = String(e._id);
        let a = acc.get(id);
        if (!a) {
            a = {
                employeeId: id, name: e.name || `${e.firstName || ""} ${e.lastName || ""}`.trim(), initials: e.initial || "", color: e.color || "",
                taskIds: new Set<string>(), completed: 0, draftingHours: 0, qcHours: 0,
                errors: 0, errorsRectified: 0, errorsVerified: 0, completedWithDue: 0, completedOnTime: 0,
                roles: new Map(), difficulty: { Easy: 0, Moderate: 0, Complex: 0 }, clients: new Map(), orderTypes: new Map(), errorTypes: new Map(),
                weekly: new Map(weeks.map((w) => [w, 0])), tasks: [], errorList: [],
            };
            acc.set(id, a);
        }
        return a;
    };

    for (const t of tasks) {
        // A person may appear twice on a task (re-assignment) — merge by id.
        const byEmp = new Map<string, { e: any; roles: Set<string>; logs: any[]; errors: any[] }>();
        for (const e of t.employee || []) {
            if (!e?._id) continue;
            const id = String(e._id);
            const cur = byEmp.get(id) || { e, roles: new Set<string>(), logs: [], errors: [] };
            if (e.workType) cur.roles.add(String(e.workType));
            cur.logs.push(...(e.workLogs || []));
            cur.errors.push(...(e.employeeErrors || []));
            byEmp.set(id, cur);
        }
        for (const [, m] of byEmp) {
            let dh = 0, qh = 0;
            const a0 = get(m.e);
            for (const l of m.logs) {
                if (!inRange(l?.date, range)) continue;
                const h = Number(l.hours) || 0, q = Number(l.qcHours) || 0;
                dh += h; qh += q;
                const wk = moment.tz(l.date, IST).startOf("isoWeek").format("YYYY-MM-DD");
                if (a0.weekly.has(wk)) a0.weekly.set(wk, a0.weekly.get(wk) + h + q);
            }
            const worked = dh + qh > 0;
            const errs = m.errors.filter((x: any) => errorInRange(t, x, range.from, range.to));
            if (!worked && !errs.length) continue;
            const a = a0;
            const role = [...m.roles].join(" / ") || "—";
            const client = t.project?.clientName || "—";
            if (worked) {
                a.taskIds.add(String(t._id));
                a.draftingHours += dh; a.qcHours += qh;
                const rr = a.roles.get(role) || { count: 0, hours: 0 }; rr.count++; rr.hours += dh + qh; a.roles.set(role, rr);
                const diff = ["Easy", "Moderate", "Complex"].includes(t.difficultyLevel) ? t.difficultyLevel : "Moderate";
                a.difficulty[diff]++;
                const cc = a.clients.get(client) || { count: 0, hours: 0 }; cc.count++; cc.hours += dh + qh; a.clients.set(client, cc);
                for (const ot of (Array.isArray(t.orderType) ? t.orderType : [t.orderType]).filter(Boolean)) a.orderTypes.set(String(ot), (a.orderTypes.get(String(ot)) || 0) + 1);
            }
            let onTime: boolean | null = null;
            if (worked && isDone(t)) {
                a.completed++;
                const delivered = t.taskDeliveryDate || t.completedAt;
                if (delivered && t.dueDateByClient) {
                    a.completedWithDue++;
                    onTime = istDay(delivered) <= istDay(t.dueDateByClient);
                    if (onTime) a.completedOnTime++;
                }
            }
            for (const x of errs) {
                a.errors++;
                if (x.rectified) a.errorsRectified++;
                if (x.verified) a.errorsVerified++;
                const code = String(x.errorTypeId || "—");
                const info = errorInfo.get(code.toUpperCase());
                const et = a.errorTypes.get(code) || { code, name: info?.name || code, category: info?.category || "Uncategorized", count: 0 };
                et.count++; a.errorTypes.set(code, et);
                a.errorList.push({
                    taskId: String(t._id), projectName: t.project?.projectName || "", projectNumber: t.project?.projectNumber || "", clientName: client,
                    code, name: et.name, category: et.category, addedBy: x.addedBy ? String(x.addedBy) : "", addedAt: x.addedAt || null,
                    rectified: !!x.rectified, verified: !!x.verified,
                });
            }
            a.tasks.push({
                taskId: String(t._id), projectName: t.project?.projectName || "", projectNumber: t.project?.projectNumber || "", clientName: client,
                role, difficulty: t.difficultyLevel || "", status: t.draftingStatus || "", draftingHours: r1(dh), qcHours: r1(qh), errors: errs.length,
                due: t.dueDateByClient || null, delivered: t.taskDeliveryDate || t.completedAt || null, onTime,
            });
        }
    }

    const out = new Map<string, EmpStats>();
    for (const a of acc.values()) {
        const tasksWorked = a.taskIds.size;
        const totalHours = a.draftingHours + a.qcHours;
        const completionRate = pct(a.completed, tasksWorked);
        const onTimeRate = pct(a.completedOnTime, a.completedWithDue);
        const errorsPerTask = tasksWorked ? a.errors / tasksWorked : 0;
        out.set(a.employeeId, {
            employeeId: a.employeeId, name: a.name, initials: a.initials, color: a.color,
            tasksWorked, tasksCompleted: a.completed, completionRate,
            draftingHours: r1(a.draftingHours), qcHours: r1(a.qcHours), totalHours: r1(totalHours), avgHoursPerTask: tasksWorked ? r1(totalHours / tasksWorked) : 0,
            errors: a.errors, errorsRectified: a.errorsRectified, errorsVerified: a.errorsVerified, errorsOpen: a.errors - a.errorsRectified,
            errorsPer10Tasks: r1(errorsPerTask * 10), errorsPer100h: totalHours ? r1((a.errors / totalHours) * 100) : 0,
            completedWithDue: a.completedWithDue, completedOnTime: a.completedOnTime, onTimeRate,
            score: scoreOf({ completionRate, errorsPerTask, onTimeRate, totalHours }),
            roles: [...a.roles.entries()].map(([role, v]: any) => ({ role, count: v.count, hours: r1(v.hours) })).sort((x, y) => y.count - x.count),
            difficulty: a.difficulty,
            clients: [...a.clients.entries()].map(([name, v]: any) => ({ name, count: v.count, hours: r1(v.hours) })).sort((x, y) => y.hours - x.hours),
            orderTypes: [...a.orderTypes.entries()].map(([name, count]: any) => ({ name, count })).sort((x, y) => y.count - x.count),
            errorTypes: [...a.errorTypes.values()].sort((x: any, y: any) => y.count - x.count),
            weekly: [...a.weekly.entries()].map(([week, hours]: any) => ({ week, hours: r1(hours) })),
            tasks: a.tasks, errorList: a.errorList,
        });
    }
    return out;
}

/** Metrics compared in reports; `better` says which direction is good. */
export const METRICS: { key: keyof EmpStats; label: string; better: "high" | "low"; unit?: string }[] = [
    { key: "score", label: "Score", better: "high" },
    { key: "tasksWorked", label: "Tasks worked", better: "high" },
    { key: "tasksCompleted", label: "Tasks completed", better: "high" },
    { key: "totalHours", label: "Total hours", better: "high", unit: "h" },
    { key: "qcHours", label: "QC hours", better: "high", unit: "h" },
    { key: "avgHoursPerTask", label: "Avg hours / task", better: "low", unit: "h" },
    { key: "errors", label: "Errors", better: "low" },
    { key: "errorsPer10Tasks", label: "Errors / 10 tasks", better: "low" },
    { key: "errorsPer100h", label: "Errors / 100 h", better: "low" },
    { key: "completionRate", label: "Completion %", better: "high", unit: "%" },
    { key: "onTimeRate", label: "On-time %", better: "high", unit: "%" },
];

/** Team average over everyone with work in the range (nulls ignored per metric). */
export function teamAverage(all: EmpStats[]) {
    const avg: any = { name: "Team average", count: all.length };
    for (const m of METRICS) {
        const vals = all.map((s) => s[m.key] as any).filter((v) => typeof v === "number");
        avg[m.key] = vals.length ? r1(vals.reduce((x, y) => x + y, 0) / vals.length) : null;
    }
    return avg;
}

/** Rank 1 = best among `list` for each metric (ties share a rank). */
export function ranks(list: EmpStats[]) {
    const out = new Map<string, Record<string, number | null>>();
    for (const s of list) out.set(s.employeeId, {});
    for (const m of METRICS) {
        const vals = list.map((s) => ({ id: s.employeeId, v: s[m.key] as any })).filter((x) => typeof x.v === "number");
        vals.sort((a, b) => (m.better === "high" ? b.v - a.v : a.v - b.v));
        let rank = 0, prev: number | null = null;
        vals.forEach((x, i) => { if (x.v !== prev) { rank = i + 1; prev = x.v; } out.get(x.id)![m.key as string] = rank; });
    }
    return out;
}

/** The period immediately before: whole calendar months → the previous whole months (Sep → Aug); otherwise the same number of days. */
export function previousRange(r: Range): Range {
    const f = moment.tz(r.from, IST), t = moment.tz(r.to, IST);
    if (f.date() === 1 && t.isSame(t.clone().endOf("month"), "day")) {
        const months = (t.year() - f.year()) * 12 + (t.month() - f.month()) + 1;
        const pf = f.clone().subtract(months, "months").startOf("month");
        return { from: pf.toDate(), to: f.clone().subtract(1, "day").endOf("day").toDate() };
    }
    const days = moment.tz(r.to, IST).startOf("day").diff(moment.tz(r.from, IST).startOf("day"), "days") + 1;
    const to = moment.tz(r.from, IST).subtract(1, "day").endOf("day");
    return { from: to.clone().subtract(days - 1, "days").startOf("day").toDate(), to: to.toDate() };
}

export function parseRange(from: any, to: any): Range {
    const f = moment.tz(String(from || "").slice(0, 10), "YYYY-MM-DD", true, IST);
    const t = moment.tz(String(to || "").slice(0, 10), "YYYY-MM-DD", true, IST);
    if (!f.isValid() || !t.isValid() || t.isBefore(f)) throw Object.assign(new Error("Choose a valid date range."), { status: 400 });
    if (t.diff(f, "days") > 731) throw Object.assign(new Error("Choose a range of 2 years or less."), { status: 400 });
    return { from: f.startOf("day").toDate(), to: t.endOf("day").toDate() };
}

// ── Database ──────────────────────────────────────────────────────────

const TASK_FIELDS = [
    "project.projectName", "project.projectNumber", "project.clientName", "draftingStatus", "isTaskDelivered", "difficultyLevel", "orderType",
    "dueDateByClient", "taskDeliveryDate", "completedAt", "assignedDate", "scheduleType",
    "employee._id", "employee.name", "employee.initial", "employee.color", "employee.workType",
    "employee.workLogs.date", "employee.workLogs.hours", "employee.workLogs.qcHours",
    "employee.employeeErrors.errorTypeId", "employee.employeeErrors.addedAt", "employee.employeeErrors.addedBy",
    "employee.employeeErrors.rectified", "employee.employeeErrors.verified",
].join(" ");

/** Admins with assigned clients only see those clients (same rule as the task lists). */
function scopeFor(user: any) {
    const role = String(user?.userRole || "").toLowerCase();
    if (role === "admin" && Array.isArray(user?.assignedClients) && user.assignedClients.length) return { "project.clientName": { $in: user.assignedClients } };
    return {};
}

async function loadTasks(range: Range, user: any) {
    return Task.find({
        ...scopeFor(user),
        $and: [
            { $or: [{ scheduleType: "live" }, { scheduleType: { $exists: false } }, { scheduleType: null }] },
            { $or: [
                { "employee.workLogs": { $elemMatch: { date: { $gte: range.from, $lte: range.to } } } },
                errorPeriodTaskFilter(range.from, range.to),
            ] },
        ],
    }).select(TASK_FIELDS).lean();
}

async function errorInfoMap() {
    const [types, cats]: [any[], any[]] = await Promise.all([
        ErrorType.find({}).select("errorTypeId description category").lean(),
        ErrorCategory.find({}).select("name").lean(),
    ]);
    const catName = new Map(cats.map((c) => [String(c._id), c.name]));
    return new Map<string, ErrorInfo>(types.map((t) => [String(t.errorTypeId).toUpperCase(), { name: t.description || t.errorTypeId, category: (t.category && catName.get(String(t.category))) || "Uncategorized" }]));
}

async function withPeople(stats: Map<string, EmpStats>) {
    const ids = [...stats.keys()].filter((x) => mongoose.isValidObjectId(x));
    const emps: any[] = await Employee.find({ _id: { $in: ids } }).select("firstName lastName designation color initials isDeleted").lean();
    const byId = new Map(emps.map((e) => [String(e._id), e]));
    for (const s of stats.values()) {
        const e = byId.get(s.employeeId);
        if (!e) continue;
        s.name = `${e.firstName || ""} ${e.lastName || ""}`.trim() || s.name;
        s.designation = e.designation || "";
        if (e.initials) s.initials = e.initials;
        if (/^#/.test(e.color || "")) s.color = e.color;
    }
    return stats;
}

const light = (s: EmpStats) => { const { tasks, errorList, ...rest } = s; return rest; };

/** Everyone with work in the range — for the cards (no task/error detail). */
export async function employeeStats(range: Range, user: any) {
    const stats = await withPeople(computeEmployeeQuality(await loadTasks(range, user), range, await errorInfoMap()));
    const all = [...stats.values()].sort((a, b) => a.name.localeCompare(b.name));
    return { range, employees: all.map(light), team: teamAverage(all) };
}

/** Full report for selected employees, with team average, ranks and the previous period. */
export async function employeeReport(range: Range, employeeIds: string[], opts: { previous?: boolean; details?: boolean }, user: any) {
    const ids = [...new Set((employeeIds || []).map(String))].filter((x) => mongoose.isValidObjectId(x));
    if (!ids.length) throw Object.assign(new Error("Select at least one employee."), { status: 400 });
    const info = await errorInfoMap();
    const cur = await withPeople(computeEmployeeQuality(await loadTasks(range, user), range, info));
    const all = [...cur.values()];
    const team = teamAverage(all);
    const missing = ids.filter((id) => !cur.has(id));
    const chosen = ids.map((id) => cur.get(id)).filter(Boolean) as EmpStats[];
    // People with no work in the range still appear (all zero) so the report lists everyone selected.
    if (missing.length) {
        const emps: any[] = await Employee.find({ _id: { $in: missing } }).select("firstName lastName designation color initials").lean();
        for (const e of emps) chosen.push(emptyStats(e, range));
    }
    const rk = ranks(chosen);
    let prevRange: Range | null = null, prevTeam: any = null;
    const prevBy = new Map<string, any>();
    if (opts.previous) {
        prevRange = previousRange(range);
        const prev = computeEmployeeQuality(await loadTasks(prevRange, user), prevRange, info);
        prevTeam = teamAverage([...prev.values()]);
        for (const id of ids) { const p = prev.get(id); if (p) prevBy.set(id, light(p)); }
    }
    return {
        range, previousRange: prevRange, team, previousTeam: prevTeam, metrics: METRICS, scoreFormula: SCORE_FORMULA,
        employees: chosen.map((s) => ({ ...(opts.details === false ? light(s) : s), ranks: rk.get(s.employeeId) || {}, previous: prevBy.get(s.employeeId) || null })),
    };
}

/** A selected person with no work in the range: zeros, so they still appear in the report. */
function emptyStats(e: any, range: Range): EmpStats {
    return {
        employeeId: String(e._id), name: `${e.firstName || ""} ${e.lastName || ""}`.trim(), initials: e.initials || "", color: /^#/.test(e.color || "") ? e.color : "", designation: e.designation || "",
        tasksWorked: 0, tasksCompleted: 0, completionRate: null, draftingHours: 0, qcHours: 0, totalHours: 0, avgHoursPerTask: 0,
        errors: 0, errorsRectified: 0, errorsVerified: 0, errorsOpen: 0, errorsPer10Tasks: 0, errorsPer100h: 0,
        completedWithDue: 0, completedOnTime: 0, onTimeRate: null, score: 0,
        roles: [], difficulty: { Easy: 0, Moderate: 0, Complex: 0 }, clients: [], orderTypes: [], errorTypes: [], weekly: weeksOf(range).map((week) => ({ week, hours: 0 })), tasks: [], errorList: [],
    };
}
