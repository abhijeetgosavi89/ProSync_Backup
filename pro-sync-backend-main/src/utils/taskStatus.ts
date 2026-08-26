import { istEndOfDay, istStartOfDay, isValidDate } from "./istTime";

/**
 * The single definition of "overdue".
 *
 * This rule was written out three separate times in taskServices (the stats
 * counter, the recent-task mapper and the detail mapper), and all three shared
 * the same defect: they compared `dueDate < new Date()` — a TIMESTAMP compare.
 *
 * A due date of 2026-08-18 is stored at midnight. At 14:30 on 2026-08-18 that
 * comparison is already true, so a task was reported overdue on the very day it
 * was due — which is why the dashboard could show a "Due Today" badge and a
 * "1 Overdue" counter for the same task.
 *
 * A task is overdue only once the END of its due date has passed, in IST.
 */

/** Statuses where a deadline no longer applies. */
export const TERMINAL_TASK_STATUSES = ["completed", "cancelled", "closed"];

export const isTerminalStatus = (status?: string): boolean =>
  TERMINAL_TASK_STATUSES.includes(String(status || "").trim().toLowerCase());

/**
 * A task is overdue when ALL of the following hold:
 *   • it has a valid due date — no due date means no deadline to miss
 *   • that date's IST end-of-day is in the past
 *   • it is not already completed or cancelled
 */
export const isTaskOverdue = (dueDate: any, status?: string): boolean => {
  if (dueDate == null || !isValidDate(dueDate)) return false;
  if (isTerminalStatus(status)) return false;
  return istEndOfDay(dueDate).getTime() < Date.now();
};

/**
 * Whole IST days until the due date. 0 means due today, negative means late.
 * Returns null when there is no due date — NOT 0, and never NaN, so callers
 * can distinguish "no deadline" from "due today". The old code produced NaN
 * here, which rendered as "NaN days" wherever it wasn't guarded.
 */
export const daysUntilDue = (dueDate: any): number | null => {
  if (dueDate == null || !isValidDate(dueDate)) return null;
  const due = istStartOfDay(dueDate).getTime();
  const today = istStartOfDay().getTime();
  return Math.round((due - today) / 86_400_000);
};

/** Due today, still open, and not yet late. */
export const isDueToday = (dueDate: any, status?: string): boolean =>
  !isTerminalStatus(status) && daysUntilDue(dueDate) === 0;

/**
 * One label per task, so every surface agrees.
 * `overdue` and `dueToday` are mutually exclusive by construction.
 */
export type TaskDueState = "no-deadline" | "overdue" | "due-today" | "upcoming" | "done";

export const getTaskDueState = (dueDate: any, status?: string): TaskDueState => {
  if (isTerminalStatus(status)) return "done";
  const days = daysUntilDue(dueDate);
  if (days === null) return "no-deadline";
  if (isTaskOverdue(dueDate, status)) return "overdue";
  if (days === 0) return "due-today";
  return "upcoming";
};

export default { isTaskOverdue, daysUntilDue, isDueToday, getTaskDueState, isTerminalStatus };
