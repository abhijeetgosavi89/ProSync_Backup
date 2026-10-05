import mongoose from 'mongoose';
import BiometricDevice from '../models/biometricDeviceModel/biometricDevice.model';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import Employee from '../models/employeeModel/employee.model';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import * as attendanceService from './attendanceService';
import { syncCloudAttendanceLogs } from './esslCloudSyncService';
import RawBiometricLog from '../models/biometricLogModel/rawBiometricLog.model';
import moment from 'moment-timezone';
import { IST, parsePunchValue, istDaysBetween } from './biometric/punchTime';

/** Device/SDK punch → absolute Date (wall-clock digits read as IST). See services/biometric/punchTime.ts. */
const punchTimeToIstDate = (punchTime: unknown): Date | null => parsePunchValue(punchTime);

// ========== HELPER FUNCTIONS ==========

/**
 * 🔌 Biometric Sync Service
 * Handles communication with ESSL/ZKTeco biometric devices.
 * Uses zk-attendance-sdk for TCP/IP communication.
 * Supports both batch sync (cron) and real-time event streaming.
 */

// Dynamic import to handle the SDK gracefully
let ZKDevice: any = null;

async function getZKDevice() {
    if (!ZKDevice) {
        try {
            // @ts-ignore - zk-attendance-sdk has no type declarations
            const sdk = await import('zk-attendance-sdk');
            ZKDevice = sdk.default || sdk;
        } catch (err) {
            console.error('❌ Failed to load zk-attendance-sdk:', err);
            throw new Error('zk-attendance-sdk not installed. Run: npm install zk-attendance-sdk');
        }
    }
    return ZKDevice;
}

// Store active real-time listeners
const activeListeners: Map<string, any> = new Map();

// ========== DEVICE CONNECTIVITY ==========

/**
 * Test connectivity to a biometric device
 */
export const testConnection = async (ip: string, port: number = 4370) => {
    let device: any = null;
    try {
        const SDK = await getZKDevice();
        // 12s timeout to avoid blocking LAN requests
        device = new SDK(ip, port, 12000, 8000);

        await device.createSocket();

        // Get device info
        const info = await device.getInfo().catch(() => ({}));
        let users = await device.getUsers().catch(() => []);
        let attendanceCount = await device.getAttendances().catch(() => []);

        // The SDK returns { data: [...] } so we need to extract the arrays
        if (users && !Array.isArray(users) && Array.isArray(users.data)) users = users.data;
        if (attendanceCount && !Array.isArray(attendanceCount) && Array.isArray(attendanceCount.data)) attendanceCount = attendanceCount.data;

        await device.disconnect();

        return {
            success: true,
            ip,
            port,
            info: {
                ...info,
                userCount: Array.isArray(users) ? users.length : 0,
                attendanceCount: Array.isArray(attendanceCount) ? attendanceCount.length : 0
            },
            message: `Successfully connected to device at ${ip}:${port}`
        };
    } catch (error: any) {
        if (device) {
            try { await device.disconnect(); } catch (e) { /* ignore */ }
        }
        const rawErrMsg = error?.err?.message || error?.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
        return {
            success: false,
            ip,
            port,
            error: rawErrMsg,
            message: `Failed to connect to device at ${ip}:${port}. ${rawErrMsg}. Check if device is powered on and on the same network.`
        };
    }
};

/**
 * Fetch attendance logs from a specific device and save new ones to DB
 */
