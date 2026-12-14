import { format } from "date-fns";

/**
 * Task dates.
 *   Due Date        = what every user sees as the due date (stored in `revisedDueDate`); when empty the Client End Date is used.
 *   Client End Date = the client's deadline from QuickBase (stored in `dueDateByClient`); shown to Admin / Super / Super Developer only.
 */
export const DATE_FMT = "MM/dd/yyyy";

/** MM/DD/YYYY for the Task Schedule screens. Empty or invalid input gives "". */
export const fmtMDY = (d) => {
    if (!d) return "";
    const date = d instanceof Date ? d : new Date(d);
    return Number.isNaN(date.getTime()) ? "" : format(date, DATE_FMT);
};

/** Admin, Super and Super Developer accounts see (and edit) the Client End Date. Everyone else sees only the Due Date. */
const CLIENT_END_ROLES = ["admin", "super", "super admin", "super developer"];
export const canSeeClientEnd = (user) => CLIENT_END_ROLES.includes(String(user?.userRole || "").trim().toLowerCase());

/** History entries a user may see: everyone sees Due Date changes; Client End Date entries (edit / qb) are Super only. */
export const filterDueHistory = (history, isSuper) => {
    const list = Array.isArray(history) ? history : [];
    return isSuper ? list : list.filter((h) => h?.kind === "revision" || h?.kind === "reset");
};
export const visibleDueHistory = (history, user) => filterDueHistory(history, canSeeClientEnd(user));

export const DUE_HISTORY_LABEL = {
    edit: "Client End Date changed",
    qb: "Client End Date changed in QuickBase",
    correction: "Client End Date corrected",
    revision: "Due Date changed",
    reset: "Due Date cleared",
};
