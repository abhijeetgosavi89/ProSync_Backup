import { TimeSheet, ITimeSheet } from '../models/timesheetModel/timesheet.model';
import mongoose from 'mongoose';
import auditLogService from './auditLogService';

/**
 * ⏰ TimeSheet Service - Employee office hours tracking
 * 
 * Handles clock-in/out, break management, and hours calculation
 * This is SEPARATE from task-based hours tracking
 */

// Configuration
const WORK_START_TIME = 9; // 9 AM
const WORK_END_TIME = 18; // 6 PM
const LATE_THRESHOLD_MINUTES = 15; // 15 minutes grace period
const EARLY_DEPARTURE_THRESHOLD_MINUTES = 30; // 30 minutes before end

/**
 * Get today's date at midnight (for consistent date comparison)
 */
const getTodayDate = (): Date => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
};

/**
 * Clock in employee
 */
export const clockIn = async (
    employeeId: string,
    employeeName: string,
    options: {
        autoClocked?: boolean;
        location?: { latitude?: number; longitude?: number; address?: string };
        notes?: string;
        userInfo?: { _id: string; firstName: string; lastName: string; email: string };
    } = {}
): Promise<ITimeSheet> => {
    const today = getTodayDate();
    const now = new Date();

    // Check if already clocked in today
    let timesheet = await TimeSheet.findOne({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        date: today
    });

    if (timesheet?.currentlyClocked) {
        throw new Error('Already clocked in. Please clock out first.');
    }

    // Check if late
    const expectedStart = new Date(today);
    expectedStart.setHours(WORK_START_TIME, 0, 0, 0);
    const isLate = now.getTime() > expectedStart.getTime() + (LATE_THRESHOLD_MINUTES * 60 * 1000);

    if (timesheet) {
        // Add new entry to existing timesheet
        timesheet.entries.push({
            clockIn: now,
            type: 'regular',
            autoClocked: options.autoClocked || false,
            location: options.location,
            notes: options.notes
        });
        timesheet.currentlyClocked = true;
        if (isLate && timesheet.entries.length === 1) {
            timesheet.isLateArrival = true;
        }
    } else {
        // Create new timesheet for today
        timesheet = new TimeSheet({
            employeeId: new mongoose.Types.ObjectId(employeeId),
            employeeName,
            date: today,
            entries: [{
                clockIn: now,
                type: 'regular',
                autoClocked: options.autoClocked || false,
                location: options.location,
                notes: options.notes
            }],
            currentlyClocked: true,
            isLateArrival: isLate
        });
    }

    await timesheet.save();

    // Log to audit
    if (options.userInfo) {
        await auditLogService.createAuditLog({
            entityType: 'timesheet',
            entityId: timesheet._id as mongoose.Types.ObjectId,
            entityName: `${employeeName}'s Timesheet`,
            action: 'CLOCK_IN',
            actionDescription: `${employeeName} clocked in at ${now.toLocaleTimeString()}${options.autoClocked ? ' (auto)' : ''}`,
            userId: options.userInfo._id,
            userName: `${options.userInfo.firstName} ${options.userInfo.lastName}`,
            userEmail: options.userInfo.email,
            metadata: {
                notes: isLate ? 'Late arrival' : undefined
            }
        });
    }

    return timesheet;
};

/**
 * Clock out employee
 */
