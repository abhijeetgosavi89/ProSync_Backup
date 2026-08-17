import BiometricDevice from '../models/biometricDeviceModel/biometricDevice.model';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import Employee from '../models/employeeModel/employee.model';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import * as attendanceService from './attendanceService';
import RawBiometricLog from '../models/biometricLogModel/rawBiometricLog.model';
import moment, { isMoment } from 'moment-timezone';

/**
 * Device/SDK punch fields may be Date, Moment, ISO string, unix ms, or "YYYY-MM-DD HH:mm:ss".
 * Never pass a Moment (or ambiguous object) into moment.utc(x) — Moment 2.x logs a deprecation
 * stack and uses unreliable JS-Date fallback.
 */
function punchTimeToRawDigitsString(punchTime: unknown): string | null {
    if (punchTime === null || punchTime === undefined || punchTime === '') {
        return null;
    }
    if (isMoment(punchTime)) {
        return punchTime.format('YYYY-MM-DD HH:mm:ss');
    }
    if (punchTime instanceof Date) {
        const pad = (value: number) => value.toString().padStart(2, '0');
        const dateValue = punchTime;
        // The SDK creates a UTC Date object from device local time (e.g. 11:30 device time -> 11:30Z UTC)
        // We MUST use getUTC* methods to extract the exact digits the device intended, regardless of the server's local timezone.
        return `${dateValue.getUTCFullYear()}-${pad(dateValue.getUTCMonth() + 1)}-${pad(dateValue.getUTCDate())} ${pad(dateValue.getUTCHours())}:${pad(dateValue.getUTCMinutes())}:${pad(dateValue.getUTCSeconds())}`;
    }
    if (typeof punchTime === 'number' && Number.isFinite(punchTime)) {
        return moment.utc(punchTime).format('YYYY-MM-DD HH:mm:ss');
    }
    if (typeof punchTime === 'string') {
        const trimmed = punchTime.trim();
        if (!trimmed) return null;
        const isoStrict = moment(trimmed, moment.ISO_8601, true);
        if (isoStrict.isValid()) {
            return isoStrict.utc().format('YYYY-MM-DD HH:mm:ss');
        }
        const wallStrict = moment(trimmed, 'YYYY-MM-DD HH:mm:ss', true);
        if (wallStrict.isValid()) {
            return wallStrict.format('YYYY-MM-DD HH:mm:ss');
        }
        return trimmed;
    }
    if (typeof punchTime === 'object' && punchTime !== null && '$date' in (punchTime as object)) {
        const inner = (punchTime as { $date?: unknown }).$date;
        return punchTimeToRawDigitsString(inner ?? null);
    }
    return null;
}