export const fetchAndSyncLogs = async (deviceIp: string, port: number = 4370, forceRecalculate: boolean = false, forceFullSync: boolean = false) => {
    let device: any = null;
    const syncStartTime = new Date();
    let newRecordCount = 0;
    let duplicateCount = 0;
    let totalFetched = 0;

    try {
        console.log(`🔄 [BIOMETRIC] Starting ${forceFullSync ? 'FULL' : 'INCREMENTAL'} sync for device ${deviceIp}:${port}`);

        const SDK = await getZKDevice();
        // 12s socket timeout: ample for LAN query without stalling fallback
        device = new SDK(deviceIp, port, 12000, 8000);

        await device.createSocket();

        // Fetch all attendance logs from device
        let attendances = await device.getAttendances();

        // The SDK returns { data: [...] } so we need to extract the array
        if (attendances && !Array.isArray(attendances) && Array.isArray(attendances.data)) {
            attendances = attendances.data;
        } else if (!Array.isArray(attendances)) {
            attendances = []; // Fallback if unexpected format
        }

        totalFetched = attendances.length;

        console.log(`📋 [BIOMETRIC] Fetched ${totalFetched} attendance records from ${deviceIp}`);

        if (totalFetched === 0) {
            await device.disconnect();
            return {
                success: true,
                totalFetched: 0,
                newRecords: 0,
                duplicates: 0,
                message: 'No attendance records on device'
            };
        }

        // Get device name for reference
        const deviceDoc = await BiometricDevice.findOne({ ip: deviceIp });
        const deviceName = deviceDoc?.name || deviceIp;

        // INCREMENTAL SYNC: Only process records newer than last successful sync (unless forced full)
        const lastSyncAt = deviceDoc?.lastSyncAt ? new Date(deviceDoc.lastSyncAt) : null;
        let newAttendances = attendances;

        if (lastSyncAt && !forceFullSync) {
            // Re-read the last 48 h every time: inserts are idempotent, and a punch the
            // device buffered (offline, clock drift) must not be dropped for being "old".
            const since = new Date(lastSyncAt.getTime() - 48 * 3600_000);
            newAttendances = attendances.filter((record: any) => {
                const punchTime = record.recordTime || record.timestamp || record.date;
                const punchDate = punchTimeToIstDate(punchTime);
                if (!punchDate) return false;
                return punchDate > since;
            });
            console.log(`🔍 [BIOMETRIC] Incremental sync: ${newAttendances.length} record(s) since ${since.toISOString()} (48 h overlap, from ${totalFetched} total)`);
        } else {
            console.log(`📦 [BIOMETRIC] ${forceFullSync ? 'Full' : 'Initial'} sync: processing all ${totalFetched} records`);
        }

        if (newAttendances.length === 0) {
            await device.disconnect();

            // Only update lastSyncAt if no new records and it was a successful scan
            if (deviceDoc && !forceFullSync) {
                deviceDoc.lastSyncAt = syncStartTime;
                deviceDoc.lastSyncStatus = 'success';
                deviceDoc.lastSyncRecordCount = 0;
                deviceDoc.lastSyncError = '';
                await deviceDoc.save();
            }

            return {
                success: true,
                totalFetched,
                newRecords: 0,
                duplicates: 0,
                message: `No new records since last sync`
            };
        }

        // Process only NEW attendance records using bulkWrite for high performance
        const uniqueDatesToRecalc = new Set<string>();
        const bulkOps: any[] = [];
        const rawBulkOps: any[] = [];
        
        // Resolve employees once per sync so logs are mapped on insert (no later updateMany pass).
        const employeeByBioId = await getBiometricEmployeeMap();

        for (const record of newAttendances) {
            const punchTime = record.recordTime || record.timestamp || record.date;
            const deviceUserId = String(record.deviceUserId || record.uid || record.id || record.userId || '');

            if (!punchTime || !deviceUserId) {
                continue;
            }

            const parsedPunchTime = punchTimeToIstDate(punchTime);
            if (!parsedPunchTime) {
                continue;
            }

            // Attendance days are IST calendar days (see getDayBounds in attendanceService).
            uniqueDatesToRecalc.add(moment.tz(parsedPunchTime, IST).format('YYYY-MM-DD'));

            const bulkRecord = {
                deviceUserId,
                punchTime: parsedPunchTime,
                deviceIp,
                deviceName,
                source: 'sync',
                verifyMode: record.verifyMode || null,
                inOutStatus: record.inOutStatus || null,
                rawData: record,
                employeeId: employeeByBioId.get(deviceUserId) || null,
                isMapped: employeeByBioId.has(deviceUserId),
                createdAt: new Date()
            };

            bulkOps.push({
                updateOne: {
                    filter: { deviceUserId, deviceIp, punchTime: parsedPunchTime },
                    update: { $setOnInsert: bulkRecord },
                    upsert: true
                }
            });
            
            // Raw Archival Ops (Immutable source of truth)
            rawBulkOps.push({
                updateOne: {
                    filter: { deviceUserId, deviceIp, punchTime: parsedPunchTime },
                    update: { $setOnInsert: { deviceUserId, punchTime: parsedPunchTime, deviceIp, deviceName, source: 'sync', rawData: record } },
                    upsert: true
                }
            });
        }

        // Execute bulkWrite in batches of 2000
        const batchSize = 2000;
        for (let i = 0; i < bulkOps.length; i += batchSize) {
            const batch = bulkOps.slice(i, i + batchSize);
            const rawBatch = rawBulkOps.slice(i, i + batchSize);
            
            try {
                const bulkResult = await BiometricLog.bulkWrite(batch, { ordered: false });
                await RawBiometricLog.bulkWrite(rawBatch, { ordered: false }).catch(() => {}); // Archival is best effort
                newRecordCount += bulkResult.upsertedCount || 0;
            } catch (err: any) {
                // E11000 duplicate keys are expected and skipped when unordered
                if (err.result && err.result.result) {
                    newRecordCount += err.result.result.nUpserted || 0;
                }
            }
        }

        duplicateCount = bulkOps.length - newRecordCount;

        await device.disconnect();

        // Update device sync status
        if (deviceDoc) {
            deviceDoc.lastSyncAt = syncStartTime;
            deviceDoc.lastSyncStatus = 'success';
            deviceDoc.lastSyncRecordCount = newRecordCount;
            deviceDoc.totalSyncedRecords = (deviceDoc.totalSyncedRecords || 0) + newRecordCount;
            deviceDoc.lastSyncError = '';
            await deviceDoc.save();
        }

        // Auto-map unmapped logs to employees
        await mapLogsToEmployees();

        console.log(`✅ [BIOMETRIC] Sync complete for ${deviceIp}: ${newRecordCount} new, ${duplicateCount} duplicates out of ${totalFetched} total`);

        // Trigger background attendance recalculation based on new records or force flags
        setTimeout(async () => {
            const datesToProcess = new Set<string>();
            
            // 1. Add explicitly forced window (last 35 days for dashboard accuracy)
            if (forceRecalculate) {
                const today = moment.tz(IST);
                for (let i = 0; i < 35; i++) datesToProcess.add(today.clone().subtract(i, 'days').format('YYYY-MM-DD'));
            }
            
            // 2. Add all dates that actually had logs in this sync session
            uniqueDatesToRecalc.forEach(d => datesToProcess.add(d));

            if (datesToProcess.size > 0) {
                console.log(`🔄 [BIOMETRIC] Background recalculation starting for ${datesToProcess.size} dates...`);
                // Sort dates to process chronologically for consistency
                const sortedDates = Array.from(datesToProcess).sort();
                for (const dateStr of sortedDates) {
                    await attendanceService.recalculateAttendanceForDate(moment.tz(dateStr, IST).toDate()).catch(() => { });
                }
                console.log(`✅ [BIOMETRIC] Background attendance recalculation complete for ${datesToProcess.size} dates.`);
            }
        }, 1000);

        return {
            success: true,
            totalFetched,
            newRecords: newRecordCount,
            duplicates: duplicateCount,
            message: `Synced ${newRecordCount} new records from ${deviceIp}`
        };
    } catch (error: any) {
        if (device) {
            try { await device.disconnect(); } catch (e) { /* ignore */ }
        }

        const rawErrMsg = error?.err?.message || error?.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
        let errorMsg = rawErrMsg;
        if (
            errorMsg.includes('INVALID_REPLY_BUFFER') ||
            errorMsg.includes('TIMEOUT') ||
            errorMsg.includes('ERROR_IN_UNHANDLE_CMD') ||
            errorMsg.includes('ECONNRESET') ||
            errorMsg.includes('UNAUTH')
        ) {
            errorMsg = 'Device rejected query (code 2032/unauthorized). The device is operating in ADMS / Cloud Server mode and pushes logs to eSSL Cloud rather than allowing local LAN pull.';
        }

        // Update device sync status as failed
        try {
            await BiometricDevice.findOneAndUpdate(
                { ip: deviceIp },
                {
                    lastSyncStatus: 'failed',
                    lastSyncError: errorMsg
                }
            );
        } catch (e) { /* ignore */ }

        console.error(`❌ [BIOMETRIC] Sync failed for ${deviceIp}:`, errorMsg);

        return {
            success: false,
            totalFetched: 0,
            newRecords: 0,
            duplicates: 0,
            error: errorMsg,
            message: `Sync failed for ${deviceIp}: ${errorMsg}`
        };
    }
};

