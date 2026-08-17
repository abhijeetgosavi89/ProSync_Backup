import { Request, Response } from 'express';
import BiometricDevice from '../models/biometricDeviceModel/biometricDevice.model';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import Employee from '../models/employeeModel/employee.model';
import * as biometricSyncService from '../services/biometricSyncService';
import * as attendanceService from '../services/attendanceService';

/**
 * 🔌 Biometric Controller
 * Handles device management, sync operations, and log viewing.
 */

// ========== DEVICE MANAGEMENT ==========

/** POST /api/biometric/test-connection */
export const testDeviceConnection = async (req: Request, res: Response) => {
    try {
        const { ip, port = 4370 } = req.body;
        if (!ip) return res.status(400).json({ success: false, message: 'IP address is required' });

        const result = await biometricSyncService.testConnection(ip, port);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error testing device connection:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/** POST /api/biometric/devices */
export const addDevice = async (req: Request, res: Response) => {
    try {
        const { name, ip, port = 4370, model = 'X2008', location = '' } = req.body;
        if (!name || !ip) {
            return res.status(400).json({ success: false, message: 'Name and IP are required' });
        }

        const existing = await BiometricDevice.findOne({ ip });
        if (existing) {
            return res.status(409).json({ success: false, message: 'Device with this IP already exists' });
        }

        const device = await BiometricDevice.create({
            name, ip, port, model, location,
            addedBy: (req as any).userId || (req as any).user?._id
        });

        res.status(201).json({ success: true, device, message: 'Device added successfully' });
    } catch (error: any) {
        console.error('Error adding device:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/biometric/devices */
export const getAllDevices = async (req: Request, res: Response) => {
    try {
        const devices = await BiometricDevice.find({}).sort({ createdAt: -1 });
        res.status(200).json({ success: true, devices });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** PUT /api/biometric/devices/:id */
export const updateDevice = async (req: Request, res: Response) => {
    try {
        const device = await BiometricDevice.findByIdAndUpdate(
            req.params.id,
            { $set: req.body },
            { new: true }
        );
        if (!device) return res.status(404).json({ success: false, message: 'Device not found' });
        res.status(200).json({ success: true, device });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** DELETE /api/biometric/devices/:id */
export const deleteDevice = async (req: Request, res: Response) => {
    try {
        const device = await BiometricDevice.findByIdAndDelete(req.params.id);
        if (!device) return res.status(404).json({ success: false, message: 'Device not found' });
        res.status(200).json({ success: true, message: 'Device deleted' });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ========== SYNC OPERATIONS ==========

/** POST /api/biometric/sync/:deviceId */
export const triggerSync = async (req: Request, res: Response) => {
    try {
        const device = await BiometricDevice.findById(req.params.deviceId);
        if (!device) return res.status(404).json({ success: false, message: 'Device not found' });

        const { forceRecalculate, forceFullSync } = req.body;
        const result = await biometricSyncService.fetchAndSyncLogs(
            device.ip,
            device.port,
            Boolean(forceRecalculate),
            Boolean(forceFullSync)
        );
        res.status(result.success ? 200 : 500).json(result);
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** POST /api/biometric/sync-all */
export const triggerSyncAll = async (req: Request, res: Response) => {
    try {
        const { forceRecalculate } = req.body;
        const result = await biometricSyncService.syncAllDevices(Boolean(forceRecalculate));
        res.status(200).json(result);
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ========== LOG VIEWING ==========

/** GET /api/biometric/logs */
export const getRawLogs = async (req: Request, res: Response) => {
    try {
        const { page = 1, limit = 50, employeeId, startDate, endDate, isMapped } = req.query;

        const query: any = {};
        if (employeeId) query.employeeId = employeeId;
        if (isMapped !== undefined) query.isMapped = isMapped === 'true';
        if (startDate || endDate) {
            query.punchTime = {};
            if (startDate) query.punchTime.$gte = new Date(startDate as string);
            if (endDate) query.punchTime.$lte = new Date(endDate as string);
        }

        const [logs, total] = await Promise.all([
            BiometricLog.find(query)
                .populate('employeeId', 'firstName lastName email department initials color')
                .sort({ punchTime: -1 })
                .skip((+page - 1) * +limit)
                .limit(+limit)
                .lean(),
            BiometricLog.countDocuments(query)
        ]);

        res.status(200).json({ success: true, logs, total, page: +page, limit: +limit });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/biometric/unmapped-logs */
export const getUnmappedLogs = async (req: Request, res: Response) => {
    try {
        const summary = await biometricSyncService.getUnmappedLogsSummary();
        res.status(200).json({ success: true, unmapped: summary });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ========== EMPLOYEE LINKING ==========

/** POST /api/biometric/link-employee */
export const linkEmployeeToDevice = async (req: Request, res: Response) => {
    try {
        const { employeeId, biometricId } = req.body;
        if (!employeeId || !biometricId) {
            return res.status(400).json({ success: false, message: 'employeeId and biometricId are required' });
        }

        // Check if biometricId already assigned to another employee
        const existing = await Employee.findOne({ biometricId, _id: { $ne: employeeId } });
        if (existing) {
            return res.status(409).json({
                success: false,
                message: `Biometric ID ${biometricId} is already assigned to ${existing.firstName} ${existing.lastName}`
            });
        }

        const employee = await Employee.findByIdAndUpdate(
            employeeId,
            { $set: { biometricId } },
            { new: true }
        );
        if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

        // Re-map existing logs
        await biometricSyncService.mapLogsToEmployees();

        res.status(200).json({
            success: true,
            message: `Employee ${employee.firstName} linked to biometric ID ${biometricId}`,
            employee: { _id: employee._id, firstName: employee.firstName, lastName: employee.lastName, biometricId }
        });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** POST /api/biometric/unlink-employee */
export const unlinkEmployee = async (req: Request, res: Response) => {
    try {
        const { employeeId } = req.body;
        if (!employeeId) return res.status(400).json({ success: false, message: 'employeeId is required' });

        await Employee.findByIdAndUpdate(employeeId, { $set: { biometricId: null } });
        res.status(200).json({ success: true, message: 'Employee unlinked from biometric device' });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/biometric/employee-mappings */
export const getEmployeeMappings = async (req: Request, res: Response) => {
    try {
        const mappings = await Employee.find(
            { isDeleted: false },
            { _id: 1, firstName: 1, lastName: 1, email: 1, biometricId: 1, department: 1 }
        ).sort({ firstName: 1 });
        res.status(200).json({ success: true, mappings });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** POST /api/biometric/web-punch */
export const webPunch = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const employee = await Employee.findById(userId);
        if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

        // Extract device info from request
        const serverIP = req.ip || req.socket.remoteAddress || 'unknown';
        const browserUA = req.headers['user-agent'] || 'unknown';
        const forwardedIP = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || serverIP;
        
        const {
            latitude, longitude, accuracy, altitude, altitudeAccuracy,
            heading, speed, address, punchTime,
            deviceType, browser, os, publicIP, screenResolution, timezone, timestamp
        } = req.body;

        const time = punchTime ? new Date(punchTime) : new Date();

        // Ensure biometricId is set, or use employee ID as fallback
        const biometricId = employee.biometricId || employee._id.toString();

        // Build comprehensive location data
        const locationData: any = {
            latitude: latitude || null,
            longitude: longitude || null,
            accuracy: accuracy ? Math.round(accuracy) : null,
            address: address || null,
        };

        // Build comprehensive audit info stored in rawData
        const auditInfo = {
            // GPS
            latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed,
            // Device fingerprint
            deviceType: deviceType || 'Unknown',
            browser: browser || 'Unknown',
            os: os || 'Unknown',
            publicIP: publicIP || 'unknown',
            serverDetectedIP: forwardedIP,
            screenResolution: screenResolution || 'unknown',
            timezone: timezone || 'unknown',
            clientTimestamp: timestamp || null,
            serverTimestamp: new Date().toISOString(),
            // Route info
            employeeName: `${employee.firstName || ''} ${employee.lastName || ''}`.trim(),
            employeeEmail: employee.email || '',
        };

        // Build browser info string for quick reference
        const browserInfoStr = `${deviceType || 'Unknown'} | ${browser || '?'} / ${os || '?'} | IP: ${publicIP || forwardedIP} | ±${accuracy ? Math.round(accuracy) : '?'}m`;

        const log = await BiometricLog.create({
            deviceUserId: biometricId,
            punchTime: time,
            deviceIp: publicIP || forwardedIP,
            deviceName: `Web Portal (${deviceType || 'Unknown'})`,
            employeeId: employee._id,
            isMapped: true,
            source: 'web',
            location: locationData,
            browserInfo: browserInfoStr,
            rawData: auditInfo,
        });

        // Trigger attendance recalculation for this employee today
        await biometricSyncService.mapLogsToEmployees();
        await attendanceService.calculateDailyAttendance(employee._id.toString(), new Date(time), undefined);

        console.log(`🌐 Web punch recorded: ${auditInfo.employeeName} at ${time.toLocaleTimeString()} | ${browserInfoStr}`);

        res.status(201).json({ success: true, message: 'Punch recorded successfully', log });
    } catch (error: any) {
        // Handle duplicate punches within the exact same millisecond
        if (error.code === 11000) {
            return res.status(409).json({ success: false, message: 'Duplicate punch detected. Please wait a moment before trying again.' });
        }
        console.error('Web punch error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/biometric/device-users/:deviceId */
export const getDeviceUsers = async (req: Request, res: Response) => {
    try {
        const device = await BiometricDevice.findById(req.params.deviceId);
        if (!device) return res.status(404).json({ success: false, message: 'Device not found' });

        const result = await biometricSyncService.getDeviceUsers(device.ip, device.port);
        res.status(result.success ? 200 : 500).json(result);
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};
