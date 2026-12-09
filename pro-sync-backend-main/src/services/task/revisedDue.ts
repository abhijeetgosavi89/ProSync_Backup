/**
 * Original vs revised due date.
 *
 *  - dueDateByClient  = the ORIGINAL deadline agreed when the task was created (kept as-is).
 *  - revisedDueDate   = the current deadline when it was moved later/earlier after creation.
 *  - dueDateHistory   = every change (from → to, who, when, reason).
 *
 * "Is it late?" logic must use effectiveDue() = revisedDueDate ?? dueDateByClient.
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
 * Mutates `updates` (the $set payload of a task edit) so a changed deadline is stored as a revision.
 *
 * Payload flags (removed from `updates`):
 *  - dueDateRevisionReason: optional text kept in the history
 *  - dueDateCorrection: true → the user is fixing a typo in the ORIGINAL date (overwrite, no revision)
 *  - dueDateReset: true → go back to the original date (clears the revision)
 *
 * Many screens save the whole task object back ({...task, employee}), which echoes the ORIGINAL
 * dueDateByClient. That echo must never clear a revision, so the original date counts as
 * "no change" unless dueDateReset is sent.
 *
 * Returns the history entry that was added (or null).
 */
export function applyDueDateRevision(previous: any, updates: any, user?: any) {
    const reason = typeof updates.dueDateRevisionReason === "string" ? updates.dueDateRevisionReason.trim().slice(0, 300) : "";
    const correction = updates.dueDateCorrection === true;
    const reset = updates.dueDateReset === true;
    delete updates.dueDateRevisionReason;
    delete updates.dueDateCorrection;
    delete updates.dueDateReset;
    // Clients must never set these directly.
    delete updates.revisedDueDate;
    delete updates.dueDateHistory;

    if (!previous || !Object.prototype.hasOwnProperty.call(updates, "dueDateByClient")) return null;

    const original = previous.dueDateByClient || null;
    const current = effectiveDue(previous);
    const incoming = updates.dueDateByClient || null;

    // No original deadline yet, or an explicit correction → plain overwrite of the original.
    if (!original || correction) {
        if (correction && original && istDay(incoming) !== istDay(original)) {
            const entry = historyEntry(original, incoming, user, reason || "Original date corrected", "correction");
            updates.$push = { ...(updates.$push || {}), dueDateHistory: entry };
            return entry;
        }
        return null;
    }

    // Explicit "Reset to original".
    if (reset) {
        delete updates.dueDateByClient;
        if (previous.revisedDueDate) {
            updates.revisedDueDate = null;
            const entry = historyEntry(current, original, user, reason || "Reset to original", "reset");
            updates.$push = { ...(updates.$push || {}), dueDateHistory: entry };
            return entry;
        }
        return null;
    }

    // Deadline removed: keep the original and any revision (clearing needs dueDateReset).
    if (!incoming) {
        delete updates.dueDateByClient;
        return null;
    }
    // Unchanged deadline → nothing to do (and never touch the original).
    if (istDay(incoming) === istDay(current)) {
        delete updates.dueDateByClient;
        return null;
    }

    delete updates.dueDateByClient; // original stays
    // Echo of the original date (stale full-task saves) → no change.
    if (istDay(incoming) === istDay(original)) return null;
    updates.revisedDueDate = new Date(incoming);
    const entry = historyEntry(current, incoming, user, reason, "revision");
    updates.$push = { ...(updates.$push || {}), dueDateHistory: entry };
    return entry;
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
 *  - Revised Due Date (`revisedDueDate`) is separate. It changes only when the request says so explicitly
 *    (`revisedDueDateEdit: true` plus `revisedDueDate`, a date or null to clear), or when QuickBase moves the deadline
 *    (applyDueDateRevision above). A screen that merely echoes the task back can never set or clear it.
 *
 * Flags removed from `updates`: dueDateRevisionReason, dueDateCorrection (legacy), dueDateReset (legacy = clear revised),
 * revisedDueDateEdit. Returns the history entries added.
 */
export function applyDueDateEdit(previous: any, updates: any, user?: any) {
    const reason = typeof updates.dueDateRevisionReason === "string" ? updates.dueDateRevisionReason.trim().slice(0, 300) : "";
    const reviseEdit = updates.revisedDueDateEdit === true;
    const legacyReset = updates.dueDateReset === true;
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
    if (Object.prototype.hasOwnProperty.call(updates, "dueDateByClient")) {
        const incoming = updates.dueDateByClient || null;
        if (!incoming || !originalBefore) {
            if (!incoming) delete updates.dueDateByClient;
        } else if (istDay(incoming) === istDay(originalBefore)) {
            delete updates.dueDateByClient; // echo / unchanged: leave the stored value alone
        } else {
            push(historyEntry(originalBefore, incoming, user, reason || "Due date changed", "edit"));
        }
    }
    const originalAfter = updates.dueDateByClient || originalBefore;

    // 2) Revised Due Date: only on an explicit request.
    if (reviseEdit || legacyReset) {
        const wantClear = legacyReset || requestedRevised === null || requestedRevised === "" || requestedRevised === undefined;
        const before = previous.revisedDueDate || null;
        if (wantClear) {
            if (before) {
                updates.revisedDueDate = null;
                push(historyEntry(before, originalAfter, user, reason || "Revised date cleared", "reset"));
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