/**
 * Sync all active devices (primary: LAN pull, fallback: eSSL Cloud).
 *
 * The cloud fallback covers `fromDate`–`toDate` (default: the last 3 days), not
 * just today — otherwise a resync could never repair a past day. It runs when
 * any device pull failed or nothing new arrived from the devices.
 */
export const syncAllDevices = async (
    forceRecalculate: boolean = false,
    range: { fromDate?: string | Date; toDate?: string | Date } = {}
) => {
    const devices = await BiometricDevice.find({ isActive: true });
    const now = moment.tz(IST);
    const fromDate = range.fromDate || now.clone().subtract(2, 'days').format('YYYY-MM-DD');
    const toDate = range.toDate || now.format('YYYY-MM-DD');
    const days = istDaysBetween(moment.tz(String(fromDate).slice(0, 10), IST).toDate(), moment.tz(String(toDate).slice(0, 10), IST).toDate());

    const results = [];
    let totalNewRecords = 0;

    if (devices.length > 0) {
        console.log(`🔄 [BIOMETRIC] Primary Sync: Attempting to pull logs from ${devices.length} active device(s)...`);
        for (const device of devices) {
            const result = await fetchAndSyncLogs(device.ip, device.port, false, forceRecalculate);
            if (result.success && result.newRecords) totalNewRecords += result.newRecords;
            results.push({ deviceIp: device.ip, deviceName: device.name, ...result });
        }
    } else {
        console.log('ℹ️ [BIOMETRIC] No active physical devices configured in system.');
    }

    const deviceSuccessCount = results.filter(r => r.success && (r.newRecords || 0) > 0).length;
    const anyDeviceFailed = results.some(r => !r.success);
    let cloudResult: any = null;
    let fallbackTriggered = false;

    if (totalNewRecords === 0 || anyDeviceFailed) {
        try {
            const settings = await AttendanceSettings.getSettings();
            if (settings?.esslCloud?.enabled && settings.esslCloud.username && settings.esslCloud.password) {
                console.log(`🌐 [BIOMETRIC] Falling back to eSSL Cloud for ${days[0]} → ${days[days.length - 1]}...`);
                fallbackTriggered = true;
                cloudResult = await syncCloudAttendanceLogs({ fromDate: `${days[0]} 00:00`, toDate: `${days[days.length - 1]} 23:59` });
                if (cloudResult?.newLogsSaved) totalNewRecords += cloudResult.newLogsSaved;
            }
        } catch (cloudErr: any) {
            console.error('❌ [BIOMETRIC] Cloud fallback sync notice:', cloudErr.message);
            cloudResult = { success: false, error: cloudErr.message };
        }
    }

    // Full recalculation of the range for everyone (new punches were already recalculated per employee-day).
    let recalculated: any = null;
    if (forceRecalculate) {
        recalculated = await attendanceService.recalculateAllAttendanceForDateRange(days[0], days[days.length - 1]).catch((e: any) => ({ error: e.message }));
        for (const d of days) await attendanceService.markAbsentForDate(moment.tz(d, IST).toDate()).catch(() => undefined);
    }

    const summary = {
        success: true,
        range: { from: days[0], to: days[days.length - 1] },
        totalDevices: devices.length,
        deviceSuccessCount,
        deviceFailCount: results.filter(r => !r.success).length,
        totalNewRecords,
        fallbackTriggered,
        cloudResult,
        recalculated,
        results,
        message: totalNewRecords > 0
            ? `Sync completed for ${days[0]} → ${days[days.length - 1]}: ${totalNewRecords} new punch record(s).`
            : fallbackTriggered
                ? `Checked the device and eSSL Cloud for ${days[0]} → ${days[days.length - 1]} — no missing punches found.`
                : `Device sync checked. No new records found.`
    };

    console.log(`✅ [BIOMETRIC] Sync pipeline finished: ${totalNewRecords} total new records ingested.`);
    return summary;
};

