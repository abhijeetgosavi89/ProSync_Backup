import moment from "moment";
import { istDateKey, istStartOfDay, istEndOfDay, istStartOfToday, istTodayKey, isSameIstDay, formatIstDate, getIstDayDiff } from "./globalFunctions";

export const APP_TIMEZONE = "Asia/Kolkata";

/**
 * Format any date or timestamp in IST (Asia/Kolkata) timezone.
 * Defaults to "MMM DD, YYYY" (e.g. "Aug 25, 2025").
 */
export const formatDate = (date, formatStr = "MMM DD, YYYY") => {
    return formatIstDate(date, formatStr);
};

/**
 * Format date in full format: "MMMM DD, YYYY" (e.g. "August 25, 2025").
 */
export const formatDateFull = (date) => {
    return formatIstDate(date, "MMMM DD, YYYY");
};

/**
 * Format date with day: "ddd, MMM DD, YYYY" (e.g. "Mon, Aug 25, 2025").
 */
export const formatDateWithDay = (date) => {
    return formatIstDate(date, "ddd, MMM DD, YYYY");
};

/**
 * Format date for CSV export: "YYYY-MM-DD"
 */
export const formatDateForCSV = (date) => {
    return formatIstDate(date, "YYYY-MM-DD");
};

export {
    istDateKey,
    istStartOfDay,
    istEndOfDay,
    istStartOfToday,
    istTodayKey,
    isSameIstDay,
    formatIstDate,
    getIstDayDiff
};