function punchTimeToIstDate(punchTime: unknown): Date | null {
    const rawDigits = punchTimeToRawDigitsString(punchTime);
    if (!rawDigits) return null;
    const punchDate = moment.tz(rawDigits, 'Asia/Kolkata').toDate();
    if (Number.isNaN(punchDate.getTime())) return null;
    return punchDate;
}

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
        // Increased timeout to 30s to handle large log buffers (60k+ records)
        device = new SDK(ip, port, 30000, 20000);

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
        return {
            success: false,
            ip,
            port,
            error: error.message || error || 'Connection failed',
            message: `Failed to connect to device at ${ip}:${port}. ${error.message || ''}. Check if device is powered on and on the same network.`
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
        // Increased timeout to 120s to handle large log buffers (60k+ records)
        device = new SDK(deviceIp, port, 120000, 100000);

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
            newAttendances = attendances.filter((record: any) => {
                const punchTime = record.recordTime || record.timestamp || record.date;
                const punchDate = punchTimeToIstDate(punchTime);
                if (!punchDate) return false;
                return punchDate > lastSyncAt;
            });
            console.log(`🔍 [BIOMETRIC] Incremental sync: ${newAttendances.length} new records since ${lastSyncAt.toISOString()} (filtered from ${totalFetched} total)`);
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
        
        const settings = await AttendanceSettings.getSettings();
        const dayStartHour = parseInt((settings.shift?.dayStartTime || '06:00').split(':')[0]);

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

            const punchMomentIst = moment.tz(parsedPunchTime, 'Asia/Kolkata');
            if (punchMomentIst.hour() < dayStartHour) {
                uniqueDatesToRecalc.add(punchMomentIst.clone().subtract(1, 'day').format('YYYY-MM-DD'));
            } else {
                uniqueDatesToRecalc.add(punchMomentIst.format('YYYY-MM-DD'));
            }

            const bulkRecord = {
                deviceUserId,
                punchTime: parsedPunchTime,
                deviceIp,
                deviceName,
                source: 'sync',
                verifyMode: record.verifyMode || null,
                inOutStatus: record.inOutStatus || null,
                rawData: record,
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
                const today = new Date();
                for (let i = 0; i < 35; i++) {
                    const d = new Date(today);
                    d.setDate(d.getDate() - i);
                    datesToProcess.add(d.toISOString().split('T')[0]);
                }
            }
            
            // 2. Add all dates that actually had logs in this sync session
            uniqueDatesToRecalc.forEach(d => datesToProcess.add(d));

            if (datesToProcess.size > 0) {
                console.log(`🔄 [BIOMETRIC] Background recalculation starting for ${datesToProcess.size} dates...`);
                // Sort dates to process chronologically for consistency
                const sortedDates = Array.from(datesToProcess).sort();
                for (const dateStr of sortedDates) {
                    await attendanceService.recalculateAttendanceForDate(new Date(dateStr)).catch(() => { });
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

        // Update device sync status as failed
        try {
            await BiometricDevice.findOneAndUpdate(
                { ip: deviceIp },
                {
                    // DO NOT update lastSyncAt on failure, it blocks the next full sync attempt
                    lastSyncStatus: 'failed',
                    lastSyncError: error.message || 'Unknown error'
                }
            );
        } catch (e) { /* ignore */ }

        console.error(`❌ [BIOMETRIC] Sync failed for ${deviceIp}:`, error.message || error);

        return {
            success: false,
            totalFetched: 0,
            newRecords: 0,
            duplicates: 0,
            error: error.message || error,
            message: `Sync failed for ${deviceIp}: ${error.message || error}`
        };
    }
};

/**
 * Sync all active devices
 */
export const syncAllDevices = async (forceRecalculate: boolean = false) => {
    const devices = await BiometricDevice.find({ isActive: true });

    if (devices.length === 0) {
        console.log('ℹ️ [BIOMETRIC] No active devices to sync');
        return { success: true, results: [], message: 'No active devices configured' };
    }

    console.log(`🔄 [BIOMETRIC] Syncing ${devices.length} active device(s)...`);

    const results = [];
    let totalNewRecords = 0;
    
    for (const device of devices) {
        const result = await fetchAndSyncLogs(device.ip, device.port, forceRecalculate, forceRecalculate); // Use force flag for both recalc and full sync
        if (result.success && result.newRecords) {
            totalNewRecords += result.newRecords;
        }
        results.push({ deviceIp: device.ip, deviceName: device.name, ...result });
    }

    const summary = {
        success: true,
        totalDevices: devices.length,
        successCount: results.filter(r => r.success).length,
        failCount: results.filter(r => !r.success).length,
        totalNewRecords: results.reduce((sum, r) => sum + (r.newRecords || 0), 0),
        results
    };

    console.log(`✅ [BIOMETRIC] All devices synced: ${summary.successCount}/${summary.totalDevices} succeeded, ${summary.totalNewRecords} new records total`);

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

        await BiometricLog.updateOne(
            {
                deviceUserId,
                deviceIp,
                punchTime: finalPunchTime
            },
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
                    createdAt: new Date()
                }
            },
            { upsert: true }
        );
 
        // Auto-map to employee
        const employee = await Employee.findOne({ biometricId: deviceUserId });
        if (employee) {
            await BiometricLog.updateOne(
                { deviceUserId, deviceIp, punchTime: finalPunchTime },
                { $set: { employeeId: employee._id, isMapped: true } }
            );
 
            console.log(`🟢 [BIOMETRIC RT] Punch: ${employee.firstName} ${employee.lastName} at ${finalPunchTime.toLocaleTimeString('en-IN')}`);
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
 * Map unmapped biometric logs to employees via biometricId
 */
export const mapLogsToEmployees = async () => {
    try {
        // Get all employees with biometricId set
        const employees = await Employee.find(
            { biometricId: { $ne: null, $exists: true } },
            { _id: 1, biometricId: 1, firstName: 1, lastName: 1 }
        ).lean();

        if (employees.length === 0) return { mapped: 0 };

        let mappedCount = 0;
        for (const emp of employees) {
            if (!emp.biometricId) continue;

            const result = await BiometricLog.updateMany(
                { deviceUserId: emp.biometricId, isMapped: false },
                { $set: { employeeId: emp._id, isMapped: true } }
            );

            mappedCount += result.modifiedCount;
        }

        if (mappedCount > 0) {
            console.log(`🔗 [BIOMETRIC] Mapped ${mappedCount} log(s) to employees`);
        }

        return { mapped: mappedCount };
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