// ========== REAL-TIME LISTENER ==========

/**
 * Start real-time attendance listener for a device
 */
export const startRealTimeListener = async (deviceIp: string, port: number = 4370) => {
    // Stop existing listener if any
    if (activeListeners.has(deviceIp)) {
        await stopRealTimeListener(deviceIp);
    }

    try {
        const SDK = await getZKDevice();
        const device = new SDK(deviceIp, port, 10000, 8000);

        await device.createSocket();

        const deviceDoc = await BiometricDevice.findOne({ ip: deviceIp });
        const deviceName = deviceDoc?.name || deviceIp;

        // Get real-time logs
        await device.getRealTimeLogs((data: any) => {
            if (data) {
                handleRealTimePunch(data, deviceIp, deviceName).catch(err => {
                    console.error(`❌ [BIOMETRIC RT] Error handling real-time punch:`, err.message);
                });
            }
        });

        activeListeners.set(deviceIp, device);

        // Update device status
        if (deviceDoc) {
            deviceDoc.realtimeListenerActive = true;
            await deviceDoc.save();
        }

        console.log(`🎧 [BIOMETRIC RT] Real-time listener started for ${deviceIp}`);
        return { success: true, message: `Real-time listener started for ${deviceIp}` };
    } catch (error: any) {
        console.error(`❌ [BIOMETRIC RT] Failed to start listener for ${deviceIp}:`, error.message || error);
        return { success: false, error: error.message || 'Unknown SDK error' };
    }
};

