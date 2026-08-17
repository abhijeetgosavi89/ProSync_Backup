const { differenceInCalendarDays, startOfDay, format } = require('date-fns');

// Current time in IST: 2026-05-07T10:00:00+05:30
const nowStr = "2026-05-07T10:00:00+05:30";
const now = new Date(nowStr);
const today = startOfDay(now);

console.log("Now:", now.toString());
console.log("Today (startOfDay):", today.toString());

// Due Date in DB: 2026-05-06T00:00:00.000Z
const dueDateStr = "2026-05-06T00:00:00.000Z";
const dueDate = new Date(dueDateStr);

console.log("Due Date:", dueDate.toString());

const daysLeft = differenceInCalendarDays(dueDate, today);
console.log("Days Left (differenceInCalendarDays):", daysLeft);

const diffTime = dueDate - today;
const daysLeftMath = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
console.log("Days Left (Math.ceil):", daysLeftMath);