export const clockOut = async (
    employeeId: string,
    options: {
        autoClocked?: boolean;
        notes?: string;
        userInfo?: { _id: string; firstName: string; lastName: string; email: string };
    } = {}
): Promise<ITimeSheet> => {
    const today = getTodayDate();
    const now = new Date();

    const timesheet = await TimeSheet.findOne({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        date: today
    });

    if (!timesheet) {
        throw new Error('No timesheet found for today. Please clock in first.');
    }

    if (!timesheet.currentlyClocked) {
        throw new Error('Not currently clocked in.');
    }

    // Find the active entry (no clockOut time)
    const activeEntry = timesheet.entries.find(e => !e.clockOut);
    if (!activeEntry) {
        throw new Error('No active clock-in entry found.');
    }

    // Check if early departure
    const expectedEnd = new Date(today);
    expectedEnd.setHours(WORK_END_TIME, 0, 0, 0);
    const isEarlyDeparture = now.getTime() < expectedEnd.getTime() - (EARLY_DEPARTURE_THRESHOLD_MINUTES * 60 * 1000);

    // Update the active entry
    activeEntry.clockOut = now;
    activeEntry.notes = options.notes || activeEntry.notes;

    // Mark timesheet status
    if (isEarlyDeparture) {
        timesheet.isEarlyDeparture = true;
    }

    // If no more entries expected, mark as completed
    if (now.getHours() >= WORK_END_TIME) {
        timesheet.status = 'completed';
    }

    await timesheet.save();

    // Log to audit
    if (options.userInfo) {
        const duration = Math.floor((now.getTime() - activeEntry.clockIn.getTime()) / (1000 * 60));
        const hours = Math.floor(duration / 60);
        const minutes = duration % 60;

        await auditLogService.createAuditLog({
            entityType: 'timesheet',
            entityId: timesheet._id as mongoose.Types.ObjectId,
            entityName: `${timesheet.employeeName}'s Timesheet`,
            action: 'CLOCK_OUT',
            actionDescription: `${timesheet.employeeName} clocked out at ${now.toLocaleTimeString()} (Session: ${hours}h ${minutes}m)${options.autoClocked ? ' (auto)' : ''}`,
            userId: options.userInfo._id,
            userName: `${options.userInfo.firstName} ${options.userInfo.lastName}`,
            userEmail: options.userInfo.email,
            metadata: {
                notes: isEarlyDeparture ? 'Early departure' : undefined
            }
        });
    }

    return timesheet;
};

/**
 * Start a break
 */
export const startBreak = async (
    employeeId: string,
    notes?: string
): Promise<ITimeSheet> => {
    // First clock out from regular work
    const timesheet = await clockOut(employeeId, { notes: 'Starting break' });

    // Then start a break entry (we'll mark it when break ends)
    return timesheet;
};

/**
 * End break (resume work)
 */
export const endBreak = async (
    employeeId: string,
    employeeName: string
): Promise<ITimeSheet> => {
    // Clock back in after break
    return clockIn(employeeId, employeeName, { notes: 'Returned from break' });
};

/**
 * Get employee's timesheet for a specific date
 */
export const getTimesheet = async (
    employeeId: string,
    date?: Date
): Promise<ITimeSheet | null> => {
    const targetDate = date ? new Date(date) : getTodayDate();
    targetDate.setHours(0, 0, 0, 0);

    return TimeSheet.findOne({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        date: targetDate
    }).lean() as Promise<ITimeSheet | null>;
};

/**
 * Get employee's timesheets for a date range
 */
export const getTimesheets = async (
    employeeId: string,
    startDate: Date,
    endDate: Date
): Promise<ITimeSheet[]> => {
    return TimeSheet.find({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        date: {
            $gte: startDate,
            $lte: endDate
        }
    })
        .sort({ date: -1 })
        .lean() as Promise<ITimeSheet[]>;
};

/**
 * Get clock-in status for employee
 */
export const getClockStatus = async (
    employeeId: string
): Promise<{
    isClockedIn: boolean;
    clockInTime?: Date;
    todayTotalMinutes: number;
    formattedHours: string;
}> => {
    const timesheet = await getTimesheet(employeeId);

    if (!timesheet) {
        return {
            isClockedIn: false,
            todayTotalMinutes: 0,
            formattedHours: '0h 0m'
        };
    }

    // Calculate current session if clocked in
    let todayMinutes = timesheet.totalMinutes;
    let clockInTime: Date | undefined;

    if (timesheet.currentlyClocked) {
        const activeEntry = timesheet.entries.find(e => !e.clockOut);
        if (activeEntry) {
            clockInTime = activeEntry.clockIn;
            const currentSessionMinutes = Math.floor((new Date().getTime() - activeEntry.clockIn.getTime()) / (1000 * 60));
            todayMinutes += currentSessionMinutes;
        }
    }

    const hours = Math.floor(todayMinutes / 60);
    const minutes = todayMinutes % 60;

    return {
        isClockedIn: timesheet.currentlyClocked,
        clockInTime,
        todayTotalMinutes: todayMinutes,
        formattedHours: `${hours}h ${minutes}m`
    };
};

/**
 * Get attendance stats for employee
 */
