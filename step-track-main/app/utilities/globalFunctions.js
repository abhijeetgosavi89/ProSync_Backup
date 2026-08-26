import { parseDate } from "@internationalized/date";
import moment from "moment";

/**
 * HeroUI DatePicker date formatter
 * Properly handles the { month, day, year } object from DatePicker
 * @param {Object|string} date - Either a DatePicker object ({ month, day, year }) or ISO string
 * @param {string} format - "save" to return YYYY-MM-DD string, otherwise returns parseDate object
 */
export const heroUiDateFormatter = (date, format = null) => {
  if (date?.day && date?.month && date?.year) {
    // ✅ Construct the ISO date string directly — no Date/moment round-trip, so
    // there is no opportunity for a timezone shift.
    const isoDate = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
    return format === "save" ? isoDate : parseDate(isoDate);
  } else if (date) {
    const parsedDate = istDateKey(date);
    if (!parsedDate) return null;
    return format === "save" ? parsedDate : parseDate(parsedDate);
  }
  return null;
};

/**
 * ══════════════════════════════════════════════════════════════════════════
 * IST (Asia/Kolkata) date helpers — client side
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ProSync is IST-only. These mirror `src/utils/istTime.ts` on the backend so
 * both ends agree on where a business day starts.
 *
 * THE RULE: a *business date* (leave day, attendance day, worklog day, schedule
 * column, report range) travels between client and server as a `YYYY-MM-DD`
 * string — never as a `Date` and never as an ISO timestamp. Timestamps are only
 * for genuine points in time (createdAt, punch times).
 *
 * Why the previous implementation was replaced: `getISTDate()` returned a Date
 * built by adding the IST offset to the epoch value. Its *local wall-clock*
 * digits read as IST, but the instant it represented was wrong by the viewer's
 * UTC offset. It was therefore only safe for `.getDate()`-style reads and
 * produced silently wrong data whenever it was serialised and sent to the API.
 */

const IST_TZ = "Asia/Kolkata";

/** Cached because constructing Intl formatters is comparatively expensive. */
let dateKeyFormatter = null;
const getDateKeyFormatter = () => {
  if (!dateKeyFormatter) {
    dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: IST_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
  return dateKeyFormatter;
};

const coerceDate = (value) => {
  if (value === null || value === undefined || value === "") return new Date();
  if (value instanceof Date) return value;
  // A bare YYYY-MM-DD means "that IST calendar day". Parsing it via `new Date()`
  // would treat it as UTC midnight and can land on the previous day for viewers
  // west of Greenwich, so pin it to IST noon — safely inside the day whatever
  // the viewer's zone.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00+05:30`);
  }
  return new Date(value);
};

/**
 * The IST calendar day for an instant, as `YYYY-MM-DD`.
 *
 * Replaces `new Date().toISOString().split("T")[0]`, which yields the UTC day
 * and is one day early for anything after 18:30 IST.
 */
export const istDateKey = (value) => {
  const date = coerceDate(value);
  if (Number.isNaN(date.getTime())) return null;
  return getDateKeyFormatter().format(date);
};

/**
 * Start of an IST calendar day, as a correct instant.
 *
 * Safe to serialise and send to the API: `istStartOfDay('2026-03-16')` is the
 * same moment regardless of where the browser is.
 */
export const istStartOfDay = (value) => {
  const key = istDateKey(value);
  return key ? new Date(`${key}T00:00:00+05:30`) : null;
};

/** Last millisecond of an IST calendar day, as a correct instant. */
export const istEndOfDay = (value) => {
  const key = istDateKey(value);
  return key ? new Date(`${key}T23:59:59.999+05:30`) : null;
};

/** Start of today in IST. */
export const istStartOfToday = () => istStartOfDay(new Date());

/** Today's IST calendar day as `YYYY-MM-DD`. */
export const istTodayKey = () => istDateKey(new Date());

/** True when both instants fall on the same IST calendar day. */
export const isSameIstDay = (a, b) => {
  const keyA = istDateKey(a);
  return keyA !== null && keyA === istDateKey(b);
};

/**
 * Whole-day IST bounds for a range, ready to send as query params.
 * @returns {{ startDate: string, endDate: string }} ISO instants
 */
export const istDayBounds = (from, to) => ({
  startDate: istStartOfDay(from)?.toISOString() ?? null,
  endDate: istEndOfDay(to ?? from)?.toISOString() ?? null,
});

/**
 * Whole calendar months/quarters/years in IST, for dashboard range filters.
 * Returns date keys so callers can send them verbatim.
 */
