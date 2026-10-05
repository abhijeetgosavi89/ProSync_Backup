import moment, { isMoment } from 'moment-timezone';

/**
 * Punch-time parsing shared by the device pull, real-time listener and eSSL
 * Cloud sync. Biometric devices record *wall-clock* time with no zone, and the
 * office is in India, so a bare timestamp always means IST. A value that
 * carries an explicit offset/Z is an absolute instant and is kept as such.
 *
 * Parsing is strict: an unrecognised string returns null (and is reported by
 * the caller) instead of falling back to `new Date(string)`, which depends on
 * the server's timezone and reads 05/09 as May 9th.
 */

export const IST = 'Asia/Kolkata';

/** Wall-clock formats seen from eSSL / eTimeTrackLite / ZK exports. Day-first before month-first. */
const WALL_FORMATS = [
    'YYYY-MM-DD HH:mm:ss',
    'YYYY-MM-DD HH:mm',
    'YYYY-MM-DDTHH:mm:ss',
    'YYYY-MM-DDTHH:mm:ss.SSS',
    'YYYY-MM-DDTHH:mm',
    'YYYY/MM/DD HH:mm:ss',
    'YYYY/MM/DD HH:mm',
    'DD-MM-YYYY HH:mm:ss',
    'DD-MM-YYYY HH:mm',
    'DD/MM/YYYY HH:mm:ss',
    'DD/MM/YYYY HH:mm',
    'DD-MMM-YYYY HH:mm:ss',
    'DD-MMM-YYYY HH:mm',
    'DD MMM YYYY HH:mm:ss',
    'DD-MM-YYYY hh:mm:ss A',
    'DD/MM/YYYY hh:mm:ss A',
    'YYYY-MM-DD hh:mm:ss A',
];

/** US-style .NET default (M/D/YYYY h:mm:ss AM). Only used when the AM/PM marker is present. */
const DOTNET_US_FORMATS = ['M/D/YYYY h:mm:ss A', 'M/D/YYYY h:mm A'];

const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

/** Parse a single punch timestamp value. Returns null if it can't be read unambiguously. */
export function parsePunchValue(value: unknown): Date | null {
    if (value === null || value === undefined || value === '') return null;

    if (isMoment(value)) return value.isValid() ? value.toDate() : null;

    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        // zk-attendance-sdk builds the Date with the device's wall digits in UTC fields
        // (11:30 on the device → 11:30Z). Re-read those digits as IST.
        const d = value;
        return moment.tz({
            year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate(),
            hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(),
        }, IST).toDate();
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
        // Epoch values are absolute instants.
        return new Date(value < 1e12 ? value * 1000 : value);
    }

    if (typeof value === 'object' && value !== null && '$date' in (value as object)) {
        return parsePunchValue((value as { $date?: unknown }).$date);
    }

    if (typeof value !== 'string') return null;
    const s = value.trim().replace(/\s+/g, ' ');
    if (!s) return null;

    // "/Date(1695889140000)/" (.NET JSON)
    const msDate = /^\/Date\((-?\d+)([+-]\d{4})?\)\/$/.exec(s);
    if (msDate) return new Date(Number(msDate[1]));

    // Explicit offset → absolute instant.
    if (HAS_OFFSET.test(s)) {
        const m = moment.parseZone(s, moment.ISO_8601, true);
        return m.isValid() ? m.toDate() : null;
    }

    const wall = moment.tz(s, WALL_FORMATS, true, IST);
    if (wall.isValid()) return wall.toDate();

    if (/\b(AM|PM)\b/i.test(s)) {
        const us = moment.tz(s, DOTNET_US_FORMATS, true, IST);
        if (us.isValid()) return us.toDate();
    }
    return null;
}

/**
 * Field priority for a cloud/export row. `DownloadDate` is when the cloud
 * RECEIVED the punch — using it first stamped late uploads with the upload
 * time (and collapsed several punches into one), so it is the last resort.
 */
const ROW_TIME_FIELDS = ['PunchDate', 'LogDate', 'PunchTime', 'LogTime', 'AttendanceDate', 'recordTime', 'timestamp', 'date', 'DownloadDate'];

export function parsePunchRow(row: Record<string, any>): { time: Date | null; field: string | null; raw: unknown } {
    // Some exports split date and time into two columns.
    if (row?.LogDate && row?.LogTime && !String(row.LogDate).includes(':')) {
        const t = parsePunchValue(`${row.LogDate} ${row.LogTime}`);
        if (t) return { time: t, field: 'LogDate+LogTime', raw: `${row.LogDate} ${row.LogTime}` };
    }
    for (const f of ROW_TIME_FIELDS) {
        const v = row?.[f];
        if (v === undefined || v === null || v === '') continue;
        return { time: parsePunchValue(v), field: f, raw: v };
    }
    return { time: null, field: null, raw: undefined };
}

/** IST calendar date (YYYY-MM-DD) of an instant. */
export const istDay = (d: Date | string | moment.Moment) => moment.tz(d, IST).format('YYYY-MM-DD');

/** Every IST calendar day from `from` to `to` inclusive. */
export function istDaysBetween(from: Date | string, to: Date | string): string[] {
    const out: string[] = [];
    const cur = moment.tz(from, IST).startOf('day');
    const end = moment.tz(to, IST).startOf('day');
    while (cur.isSameOrBefore(end) && out.length < 400) {
        out.push(cur.format('YYYY-MM-DD'));
        cur.add(1, 'day');
    }
    return out;
}

/**
 * Collapse near-duplicate punches (same person, ≤ windowSec apart), e.g. the
 * same punch stored once from the LAN device and once from eSSL Cloud, or a
 * double tap. Input must be sorted by time; keeps the first of each cluster.
 */
export function dedupePunches<T extends { punchTime: Date | string }>(sorted: T[], windowSec = 60): T[] {
    const out: T[] = [];
    let lastKept = -Infinity;
    for (const p of sorted) {
        const t = new Date(p.punchTime).getTime();
        if (t - lastKept <= windowSec * 1000) continue;
        out.push(p);
        lastKept = t;
    }
    return out;
}

/**
 * Cloud fetch window for an incremental run: from a little before the
 * watermark (overlap is free — inserts are idempotent) but never later than
 * yesterday 00:00 IST (so late uploads for yesterday are always re-asked),
 * and never older than `maxDays` (a long outage catches up to that limit).
 */
export function incrementalWindow(syncedThrough: Date | null | undefined, now: Date, { overlapHours = 2, maxDays = 3 } = {}) {
    const nowIst = moment.tz(now, IST);
    const yesterdayStart = nowIst.clone().subtract(1, 'day').startOf('day');
    const floor = nowIst.clone().subtract(maxDays - 1, 'days').startOf('day');
    let from = syncedThrough ? moment.tz(syncedThrough, IST).subtract(overlapHours, 'hours') : yesterdayStart.clone();
    if (from.isAfter(yesterdayStart)) from = yesterdayStart.clone();
    if (from.isBefore(floor)) from = floor.clone();
    return { from: from.toDate(), to: now };
}
