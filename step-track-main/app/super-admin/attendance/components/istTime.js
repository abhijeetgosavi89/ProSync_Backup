/**
 * Attendance times are office (IST) wall-clock times. Format them in IST
 * explicitly so a browser in another timezone doesn't shift them.
 */
export const IST_TZ = "Asia/Kolkata";

export const fmtIstTime = (d, withDate = false) => {
    if (!d) return "-";
    const date = new Date(d);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleString("en-IN", {
        timeZone: IST_TZ,
        hour: "2-digit",
        minute: "2-digit",
        ...(withDate ? { day: "numeric", month: "short" } : {}),
    });
};

/** YYYY-MM-DD of an instant in IST. */
export const istDateKey = (d = new Date()) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: IST_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
