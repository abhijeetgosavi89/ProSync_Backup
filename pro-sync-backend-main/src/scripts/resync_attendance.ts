/**
 * One-off repair of biometric attendance for a date range.
 *
 *   npx ts-node src/scripts/resync_attendance.ts --from 2026-09-01 --to 2026-09-29            # report only
 *   npx ts-node src/scripts/resync_attendance.ts --from 2026-09-01 --to 2026-09-29 --apply    # import missing punches + recalculate
 *   ... --apply --fix-shifted   # also move cloud punches that the old parser stored at the wrong time
 *
 * Report mode (default) writes nothing. It lists, per day, punches eSSL Cloud
 * has that the database doesn't, and stored cloud punches whose raw punch time
 * differs from what was saved (the old parser preferred DownloadDate).
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import moment from 'moment-timezone';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import { syncCloudAttendanceLogs } from '../services/esslCloudSyncService';
import { recalculateAllAttendanceForDateRange, markAbsentForDate } from '../services/attendanceService';
import { IST, parsePunchRow, istDaysBetween } from '../services/biometric/punchTime';

dotenv.config();

const arg = (name: string) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > -1 ? process.argv[i + 1] : undefined;
};
const APPLY = process.argv.includes('--apply');
const FIX_SHIFTED = process.argv.includes('--fix-shifted');

async function main() {
    const from = moment.tz(arg('from') || '', 'YYYY-MM-DD', true, IST);
    const to = moment.tz(arg('to') || moment.tz(IST).format('YYYY-MM-DD'), 'YYYY-MM-DD', true, IST);
    if (!from.isValid() || !to.isValid() || to.isBefore(from)) {
        console.log('Usage: --from YYYY-MM-DD --to YYYY-MM-DD [--apply] [--fix-shifted]');
        process.exit(1);
    }
    if (to.diff(from, 'days') > 62) { console.log('At most 62 days per run.'); process.exit(1); }
    await mongoose.connect(process.env.DB_URI_PROD || '');
    const days = istDaysBetween(from.toDate(), to.toDate());
    console.log(`\n${APPLY ? 'APPLY' : 'REPORT ONLY'} · ${days[0]} → ${days[days.length - 1]} (${days.length} days)\n`);

    // 1. What does the cloud have that we don't?
    const cloud = await syncCloudAttendanceLogs({ fromDate: `${days[0]} 00:00`, toDate: `${days[days.length - 1]} 23:59`, dryRun: true });
    console.log(`eSSL Cloud rows: ${cloud.totalFetched} · time field used: ${JSON.stringify(cloud.timeFields)} · unreadable: ${cloud.skippedUnparsed} ${cloud.unparsedSamples.join(' ')}`);
    const stored: any[] = await BiometricLog.find({ punchTime: { $gte: from.clone().startOf('day').toDate(), $lte: to.clone().endOf('day').toDate() } })
        .select('deviceUserId punchTime source rawData deviceIp').lean();
    const have = new Set(stored.map((l) => `${String(l.deviceUserId).trim().toLowerCase()}|${Math.round(new Date(l.punchTime).getTime() / 60000)}`));
    const missingByDay = new Map<string, number>();
    for (const r of cloud.dryRunRows || []) {
        const t = moment.tz(r.punchTimeIst, IST);
        const minute = Math.round(t.valueOf() / 60000);
        const k = (m: number) => `${String(r.deviceUserId).trim().toLowerCase()}|${m}`;
        if (!have.has(k(minute)) && !have.has(k(minute - 1)) && !have.has(k(minute + 1))) {
            const d = t.format('YYYY-MM-DD');
            missingByDay.set(d, (missingByDay.get(d) || 0) + 1);
        }
    }
    console.log('\nPunches in eSSL Cloud but missing from ProSync:');
    for (const d of cloud.perDay) console.log(`  ${d.date}  cloud=${String(d.fetched).padStart(4)}  missing=${String(missingByDay.get(d.date) || 0).padStart(4)}${d.error ? `  ERROR ${d.error}` : ''}`);

    // 2. Cloud rows stored at the wrong time by the old parser.
    const shifted = stored
        .filter((l) => l.source === 'cloud' && l.rawData && typeof l.rawData === 'object')
        .map((l) => ({ l, real: parsePunchRow(l.rawData).time }))
        .filter((x) => x.real && Math.abs(x.real.getTime() - new Date(x.l.punchTime).getTime()) > 60_000);
    console.log(`\nStored cloud punches with a different raw punch time: ${shifted.length}`);
    for (const x of shifted.slice(0, 20)) {
        console.log(`  user ${x.l.deviceUserId}: stored ${moment.tz(x.l.punchTime, IST).format('YYYY-MM-DD HH:mm')} → real ${moment.tz(x.real, IST).format('YYYY-MM-DD HH:mm')}`);
    }
    if (shifted.length > 20) console.log(`  … and ${shifted.length - 20} more`);

    if (!APPLY) {
        console.log('\nNothing written. Re-run with --apply (and --fix-shifted to move the rows above).');
        await mongoose.disconnect();
        return;
    }

    // 3. Fix shifted rows first, so the import below doesn't create a second copy.
    if (FIX_SHIFTED && shifted.length) {
        let moved = 0, removed = 0;
        for (const x of shifted) {
            const clash = await BiometricLog.exists({ deviceUserId: x.l.deviceUserId, deviceIp: x.l.deviceIp, punchTime: x.real });
            if (clash) { await BiometricLog.deleteOne({ _id: x.l._id }); removed++; }
            else { await BiometricLog.updateOne({ _id: x.l._id }, { $set: { punchTime: x.real } }); moved++; }
        }
        console.log(`\nShifted rows: ${moved} moved to their real time, ${removed} duplicates removed.`);
    }

    // 4. Import everything missing (idempotent), then recalculate the whole range.
    const res = await syncCloudAttendanceLogs({ fromDate: `${days[0]} 00:00`, toDate: `${days[days.length - 1]} 23:59` });
    console.log(`\nImported ${res.newLogsSaved} new punch(es).`);
    const recalc = await recalculateAllAttendanceForDateRange(days[0], days[days.length - 1]);
    for (const d of days) await markAbsentForDate(moment.tz(d, IST).toDate());
    console.log(`Recalculated ${recalc.totalRecordsCalculated} employee-day(s) for ${recalc.totalEmployees} employee(s).`);
    await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
