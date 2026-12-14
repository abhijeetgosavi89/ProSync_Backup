/**
 * Task search by QuickBase task number.
 * A Thermal task stores its QuickBase number as `taskNo` and, once linked, as `qb.rid` (both numbers).
 * Typing "16353", "#16353" or "QB 16353" must find it. Only a whole number is matched (exact, uses the index),
 * so a short search like "16" never turns into a slow scan of every task.
 */
export function qbNumberFromSearch(search: unknown): number | null {
    const m = String(search ?? "").trim().match(/^(?:qb\s*)?(?:task\s*)?(?:no\.?\s*)?#?\s*(\d{3,9})$/i);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isSafeInteger(n) ? n : null;
}

/** $or conditions to add to a task search; empty when the text is not a QuickBase number. */
export function qbSearchConditions(search: unknown): any[] {
    const n = qbNumberFromSearch(search);
    return n === null ? [] : [{ taskNo: n }, { "qb.rid": n }];
}
