/**
 * Which period an error belongs to — the same rule as the backend (services/quality/errorPeriod.ts).
 *
 * An error counts in the period the task ENDED, not when QC happened to mark it:
 *   1. the task's delivery date (taskDeliveryDate)
 *   2. else the task's completion date (completedAt)
 *   3. else (task not finished yet) the date the error was marked (addedAt)
 */
export const errorPeriodDate = (task, err) => {
    const d = task?.taskDeliveryDate || task?.completedAt || err?.addedAt || task?.assignedDate || task?.createdAt;
    if (!d) return null;
    const date = new Date(d);
    return isNaN(date.getTime()) ? null : date;
};

/** start / end inclusive; either may be omitted. */
export const errorInRange = (task, err, start, end) => {
    const d = errorPeriodDate(task, err);
    if (!d) return false;
    if (start && d < new Date(start)) return false;
    if (end && d > new Date(end)) return false;
    return true;
};

/** One employee entry's errors on a task that belong to the range. */
export const errorsInRange = (task, emp, start, end) =>
    (emp?.employeeErrors || []).filter((err) => errorInRange(task, err, start, end));