export const getAttendanceStats = async (
    employeeId: string,
    startDate?: Date,
    endDate?: Date
): Promise<{
    totalWorkingDays: number;
    presentDays: number;
    attendancePercentage: number;
    totalHoursWorked: number;
    averageHoursPerDay: number;
    lateArrivals: number;
    earlyDepartures: number;
    overtimeDays: number;
}> => {
    // Default to current month
    const now = new Date();
    const start = startDate || new Date(now.getFullYear(), now.getMonth(), 1);
    const end = endDate || new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const timesheets = await getTimesheets(employeeId, start, end);

    // Calculate working days (excluding weekends)
    let totalWorkingDays = 0;
    const current = new Date(start);
    while (current <= end && current <= now) {
        const day = current.getDay();
        if (day !== 0 && day !== 6) { // Not Sunday or Saturday
            totalWorkingDays++;
        }
        current.setDate(current.getDate() + 1);
    }

    const presentDays = timesheets.length;
    const attendancePercentage = totalWorkingDays > 0
        ? Math.round((presentDays / totalWorkingDays) * 100)
        : 0;

    let totalMinutes = 0;
    let lateArrivals = 0;
    let earlyDepartures = 0;
    let overtimeDays = 0;

    timesheets.forEach(ts => {
        totalMinutes += ts.totalMinutes;
        if (ts.isLateArrival) lateArrivals++;
        if (ts.isEarlyDeparture) earlyDepartures++;
        if (ts.hasOvertimeFlag) overtimeDays++;
    });

    return {
        totalWorkingDays,
        presentDays,
        attendancePercentage,
        totalHoursWorked: Math.round(totalMinutes / 60 * 10) / 10,
        averageHoursPerDay: presentDays > 0 ? Math.round((totalMinutes / presentDays / 60) * 10) / 10 : 0,
        lateArrivals,
        earlyDepartures,
        overtimeDays
    };
};

/**
 * Get weekly timesheet summary
 */
export const getWeeklySummary = async (
    employeeId: string,
    weekStartDate?: Date
): Promise<{
    weekStart: Date;
    weekEnd: Date;
    days: Array<{
        date: Date;
        dayName: string;
        totalMinutes: number;
        formattedHours: string;
        status: string;
        isLate: boolean;
    }>;
    totalMinutes: number;
    formattedTotal: string;
}> => {
    // Default to current week (Monday to Sunday)
    const now = new Date();
    const dayOfWeek = now.getDay();
    const weekStart = weekStartDate || new Date(now);
    weekStart.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    weekStart.setHours(0, 0, 0, 0);

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    const timesheets = await getTimesheets(employeeId, weekStart, weekEnd);
    const timesheetMap = new Map<string, ITimeSheet>();
    timesheets.forEach(ts => {
        const dateKey = ts.date.toISOString().split('T')[0];
        timesheetMap.set(dateKey, ts);
    });

    const days: Array<{
        date: Date;
        dayName: string;
        totalMinutes: number;
        formattedHours: string;
        status: string;
        isLate: boolean;
    }> = [];

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    let totalMinutes = 0;

    const current = new Date(weekStart);
    while (current <= weekEnd) {
        const dateKey = current.toISOString().split('T')[0];
        const ts = timesheetMap.get(dateKey);
        const dayOfWeek = current.getDay();

        let status = 'N/A';
        if (dayOfWeek === 0 || dayOfWeek === 6) {
            status = 'Weekend';
        } else if (current > now) {
            status = 'Upcoming';
        } else if (ts) {
            status = ts.status === 'completed' ? 'Present' : 'In Progress';
            totalMinutes += ts.totalMinutes;
        } else {
            status = 'Absent';
        }

        const minutes = ts?.totalMinutes || 0;
        days.push({
            date: new Date(current),
            dayName: dayNames[dayOfWeek],
            totalMinutes: minutes,
            formattedHours: `${Math.floor(minutes / 60)}h ${minutes % 60}m`,
            status,
            isLate: ts?.isLateArrival || false
        });

        current.setDate(current.getDate() + 1);
    }

    return {
        weekStart,
        weekEnd,
        days,
        totalMinutes,
        formattedTotal: `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
    };
};

export default {
    clockIn,
    clockOut,
    startBreak,
    endBreak,
    getTimesheet,
    getTimesheets,
    getClockStatus,
    getAttendanceStats,
    getWeeklySummary
};
