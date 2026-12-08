/**
 * Which error codes a task edit ADDS (pure). Used to refuse newly added errors that are disabled in the catalog,
 * while leaving every error already on the task untouched: an edit that keeps an old disabled error must still save.
 */

const code = (e: any) => String(e?.errorTypeId ?? e?.errorName ?? "").trim().toUpperCase();

/** Error codes present in `next` more times than in `prev`, per employee. Employees are matched by _id (or name). */
export function newErrorCodes(prev: any[] | undefined, next: any[] | undefined): string[] {
    const key = (emp: any, i: number) => String(emp?._id ?? emp?.employeeId ?? emp?.name ?? i);
    const before = new Map<string, Map<string, number>>();
    (prev || []).forEach((emp, i) => {
        const m = new Map<string, number>();
        for (const e of emp?.employeeErrors || []) {
            const c = code(e);
            if (c) m.set(c, (m.get(c) || 0) + 1);
        }
        before.set(key(emp, i), m);
    });
    // an error that already exists on the task (same _id) is never "new", whichever employee row it arrives in
    const knownIds = new Set<string>();
    for (const emp of prev || []) for (const e of emp?.employeeErrors || []) if (e?._id) knownIds.add(String(e._id));
    const added = new Set<string>();
    (next || []).forEach((emp, i) => {
        const old = before.get(key(emp, i)) || new Map<string, number>();
        const seen = new Map<string, number>();
        for (const e of emp?.employeeErrors || []) {
            const c = code(e);
            if (!c) continue;
            const n = (seen.get(c) || 0) + 1;
            seen.set(c, n);
            if (e?._id && knownIds.has(String(e._id))) continue;
            if (n > (old.get(c) || 0)) added.add(c);
        }
    });
    return [...added];
}
