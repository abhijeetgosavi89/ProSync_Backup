/**
 * QuickBase sync working hours. Outside the window the scheduled sync and the automations do nothing
 * (no tasks are picked from QuickBase or added to ProSync); the first run after the window opens catches up,
 * because the sync always continues from its last saved position. "Sync now" in Settings ignores the window.
 * Pure functions — unit tested.
 */
import moment from "moment-timezone";

export interface SyncWindow {
    enabled: boolean;
    start: string;     // "HH:mm"
    end: string;       // "HH:mm" (exclusive)
    timezone: string;  // IANA zone, e.g. "Asia/Kolkata"
}

export const DEFAULT_SYNC_WINDOW: SyncWindow = { enabled: true, start: "06:00", end: "18:00", timezone: "Asia/Kolkata" };

const HM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
export const minutesOf = (hm: string): number | null => {
    const m = HM.exec(String(hm || "").trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const pad = (n: number) => String(n).padStart(2, "0");
const hm = (mins: number) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;

/** Fills gaps with the defaults and fixes anything unusable, so a bad value never stops or floods the sync. */
export function resolveWindow(w?: Partial<SyncWindow> | null): SyncWindow {
    const s = minutesOf(w?.start as string);
    const e = minutesOf(w?.end as string);
    const tz = w?.timezone && moment.tz.zone(String(w.timezone)) ? String(w.timezone) : DEFAULT_SYNC_WINDOW.timezone;
    if (s === null || e === null || s === e) return { ...DEFAULT_SYNC_WINDOW, enabled: w?.enabled !== false, timezone: tz };
    return { enabled: w?.enabled !== false, start: hm(s), end: hm(e), timezone: tz };
}

/** Validates a Settings update. Throws a 400-style error with a readable message. */
export function validateWindowPatch(p: any, current: SyncWindow): SyncWindow {
    const bad = (msg: string) => Object.assign(new Error(msg), { status: 400 });
    const next = { ...current };
    if (p?.enabled !== undefined) next.enabled = !!p.enabled;
    if (p?.start !== undefined) { if (minutesOf(p.start) === null) throw bad("Start time must look like 06:00"); next.start = hm(minutesOf(p.start)!); }
    if (p?.end !== undefined) { if (minutesOf(p.end) === null) throw bad("End time must look like 18:00"); next.end = hm(minutesOf(p.end)!); }
    if (p?.timezone !== undefined) { if (!moment.tz.zone(String(p.timezone))) throw bad("Unknown time zone"); next.timezone = String(p.timezone); }
    if (next.start === next.end) throw bad("Start and end time can't be the same");
    return next;
}

/** True when the sync may run now. A window that wraps midnight (e.g. 22:00–06:00) works too. */
export function inSyncWindow(w: Partial<SyncWindow> | null | undefined, now: Date | number = Date.now()): boolean {
    const win = resolveWindow(w);
    if (!win.enabled) return true;
    const t = moment.tz(now, win.timezone);
    const cur = t.hours() * 60 + t.minutes();
    const s = minutesOf(win.start)!, e = minutesOf(win.end)!;
    return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

/** Minutes since the window opened (0 at the opening minute); null when the window is off or closed. */
export function minutesIntoWindow(w: Partial<SyncWindow> | null | undefined, now: Date | number = Date.now()): number | null {
    const win = resolveWindow(w);
    if (!win.enabled || !inSyncWindow(win, now)) return null;
    const t = moment.tz(now, win.timezone);
    const cur = t.hours() * 60 + t.minutes();
    const s = minutesOf(win.start)!;
    return (cur - s + 1440) % 1440;
}

/** The next time the window opens (null when the window is off or already open). */
export function nextWindowOpen(w: Partial<SyncWindow> | null | undefined, now: Date | number = Date.now()): Date | null {
    const win = resolveWindow(w);
    if (!win.enabled || inSyncWindow(win, now)) return null;
    const t = moment.tz(now, win.timezone);
    const s = minutesOf(win.start)!;
    const open = t.clone().startOf("day").add(s, "minutes");
    if (!open.isAfter(t)) open.add(1, "day");
    return open.toDate();
}

/** Human line for Settings: "Runs 06:00–18:00 (Asia/Kolkata) · paused now, resumes 06:00 tomorrow". */
export function windowSummary(w: Partial<SyncWindow> | null | undefined, now: Date | number = Date.now()): string {
    const win = resolveWindow(w);
    if (!win.enabled) return "Runs around the clock";
    const base = `Runs ${win.start}–${win.end} (${win.timezone})`;
    const next = nextWindowOpen(win, now);
    if (!next) return `${base} · running now`;
    const t = moment.tz(next, win.timezone);
    const today = moment.tz(now, win.timezone).isSame(t, "day");
    return `${base} · paused now, resumes ${t.format("HH:mm")} ${today ? "today" : "tomorrow"}`;
}