export const istRangeForPreset = (preset, now = new Date()) => {
  const todayKey = istDateKey(now);
  const [year, month, day] = todayKey.split("-").map(Number);

  const key = (y, m, d) =>
    `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const lastDayOfMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

  switch (preset) {
    case "day":
      return { startKey: todayKey, endKey: todayKey };
    case "week": {
      // ISO week: Monday start. Derive the weekday from the IST day itself.
      const weekday = new Date(`${todayKey}T12:00:00+05:30`).getUTCDay(); // 0=Sun
      const backToMonday = weekday === 0 ? 6 : weekday - 1;
      const monday = new Date(`${todayKey}T12:00:00+05:30`);
      monday.setUTCDate(monday.getUTCDate() - backToMonday);
      const sunday = new Date(monday);
      sunday.setUTCDate(sunday.getUTCDate() + 6);
      return { startKey: istDateKey(monday), endKey: istDateKey(sunday) };
    }
    case "month":
      return { startKey: key(year, month, 1), endKey: key(year, month, lastDayOfMonth(year, month)) };
    case "quarter": {
      const firstMonth = Math.floor((month - 1) / 3) * 3 + 1;
      const lastMonth = firstMonth + 2;
      return {
        startKey: key(year, firstMonth, 1),
        endKey: key(year, lastMonth, lastDayOfMonth(year, lastMonth)),
      };
    }
    case "year":
      return { startKey: key(year, 1, 1), endKey: key(year, 12, 31) };
    case "all":
    default:
      return { startKey: null, endKey: null };
  }
};

/**
 * Format any date/timestamp to a formatted string in Asia/Kolkata timezone
 * @param {Date|string} value - Date object or ISO date string
 * @param {string} formatStr - moment format string, e.g. "MMM DD, YYYY", "MMMM DD, YYYY", "YYYY-MM-DD"
 */
export const formatIstDate = (value, formatStr = "MMM DD, YYYY") => {
  if (!value) return "—";
  const key = istDateKey(value);
  if (!key) return "—";
  return moment(key, "YYYY-MM-DD").format(formatStr);
};

/**
 * Calculate difference in whole days between two dates in IST
 */
export const getIstDayDiff = (from, to) => {
  const fromKey = istDateKey(from);
  const toKey = istDateKey(to);
  if (!fromKey || !toKey) return 0;
  const mFrom = moment(fromKey, "YYYY-MM-DD");
  const mTo = moment(toKey, "YYYY-MM-DD");
  return mTo.diff(mFrom, "days");
};

/**
 * @deprecated Use {@link istDateKey} / {@link istStartOfDay} instead.
 *
 * Retained only so existing imports keep compiling. Unlike the old version this
 * returns a *correct* instant, so any caller that was relying on the previous
 * (broken) wall-clock behaviour will now get the right answer.
 */
export const getISTDate = (date = new Date()) => coerceDate(date);

/** @deprecated Use {@link istStartOfToday}. */
export const getISTStartOfToday = () => istStartOfToday();

/** @deprecated Use {@link istDateKey}. */
export const formatISTDate = (date) => istDateKey(date);

// ─────────────────────────────────────────────────────────────────────────────
// Task due-state
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Mirrors `pro-sync-backend-main/src/utils/taskStatus.ts`.
 *
 * The rule was previously written inline in several components, each using the
 * BROWSER's local midnight. That is correct only for a viewer sitting in IST —
 * anyone else sees tasks flip to overdue up to a day early or late. These read
 * IST day boundaries, so every surface agrees with the server.
 */

/** Statuses where a deadline no longer applies. */
export const TERMINAL_TASK_STATUSES = ["completed", "cancelled", "closed"];

export const isTerminalStatus = (status) =>
  TERMINAL_TASK_STATUSES.includes(String(status || "").trim().toLowerCase());

/** Whole IST days until due. 0 = today, negative = late, null = no deadline. */
export const daysUntilDue = (dueDate) => {
  if (!dueDate) return null;
  const due = istStartOfDay(dueDate);
  const today = istStartOfToday();
  if (!due || Number.isNaN(due.getTime())) return null;
  return Math.round((due.getTime() - today.getTime()) / 86400000);
};

/**
 * Overdue only AFTER the due date has fully passed in IST.
 * A task with no due date is never overdue — there is no deadline to miss.
 */
export const isTaskOverdue = (dueDate, status) => {
  const days = daysUntilDue(dueDate);
  return days !== null && days < 0 && !isTerminalStatus(status);
};

/** One label per task. `overdue` and `due-today` are mutually exclusive. */
export const getTaskDueState = (dueDate, status) => {
  if (isTerminalStatus(status)) return "done";
  const days = daysUntilDue(dueDate);
  if (days === null) return "no-deadline";
  if (days < 0) return "overdue";
  if (days === 0) return "due-today";
  return "upcoming";
};
