/**
 * Hours ledger — the single source of truth for an employee's "hours left" counter
 * (employees.workLog[].totalHours, 9 = free day).
 *
 * The counter used to be kept by adding / subtracting deltas on a copy of the whole workLog array, which drifted:
 *   - two saves at the same time overwrote each other (whole-array $set from a stale read);
 *   - values were clamped to 0..9, so over-bookings were lost and later added back;
 *   - deleting a task gave every hour back to *today* (in UTC) instead of the days it was booked on;
 *   - people removed from a task never got their hours back.
 *
 * Now the counter is always RECALCULATED from what is really booked on tasks (live, IT, training, development):
 *   left = clamp(9 − booked, 0, 9), with the real booked total stored next to it (bookedHours).
 * Each day is written with its own atomic update, so concurrent saves can't wipe each other out, and a short
 * follow-up recount after every save heals anything a parallel save changed in between.
 */
import mongoose from "mongoose";
import moment from "moment-timezone";
import Employee from "../../models/employeeModel/employee.model";

export const DAY_CAPACITY = 9;
const TZ = "Asia/Kolkata";

export const istDay = (d: any): string => moment(d).tz(TZ).format("YYYY-MM-DD");
const dayStart = (day: string) => moment.tz(day, TZ).startOf("day").toDate();
const dayEnd = (day: string) => moment.tz(day, TZ).add(1, "day").startOf("day").toDate();
/** Counters are stored at UTC midnight of the IST day (as the daily reset creates them). */
const counterDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
export const pairKey = (empId: any, day: string) => `${String(empId)}_${day}`;

/** Hours left for a day given what is booked (pure). */
export const hoursLeft = (booked: number) =>
    Math.max(0, Math.min(DAY_CAPACITY, Math.round((DAY_CAPACITY - (Number(booked) || 0)) * 100) / 100));

const logHours = (l: any) => (parseFloat(String(l?.hours ?? 0)) || 0) + (parseFloat(String(l?.qcHours ?? 0)) || 0);

/** Booked hours of one task payload per `${empId}_${day}` (pure). */
export function taskBookings(employees: any[] | undefined | null): Map<string, number> {
    const out = new Map<string, number>();
    for (const e of employees || []) {
        if (!e?._id) continue;
        for (const l of e.workLogs || []) {
            if (!l?.date) continue;
            const k = pairKey(e._id, istDay(l.date));
            out.set(k, (out.get(k) || 0) + logHours(l));
        }
    }
    return out;
}

/**
 * First "not enough free hours" message for a save, or null (pure).
 * Only increases need free time; free = 9 − hours booked on OTHER tasks that day.
 */
export function availabilityError(
    mode: string,
    newHours: Map<string, number>,
    prevHours: Map<string, number>,
    elsewhere: Map<string, number>,
    names: Map<string, string>
): string | null {
    for (const [k, hours] of newHours) {
        const prev = prevHours.get(k) || 0;
        if (hours <= prev) continue;
        const i = k.lastIndexOf("_");
        const empId = k.slice(0, i), day = k.slice(i + 1);
        const free = Math.max(0, Math.round((DAY_CAPACITY - (elsewhere.get(k) || 0)) * 100) / 100);
        if (hours > free + 1e-9) {
            const name = names.get(empId) || "Employee";
            return mode === "update"
                ? `Employee ${name} only has ${Math.max(0, free - prev).toFixed(2)} hours available on ${day} but needs ${(hours - prev).toFixed(2)} more hours`
                : `Employee ${name} only has ${free.toFixed(2)} hours available on ${day} but needs ${hours.toFixed(2)} hours`;
        }
    }
    return null;
}

/** Every (employee, day) a task touches. */
export const taskPairs = (employees: any[] | undefined | null) =>
    [...taskBookings(employees).keys()].map((k) => {
        const i = k.lastIndexOf("_");
        return { empId: k.slice(0, i), day: k.slice(i + 1) };
    });

async function taskModels(): Promise<mongoose.Model<any>[]> {
    const [Task, ITTask, TrainingTask, DevTask] = await Promise.all([
        import("../../models/taskModel/task.model"),
        import("../../models/taskModel/it.task.model"),
        import("../../models/taskModel/training.task.model"),
        import("../../models/taskModel/developement.task.model"),
    ]);
    return [Task.default, ITTask.default, TrainingTask.default, DevTask.default] as any;
}

/** Finds a task by id in any of the task collections. */
export async function findAnyTask(taskId: any): Promise<any | null> {
    if (!taskId || !mongoose.isValidObjectId(String(taskId))) return null;
    for (const M of await taskModels()) {
        const t = await M.findById(taskId).select("employee").lean();
        if (t) return t;
    }
    return null;
}

/**
 * Hours really booked per `${empId}_${day}` across all task collections, optionally leaving one task out
 * (the task being saved, whose new hours come from the request instead).
 */
