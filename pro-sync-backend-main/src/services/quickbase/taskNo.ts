/**
 * Task No — the QuickBase task's Record ID# (e.g. 16607), typed on a Thermal Systems task.
 * It is optional (older tasks don't have one) and is the permanent key that links a ProSync task to QuickBase.
 * Pure helpers here; the database side is in forTaskService (applyTaskNo, syncTaskNoLinks).
 */

export type TaskNoParse = { ok: true; value: number | null } | { ok: false; error: string };

/**
 * "16607", " #16607 ", 16607 → 16607. Empty / null → null (no Task No). Anything else is rejected,
 * so a typo can never link a task to the wrong QuickBase task.
 */
export function parseTaskNo(v: unknown): TaskNoParse {
    if (v === undefined || v === null) return { ok: true, value: null };
    const raw = typeof v === "number" ? String(v) : String(v).trim();
    if (!raw) return { ok: true, value: null };
    const m = /^#?\s*(\d{1,9})$/.exec(raw);
    if (!m) return { ok: false, error: "Task No must be the QuickBase task number, digits only (e.g. 16607)." };
    const n = Number(m[1]);
    if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, error: "Task No must be a positive number." };
    return { ok: true, value: n };
}

/** True when the request carries a Task No value at all (so an edit that doesn't mention it leaves it alone). */
export const hasTaskNoField = (body: any) => !!body && Object.prototype.hasOwnProperty.call(body, "taskNo");
