import { differenceInCalendarDays, startOfDay } from "date-fns";

/**
 * Row highlight shared by the List view (TaskDataTable) and the Gantt timeline
 * (TaskGanttView), so a task has the same colour in both.
 *
 * Priority (first match wins), only for tasks that aren't Completed/Delivered:
 *   overdue    — current deadline (revised due date, else client due date) is before today
 *   onHold     — status "On Hold"
 *   extended   — someone logged hours after the due date
 *   dueToday   — due today
 *   notStarted — status "Not Started" / "Pending"
 *
 * `now` should be the IST start of today (getISTStartOfToday) — same as the list.
 */
/** Current deadline: the revised due date when the deadline was moved, else the original. */
export const effectiveDueDate = (task) => task?.revisedDueDate || task?.dueDateByClient || task?.dueDate || null;

export function getTaskHighlight(task, now) {
    if (!task) return null;
    if (task.draftingStatus === "Completed" || task.draftingStatus === "Delivered") return null;
    const dueDate = effectiveDueDate(task);
    const daysLeft = dueDate ? differenceInCalendarDays(new Date(dueDate), now) : null;

    if (daysLeft !== null && daysLeft < 0) return "overdue";
    if (task.draftingStatus === "On Hold") return "onHold";

    const isExtended = !!dueDate && (task.employee || []).some((emp) =>
        (emp.workLogs || []).some((log) => {
            const h = parseFloat(log.hours) || 0;
            const qh = parseFloat(log.qcHours) || 0;
            return (h > 0 || qh > 0) && startOfDay(new Date(log.date)) > startOfDay(new Date(dueDate));
        })
    );
    if (isExtended) return "extended";
    if (daysLeft === 0) return "dueToday";
    if (task.draftingStatus === "Not Started" || task.draftingStatus === "Pending") return "notStarted";
    return null;
}

/**
 * Class sets per highlight (full literal strings so Tailwind keeps them).
 *   row     — List view <tr> (translucent; the list has no sticky cells)
 *   sticky  — Gantt frozen cells: must be OPAQUE so the timeline doesn't show through while scrolling
 *   cell    — Gantt timeline day cells (light tint)
 *   edge    — left accent bar on the first frozen cell
 *   dot     — legend dot
 */
export const TASK_HIGHLIGHTS = {
    overdue: {
        label: "Overdue",
        row: "bg-red-100/90 dark:bg-red-900/30 hover:bg-red-200/90 dark:hover:bg-red-900/40 border-l-4 border-l-red-600 shadow-[inset_4px_0_15px_-4px_rgba(220,38,38,0.3)]",
        sticky: "bg-red-100 dark:bg-[#3a1a1d] group-hover:bg-red-200 dark:group-hover:bg-[#4a1f23]",
        cell: "bg-red-50/70 dark:bg-red-900/15",
        edge: "border-l-4 border-l-red-600",
        dot: "bg-red-600 shadow-[0_0_8px_rgba(220,38,38,0.4)]",
    },
    onHold: {
        label: "On Hold",
        row: "bg-purple-100/90 dark:bg-purple-900/30 hover:bg-purple-200/90 dark:hover:bg-purple-900/40 border-l-4 border-l-purple-600 shadow-[inset_4px_0_15px_-4px_rgba(147,51,234,0.3)]",
        sticky: "bg-purple-100 dark:bg-[#2c1a40] group-hover:bg-purple-200 dark:group-hover:bg-[#361f4f]",
        cell: "bg-purple-50/70 dark:bg-purple-900/15",
        edge: "border-l-4 border-l-purple-600",
        dot: "bg-purple-600 shadow-[0_0_8px_rgba(147,51,234,0.4)]",
    },
    extended: {
        label: "Extended",
        row: "bg-pink-100/90 dark:bg-pink-900/30 hover:bg-pink-200/90 dark:hover:bg-pink-900/40 border-l-4 border-l-pink-600 shadow-[inset_4px_0_15px_-4px_rgba(219,39,119,0.3)]",
        sticky: "bg-pink-100 dark:bg-[#3a1a2c] group-hover:bg-pink-200 dark:group-hover:bg-[#4a1f37]",
        cell: "bg-pink-50/70 dark:bg-pink-900/15",
        edge: "border-l-4 border-l-pink-600",
        dot: "bg-pink-600 shadow-[0_0_8px_rgba(219,39,119,0.4)]",
    },
    dueToday: {
        label: "Due Today",
        row: "bg-blue-100/90 dark:bg-blue-900/30 hover:bg-blue-200/90 dark:hover:bg-blue-900/40 border-l-4 border-l-blue-600 shadow-[inset_4px_0_15px_-4px_rgba(37,99,235,0.3)]",
        sticky: "bg-blue-100 dark:bg-[#172554] group-hover:bg-blue-200 dark:group-hover:bg-[#1e3a8a]",
        cell: "bg-blue-50/70 dark:bg-blue-900/15",
        edge: "border-l-4 border-l-blue-600",
        dot: "bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.4)]",
    },
    notStarted: {
        label: "Not Started",
        row: "bg-yellow-100/90 dark:bg-yellow-900/30 hover:bg-yellow-200/90 dark:hover:bg-yellow-900/40 border-l-4 border-l-yellow-600 shadow-[inset_4px_0_15px_-4px_rgba(202,138,4,0.3)]",
        sticky: "bg-yellow-100 dark:bg-[#33290d] group-hover:bg-yellow-200 dark:group-hover:bg-[#423510]",
        cell: "bg-yellow-50/70 dark:bg-yellow-900/15",
        edge: "border-l-4 border-l-yellow-600",
        dot: "bg-yellow-600 shadow-[0_0_8px_rgba(202,138,4,0.4)]",
    },
};

/** Default (un-highlighted) frozen-cell background in the Gantt. */
export const GANTT_STICKY_DEFAULT = "bg-white dark:bg-gray-900 group-hover:bg-gray-50 dark:group-hover:bg-gray-800";

/** Small legend used under both views. */
export function TaskHighlightLegend({ className = "" }) {
    return (
        <div className={`flex items-center gap-4 flex-wrap ${className}`}>
            {Object.entries(TASK_HIGHLIGHTS).map(([key, h]) => (
                <div key={key} className="flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${h.dot}`} />
                    <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">{h.label}</span>
                </div>
            ))}
        </div>
    );
}
