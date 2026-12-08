import { Request, Response } from 'express';
import mongoose from 'mongoose';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import Employee from '../models/employeeModel/employee.model';
import * as attendanceService from '../services/attendanceService';
import * as regularisationService from '../services/regularisationService';
import { aggregateWorkLogsInDateRange } from '../services/taskWorkLogInRange';
import { logOperationTiming } from '../utils/operationTiming';
import { getOrSetCache } from '../models/cacheModel/cache.model';
import { getReportDays, generateMonthlyReport, ReportInputError } from '../services/attendance/monthlyReport';

/**
 * 📊 Attendance Controller
 * Handles attendance viewing, settings configuration, regularisation,
 * and report export.
 */

// ========== ATTENDANCE VIEWING ==========

/** GET /api/attendance/my */
export const getMyAttendance = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

        const { startDate, endDate } = req.query;
        const start = startDate ? new Date(startDate as string) : new Date(new Date().setDate(1)); // Default: start of month
        const end = endDate ? new Date(endDate as string) : new Date();

        const records = await attendanceService.getEmployeeAttendance(userId, start, end);
        res.status(200).json({ success: true, records });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/employee/:employeeId */
export const getEmployeeAttendance = async (req: Request, res: Response) => {
    try {
        const { employeeId } = req.params;
        const { startDate, endDate } = req.query;
        const start = startDate ? new Date(startDate as string) : new Date(new Date().setDate(1));
        const end = endDate ? new Date(endDate as string) : new Date();

        const records = await attendanceService.getEmployeeAttendance(employeeId, start, end);
        res.status(200).json({ success: true, records });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/team */
export const getTeamAttendance = async (req: Request, res: Response) => {
    try {
        const { date } = req.query;
        const targetDate = date ? new Date(date as string) : new Date();
        const result = await attendanceService.getTeamAttendance(targetDate);
        res.status(200).json({ success: true, ...result });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/summary/:employeeId */
export const getAttendanceSummary = async (req: Request, res: Response) => {
    try {
        const { employeeId } = req.params;
        const { startDate, endDate } = req.query;
        const start = startDate ? new Date(startDate as string) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const end = endDate ? new Date(endDate as string) : new Date();

        const summary = await attendanceService.getAttendanceSummary(employeeId, start, end);
        res.status(200).json({ success: true, summary });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/my/summary */
export const getMySummary = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

        const { startDate, endDate } = req.query;
        const start = startDate ? new Date(startDate as string) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const end = endDate ? new Date(endDate as string) : new Date();

        const summary = await attendanceService.getAttendanceSummary(userId, start, end);
        res.status(200).json({ success: true, summary });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/punches/:employeeId */
export const getPunchLogs = async (req: Request, res: Response) => {
    try {
        const { employeeId } = req.params;
        const { date } = req.query;
        const targetDate = date ? new Date(date as string) : new Date();

        const result = await attendanceService.getEmployeePunchLogs(employeeId, targetDate);
        res.status(200).json({ success: true, ...result });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ========== SETTINGS (Super Admin Only) ==========

/** GET /api/attendance/settings */
/**
 * The settings document holds the eSSL Cloud password and this endpoint is
 * readable by any signed-in user — so the password is always masked on the way out.
 */
const ESSL_PASSWORD_MASK = '••••••••';
const maskSettings = (settings: any) => {
    const obj = typeof settings?.toObject === 'function' ? settings.toObject() : { ...settings };
    if (obj?.esslCloud) {
        obj.esslCloud = { ...obj.esslCloud, hasPassword: !!obj.esslCloud.password, password: obj.esslCloud.password ? ESSL_PASSWORD_MASK : '' };
    }
    return obj;
};

export const getSettings = async (req: Request, res: Response) => {
    try {
        const settings = await AttendanceSettings.getSettings();
        res.status(200).json({ success: true, settings: maskSettings(settings) });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** PUT /api/attendance/settings/shift */
export const updateShiftSettings = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const { startTime, endTime, graceMinutes, halfDayThresholdMinutes, fullDayThresholdMinutes } = req.body;

        // Calculate duration in minutes
        const [sh, sm] = (startTime || '08:45').split(':').map(Number);
        const [eh, em] = (endTime || '18:15').split(':').map(Number);
        const durationMinutes = (eh * 60 + em) - (sh * 60 + sm);

        const settings = await (AttendanceSettings as any).updateSettings(
            {
                shift: {
                    startTime: startTime || '08:45',
                    endTime: endTime || '18:15',
                    durationMinutes,
                    graceMinutes: graceMinutes ?? 0,
                    halfDayThresholdMinutes: halfDayThresholdMinutes ?? Math.round(durationMinutes / 2),
                    fullDayThresholdMinutes: fullDayThresholdMinutes ?? Math.round(durationMinutes * 0.85),
                }
            },
            userId,
            'shift'
        );

        res.status(200).json({ success: true, settings, message: 'Shift settings updated' });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** PUT /api/attendance/settings/sync */
export const updateSyncSettings = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const settings = await (AttendanceSettings as any).updateSettings(
            { sync: req.body },
            userId,
            'sync'
        );
        res.status(200).json({ success: true, settings, message: 'Sync settings updated' });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** PUT /api/attendance/settings/rules */
export const updateRules = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const settings = await (AttendanceSettings as any).updateSettings(
            { rules: req.body },
            userId,
            'rules'
        );
        res.status(200).json({ success: true, settings, message: 'Rules updated' });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** PUT /api/attendance/settings/essl-cloud */
export const updateEsslCloudSettings = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const current: any = await AttendanceSettings.getSettings();
        const existing = current?.esslCloud?.toObject ? current.esslCloud.toObject() : { ...(current?.esslCloud || {}) };
        const incoming = { ...(req.body || {}) };
        // The client only ever sees the mask — sending it back (or nothing) keeps the stored password.
        if (!incoming.password || incoming.password === ESSL_PASSWORD_MASK) delete incoming.password;
        delete incoming.hasPassword;
        // Sync bookkeeping is server-owned; a stale form must not rewind the watermark.
        for (const k of ['syncedThrough', 'lastCatchUpAt', 'errorStreak', 'alertedFor', 'lastSyncTime', 'lastSyncStatus', 'lastRecordCount', 'lastError']) delete incoming[k];
        if (incoming.catchUpDays !== undefined) incoming.catchUpDays = Math.min(31, Math.max(1, Number(incoming.catchUpDays) || 3));
        const settings = await (AttendanceSettings as any).updateSettings(
            { esslCloud: { ...existing, ...incoming } },
            userId,
            'esslCloud'
        );
        res.status(200).json({ success: true, settings: maskSettings(settings), message: 'eSSL Cloud settings updated' });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};


// ========== APPROVER MANAGEMENT (Super Admin Only) ==========

/** POST /api/attendance/settings/approvers */
export const addApprover = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const { employeeId, scope = 'all', departments = [], specificEmployees = [] } = req.body;

        if (!employeeId) return res.status(400).json({ success: false, message: 'Employee ID is required' });

        const employee = await Employee.findById(employeeId, 'firstName lastName email');
        if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

        const settings: any = await AttendanceSettings.getSettings();

        // Check not already an approver
        const alreadyExists = settings.approvers?.some(
            (a: any) => a.employeeId.toString() === employeeId
        );
        if (alreadyExists) return res.status(409).json({ success: false, message: 'Already an approver' });

        settings.approvers.push({
            employeeId: new mongoose.Types.ObjectId(employeeId),
            name: `${employee.firstName} ${employee.lastName}`,
            email: employee.email,
            addedBy: new mongoose.Types.ObjectId(userId),
            addedAt: new Date(),
            scope,
            departments,
            specificEmployees: specificEmployees.map((id: string) => new mongoose.Types.ObjectId(id))
        });

        settings.modificationHistory.push({
            modifiedBy: new mongoose.Types.ObjectId(userId),
            modifiedAt: new Date(),
            changes: `Added approver: ${employee.firstName} ${employee.lastName} (${employee.email})`,
            section: 'approvers'
        });

        await settings.save();

        res.status(200).json({ success: true, settings, message: `${employee.firstName} added as approver` });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** DELETE /api/attendance/settings/approvers/:employeeId */
export const removeApprover = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const { employeeId } = req.params;

        const settings: any = await AttendanceSettings.getSettings();
        const approverIndex = settings.approvers.findIndex(
            (a: any) => a.employeeId.toString() === employeeId
        );

        if (approverIndex === -1) return res.status(404).json({ success: false, message: 'Approver not found' });

        const removed = settings.approvers[approverIndex];
        settings.approvers.splice(approverIndex, 1);

        settings.modificationHistory.push({
            modifiedBy: new mongoose.Types.ObjectId(userId),
            modifiedAt: new Date(),
            changes: `Removed approver: ${removed.name} (${removed.email})`,
            section: 'approvers'
        });

        await settings.save();

        res.status(200).json({ success: true, settings, message: 'Approver removed' });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ========== REGULARISATION ==========

/** POST /api/attendance/regularisation */
export const raiseRegularisation = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const result = await regularisationService.raiseRegularisationRequest(userId, req.body);
        res.status(result.success ? 201 : 400).json(result);
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/regularisation/my */
export const getMyRegularisations = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const requests = await regularisationService.getEmployeeRequests(userId);
        res.status(200).json({ success: true, requests });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/regularisation/pending */
export const getPendingApprovals = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;

        // Verify this user is an approver
        const isApprover = await regularisationService.isUserApprover(userId);
        if (!isApprover) {
            return res.status(403).json({ success: false, message: 'You are not an authorized approver' });
        }

        const requests = await regularisationService.getRequestsForApprover(userId);
        res.status(200).json({ success: true, requests });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/regularisation/all */
export const getAllRegularisations = async (req: Request, res: Response) => {
    try {
        const { status, startDate, endDate, employeeId, page = 1, limit = 50 } = req.query;
        const result = await regularisationService.getAllRequests({
            status: status as string,
            startDate: startDate ? new Date(startDate as string) : undefined,
            endDate: endDate ? new Date(endDate as string) : undefined,
            employeeId: employeeId as string,
            skip: (+page - 1) * +limit,
            limit: +limit,
        });
        res.status(200).json({ success: true, ...result });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** PUT /api/attendance/regularisation/:id/approve */
export const approveRegularisation = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const result = await regularisationService.approveRegularisationRequest(req.params.id, userId);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** PUT /api/attendance/regularisation/:id/reject */
export const rejectRegularisation = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const { reason } = req.body;
        const result = await regularisationService.rejectRegularisationRequest(req.params.id, userId, reason || '');
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ========== EXPORT ==========

/** GET /api/attendance/export */
export const exportAttendance = async (req: Request, res: Response) => {
    try {
        const { startDate, endDate, employeeIds } = req.query;
        if (!startDate || !endDate) {
            return res.status(400).json({ success: false, message: 'startDate and endDate are required' });
        }

        const ids = employeeIds ? (employeeIds as string).split(',') : undefined;
        const data = await attendanceService.getAttendanceExportData(
            new Date(startDate as string),
            new Date(endDate as string),
            ids
        );

        res.status(200).json({ success: true, data, count: data.length });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** POST /api/attendance/recalculate */
export const recalculateAttendance = async (req: Request, res: Response) => {
    try {
        const { date } = req.body;
        const targetDate = date ? new Date(date) : new Date();
        const result = await attendanceService.recalculateAttendanceForDate(targetDate);
        res.status(200).json({ success: true, ...result });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/** GET /api/attendance/check-approver */
export const checkApproverStatus = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId || (req as any).user?._id;
        const isApprover = await regularisationService.isUserApprover(userId);
        res.status(200).json({ success: true, isApprover });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

function inclusiveCalendarDaysFromIsoDateStrings(
    startDateStr: string,
    endDateStr: string
): number {
    const startNorm = String(startDateStr).trim().slice(0, 10);
    const endNorm = String(endDateStr).trim().slice(0, 10);
    const [sy, sm, sd] = startNorm.split("-").map(Number);
    const [ey, em, ed] = endNorm.split("-").map(Number);
    if (![sy, sm, sd, ey, em, ed].every((n) => Number.isFinite(n))) {
        return NaN;
    }
    const startUtc = Date.UTC(sy, sm - 1, sd);
    const endUtc = Date.UTC(ey, em - 1, ed);
    return Math.floor((endUtc - startUtc) / 86400000) + 1;
}

/** POST /api/attendance/logsheet */
export const getAttendanceLogSheet = async (req: Request, res: Response) => {
    const perfStartedAt = Date.now();
    try {
        const { startDate, endDate, selectedUserIds } = req.body;
        if (!startDate || !endDate) {
            return res.status(400).json({ success: false, message: 'startDate and endDate are required' });
        }

        const rangeCalendarDays = inclusiveCalendarDaysFromIsoDateStrings(startDate, endDate);
        if (!Number.isFinite(rangeCalendarDays) || rangeCalendarDays < 1) {
            return res.status(400).json({ success: false, message: 'Invalid date range' });
        }
        const maxFromEnv = Number(
            process.env.ATTENDANCE_LOG_SHEET_MAX_RANGE_DAYS ??
                process.env.EMPLOYEE_LOG_SHEET_MAX_RANGE_DAYS
        );
        const maxRangeDays =
            Number.isFinite(maxFromEnv) && maxFromEnv > 0 ? maxFromEnv : 400;
        if (rangeCalendarDays > maxRangeDays) {
            return res.status(413).json({
                success: false,
                message: `Date range exceeds maximum of ${maxRangeDays} days`,
                code: 'DATE_RANGE_TOO_LARGE',
            });
        }

        // IMPORTANT: Attendance records are stored with dates normalized to IST midnight
        // (via setHours(0,0,0,0) in local IST timezone on the server).
        // IST midnight = UTC-5:30, so Feb 10 00:00 IST = Feb 9 18:30 UTC.
        // We must use IST-aware boundaries to correctly match records.
        const start = new Date(startDate + 'T00:00:00.000+05:30');
        const end = new Date(endDate + 'T23:59:59.999+05:30');

        const matchQuery: any = {
            date: { $gte: start, $lte: end }
        };

        if (selectedUserIds && selectedUserIds.length > 0) {
            matchQuery.employeeId = { $in: selectedUserIds.map((id: string) => new mongoose.Types.ObjectId(id)) };
        }

        const userIdsSuffix = Array.isArray(selectedUserIds) && selectedUserIds.length > 0
            ? `:uids=${[...selectedUserIds].sort().join(",")}`
            : "";
        const attendanceCacheKey = `logsheet:att:${startDate}:${endDate}${userIdsSuffix}`;

        const cached = await getOrSetCache<{ records: any[]; taskLogs: any[] }>(
            attendanceCacheKey,
            async () => {
                const records = await mongoose.model('attendanceRecords').find(matchQuery)
                    .populate({ path: 'employeeId', select: 'firstName lastName department designation initials color' })
                    .lean();

                const flatLogs = await aggregateWorkLogsInDateRange(start, end, {
                    selectedUserIds: Array.isArray(selectedUserIds) ? selectedUserIds : undefined,
                    maxTimeMS: 30000,
                });

                const taskLogs = flatLogs.map((row) => ({
                    userRef: row.userRef,
                    date: row.date,
                    hours: row.hours,
                }));

                return { records, taskLogs };
            },
            60
        );

        const records = cached?.records ?? [];
        const taskLogs = cached?.taskLogs ?? [];

        logOperationTiming('getAttendanceLogSheet', Date.now() - perfStartedAt, {
            recordCount: records.length,
            taskLogRowCount: taskLogs.length,
            filteredByUsers: Array.isArray(selectedUserIds) ? selectedUserIds.length : 0,
        });

        res.status(200).json({ success: true, records, taskLogs });
    } catch (error: any) {
        console.error('Error fetching attendance logsheet:', error);
        logOperationTiming('getAttendanceLogSheet', Date.now() - perfStartedAt, { error: true });
        res.status(500).json({ success: false, message: error.message });
    }
};

/** POST /api/attendance/holidays/apply — re-apply special holidays to attendance (this year, up to today). */
export const applyHolidays = async (req: Request, res: Response) => {
    try {
        const { applyAllHolidaysForYear } = await import('../services/attendanceService');
        const year = parseInt(String(req.body?.year || new Date().getFullYear()), 10);
        const result = await applyAllHolidaysForYear(year);
        res.status(200).json({ success: true, message: `Holidays applied to ${result.dates.length} date(s)`, ...result });
    } catch (error: any) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ========== MONTHLY BIOMETRIC REPORT (HR template) ==========

const deptList = (v: any): string[] => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(',') : []).map((x: any) => String(x).trim()).filter(Boolean);

/** GET /api/attendance/monthly-report/days?from&to&departments — suggested day columns */
export const getMonthlyReportDays = async (req: Request, res: Response) => {
    try {
        const data = await getReportDays(String(req.query.from || ''), String(req.query.to || ''), deptList(req.query.departments));
        res.status(200).json({ success: true, data });
    } catch (error: any) {
        res.status(error instanceof ReportInputError ? 400 : 500).json({ success: false, message: error.message });
    }
};

/** POST /api/attendance/monthly-report { from, to, departments, days } — .xlsx download */
export const downloadMonthlyReport = async (req: Request, res: Response) => {
    try {
        const { from, to, days } = req.body || {};
        const out = await generateMonthlyReport({ from: String(from || ''), to: String(to || ''), departments: deptList(req.body?.departments), days: Array.isArray(days) ? days : undefined });
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${out.fileName.replace(/[^\w .()-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(out.fileName)}`);
        res.setHeader('X-Report-People', String(out.people));
        res.setHeader('X-Report-Days', String(out.days.length));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Report-People, X-Report-Days');
        res.status(200).send(out.buffer);
    } catch (error: any) {
        res.status(error instanceof ReportInputError ? 400 : 500).json({ success: false, message: error.message });
    }
};
