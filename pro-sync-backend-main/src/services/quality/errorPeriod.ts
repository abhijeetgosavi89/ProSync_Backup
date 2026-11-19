/**
 * Which period an error belongs to — ONE rule for every page, report and export.
 *
 * An error counts in the period the task ENDED, not when QC happened to mark it:
 *   1. the task's delivery date (taskDeliveryDate)
 *   2. else the task's completion date (completedAt)
 *   3. else (task not finished yet) the date the error was marked (addedAt)
 * So a task worked and delivered in October whose error is marked on 5 November counts in October.
 */
export const errorPeriodDate = (task: any, err: any): Date | null => {
    const d = task?.taskDeliveryDate || task?.completedAt || err?.addedAt || task?.assignedDate || task?.createdAt;
    if (!d) return null;
    const date = new Date(d);
    return isNaN(date.getTime()) ? null : date;
};

/** from / to inclusive; either may be omitted. */
export const errorInRange = (task: any, err: any, from?: Date | string | null, to?: Date | string | null) => {
    const d = errorPeriodDate(task, err);
    if (!d) return false;
    if (from && d < new Date(from)) return false;
    if (to && d > new Date(to)) return false;
    return true;
};

/** This employee's errors on the task that belong to the range (merges duplicate employee slots). */
export const employeeErrorsInRange = (task: any, employeeId: string, from?: Date | string | null, to?: Date | string | null) =>
    (task?.employee || [])
        .filter((e: any) => String(e?._id) === String(employeeId))
        .flatMap((e: any) => e.employeeErrors || [])
        .filter((x: any) => errorInRange(task, x, from, to));

/**
 * Mongo filter that finds every task that can hold an error in the range (a superset is fine —
 * always re-check each error with errorInRange). Combine with other conditions via $and.
 */
export const errorPeriodTaskFilter = (from: Date, to: Date) => {
    const r = { $gte: from, $lte: to };
    return {
        "employee.employeeErrors.0": { $exists: true },
        $or: [
            { taskDeliveryDate: r },
            { taskDeliveryDate: null, completedAt: r },
            { taskDeliveryDate: null, completedAt: null, "employee.employeeErrors.addedAt": r },
            { taskDeliveryDate: null, completedAt: null, "employee.employeeErrors.addedAt": null, assignedDate: r },
        ],
    };
};

/** Aggregation expression for an error's period date, after $unwind of the employee and the error. */
export const errorPeriodDateExpr = (errorPath = "$employee.employeeErrors") => ({
    $ifNull: ["$taskDeliveryDate", { $ifNull: ["$completedAt", { $ifNull: [`${errorPath}.addedAt`, { $ifNull: ["$assignedDate", "$createdAt"] }] }] }],
});

/**
 * Error totals by the shared rule, optionally grouped (e.g. "$project.clientId", "$employee._id", or MONTH_KEY).
 * Returns key → { errors, tasks } where tasks = distinct tasks holding those errors. Key "" when not grouped.
 */
export const MONTH_KEY = { $dateToString: { date: "$_errDate", format: "%Y-%m", timezone: "Asia/Kolkata" } };

export async function errorCounts(opts: { from: Date; to: Date; match?: Record<string, any>; groupBy?: any; employeeId?: string }) {
    // Lazy import keeps this module free of model side-effects for unit tests.
    const Task = (await import("../../models/taskModel/task.model")).default;
    const rows: any[] = await Task.aggregate([
        { $match: { $and: [{ isDeleted: { $ne: true } }, opts.match || {}, errorPeriodTaskFilter(opts.from, opts.to)] } },
        { $unwind: "$employee" },
        ...(opts.employeeId ? [{ $match: { "employee._id": new (await import("mongoose")).default.Types.ObjectId(opts.employeeId) } }] : []),
        { $unwind: "$employee.employeeErrors" },
        { $addFields: { _errDate: errorPeriodDateExpr() } },
        { $match: { _errDate: { $gte: opts.from, $lte: opts.to } } },
        { $group: { _id: opts.groupBy ?? null, errors: { $sum: 1 }, tasks: { $addToSet: "$_id" } } },
        { $project: { errors: 1, tasks: { $size: "$tasks" } } },
    ]).allowDiskUse(true);
    return new Map<string, { errors: number; tasks: number }>(rows.map((r) => [r._id == null ? "" : String(r._id), { errors: r.errors, tasks: r.tasks }]));
}