/**
 * Stop real-time listener for a device
 */
export const stopRealTimeListener = async (deviceIp: string) => {
    const device = activeListeners.get(deviceIp);
    if (device) {
        try {
            await device.disconnect();
        } catch (e) { /* ignore */ }
        activeListeners.delete(deviceIp);

        await BiometricDevice.findOneAndUpdate(
            { ip: deviceIp },
            { realtimeListenerActive: false }
        );

        console.log(`🔌 [BIOMETRIC RT] Listener stopped for ${deviceIp}`);
    }
    return { success: true };
};

/**
 * Start listeners for all active devices
 */
export const startAllRealTimeListeners = async () => {
    try {
        const settings = await AttendanceSettings.getSettings();
        if (!(settings as any).sync?.enableRealtime) {
            console.log('ℹ️ [BIOMETRIC RT] Real-time listeners disabled in settings');
            return;
        }

        const devices = await BiometricDevice.find({ isActive: true });
        for (const device of devices) {
            await startRealTimeListener(device.ip, device.port).catch(err => {
                console.error(`❌ [BIOMETRIC RT] Failed for ${device.ip}:`, err.message);
            });
        }
    } catch (error) {
        console.error('❌ [BIOMETRIC RT] Failed to start all listeners:', error);
    }
};

/**
 * Handle a real-time punch event
 */
async function handleRealTimePunch(data: any, deviceIp: string, deviceName: string) {
    const punchTime = data.recordTime || data.timestamp || data.date || new Date();
    const deviceUserId = String(data.deviceUserId || data.uid || data.id || data.userId || '');

    if (!deviceUserId) {
        console.warn('⚠️ [BIOMETRIC RT] Received punch with no user ID:', data);
        return;
    }

    try {
        const finalPunchTime = punchTimeToIstDate(punchTime);
        if (!finalPunchTime) {
            console.warn('⚠️ [BIOMETRIC RT] Could not parse punch time:', punchTime);
            return;
        }

        // Single round trip: the employee comes from the cached biometricId map.
        const employeeId = (await getBiometricEmployeeMap()).get(deviceUserId) || null;
        await BiometricLog.updateOne(
            { deviceUserId, deviceIp, punchTime: finalPunchTime },
            {
                $setOnInsert: {
                    deviceUserId,
                    punchTime: finalPunchTime,
                    deviceIp,
                    deviceName,
                    source: 'realtime',
                    verifyMode: data.verifyMode || null,
                    inOutStatus: data.inOutStatus || null,
                    rawData: data,
                    employeeId,
                    isMapped: !!employeeId,
                    createdAt: new Date()
                }
            },
            { upsert: true }
        );

        if (employeeId) {
            console.log(`🟢 [BIOMETRIC RT] Punch: employee ${employeeId} (device user ${deviceUserId}) at ${finalPunchTime.toLocaleTimeString('en-IN')}`);
        } else {
            console.log(`🟡 [BIOMETRIC RT] Unmapped punch: Device User ${deviceUserId} at ${finalPunchTime.toLocaleTimeString('en-IN')}`);
        }
    } catch (err: any) {
        if (err.code !== 11000) {
            throw err;
        }
        // Duplicate — ignore silently
    }
}

// ========== LOG MAPPING ==========

/**
 * biometricId -> employeeId for active employees, cached for 5 minutes.
 * Cleared by clearBiometricEmployeeCache() whenever a biometric ID is linked or unlinked.
 */
let bioMapCache: { map: Map<string, mongoose.Types.ObjectId>; at: number } | null = null;

export const clearBiometricEmployeeCache = () => { bioMapCache = null; };

