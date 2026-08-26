import moment from "moment-timezone";

/**
 * Canonical IST date handling for ProSync.
 *
 * ProSync is an IST-only product, but four different date conventions had grown
 * up across the codebase and disagreed about where a day starts:
 *
 *   1. `moment.tz(d, 'Asia/Kolkata')`            — correct
 *   2. `new Date(...).setHours(0,0,0,0)`         — resolves in the HOST timezone
 *   3. `.toISOString().split('T')[0]`            — always UTC, so wrong after 18:30 IST
 *   4. `new Date(d.getTime() + 5.5*60*60*1000)`  — manual offset hack
 *
 * (2) and (3) produce different answers on a UTC host than on an IST laptop, and
 * (3) silently rolls the date backwards for anything logged after 18:30 IST.
 * That is the root of the "leave/attendance lands on the wrong day" reports.
 *
 * Use these helpers instead of raw Date arithmetic anywhere a *business day*
 * matters (attendance, leave, worklogs, report ranges, schedule columns).
 *
 * Vocabulary used throughout:
 *   - "instant"  — an absolute point in time (a JS `Date`), safe to store in Mongo
 *   - "date key" — a calendar day as `YYYY-MM-DD`, safe to compare as a string
 *                  and safe to send over the wire without timezone ambiguity
 */

export const IST_TZ = "Asia/Kolkata";

/** Anything we can reasonably interpret as a moment in time. */
export type DateInput = Date | string | number | null | undefined;

/**
 * Parse an input into a moment fixed to IST.
 *
 * A bare `YYYY-MM-DD` string is interpreted as that *calendar day in IST*, which
 * is what callers always mean — not as UTC midnight, which is how `new Date()`
 * would read it.
 */
const toIst = (value?: DateInput) => {
  if (value === null || value === undefined || value === "") {
    return moment.tz(IST_TZ);
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return moment.tz(value, "YYYY-MM-DD", IST_TZ);
  }
  return moment.tz(value, IST_TZ);
};

/** True if the value can be understood as a date at all. */
export const isValidDate = (value?: DateInput): boolean => toIst(value).isValid();

/**
 * Start of the IST calendar day containing `value`, as a real instant.
 *
 * On a UTC host this returns 18:30 UTC of the *previous* day — that is correct
 * and intentional: it is the same moment as 00:00 in Kolkata.
 */
export const istStartOfDay = (value?: DateInput): Date =>
  toIst(value).startOf("day").toDate();

/** Last millisecond of the IST calendar day containing `value`. */
export const istEndOfDay = (value?: DateInput): Date =>
  toIst(value).endOf("day").toDate();

/**
 * The IST calendar day as `YYYY-MM-DD`.
 *
 * This is the replacement for `.toISOString().split('T')[0]`, which returns the
 * UTC day and is therefore one day early for any IST timestamp after 18:30.
 */
export const istDateKey = (value?: DateInput): string => toIst(value).format("YYYY-MM-DD");

/** Parse a `YYYY-MM-DD` key back into the instant that starts that IST day. */
export const parseIstDateKey = (key: string): Date =>
  moment.tz(key, "YYYY-MM-DD", IST_TZ).startOf("day").toDate();

/**
 * Inclusive Mongo range covering whole IST days from `from` to `to`.
 *
 * Spread directly into a query:
 *   `{ date: istDayRange(start, end) }`
 */
export const istDayRange = (from: DateInput, to: DateInput): { $gte: Date; $lte: Date } => ({
  $gte: istStartOfDay(from),
  $lte: istEndOfDay(to),
});

/** Start of the current IST day. */
export const istStartOfToday = (): Date => istStartOfDay();

/** Today's IST calendar day as `YYYY-MM-DD`. */
export const istTodayKey = (): string => istDateKey();

/** Lowercase IST weekday name, e.g. "monday" — matches the shift-config keys. */
export const istWeekdayName = (value?: DateInput): string =>
  toIst(value).format("dddd").toLowerCase();

/** True when both instants fall on the same IST calendar day. */
export const isSameIstDay = (a: DateInput, b: DateInput): boolean =>
  istDateKey(a) === istDateKey(b);

/**
 * Every IST date key from `from` to `to` inclusive.
 *
 * Iterates on calendar days rather than adding 24h, so it can't drift.
 */
export const istDateKeyRange = (from: DateInput, to: DateInput): string[] => {
  const cursor = toIst(from).startOf("day");
  const last = toIst(to).startOf("day");
  const keys: string[] = [];

  // Guard against an inverted or invalid range producing an unbounded loop.
  if (!cursor.isValid() || !last.isValid() || cursor.isAfter(last)) return keys;

  while (cursor.isSameOrBefore(last, "day")) {
    keys.push(cursor.format("YYYY-MM-DD"));
    cursor.add(1, "day");
  }
  return keys;
};

/**
 * Apply a wall-clock `HH:mm` time to the IST day containing `value`.
 * Used for shift start/end boundaries.
 */
export const istTimeOnDay = (value: DateInput, hhmm: string): Date => {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return toIst(value)
    .set({ hour: hours || 0, minute: minutes || 0, second: 0, millisecond: 0 })
    .toDate();
};

/** Format an instant for display in IST. */
export const formatIst = (value: DateInput, format = "YYYY-MM-DD HH:mm"): string =>
  toIst(value).format(format);
