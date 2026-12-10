/**
 * Manage Leave — DISPLAY helpers only (no effect on balances, calculations or log sheets).
 *
 * A leave stores the reason in `type` (Approved, Short Leave, Emergency — plus legacy
 * Sick leave, Personal, Casual…) and how long in `durationType` (Full Day / Half Day / Short Leave) + `hours`.
 */

export const LEAVE_REASONS = ["Approved", "Short Leave", "Emergency"];
const LEGACY_REASONS = ["Sick leave", "Personal", "Casual", "Paternity", "Maternity"];
const LEGACY_DURATION_AS_TYPE = /^(half day|short leave\s*\()/i;

/**
 * Calendar color categories (yellow = Short Leave, orange = Emergency, green = Approved / Pre-approved).
 * Soft pastel fill with crisp left accent bar and dark readable text.
 */
export const LEAVE_CATEGORY_META = {
    short: {
        key: "short",
        label: "Short Leave",
        bg: "#FEF9C3",
        accent: "#EAB308",
        border: "rgba(234, 179, 8, 0.30)",
        text: "#854D0E",
        darkBg: "rgba(234, 179, 8, 0.16)",
        darkBorder: "rgba(250, 204, 21, 0.28)",
        darkText: "#FEF08A",
        badgeCls: "bg-yellow-50 text-yellow-900 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-200 dark:border-yellow-800",
    },
    emergency: {
        key: "emergency",
        label: "Emergency",
        bg: "#FFEDD5",
        accent: "#EA580C",
        border: "rgba(234, 88, 12, 0.26)",
        text: "#9A3412",
        darkBg: "rgba(234, 88, 12, 0.18)",
        darkBorder: "rgba(251, 146, 60, 0.30)",
        darkText: "#FED7AA",
        badgeCls: "bg-orange-50 text-orange-900 border-orange-200 dark:bg-orange-950/40 dark:text-orange-200 dark:border-orange-800",
    },
    approved: {
        key: "approved",
        label: "Approved",
        bg: "#DCFCE7",
        accent: "#16A34A",
        border: "rgba(22, 163, 74, 0.26)",
        text: "#166534",
        darkBg: "rgba(22, 163, 74, 0.18)",
        darkBorder: "rgba(74, 222, 128, 0.28)",
        darkText: "#BBF7D0",
        badgeCls: "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800",
    },
    holiday: {
        key: "holiday",
        label: "Holiday",
        bg: "#FFF1F2",
        accent: "#E11D48",
        border: "rgba(225, 29, 72, 0.22)",
        text: "#9F1239",
        darkBg: "rgba(225, 29, 72, 0.18)",
        darkBorder: "rgba(251, 113, 133, 0.28)",
        darkText: "#FECDD3",
        badgeCls: "bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800",
    },
};

/**
 * Expand a multi-day calendar event into one single-day event per calendar day (inclusive),
 * so FullCalendar renders the employee's name inside EVERY day cell of their leave instead
 * of only on the start date. Preserves full range metadata in extendedProps.
 */
export function expandEventPerDay(ev) {
    const ext = ev?.extendedProps || {};
    const fromStr = ext.localFromDate || String(ev?.start || "").slice(0, 10);
    const toStr = ext.localToDate || fromStr;
    if (!fromStr || !toStr || toStr <= fromStr) return [ev];

    const start = new Date(`${fromStr}T00:00:00Z`);
    const end = new Date(`${toStr}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return [ev];

    const totalDays = Math.min(90, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
    const out = [];
    for (let i = 0; i < totalDays; i++) {
        const cur = new Date(start.getTime() + i * 86_400_000);
        const dayKey = cur.toISOString().slice(0, 10);
        out.push({
            ...ev,
            id: `${ev.id}::${dayKey}`,
            start: dayKey,
            end: dayKey,
            allDay: true,
            extendedProps: {
                ...ext,
                dayIndex: i + 1,
                totalDays,
                occurrenceDate: dayKey,
            },
        });
    }
    return out;
}

/** Classify any leave (new or legacy) into "short" (Yellow) | "emergency" (Orange) | "approved" (Green). */
export function leaveCategoryOf(leave) {
    const type = String(leave?.leaveType || leave?.type || "").trim().toLowerCase();
    const title = String(leave?.title || "").toLowerCase();
    const dur = String(leave?.durationType || "").trim().toLowerCase();
    if (
        type.includes("short") ||
        type.includes("half day") ||
        dur === "short leave" ||
        dur === "half day" ||
        title.includes("short leave") ||
        title.includes("half day")
    ) {
        return "short";
    }
    if (type.includes("emergency") || type.includes("sick") || title.includes("emergency") || title.includes("sick")) {
        return "emergency";
    }
    return "approved";
}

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

/** The leave reason. Handles new reasons ("Approved", "Short Leave", "Emergency") and legacy records. */
export function leaveReason(l) {
    const t = String(l?.type || "").trim();
    if (t && !LEGACY_DURATION_AS_TYPE.test(t)) return { label: t, inferred: false };
    const d = String(l?.description || "").trim().toLowerCase();
    const all = [...LEAVE_REASONS, ...LEGACY_REASONS];
    const hit = all.find((r) => d === r.toLowerCase() || d === r.split(" ")[0].toLowerCase() || d.startsWith(`${r.split(" ")[0].toLowerCase()} `));
    return hit ? { label: hit, inferred: true } : { label: t || "Not specified", inferred: true };
}

export const REASON_COLOR = {
    Approved: "success",
    "Short Leave": "warning",
    Emergency: "danger",
    "Sick leave": "danger",
    Personal: "success",
    Casual: "success",
    Paternity: "success",
    Maternity: "success",
    "Not specified": "default",
};

export const DURATION_STYLE = {
    "Full Day": { color: "default", cls: "text-foreground" },
    "Half Day": { color: "warning", cls: "text-amber-600 dark:text-amber-400" },
    "Short Leave": { color: "warning", cls: "text-yellow-700 dark:text-yellow-400" },
};
