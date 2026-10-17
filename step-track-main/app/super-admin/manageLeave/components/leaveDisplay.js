/**
 * Manage Leave — DISPLAY helpers only (no effect on balances, calculations or log sheets).
 *
 * A leave stores the reason in `type` (Sick leave, Personal, Casual…) and how long in
 * `durationType` (Full Day / Half Day / Short Leave) + `hours`. Older records put
 * "Half Day" / "Short Leave (2h)" into `type` instead — handled here so both columns read right.
 */

export const LEAVE_REASONS = ["Sick leave", "Personal", "Casual", "Emergency", "Paternity", "Maternity"];
const DURATION_LABEL = /half day|short leave/i;

/** "Full Day" | "Half Day" | "Short Leave" */
export function durationKindOf(l) {
    if (l?.durationType === "Half Day" || /half day/i.test(l?.type || "")) return "Half Day";
    if (l?.durationType === "Short Leave" || /short leave/i.test(l?.type || "")) return "Short Leave";
    return "Full Day";
}

/** 4.5 → "4h 30m", 2 → "2h" */
export function fmtHours(h) {
    const n = Number(h) || 0;
    const hh = Math.floor(n), mm = Math.round((n - hh) * 60);
    return mm ? `${hh}h ${mm}m` : `${hh}h`;
}

/** Hours for half-day / short leaves (from `hours`, else "(2h)" in an old type, else the default). */
export function leaveHours(l) {
    const kind = durationKindOf(l);
    const stored = Number(l?.hours);
    if (kind !== "Full Day" && stored > 0 && stored < 9) return stored;
    const m = /\((\d+(?:\.\d+)?)\s*h\)/i.exec(l?.type || "");
    if (m) return Number(m[1]);
    return kind === "Half Day" ? 4.5 : kind === "Short Leave" ? 2 : 9;
}

/** Main duration text + its kind label. `days` = whole days for full-day leaves. */
export function durationOf(l, days) {
    const kind = durationKindOf(l);
    if (kind === "Full Day") return { kind, text: days === 1 ? "1 day" : `${days} days`, label: days > 1 ? "Full days" : "Full day" };
    return { kind, text: fmtHours(leaveHours(l)), label: kind === "Half Day" ? "Half day" : "Short leave" };
}

/** The leave reason. Old duration-as-type records fall back to a reason named in the description. */
export function leaveReason(l) {
    const t = String(l?.type || "").trim();
    if (t && !DURATION_LABEL.test(t)) return { label: t, inferred: false };
    const d = String(l?.description || "").trim().toLowerCase();
    const hit = LEAVE_REASONS.find((r) => d === r.toLowerCase() || d === r.split(" ")[0].toLowerCase() || d.startsWith(`${r.split(" ")[0].toLowerCase()} `));
    return hit ? { label: hit, inferred: true } : { label: "Not specified", inferred: true };
}

export const REASON_COLOR = {
    "Sick leave": "danger", Emergency: "danger", Personal: "secondary", Casual: "primary", Paternity: "success", Maternity: "success", "Not specified": "default",
};
export const DURATION_STYLE = {
    "Full Day": { color: "default", cls: "text-foreground" },
    "Half Day": { color: "warning", cls: "text-amber-600 dark:text-amber-400" },
    "Short Leave": { color: "primary", cls: "text-blue-600 dark:text-blue-400" },
};