export async function bookedHours(empIds: string[], days: string[], excludeTaskId?: any): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const ids = [...new Set(empIds.map(String))].filter((x) => mongoose.isValidObjectId(x));
    const dayList = [...new Set(days)].sort();
    if (!ids.length || !dayList.length) return out;
    const daySet = new Set(dayList);
    const from = dayStart(dayList[0]);
    const to = dayEnd(dayList[dayList.length - 1]);
    const idMatch = [...ids.map((x) => new mongoose.Types.ObjectId(x)), ...ids];
    const match: any = { "employee._id": { $in: idMatch }, "employee.workLogs.date": { $gte: from, $lt: to } };
    if (excludeTaskId && mongoose.isValidObjectId(String(excludeTaskId))) match._id = { $ne: new mongoose.Types.ObjectId(String(excludeTaskId)) };
    const idSet = new Set(ids);
    for (const M of await taskModels()) {
        const rows = await M.aggregate([
            { $match: match },
            { $project: { employee: { _id: 1, workLogs: 1 } } },
            { $unwind: "$employee" },
            { $unwind: "$employee.workLogs" },
            { $match: { "employee.workLogs.date": { $gte: from, $lt: to } } },
            { $project: { _id: 0, emp: "$employee._id", date: "$employee.workLogs.date", h: "$employee.workLogs.hours", q: "$employee.workLogs.qcHours" } },
        ]);
        for (const r of rows) {
            const emp = String(r.emp);
            if (!idSet.has(emp)) continue;
            const day = istDay(r.date);
            if (!daySet.has(day)) continue;
            const k = pairKey(emp, day);
            out.set(k, (out.get(k) || 0) + logHours({ hours: r.h, qcHours: r.q }));
        }
    }
    return out;
}

/** Writes one day's counter atomically (updates the existing entry for that IST day, or adds it once). */
export async function writeCounter(empId: string, day: string, booked: number) {
    if (!mongoose.isValidObjectId(String(empId))) return;
    const _id = new mongoose.Types.ObjectId(String(empId));
    const left = hoursLeft(booked);
    const bookedRounded = Math.round((Number(booked) || 0) * 100) / 100;
    const inDay = { $elemMatch: { date: { $gte: dayStart(day), $lt: dayEnd(day) } } };
    const r = await Employee.collection.updateOne(
        { _id, workLog: inDay },
        { $set: { "workLog.$.totalHours": left, "workLog.$.bookedHours": bookedRounded } }
    );
    if (r.matchedCount === 0) {
        await Employee.collection.updateOne(
            { _id, workLog: { $not: inDay } },
            { $push: { workLog: { _id: new mongoose.Types.ObjectId(), date: counterDate(day), totalHours: left, bookedHours: bookedRounded } } as any }
        );
    }
}

/**
 * Recalculates the counters of these (employee, day) pairs from the database.
 * `override` replaces one task's contribution (used before the task itself is saved).
 */
export async function recomputeCounters(
    pairs: { empId: string; day: string }[],
    override?: { excludeTaskId?: any; hours: Map<string, number> }
) {
    const uniq = new Map(pairs.map((p) => [pairKey(p.empId, p.day), p]));
    if (!uniq.size) return;
    const list = [...uniq.values()];
    const booked = await bookedHours(list.map((p) => p.empId), list.map((p) => p.day), override?.excludeTaskId);
    for (const p of list) {
        const k = pairKey(p.empId, p.day);
        const total = (booked.get(k) || 0) + (override?.hours.get(k) || 0);
        await writeCounter(p.empId, p.day, total);
    }
}

// Follow-up recount shortly after a save: by then the task itself is stored and any parallel save has finished.
const pending = new Map<string, { empId: string; day: string }>();
let timer: NodeJS.Timeout | null = null;
export function scheduleRecount(pairs: { empId: string; day: string }[], delayMs = 1500) {
    pairs.forEach((p) => p?.empId && p?.day && pending.set(pairKey(p.empId, p.day), { empId: String(p.empId), day: p.day }));
    if (timer || !pending.size) return;
    timer = setTimeout(async () => {
        const batch = [...pending.values()];
        pending.clear();
        timer = null;
        try {
            await recomputeCounters(batch);
        } catch (e) {
            console.error("[hoursLedger] follow-up recount failed:", e);
        }
    }, delayMs);
    (timer as any).unref?.();
}

/**
 * Safety net: recalculates every employee's counters from `fromDay` for `days` days and fixes the ones that differ.
 * Returns the changes (used by the daily reset and the reconcile script).
 */
export async function reconcileAllCounters(fromDay = istDay(new Date()), days = 10, apply = true) {
    const dayList = Array.from({ length: days }, (_, i) => moment.tz(fromDay, TZ).add(i, "day").format("YYYY-MM-DD"));
    const from = dayStart(dayList[0]);
    const to = dayEnd(dayList[dayList.length - 1]);
    const emps: any[] = await Employee.collection.find({ "workLog.date": { $gte: from, $lt: to } }, { projection: { workLog: 1, firstName: 1, lastName: 1 } }).toArray();
    const booked = await bookedHours(emps.map((e) => String(e._id)), dayList);
    const changes: { empId: string; name: string; day: string; before: number; after: number; booked: number }[] = [];
    for (const e of emps) {
        for (const l of e.workLog || []) {
            if (!l?.date) continue;
            const day = istDay(l.date);
            if (!dayList.includes(day)) continue;
            const b = booked.get(pairKey(e._id, day)) || 0;
            const after = hoursLeft(b);
            const before = Number(l.totalHours);
            if (Math.abs(after - before) > 0.01 || l.bookedHours === undefined) {
                if (Math.abs(after - before) > 0.01) changes.push({ empId: String(e._id), name: `${e.firstName || ""} ${e.lastName || ""}`.trim(), day, before, after, booked: Math.round(b * 100) / 100 });
                if (apply) await writeCounter(String(e._id), day, b);
            }
        }
    }
    return changes;
}
