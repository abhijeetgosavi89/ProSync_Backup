import axios from 'axios';
import { XMLParser } from 'fast-xml-parser';
import moment from 'moment-timezone';
import mongoose from 'mongoose';
import SpecialHoliday from '../models/specialHolidayModel/specialHolidayModel';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import RawBiometricLog from '../models/biometricLogModel/rawBiometricLog.model';
import Employee from '../models/employeeModel/employee.model';
import * as attendanceService from './attendanceService';
import { IST, parsePunchRow, istDaysBetween, incrementalWindow } from './biometric/punchTime';

const xmlParser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    trimValues: true
});

/**
 * Build SOAP Envelope for GetTransactionsLog
 */
function buildGetTransactionsLogEnvelope(
    fromDateTime: string,
    toDateTime: string,
    username: string,
    password: string,
    serialNumber: string = ''
): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <GetTransactionsLog xmlns="http://tempuri.org/">
      <FromDateTime>${fromDateTime}</FromDateTime>
      <ToDateTime>${toDateTime}</ToDateTime>
      <SerialNumber>${serialNumber}</SerialNumber>
      <UserName>${username}</UserName>
      <UserPassword>${password}</UserPassword>
      <strDataList></strDataList>
    </GetTransactionsLog>
  </soap:Body>
</soap:Envelope>`;
}

/**
 * 🧪 Test connection to eSSL Cloud WebAPIService
 */
/** The settings API only ever returns a mask — treat it as "use the stored password". */
const realPassword = (p?: string) => (p && p !== '••••••••' ? p : undefined);

export async function testCloudConnection(credentials?: {
    apiUrl?: string;
    username?: string;
    password?: string;
    serialNumber?: string;
}): Promise<{ success: boolean; message: string; latencyMs: number }> {
    const startTime = Date.now();
    try {
        const settings = await AttendanceSettings.getSettings();
        const apiUrl = credentials?.apiUrl || settings.esslCloud?.apiUrl || 'http://esslcloud.com/Stepron/WebAPIService.asmx';
        const username = credentials?.username || settings.esslCloud?.username || process.env.ESSL_USERNAME || '';
        const password = realPassword(credentials?.password) || settings.esslCloud?.password || process.env.ESSL_PASSWORD || '';
        const serialNumber = credentials?.serialNumber || settings.esslCloud?.serialNumber || process.env.ESSL_SERIAL_NUMBER || '';

        const now = moment().tz('Asia/Kolkata');
        const fromStr = now.clone().startOf('day').format('YYYY-MM-DD HH:mm');
        const toStr = now.clone().endOf('day').format('YYYY-MM-DD HH:mm');

        const envelope = buildGetTransactionsLogEnvelope(fromStr, toStr, username, password, serialNumber);

        const response = await axios.post(apiUrl, envelope, {
            headers: {
                'Content-Type': 'text/xml; charset=utf-8',
                'SOAPAction': 'http://tempuri.org/GetTransactionsLog'
            },
            timeout: 15000
        });

        const latencyMs = Date.now() - startTime;
        const responseData = String(response.data || '');

        if (responseData.includes('Unathorised User')) {
            return {
                success: false,
                message: 'eSSL Cloud rejected credentials: Unauthorised User. Please verify username and password.',
                latencyMs
            };
        }

        if (responseData.includes('faultstring')) {
            const faultMatch = responseData.match(/<faultstring>(.*?)<\/faultstring>/i);
            const fault = faultMatch ? faultMatch[1] : 'SOAP Fault returned by eSSL server';
            return {
                success: false,
                message: `eSSL Server Error: ${fault}`,
                latencyMs
            };
        }

        const countMatch = responseData.match(/Logs Count:(\d+)/i);
        const countMsg = countMatch ? ` (${countMatch[1]} logs active today)` : '';

        return {
            success: true,
            message: `Connection successful! eSSL Cloud responded in ${latencyMs}ms${countMsg}.`,
            latencyMs
        };
    } catch (error: any) {
        const latencyMs = Date.now() - startTime;
        return {
            success: false,
            message: `Failed to connect to eSSL Cloud: ${error.response?.data ? String(error.response.data).substring(0, 200) : error.message}`,
            latencyMs
        };
    }
}

type CloudCreds = { apiUrl: string; username: string; password: string; serialNumber: string };

async function resolveCreds(options?: { apiUrl?: string; username?: string; password?: string; serialNumber?: string }): Promise<{ creds: CloudCreds; settings: any }> {
    const settings = await AttendanceSettings.getSettings();
    return {
        settings,
        creds: {
            apiUrl: options?.apiUrl || settings.esslCloud?.apiUrl || 'http://esslcloud.com/Stepron/WebAPIService.asmx',
            username: options?.username || settings.esslCloud?.username || process.env.ESSL_USERNAME || '',
            password: realPassword(options?.password) || settings.esslCloud?.password || process.env.ESSL_PASSWORD || '',
            serialNumber: options?.serialNumber || settings.esslCloud?.serialNumber || process.env.ESSL_SERIAL_NUMBER || '',
        },
    };
}

/** One GetTransactionsLog call → raw rows (tab-delimited strDataList or DataSet XML). */
export async function fetchCloudRows(fromStr: string, toStr: string, creds: CloudCreds): Promise<any[]> {
    const envelope = buildGetTransactionsLogEnvelope(fromStr, toStr, creds.username, creds.password, creds.serialNumber);
    const response = await axios.post(creds.apiUrl, envelope, {
        headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': 'http://tempuri.org/GetTransactionsLog' },
        timeout: 30000,
    });
    const xmlData = String(response.data || '');
    if (xmlData.includes('Unathorised User')) throw new Error('Unauthorised User on eSSL Cloud');
    if (xmlData.includes('faultstring')) {
        const fault = xmlData.match(/<faultstring>(.*?)<\/faultstring>/i)?.[1] || 'SOAP fault';
        throw new Error(`eSSL Server Error: ${fault}`);
    }

    const rows: any[] = [];
    // 1. Tab-delimited records in <strDataList> (eTimeTrackLite 12.x): UserId \t PunchTime [\t ...]
    const strDataRaw = xmlData.match(/<strDataList>([\s\S]*?)<\/strDataList>/)?.[1] || '';
    if (strDataRaw.trim()) {
        for (const line of strDataRaw.split(/\r?\n/)) {
            if (!line.trim()) continue;
            const parts = line.split('\t').map((p) => p.trim());
            if (parts.length >= 2 && parts[0] && parts[1]) {
                rows.push({ UserId: parts[0], PunchTime: parts[1], SerialNumber: creds.serialNumber, _cols: parts });
            }
        }
    }
    // 2. Fallback: diffgram / DataSet XML
    if (!rows.length) {
        const parsed = xmlParser.parse(xmlData);
        const resultObj = parsed?.Envelope?.Body?.GetTransactionsLogResponse?.GetTransactionsLogResult;
        const diffgram = resultObj?.diffgram || resultObj?.Diffgram;
        const docElement = diffgram?.DocumentElement || resultObj?.NewDataSet || resultObj?.DocumentElement;
        const tableData = docElement?.Table || docElement?.Record || docElement?.TransactionsLog;
        if (Array.isArray(tableData)) rows.push(...tableData);
        else if (tableData && typeof tableData === 'object') rows.push(tableData);
    }
    return rows;
}

/** "YYYY-MM-DD", "YYYY-MM-DD HH:mm" or a Date → IST moment. */
function toIstMoment(v: Date | string): moment.Moment {
    if (v instanceof Date) return moment.tz(v, IST);
    const m = moment.tz(String(v).trim(), ['YYYY-MM-DD HH:mm:ss', 'YYYY-MM-DD HH:mm', 'YYYY-MM-DD', moment.ISO_8601], true, IST);
    return m.isValid() ? m : moment.tz(v, IST);
}

export interface CloudSyncResult {
    success: boolean;
    from: string;
    to: string;
    totalFetched: number;
    newLogsSaved: number;
    skippedUnparsed: number;
    unparsedSamples: string[];
    timeFields: Record<string, number>;
    perDay: { date: string; fetched: number; saved: number; error?: string }[];
    affectedEmployees: number;
    affectedDates: number;
    dryRunRows?: any[];
    message: string;
}

/**
 * 🔄 Fetch transactions from eSSL Cloud and store them, one IST day per call.
 *
 * Without dates this is an incremental run: from shortly before the stored
 * watermark (never later than yesterday 00:00) to now — so punches the device
 * uploads late are still picked up. `dryRun` returns parsed rows without writing.
 */
export async function syncCloudAttendanceLogs(options?: {
    fromDate?: Date | string;
    toDate?: Date | string;
    serialNumber?: string;
    apiUrl?: string;
    username?: string;
    password?: string;
    dryRun?: boolean;
    /** Advance esslCloud.syncedThrough when every day succeeded (scheduled runs). */
    updateWatermark?: boolean;
    /** Only these device user ids (dry-run output and storage). */
    onlyDeviceUserIds?: string[];
    /** Recalculate these employees for every day in range even if nothing new arrived. */
    recalcEmployeeIds?: string[];
}): Promise<CloudSyncResult> {
    const startTime = Date.now();
    const { creds, settings } = await resolveCreds(options);

    let fromMoment: moment.Moment;
    let toMoment: moment.Moment;
    if (options?.fromDate || options?.toDate) {
        fromMoment = options.fromDate ? toIstMoment(options.fromDate) : moment.tz(IST).startOf('day');
        toMoment = options.toDate ? toIstMoment(options.toDate) : moment.tz(IST);
        if (typeof options.toDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(options.toDate.trim())) toMoment = toMoment.endOf('day');
    } else {
        const w = incrementalWindow(settings.esslCloud?.syncedThrough, new Date(), { maxDays: 31 });
        fromMoment = moment.tz(w.from, IST);
        toMoment = moment.tz(w.to, IST);
    }
    if (toMoment.isBefore(fromMoment)) [fromMoment, toMoment] = [toMoment, fromMoment];

    const fromLabel = fromMoment.format('YYYY-MM-DD HH:mm');
    const toLabel = toMoment.format('YYYY-MM-DD HH:mm');
    console.log(`🌐 [ESSL CLOUD] ${options?.dryRun ? 'DRY RUN ' : ''}sync from ${fromLabel} to ${toLabel} (device ${creds.serialNumber || 'all'})`);

    const only = options?.onlyDeviceUserIds?.length ? new Set(options.onlyDeviceUserIds.map((x) => String(x).trim().toLowerCase())) : null;
    const result: CloudSyncResult = {
        success: true, from: fromLabel, to: toLabel, totalFetched: 0, newLogsSaved: 0, skippedUnparsed: 0,
        unparsedSamples: [], timeFields: {}, perDay: [], affectedEmployees: 0, affectedDates: 0, message: '',
        ...(options?.dryRun ? { dryRunRows: [] } : {}),
    };

    try {
        const employees = await Employee.find({ isDeleted: false, biometricId: { $nin: [null, ''] } }).select('_id biometricId').lean();
        const empByBiometricId = new Map<string, any>();
        for (const emp of employees as any[]) empByBiometricId.set(String(emp.biometricId).trim().toLowerCase(), emp);

        const affectedPairs = new Set<string>(); // "employeeId|YYYY-MM-DD"
        const days = istDaysBetween(fromMoment.toDate(), toMoment.toDate());

        for (const day of days) {
            const dayStart = moment.tz(day, IST).startOf('day');
            const dayEnd = dayStart.clone().endOf('day');
            const segFrom = moment.max(dayStart, fromMoment);
            const segTo = moment.min(dayEnd, toMoment);
            const stat: { date: string; fetched: number; saved: number; error?: string } = { date: day, fetched: 0, saved: 0 };
            result.perDay.push(stat);

            let rows: any[];
            try {
                rows = await fetchCloudRows(segFrom.format('YYYY-MM-DD HH:mm'), segTo.format('YYYY-MM-DD HH:mm'), creds);
            } catch (err: any) {
                stat.error = err.message;
                result.success = false;
                console.error(`❌ [ESSL CLOUD] ${day}: ${err.message}`);
                continue;
            }
            stat.fetched = rows.length;
            result.totalFetched += rows.length;

            const bioOps: any[] = [];
            const rawOps: any[] = [];
            const opMeta: ({ employeeId: string; dateStr: string } | null)[] = [];

            for (const row of rows) {
                const rawUserId = row.UserId ?? row.EnrollNumber ?? row.CardNo ?? row.EmpCode ?? row.EmployeeCode;
                if (rawUserId === undefined || rawUserId === null || rawUserId === '') continue;
                const deviceUserId = String(rawUserId).trim();
                if (only && !only.has(deviceUserId.toLowerCase())) continue;

                const { time: punchTime, field, raw } = parsePunchRow(row);
                if (!punchTime) {
                    result.skippedUnparsed++;
                    if (result.unparsedSamples.length < 5) result.unparsedSamples.push(`${field}=${JSON.stringify(raw)}`);
                    continue;
                }
                if (field) result.timeFields[field] = (result.timeFields[field] || 0) + 1;

                const matchedEmp = empByBiometricId.get(deviceUserId.toLowerCase());
                const employeeId = matchedEmp ? matchedEmp._id : null;
                const dateStr = moment.tz(punchTime, IST).format('YYYY-MM-DD');

                if (options?.dryRun) {
                    result.dryRunRows!.push({ deviceUserId, punchTimeIst: moment.tz(punchTime, IST).format('YYYY-MM-DD HH:mm:ss'), usedField: field, raw: row });
                    continue;
                }

                const deviceIp = row.SerialNumber || row.DeviceId || 'esslcloud.com';
                rawOps.push({
                    updateOne: {
                        filter: { deviceUserId, punchTime, deviceIp },
                        update: { $setOnInsert: { deviceUserId, punchTime, deviceIp, deviceName: 'eSSL Cloud', source: 'sync', rawData: row, createdAt: new Date() } },
                        upsert: true,
                    },
                });
                // Insert-only: overlapping windows re-send the same rows every run.
                bioOps.push({
                    updateOne: {
                        filter: { deviceUserId, deviceIp, punchTime },
                        update: { $setOnInsert: { deviceUserId, deviceIp, punchTime, deviceName: 'eSSL Cloud', employeeId, isMapped: !!matchedEmp, source: 'cloud', rawData: row, createdAt: new Date() } },
                        upsert: true,
                    },
                });
                opMeta.push(employeeId ? { employeeId: String(employeeId), dateStr } : null);
            }

            const BATCH = 2000;
            for (let i = 0; i < bioOps.length; i += BATCH) {
                const batch = bioOps.slice(i, i + BATCH);
                try {
                    const res = await BiometricLog.bulkWrite(batch, { ordered: false });
                    await RawBiometricLog.bulkWrite(rawOps.slice(i, i + BATCH), { ordered: false }).catch(() => {});
                    stat.saved += res.upsertedCount || 0;
                    for (const idx of Object.keys(res.upsertedIds || {})) {
                        const m = opMeta[i + Number(idx)];
                        if (m) affectedPairs.add(`${m.employeeId}|${m.dateStr}`);
                    }
                } catch (err: any) {
                    // Partial failure: count what we can and recalc the whole batch to be safe.
                    stat.saved += err?.result?.nUpserted || err?.result?.upsertedCount || 0;
                    for (let k = 0; k < batch.length; k++) {
                        const m = opMeta[i + k];
                        if (m) affectedPairs.add(`${m.employeeId}|${m.dateStr}`);
                    }
                }
            }
            result.newLogsSaved += stat.saved;
        }

        if (result.skippedUnparsed) {
            console.warn(`⚠️ [ESSL CLOUD] ${result.skippedUnparsed} row(s) had an unreadable punch time, e.g. ${result.unparsedSamples.join(', ')}`);
        }

        if (!options?.dryRun) {
            // Explicit recalculation targets (manual "resync this day / range").
            for (const empId of options?.recalcEmployeeIds || []) {
                for (const d of days) affectedPairs.add(`${empId}|${d}`);
            }
            const holidays = await SpecialHoliday.find({ isDeleted: false }).catch(() => [] as any[]);
            const empsByDate = new Map<string, Set<string>>();
            for (const pair of affectedPairs) {
                const [empId, dateStr] = pair.split('|');
                if (!empsByDate.has(dateStr)) empsByDate.set(dateStr, new Set());
                empsByDate.get(dateStr)!.add(empId);
            }
            for (const dateStr of [...empsByDate.keys()].sort()) {
                const targetDate = moment.tz(dateStr, IST).toDate();
                for (const empId of empsByDate.get(dateStr)!) {
                    await attendanceService.calculateDailyAttendance(empId, targetDate, settings, holidays).catch(() => undefined);
                }
            }
            result.affectedDates = empsByDate.size;
            result.affectedEmployees = new Set([...affectedPairs].map((p) => p.split('|')[0])).size;

            const set: any = {
                'esslCloud.lastSyncTime': new Date(),
                'esslCloud.lastSyncStatus': result.success ? 'success' : 'failed',
                'esslCloud.lastRecordCount': result.totalFetched,
                'esslCloud.lastError': result.success ? '' : result.perDay.filter((d) => d.error).map((d) => `${d.date}: ${d.error}`).join('; ').slice(0, 500),
            };
            if (result.success) {
                set['esslCloud.errorStreak'] = 0;
                if (options?.updateWatermark) set['esslCloud.syncedThrough'] = toMoment.toDate();
            }
            await AttendanceSettings.updateOne(
                { _singleton: 'attendance_settings' },
                result.success ? { $set: set } : { $set: set, $inc: { 'esslCloud.errorStreak': 1 } }
            );
        }

        const duration = Date.now() - startTime;
        result.message = options?.dryRun
            ? `Dry run: ${result.totalFetched} row(s) from eSSL Cloud for ${fromLabel} → ${toLabel}; nothing was saved.`
            : `Fetched ${result.totalFetched} log(s) from eSSL Cloud (${fromLabel} → ${toLabel}), ${result.newLogsSaved} new${result.skippedUnparsed ? `, ${result.skippedUnparsed} unreadable` : ''}${result.success ? '' : ' — some days failed'} in ${Math.round(duration / 1000)}s.`;
        console.log(`✅ [ESSL CLOUD] ${result.message}`);
        if (!result.success && !result.totalFetched) throw new Error(result.perDay.find((d) => d.error)?.error || 'eSSL Cloud sync failed');
        return result;
    } catch (error: any) {
        console.error('❌ [ESSL CLOUD] Sync failed:', error.message);
        if (!options?.dryRun) {
            await AttendanceSettings.updateOne(
                { _singleton: 'attendance_settings' },
                { $set: { 'esslCloud.lastSyncTime': new Date(), 'esslCloud.lastSyncStatus': 'failed', 'esslCloud.lastError': error.message } }
            ).catch(() => undefined);
        }
        throw error;
    }
}
