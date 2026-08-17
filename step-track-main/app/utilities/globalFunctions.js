import moment from "moment";
import { parseDate } from "@internationalized/date";

/**
 * HeroUI DatePicker date formatter
 * Properly handles the { month, day, year } object from DatePicker
 * @param {Object|string} date - Either a DatePicker object ({ month, day, year }) or ISO string
 * @param {string} format - "save" to return YYYY-MM-DD string, otherwise returns parseDate object
 */
export const heroUiDateFormatter = (date, format = null) => {
  if (date?.day && date?.month && date?.year) {
    // ✅ FIX: Construct a proper ISO date string directly to avoid moment parsing issues
    const isoDate = `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
    if (format === "save") {
      return isoDate;
    } else {
      return parseDate(isoDate);
    }
  } else if (date) {
    // Fallback for date strings
    const parsedDate = moment(date).isValid() ? moment(date).format("YYYY-MM-DD") : null;
    if (!parsedDate) return null;
    return format === "save" ? parsedDate : parseDate(parsedDate);
  }
  return null;
};

/**
 * Robust IST (Indian Standard Time) helpers
 * Ensures date comparisons (Today/Overdue) work correctly regardless of the user's local system time.
 */

/**
 * Returns a Date object adjusted to IST (UTC+5:30)
 * @param {Date|string} date - Optional date to convert, defaults to current time
 */
export const getISTDate = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return new Date();
  
  // IST is UTC + 5:30 (330 minutes)
  const IST_OFFSET = 330;
  // Get UTC time
  const utcTime = d.getTime() + (d.getTimezoneOffset() * 60000);
  // Return new Date object at IST time
  return new Date(utcTime + (IST_OFFSET * 60000));
};

/**
 * Returns the start of the current day in IST
 */
export const getISTStartOfToday = () => {
  const istNow = getISTDate();
  istNow.setHours(0, 0, 0, 0);
  return istNow;
};

/**
 * Formats a date to YYYY-MM-DD in IST
 */
export const formatISTDate = (date) => {
  const istDate = getISTDate(date);
  const y = istDate.getFullYear();
  const m = String(istDate.getMonth() + 1).padStart(2, '0');
  const d = String(istDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};
