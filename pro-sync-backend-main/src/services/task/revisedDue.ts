/**
 * Due Date vs ProSync End Date.
 *
 *  - dueDateByClient  = the "Due Date": the client's deadline. Taken from QuickBase and updated when QuickBase changes it,
 *                       or when anyone edits it by hand.
 *  - revisedDueDate   = the "ProSync End Date": our own planned finish. Shown to everybody as THE due date when set.
 *  - dueDateHistory   = every change (from → to, who, when, reason, kind: edit | qb | revision | reset).
 *
 * Anything that shows or judges the deadline to people must use effectiveDue() = revisedDueDate ?? dueDateByClient.
 */

export const effectiveDue = (task: any): Date | null => {
    const d = task?.revisedDueDate || task?.dueDateByClient || null;
    if (!d) return null;
    const date = new Date(d);
    return isNaN(date.getTime()) ? null : date;
};

/** Calendar day in IST — editors send the same day with different clock times, so compare days. */
const istDay = (d: any): string | null => {
    if (!d) return null;
    const date = new Date(d);
    if (isNaN(date.getTime())) return null;
    return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};

/**
 * QuickBase moved the client's Due Date. The Due Date field (dueDateByClient) simply takes the new value; the change is
 * written to dueDateHistory (kind "qb"). The ProSync End Date (revisedDueDate) is NOT touched.
 * Returns null when the day is unchanged, otherwise { set, push } to merge into the Mongo update.
 */
export function qbDueChange(previous: any, qbDue: any, user?: any) {
    const to = qbDue ? new Date(qbDue) : null;
    if (!to || isNaN(to.getTime())) return null;
    const before = previous?.dueDateByClient || null;
    if (before && istDay(before) === istDay(to)) return null;
    return {
        set: { dueDateByClient: to },
        push: { dueDateHistory: historyEntry(before, to, user, "Changed in QuickBase", "qb") },
    };
}

function historyEntry(from: any, to: any, user: any, reason: string, kind: string) {
    return {
        from: from ? new Date(from) : null,
        to: to ? new Date(to) : null,
        by: user?._id || null,
        byName: user ? `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email || "User" : "System",
        at: new Date(),
        reason: reason || "",
        kind,
    };
}

/**
 * A USER edit of a task's dates (the task editor and other screens), as opposed to a QuickBase change.
 *
 *  - Due Date (`dueDateByClient`) is an ordinary field: the user can change it freely. It is NOT turned into a revision;
 *    the change is only recorded in `dueDateHistory` (kind "edit") and in the normal task audit log.
 *  - ProSync End Date (`revisedDueDate`) is separate. It changes only when the request says so explicitly
 *    (`revisedDueDateEdit: true` plus `revisedDueDate`, a date or null to clear). QuickBase never touches it (qbDueChange above). A screen that merely echoes the task back can never set or clear it.
 *
 * `dueDateClear: true` sets the Due Date to N/A (none); an empty value alone never clears it.
 * Flags removed from `updates`: dueDateClear, dueDateRevisionReason, dueDateCorrection (legacy), dueDateReset (legacy = clear revised),
 * revisedDueDateEdit. Returns the history entries added.
 */
export function applyDueDateEdit(previous: any, updates: any, user?: any) {
    const reason = typeof updates.dueDateRevisionReason === "string" ? updates.dueDateRevisionReason.trim().slice(0, 300) : "";
    const reviseEdit = updates.revisedDueDateEdit === true;
    const legacyReset = updates.dueDateReset === true;
    const clearDue = updates.dueDateClear === true; // explicit "N/A": the task has no client due date
    delete updates.dueDateClear;
    const requestedRevised = updates.revisedDueDate;
    delete updates.dueDateRevisionReason;
    delete updates.dueDateCorrection;
    delete updates.dueDateReset;
    delete updates.revisedDueDateEdit;
    delete updates.revisedDueDate; // only re-added below when explicitly requested
    delete updates.dueDateHistory; // clients never write the history

    const entries: any[] = [];
    if (!previous) return entries;
    const push = (e: any) => {
        entries.push(e);
        updates.$push = { ...(updates.$push || {}), dueDateHistory: { $each: [...(updates.$push?.dueDateHistory?.$each || []), e] } };
    };

    // 1) Due Date: a plain edit. Empty never clears an existing date.
    const originalBefore = previous.dueDateByClient || null;
    if (clearDue) {
        delete updates.dueDateByClient;
        if (originalBefore) {
            updates.dueDateByClient = null;
            push(historyEntry(originalBefore, null, user, reason || "Due Date set to N/A", "edit"));
        }
    } else if (Object.prototype.hasOwnProperty.call(updates, "dueDateByClient")) {
        const incoming = updates.dueDateByClient || null;
        if (!incoming || !originalBefore) {
            if (!incoming) delete updates.dueDateByClient;
        } else if (istDay(incoming) === istDay(originalBefore)) {
            delete updates.dueDateByClient; // echo / unchanged: leave the stored value alone
        } else {
            push(historyEntry(originalBefore, incoming, user, reason || "Due date changed", "edit"));
        }
    }
    const originalAfter = clearDue ? null : (updates.dueDateByClient || originalBefore);

    // 2) Revised Due Date: only on an explicit request.
    if (reviseEdit || legacyReset) {
        const wantClear = legacyReset || requestedRevised === null || requestedRevised === "" || requestedRevised === undefined;
        const before = previous.revisedDueDate || null;
        if (wantClear) {
            if (before) {
                updates.revisedDueDate = null;
                push(historyEntry(before, originalAfter, user, reason || "ProSync End Date cleared", "reset"));
            }
        } else {
            const d = new Date(requestedRevised);
            if (!isNaN(d.getTime()) && istDay(d) !== istDay(before)) {
                updates.revisedDueDate = d;
                push(historyEntry(before || originalAfter, d, user, reason, "revision"));
            }
        }
    }
    return entries;
}