export const getBiometricEmployeeMap = async (): Promise<Map<string, mongoose.Types.ObjectId>> => {
    if (bioMapCache && Date.now() - bioMapCache.at < 5 * 60_000) return bioMapCache.map;
    const employees = await Employee.find(
        { isDeleted: false, biometricId: { $nin: [null, ""] } },
        { _id: 1, biometricId: 1 }
    ).lean();
    const map = new Map<string, mongoose.Types.ObjectId>();
    for (const e of employees as any[]) map.set(String(e.biometricId).trim(), e._id);
    bioMapCache = { map, at: Date.now() };
    return map;
};

/**
 * Map biometric logs to employees via biometricId.
 *
 *  - With an employee id (link / re-link): re-points every log of that
 *    biometric ID that isn't already theirs - one updateMany.
 *  - Without (after a sync or web punch): only UNMAPPED logs are touched,
 *    resolved in one bulkWrite. Previously this re-updated every historical
 *    log of every employee on each call.
 */
export const mapLogsToEmployees = async (specificEmployeeId?: string) => {
    try {
        if (specificEmployeeId) {
            clearBiometricEmployeeCache();
            const emp: any = await Employee.findOne(
                { _id: new mongoose.Types.ObjectId(specificEmployeeId), isDeleted: false },
                { _id: 1, biometricId: 1 }
            ).lean();
            if (!emp?.biometricId) return { mapped: 0 };
            const result = await BiometricLog.updateMany(
                { deviceUserId: String(emp.biometricId).trim(), employeeId: { $ne: emp._id } },
                { $set: { employeeId: emp._id, isMapped: true } }
            );
            if (result.modifiedCount) console.log(`🔗 [BIOMETRIC] Linked ${result.modifiedCount} log(s) to employee ${specificEmployeeId}`);
            return { mapped: result.modifiedCount };
        }

        // Unmapped device users only - served by the {isMapped, deviceUserId} index.
        const unmappedIds: string[] = await BiometricLog.distinct('deviceUserId', { isMapped: { $in: [false, null] } });
        if (!unmappedIds.length) return { mapped: 0 };

        const map = await getBiometricEmployeeMap();
        const ops = unmappedIds
            .filter((id) => map.has(String(id).trim()))
            .map((id) => ({
                updateMany: {
                    filter: { deviceUserId: id, isMapped: { $in: [false, null] } },
                    update: { $set: { employeeId: map.get(String(id).trim()), isMapped: true } },
                },
            }));
        if (!ops.length) return { mapped: 0 };

        const result = await BiometricLog.bulkWrite(ops as any, { ordered: false });
        if (result.modifiedCount > 0) {
            console.log(`🔗 [BIOMETRIC] Linked/mapped ${result.modifiedCount} log(s) to employees`);
        }
        return { mapped: result.modifiedCount };
    } catch (error) {
        console.error('❌ [BIOMETRIC] Error mapping logs:', error);
        return { mapped: 0 };
    }
};

// ========== DEVICE MANAGEMENT ==========

/**
 * Get device users from a physical device
 */
export const getDeviceUsers = async (ip: string, port: number = 4370) => {
    let device: any = null;
    try {
        const SDK = await getZKDevice();
        // Increased timeout to 30s to handle large log buffers (60k+ records)
        device = new SDK(ip, port, 30000, 20000);
        await device.createSocket();

        let users = await device.getUsers();
        // Extract array from standard SDK response payload
        if (users && !Array.isArray(users) && Array.isArray(users.data)) users = users.data;
        else if (!Array.isArray(users)) users = [];

        await device.disconnect();

        return {
            success: true,
            users: Array.isArray(users) ? users : [],
            count: Array.isArray(users) ? users.length : 0
        };
    } catch (error: any) {
        if (device) {
            try { await device.disconnect(); } catch (e) { /* ignore */ }
        }
        return { success: false, users: [], count: 0, error: error.message };
    }
};

/**
 * Get raw unmapped logs grouped by deviceUserId
 */
export const getUnmappedLogsSummary = async () => {
    const unmapped = await BiometricLog.aggregate([
        { $match: { isMapped: false } },
        {
            $group: {
                _id: '$deviceUserId',
                count: { $sum: 1 },
                firstSeen: { $min: '$punchTime' },
                lastSeen: { $max: '$punchTime' },
                deviceIp: { $first: '$deviceIp' }
            }
        },
        { $sort: { count: -1 } }
    ]);

    return unmapped;
};

/**
 * Get sync history for dashboard
 */
export const getSyncHistory = async (limit: number = 20) => {
    const devices = await BiometricDevice.find({})
        .sort({ lastSyncAt: -1 })
        .limit(limit)
        .lean();

    return devices;
};
