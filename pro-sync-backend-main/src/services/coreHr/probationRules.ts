/**
 * Probation rules (pure — no I/O, unit-tested). One place decides where an employee is in their probation,
 * used by the HR Probation board, the daily alerts, the HR dashboard and Teams.
 *
 * Every new joiner is on probation for `months` (HR settings, default 6) from their date of joining,
 * unless HR set an explicit end date (e.g. after an extension) or a status.
 *
 * Older records: many have "date of confirmation" filled in with the joining date (a placeholder, not a
 * real confirmation). A date of confirmation only counts as a real confirmation when it is at least
 * MIN_REAL_CONFIRMATION_DAYS after joining. Employees whose probation ended long ago with no status are
 * "needs_status" (HR sets it once) — or, if they joined more than LEGACY_ASSUME_CONFIRMED_MONTHS ago,
 * they are treated as confirmed so nobody gets chased about years-old probations.
 */
import moment from "moment-timezone";

export const TZ = "Asia/Kolkata";
export const MIN_REAL_CONFIRMATION_DAYS = 60;
export const LEGACY_GRACE_DAYS = 60;           // ended < 60 days ago → still chased as "overdue"
export const LEGACY_ASSUME_CONFIRMED_MONTHS = 18;
export const DUE_SOON_DAYS = 30;

export type ProbationPhase =
    | "confirmed"        // done
    | "not_applicable"   // no probation (e.g. contractor), or no joining date
    | "on_probation"     // more than 30 days left
    | "due_soon"         // 0–30 days left
    | "overdue"          // ended, no decision yet
    | "needs_status";    // older record, ended long ago, status never recorded

export interface ProbationState {
    phase: ProbationPhase;
    end: Date | null;
    daysLeft: number | null;   // whole IST days from today to the end date (negative = ended)
    extended: boolean;
    legacy: boolean;           // no confirmationStatus recorded
    confirmedOn: Date | null;
}

const day = (d: any) => moment.tz(d, TZ).startOf("day");

/** Where this employee is in their probation, as of `now`. */
export function probationState(emp: any, months: number, now: Date = new Date()): ProbationState {
    const base: ProbationState = { phase: "not_applicable", end: null, daysLeft: null, extended: false, legacy: !emp?.confirmationStatus, confirmedOn: null };
    if (!emp) return base;
    const status = emp.confirmationStatus || null;
    const doj = emp.dateOfJoining ? day(emp.dateOfJoining) : null;
    const today = day(now);

    if (status === "confirmed") return { ...base, phase: "confirmed", end: emp.probationEndDate ? new Date(emp.probationEndDate) : null, confirmedOn: emp.dateOfConfirmation ? new Date(emp.dateOfConfirmation) : null };
    if (status === "not_applicable") return base;

    let end: moment.Moment | null = emp.probationEndDate ? day(emp.probationEndDate) : null;

    if (!status) {
        // A real confirmation date (well after joining) on an older record.
        const conf = emp.dateOfConfirmation ? day(emp.dateOfConfirmation) : null;
        const realConf = conf && (!doj || conf.diff(doj, "days") >= MIN_REAL_CONFIRMATION_DAYS);
        if (realConf && !conf!.isAfter(today)) return { ...base, phase: "confirmed", confirmedOn: conf!.toDate() };
        if (realConf && !end) end = conf; // a planned confirmation date in the future = the end of probation
    }
    if (!end) {
        if (!doj || !months) return base;
        end = doj.clone().add(months, "months");
    }
    const daysLeft = end.diff(today, "days");

    if (!status && daysLeft < -LEGACY_GRACE_DAYS) {
        const joinedLongAgo = doj && today.diff(doj, "months") >= LEGACY_ASSUME_CONFIRMED_MONTHS;
        if (joinedLongAgo) return { ...base, phase: "confirmed", end: end.toDate() };
        return { ...base, phase: "needs_status", end: end.toDate(), daysLeft };
    }
    const phase: ProbationPhase = daysLeft < 0 ? "overdue" : daysLeft <= DUE_SOON_DAYS ? "due_soon" : "on_probation";
    return { ...base, phase, end: end.toDate(), daysLeft, extended: status === "extended" };
}

/** End date while still on probation (null once confirmed / not applicable). */
export function probationEnd(emp: any, months: number, now: Date = new Date()): Date | null {
    const s = probationState(emp, months, now);
    return ["on_probation", "due_soon", "overdue", "needs_status"].includes(s.phase) ? s.end : null;
}

/** Joined within the last `days` days (and not in the future). */
export function joinedRecently(emp: any, days: number, now: Date = new Date()): boolean {
    if (!emp?.dateOfJoining) return false;
    const diff = day(now).diff(day(emp.dateOfJoining), "days");
    return diff >= 0 && diff <= days;
}

/**
 * Validate an HR decision. Returns the dates to save, or an error message.
 * - confirm: confirmation date (default: the probation end date), not before joining, not > 1 year ahead.
 * - extend: either a new end date or a number of months (1–12) added to the current end; must be after the current end.
 */
export function planDecision(
    input: { decision: string; confirmationDate?: string; newEndDate?: string; extendMonths?: number | string },
    ctx: { end: Date; dateOfJoining?: Date | null; now?: Date }
): { ok: true; decision: "confirm" | "extend" | "terminate"; confirmedOn?: Date; newEnd?: Date; months?: number } | { ok: false; error: string; field?: string } {
    const now = ctx.now || new Date();
    const d = input.decision;
    if (!["confirm", "extend", "terminate"].includes(d)) return { ok: false, error: "Choose confirm, extend or do not confirm.", field: "decision" };
    const parse = (v?: string) => (v && moment.tz(v, "YYYY-MM-DD", true, TZ).isValid() ? moment.tz(v, "YYYY-MM-DD", TZ).startOf("day") : null);
    const end = day(ctx.end);

    if (d === "confirm") {
        const c = input.confirmationDate ? parse(input.confirmationDate) : end;
        if (!c) return { ok: false, error: "Enter a valid confirmation date.", field: "confirmationDate" };
        if (ctx.dateOfJoining && c.isBefore(day(ctx.dateOfJoining))) return { ok: false, error: "The confirmation date can't be before the joining date.", field: "confirmationDate" };
        if (c.isAfter(day(now).add(1, "year"))) return { ok: false, error: "The confirmation date is more than a year away.", field: "confirmationDate" };
        return { ok: true, decision: "confirm", confirmedOn: c.toDate() };
    }
    if (d === "extend") {
        let newEnd: moment.Moment | null = null;
        let months: number | undefined;
        if (input.newEndDate) {
            newEnd = parse(input.newEndDate);
            if (!newEnd) return { ok: false, error: "Enter a valid new end date.", field: "newEndDate" };
        } else {
            months = Math.round(Number(input.extendMonths));
            if (!Number.isFinite(months) || months < 1 || months > 12) return { ok: false, error: "Extend by 1–12 months.", field: "extendMonths" };
            newEnd = end.clone().add(months, "months");
        }
        if (!newEnd.isAfter(end)) return { ok: false, error: "The new end date must be after the current end date.", field: "newEndDate" };
        if (!newEnd.isAfter(day(now))) return { ok: false, error: "The new end date must be in the future.", field: "newEndDate" };
        if (newEnd.isAfter(end.clone().add(12, "months"))) return { ok: false, error: "A probation can be extended by at most 12 months at a time.", field: "newEndDate" };
        return { ok: true, decision: "extend", newEnd: newEnd.toDate(), months: months ?? Math.max(1, Math.round(newEnd.diff(end, "months", true))) };
    }
    return { ok: true, decision: "terminate" };
}
