import moment from 'moment-timezone';
import BiometricLog from '../../models/biometricLogModel/biometricLog.model';
import BiometricDevice from '../../models/biometricDeviceModel/biometricDevice.model';
import AttendanceSettings from '../../models/attendanceSettingsModel/attendanceSettings.model';
import SpecialHoliday from '../../models/specialHolidayModel/specialHolidayModel';
import Employee from '../../models/employeeModel/employee.model';
import { findHolidayFor } from '../attendanceService';
import { createNotification } from '../notificationService';
import { getHrAccessDoc } from '../../middleware/hrAccess';
import { IST } from './punchTime';

/**
 * Is biometric data actually flowing? Surfaces the silent failure mode where
 * sync "succeeds" but the device never uploaded a day's punches.
 */

const DEVICE_SOURCES = ['sync', 'realtime', 'cloud'];

export async function getSyncHealth() {
    const settings: any = await AttendanceSettings.getSettings();
    const cloud = settings.esslCloud || {};
    const now = moment.tz(IST);
    const since = now.clone().subtract(13, 'days').startOf('day');

    const [latest, perDay, devices, holidays] = await Promise.all([
        BiometricLog.findOne({ source: { $in: DEVICE_SOURCES } }).sort({ punchTime: -1 }).select('punchTime createdAt source').lean() as any,
        BiometricLog.aggregate([
            { $match: { punchTime: { $gte: since.toDate() }, source: { $in: DEVICE_SOURCES } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$punchTime', timezone: IST } }, punches: { $sum: 1 }, people: { $addToSet: '$deviceUserId' } } },
            { $project: { punches: 1, people: { $size: '$people' } } },
        ]),
        BiometricDevice.find({ isActive: true }).select('name ip lastSyncAt lastSyncStatus lastSyncError').lean(),
        SpecialHoliday.find({ isDeleted: false }).lean(),
    ]);

    const workingDays: string[] = settings.rules?.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    const byDay = new Map((perDay as any[]).map((d) => [d._id, d]));
    const days: { date: string; punches: number; people: number; working: boolean; suspect: boolean }[] = [];
    for (let d = since.clone(); d.isSameOrBefore(now, 'day'); d.add(1, 'day')) {
        const key = d.format('YYYY-MM-DD');
        const working = workingDays.includes(d.format('dddd').toLowerCase()) && !findHolidayFor(d.toDate(), holidays as any[]);
        days.push({ date: key, punches: byDay.get(key)?.punches || 0, people: byDay.get(key)?.people || 0, working, suspect: false });
    }
    // A past working day with far fewer people punching than usual → probably not uploaded.
    const counts = days.filter((d) => d.working && d.date !== now.format('YYYY-MM-DD')).map((d) => d.people).sort((a, b) => a - b);
    const median = counts.length ? counts[Math.floor(counts.length / 2)] : 0;
    for (const d of days) {
        if (d.working && d.date !== now.format('YYYY-MM-DD') && median >= 3 && d.people < median * 0.2) d.suspect = true;
    }

    const lagMinutes = latest ? Math.round((Date.now() - new Date(latest.punchTime).getTime()) / 60000) : null;
    const lastSyncAgoMin = cloud.lastSyncTime ? Math.round((Date.now() - new Date(cloud.lastSyncTime).getTime()) / 60000) : null;
    const inWorkHours = workingDays.includes(now.format('dddd').toLowerCase()) && now.hour() >= 10 && now.hour() < 19 && !findHolidayFor(now.toDate(), holidays as any[]);

    let level: 'ok' | 'warn' | 'error' = 'ok';
    const issues: string[] = [];
    if (cloud.enabled && (cloud.errorStreak || 0) >= 3) { level = 'error'; issues.push(`eSSL Cloud failed ${cloud.errorStreak} times in a row: ${cloud.lastError || 'unknown error'}`); }
    else if (cloud.enabled && cloud.lastSyncStatus === 'failed') { level = 'warn'; issues.push(`Last eSSL Cloud sync failed: ${cloud.lastError || 'unknown error'}`); }
    if (inWorkHours && lagMinutes !== null && lagMinutes > 120) { level = 'error'; issues.push(`No punch received for ${Math.round(lagMinutes / 60)} h during working hours.`); }
    if (cloud.enabled && cloud.autoSyncEnabled && lastSyncAgoMin !== null && lastSyncAgoMin > Math.max(60, (cloud.syncIntervalMinutes || 15) * 4)) {
        if (level === 'ok') level = 'warn';
        issues.push(`Automatic sync hasn't run for ${lastSyncAgoMin} min — check CRON_BIOMETRIC_SYNC.`);
    }
    const suspectDays = days.filter((d) => d.suspect).map((d) => d.date);
    if (suspectDays.length) { if (level === 'ok') level = 'warn'; issues.push(`Very few punches on ${suspectDays.join(', ')} — use Resync for those dates.`); }

    return {
        level,
        issues,
        lastPunch: latest ? { at: latest.punchTime, receivedAt: latest.createdAt, source: latest.source, lagMinutes } : null,
        cloud: {
            enabled: !!cloud.enabled,
            autoSyncEnabled: !!cloud.autoSyncEnabled,
            lastSyncTime: cloud.lastSyncTime || null,
            lastSyncStatus: cloud.lastSyncStatus || 'idle',
            lastError: cloud.lastError || '',
            errorStreak: cloud.errorStreak || 0,
            syncedThrough: cloud.syncedThrough || null,
            lastCatchUpAt: cloud.lastCatchUpAt || null,
            catchUpDays: cloud.catchUpDays || 3,
        },
        devices,
        days,
        medianPeoplePerDay: median,
    };
}

/** Cron: notify Super Developer + HR once per incident (keyed per day). */
export async function runSyncHealthAlerts(): Promise<number> {
    const h = await getSyncHealth();
    if (h.level !== 'error') return 0;
    const settings: any = await AttendanceSettings.getSettings();
    const key = `${moment.tz(IST).format('YYYY-MM-DD')}:${h.issues[0]?.slice(0, 20)}`;
    if ((settings.esslCloud?.alertedFor || []).includes(key)) return 0;

    const [hr, superDevs] = await Promise.all([
        getHrAccessDoc(),
        Employee.find({ isDeleted: { $ne: true }, userRole: { $regex: /^super developer$/i } }).select('_id').lean(),
    ]);
    const ids = new Set<string>([...hr.members.map((m: any) => String(m.employeeId)), ...(superDevs as any[]).map((e) => String(e._id))]);
    await Promise.all([...ids].map((userId) => createNotification({
        userId, type: 'system',
        title: '⚠️ Biometric attendance sync needs attention',
        message: h.issues.join(' '),
        metadata: { type: 'biometric_health', link: '/super-admin/attendance' },
    }).catch(() => undefined)));
    await AttendanceSettings.updateOne({ _singleton: 'attendance_settings' }, { $push: { 'esslCloud.alertedFor': { $each: [key], $slice: -30 } } });
    return ids.size;
}
