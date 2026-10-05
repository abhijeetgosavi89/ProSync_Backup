/**
 * READ-ONLY attendance/biometric diagnosis for one employee.
 *
 *   npx ts-node src/scripts/diagnose_attendance.ts --employee "Abhijeet" --from 2026-09-25 --to 2026-09-29
 *   (add --no-cloud to skip the eSSL Cloud dry-run fetch)
 *
 * Prints stored punches (with the raw time fields the cloud sent), the
 * attendance records, the sync state, and what eSSL Cloud returns for the
 * range RIGHT NOW. Nothing is written to the database.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import moment from 'moment-timezone';
import Employee from '../models/employeeModel/employee.model';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import RawBiometricLog from '../models/biometricLogModel/rawBiometricLog.model';
import AttendanceRecord from '../models/attendanceModel/attendanceRecord.model';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import BiometricDevice from '../models/biometricDeviceModel/biometricDevice.model';
import { syncCloudAttendanceLogs } from '../services/esslCloudSyncService';
import { IST, parsePunchRow } from '../services/biometric/punchTime';

dotenv.config();

const arg = (name: string, def?: string) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > -1 ? process.argv[i + 1] : def;
};
const fmt = (d: any) => (d ? moment.tz(d, IST).format('YYYY-MM-DD HH:mm:ss') : '—');
const TIME_KEYS = ['PunchDate', 'LogDate', 'LogTime', 'PunchTime', 'DownloadDate', 'recordTime', 'timestamp'];

async function main() {
    const who = arg('employee');
    const from = moment.tz(arg('from', moment.tz(IST).subtract(4, 'days').format('YYYY-MM-DD'))!, 'YYYY-MM-DD', true, IST).startOf('day');
    const to = moment.tz(arg('to', moment.tz(IST).format('YYYY-MM-DD'))!, 'YYYY-MM-DD', true, IST).endOf('day');
    if (!who || !from.isValid() || !to.isValid()) {
        console.log('Usage: --employee "<name or email>" --from YYYY-MM-DD --to YYYY-MM-DD [--no-cloud]');
        process.exit(1);
    }

    await mongoose.connect(process.env.DB_URI_PROD || '');
    const rx = new RegExp(who.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const emps: any[] = await Employee.find({ $or: [{ firstName: rx }, { lastName: rx }, { email: rx }] }).select('firstName lastName email biometricId isDeleted').lean();
    if (!emps.length) { console.log('No employee matched.'); process.exit(1); }
    if (emps.length > 1) console.log(`Matched ${emps.length}; using the first: ${emps.map((e) => `${e.firstName} ${e.lastName}`).join(', ')}`);
    const emp = emps[0];
    const bio = String(emp.biometricId || '').trim();
    console.log(`\n=== ${emp.firstName} ${emp.lastName} · biometricId=${bio || '(none)'} · ${from.format('YYYY-MM-DD')} → ${to.format('YYYY-MM-DD')} ===`);

    const window = { $gte: from.toDate(), $lte: to.toDate() };
    // Also look 1 day either side, to spot punches stored on the wrong day.
    const wide = { $gte: from.clone().subtract(1, 'day').toDate(), $lte: to.clone().add(1, 'day').toDate() };

    console.log('\n--- biometriclogs (stored punches; ± 1 day) ---');
    const logs: any[] = await BiometricLog.find({ $or: [{ deviceUserId: bio }, { employeeId: emp._id }], punchTime: wide }).sort({ punchTime: 1 }).lean();
    for (const l of logs) {
        const raw = l.rawData || {};
        const rawTimes = TIME_KEYS.filter((k) => raw[k] !== undefined).map((k) => `${k}=${JSON.stringify(raw[k])}`).join(' ');
        const reparsed = raw && Object.keys(raw).length ? parsePunchRow(raw).time : null;
        const shifted = reparsed && Math.abs(reparsed.getTime() - new Date(l.punchTime).getTime()) > 60_000;
        console.log(`${fmt(l.punchTime)}  src=${l.source}  dev=${l.deviceIp}  ${l.employeeId ? 'mapped' : 'UNMAPPED'}  stored=${fmt(l.createdAt)}  ${rawTimes}${shifted ? `  ⚠ raw punch time is ${fmt(reparsed)}` : ''}`);
    }
    if (!logs.length) console.log('(none)');

    console.log('\n--- rawbiometriclogs (archive) ---');
    const raws: any[] = await RawBiometricLog.find({ deviceUserId: bio, punchTime: wide }).sort({ punchTime: 1 }).select('punchTime deviceIp source').lean();
    console.log(raws.length ? raws.map((r) => `${fmt(r.punchTime)} ${r.deviceIp}`).join('\n') : '(none)');

    console.log('\n--- attendance records ---');
    const recs: any[] = await AttendanceRecord.find({ employeeId: emp._id, date: window }).sort({ date: 1 }).select('date status firstPunch lastPunch totalPunches workedDisplay lastCalculatedAt').lean();
    for (const r of recs) console.log(`${moment.tz(r.date, IST).format('YYYY-MM-DD ddd')}  ${r.status.padEnd(12)} first=${fmt(r.firstPunch)} last=${fmt(r.lastPunch)} punches=${r.totalPunches ?? '?'} worked=${r.workedDisplay} calc=${fmt(r.lastCalculatedAt)}`);

    console.log('\n--- sync state ---');
    const s: any = await AttendanceSettings.getSettings();
    const c = s.esslCloud || {};
    console.log(`eSSL Cloud: enabled=${c.enabled} auto=${c.autoSyncEnabled} every=${c.syncIntervalMinutes}m last=${fmt(c.lastSyncTime)} status=${c.lastSyncStatus} records=${c.lastRecordCount} syncedThrough=${fmt(c.syncedThrough)} errorStreak=${c.errorStreak ?? 0} error="${c.lastError || ''}"`);
    const devs: any[] = await BiometricDevice.find({}).select('name ip isActive lastSyncAt lastSyncStatus lastSyncError').lean();
    for (const d of devs) console.log(`Device ${d.name} ${d.ip} active=${d.isActive} last=${fmt(d.lastSyncAt)} ${d.lastSyncStatus} ${d.lastSyncError || ''}`);
    console.log(`CRON_ENABLED=${process.env.CRON_ENABLED} CRON_BIOMETRIC_SYNC=${process.env.CRON_BIOMETRIC_SYNC} CRON_ATTENDANCE_FINALIZATION=${process.env.CRON_ATTENDANCE_FINALIZATION}`);

    if (!process.argv.includes('--no-cloud') && c.enabled) {
        console.log('\n--- eSSL Cloud NOW (dry run, nothing saved) ---');
        try {
            const r = await syncCloudAttendanceLogs({ fromDate: from.toDate(), toDate: to.toDate(), dryRun: true, onlyDeviceUserIds: bio ? [bio] : undefined });
            console.log(`Per day: ${r.perDay.map((d) => `${d.date}=${d.fetched}${d.error ? ` (ERROR ${d.error})` : ''}`).join(', ')}`);
            console.log(`Time field used: ${JSON.stringify(r.timeFields)}  unreadable: ${r.skippedUnparsed} ${r.unparsedSamples.join(' ')}`);
            const storedKeys = new Set(logs.map((l) => new Date(l.punchTime).getTime()));
            for (const row of r.dryRunRows || []) {
                const t = moment.tz(row.punchTimeIst, IST).valueOf();
                const inDb = storedKeys.has(t);
                const rawTimes = TIME_KEYS.filter((k) => row.raw[k] !== undefined).map((k) => `${k}=${JSON.stringify(row.raw[k])}`).join(' ');
                console.log(`${row.punchTimeIst} (from ${row.usedField})  ${inDb ? 'in DB' : '❌ MISSING FROM DB'}  ${rawTimes}${row.raw._cols ? `  cols=${JSON.stringify(row.raw._cols)}` : ''}`);
            }
            if (!(r.dryRunRows || []).length) console.log('(eSSL Cloud returned no rows for this person in the range)');
        } catch (e: any) {
            console.log(`Cloud fetch failed: ${e.message}`);
        }
    }

    await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
