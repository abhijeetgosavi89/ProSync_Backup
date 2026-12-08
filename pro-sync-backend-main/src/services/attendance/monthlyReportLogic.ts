/**
 * Monthly biometric attendance report (HR's "Design Team - <Month>" sheet) — pure rules, unit-tested.
 *
 * Which days become columns: the days the office actually worked. A normal working day is in when
 * enough people punched (so a break like Diwali week, or days whose punches were never synced, drop
 * out); a weekly off / holiday is in when many people worked on it (e.g. working Saturdays).
 * HR can still tick days in or out before downloading.
 */
import moment from "moment-timezone";

export const TZ = "Asia/Kolkata";
export const WORKED_DAY_MIN_PCT = 30;   // weekly off / holiday counts as a working day when ≥ 30% punched
export const OPEN_DAY_MIN_PCT = 10;     // a normal working day needs ≥ 10% punches to count

export interface DayStat {
    date: string;          // YYYY-MM-DD (IST)
    punched: number;       // employees with at least one punch
    off: number;           // records marked weekend / holiday / weekly-off work
    records: number;
}

export interface PlannedDay {
    date: string;
    weekday: string;
    punched: number;
    punchedPct: number;
    off: boolean;
    holiday?: string;
    future: boolean;
    selected: boolean;
    reason: string;
}

/** Suggested day columns for a period. */
export function planDays(input: { from: string; to: string; stats: DayStat[]; holidays: { date: string; name: string }[]; headcount: number; today?: string }): PlannedDay[] {
    const today = input.today || moment.tz(TZ).format("YYYY-MM-DD");
    const byDate = new Map(input.stats.map((s) => [s.date, s]));
    const hol = new Map(input.holidays.map((h) => [h.date, h.name]));
    const out: PlannedDay[] = [];
    const end = moment.tz(input.to, "YYYY-MM-DD", TZ);
    for (let d = moment.tz(input.from, "YYYY-MM-DD", TZ); !d.isAfter(end, "day"); d.add(1, "day")) {
        const date = d.format("YYYY-MM-DD");
        const s = byDate.get(date);
        const punched = s?.punched || 0;
        const pct = input.headcount ? Math.round((punched / input.headcount) * 100) : 0;
        const holiday = hol.get(date);
        // Off: holiday, Sunday, or most records for the day say weekend/holiday.
        const off = !!holiday || d.day() === 0 || (!!s && s.records > 0 && s.off / s.records >= 0.5);
        const future = date > today;
        let selected = false;
        let reason: string;
        if (future) reason = "In the future";
        else if (off && pct >= WORKED_DAY_MIN_PCT) { selected = true; reason = `${holiday ? `Holiday (${holiday})` : "Weekly off"} — ${pct}% worked`; }
        else if (off) reason = holiday ? `Holiday — ${holiday}` : d.day() === 0 ? "Sunday" : "Weekly off";
        else if (pct >= OPEN_DAY_MIN_PCT) { selected = true; reason = `Working day — ${pct}% punched`; }
        else reason = punched ? `Only ${punched} punched — office closed or punches not synced` : "No punches — office closed or punches not synced";
        out.push({ date, weekday: d.format("ddd"), punched, punchedPct: pct, off, holiday, future, selected, reason });
    }
    return out;
}

/** Leave value for one employee on one day: Full Day = 1, Half Day = 0.5, Short Leave = 0. */
export function leaveValue(leaves: { from: Date | string; to: Date | string; durationType?: string }[], date: string): number {
    let v = 0;
    for (const l of leaves) {
        const a = moment.tz(l.from, TZ).format("YYYY-MM-DD");
        const b = moment.tz(l.to, TZ).format("YYYY-MM-DD");
        if (date < a || date > b) continue;
        const t = String(l.durationType || "Full Day").toLowerCase();
        v = Math.max(v, t.startsWith("half") ? 0.5 : t.startsWith("short") ? 0 : 1);
    }
    return v;
}

/** Excel time-of-day (fraction of a day) in India time. */
export function excelTime(d: Date | string | null | undefined): number | null {
    if (!d) return null;
    const m = moment.tz(d, TZ);
    if (!m.isValid()) return null;
    return (m.hours() * 3600 + m.minutes() * 60 + m.seconds()) / 86400;
}

/** In / out for a day: out only when there is a second, later punch. */
export function inOut(rec: { firstPunch?: any; lastPunch?: any; totalPunches?: number } | undefined): { in: number | null; out: number | null } {
    if (!rec?.firstPunch) return { in: null, out: null };
    const first = excelTime(rec.firstPunch);
    const last = excelTime(rec.lastPunch);
    const hasOut = !!rec.lastPunch && (rec.totalPunches ?? 2) >= 2 && new Date(rec.lastPunch).getTime() > new Date(rec.firstPunch).getTime();
    return { in: first, out: hasOut ? last : null };
}

/** Column letter for a 1-based index. */
export function col(n: number): string {
    let s = "";
    while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
}

/**
 * The summary formulas for one row (same logic as HR's template). `first`/`last` are the first In and
 * last Out column letters; leave flags run from `leaveFirst` to `leaveLast`.
 * Averages skip days without a punch (the template's FILTER counted blanks as 00:00).
 */
export function rowFormulas(r: number, a: { first: string; last: string; inAvg: string; outAvg: string; late: string; leaveFirst: string; leaveLast: string; lateFrom: string; lateTo: string }) {
    const rng = `${a.first}${r}:${a.last}${r}`;
    const parity = (p: 0 | 1) => `--(MOD(COLUMN(${rng})-COLUMN($${a.first}$${r}),2)=${p})`;
    const avg = (p: 0 | 1) => `IFERROR(SUMPRODUCT(${parity(p)},--ISNUMBER(${rng}),${rng})/SUMPRODUCT(${parity(p)},--ISNUMBER(${rng})),"")`;
    return {
        avgIn: avg(0),
        avgOut: avg(1),
        workHours: `IF(OR(${a.inAvg}${r}="",${a.outAvg}${r}=""),"",${a.outAvg}${r}-${a.inAvg}${r})`,
        lateMarks: `SUMPRODUCT((MOD(COLUMN(${rng})-COLUMN(${a.first}${r}),2)=0)*(${rng}>=${a.lateFrom})*(${rng}<=${a.lateTo}))`,
        latePct: `IFERROR((${a.late}${r}/COUNT($${a.first}$1:$${a.last}$1))*100,0)`,
        leaves: `SUM(${a.leaveFirst}${r}:${a.leaveLast}${r})`,
    };
}

/** "08:45" + 1 minute → Excel TIME(8,46,0): late from one minute after the shift start (plus grace). */
export function lateFromTime(shiftStart = "08:45", graceMinutes = 0): string {
    const [h, m] = String(shiftStart).split(":").map((x) => Number(x) || 0);
    const total = h * 60 + m + Math.max(0, Number(graceMinutes) || 0) + 1;
    return `TIME(${Math.floor(total / 60)},${total % 60},0)`;
}
