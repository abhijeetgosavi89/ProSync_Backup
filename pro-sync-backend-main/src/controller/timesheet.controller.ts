import { Request, Response } from 'express';
import timesheetService from '../services/timesheetService';

/**
 * ⏰ TimeSheet Controller - Clock-in/out and attendance endpoints
 */

// Helper to get user from request
const getUser = (req: Request) => {
    const user = (req as any).user;
    return {
        _id: user?._id || user?.id,
        firstName: user?.firstName || 'Unknown',
        lastName: user?.lastName || 'User',
        email: user?.email || 'unknown@email.com'
    };
};

/**
 * Clock In
 * POST /api/timesheet/clock-in
 */
export const clockIn = async (req: Request, res: Response): Promise<void> => {
    try {
        const user = getUser(req);
        const { location, notes, autoClocked } = req.body;

        const timesheet = await timesheetService.clockIn(
            user._id,
            `${user.firstName} ${user.lastName}`,
            {
                autoClocked: autoClocked || false,
                location,
                notes,
                userInfo: user
            }
        );

        res.status(200).json({
            success: true,
            message: 'Clocked in successfully',
            data: {
                timesheet,
                clockInTime: new Date()
            }
        });
    } catch (error) {
        console.error('Clock-in error:', error);
        res.status(400).json({
            success: false,
            message: (error as Error).message || 'Failed to clock in'
        });
    }
};

/**
 * Clock Out
 * POST /api/timesheet/clock-out
 */
export const clockOut = async (req: Request, res: Response): Promise<void> => {
    try {
        const user = getUser(req);
        const { notes, autoClocked } = req.body;

        const timesheet = await timesheetService.clockOut(
            user._id,
            {
                autoClocked: autoClocked || false,
                notes,
                userInfo: user
            }
        );

        res.status(200).json({
            success: true,
            message: 'Clocked out successfully',
            data: {
                timesheet,
                clockOutTime: new Date()
            }
        });
    } catch (error) {
        console.error('Clock-out error:', error);
        res.status(400).json({
            success: false,
            message: (error as Error).message || 'Failed to clock out'
        });
    }
};

/**
 * Get Clock Status
 * GET /api/timesheet/status
 */
export const getClockStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        const user = getUser(req);
        const status = await timesheetService.getClockStatus(user._id);

        res.status(200).json({
            success: true,
            data: status
        });
    } catch (error) {
        console.error('Get clock status error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get clock status'
        });
    }
};

/**
 * Get Today's Timesheet
 * GET /api/timesheet/today
 */
export const getTodayTimesheet = async (req: Request, res: Response): Promise<void> => {
    try {
        const user = getUser(req);
        const timesheet = await timesheetService.getTimesheet(user._id);

        res.status(200).json({
            success: true,
            data: timesheet || {
                message: 'No timesheet for today yet'
            }
        });
    } catch (error) {
        console.error('Get today timesheet error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get today\'s timesheet'
        });
    }
};

/**
 * Get Attendance Stats
 * GET /api/timesheet/attendance-stats
 */
export const getAttendanceStats = async (req: Request, res: Response): Promise<void> => {
    try {
        const user = getUser(req);
        const { startDate, endDate } = req.query;

        const stats = await timesheetService.getAttendanceStats(
            user._id,
            startDate ? new Date(startDate as string) : undefined,
            endDate ? new Date(endDate as string) : undefined
        );

        res.status(200).json({
            success: true,
            data: stats
        });
    } catch (error) {
        console.error('Get attendance stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get attendance stats'
        });
    }
};

/**
 * Get Weekly Summary
 * GET /api/timesheet/weekly-summary
 */
export const getWeeklySummary = async (req: Request, res: Response): Promise<void> => {
    try {
        const user = getUser(req);
        const { weekStartDate } = req.query;

        const summary = await timesheetService.getWeeklySummary(
            user._id,
            weekStartDate ? new Date(weekStartDate as string) : undefined
        );

        res.status(200).json({
            success: true,
            data: summary
        });
    } catch (error) {
        console.error('Get weekly summary error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get weekly summary'
        });
    }
};

/**
 * Get Timesheets for Date Range
 * GET /api/timesheet/history
 */
export const getTimesheetHistory = async (req: Request, res: Response): Promise<void> => {
    try {
        const user = getUser(req);
        const { startDate, endDate } = req.query;

        if (!startDate || !endDate) {
            res.status(400).json({
                success: false,
                message: 'startDate and endDate are required'
            });
            return;
        }

        const timesheets = await timesheetService.getTimesheets(
            user._id,
            new Date(startDate as string),
            new Date(endDate as string)
        );

        res.status(200).json({
            success: true,
            data: timesheets
        });
    } catch (error) {
        console.error('Get timesheet history error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get timesheet history'
        });
    }
};

/**
 * Get Employee's Timesheet (for admins)
 * GET /api/timesheet/employee/:employeeId
 */
export const getEmployeeTimesheet = async (req: Request, res: Response): Promise<void> => {
    try {
        const { employeeId } = req.params;
        const { date } = req.query;

        const timesheet = await timesheetService.getTimesheet(
            employeeId,
            date ? new Date(date as string) : undefined
        );

        res.status(200).json({
            success: true,
            data: timesheet
        });
    } catch (error) {
        console.error('Get employee timesheet error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get employee timesheet'
        });
    }
};

/**
 * Get Employee's Attendance Stats (for admins)
 * GET /api/timesheet/employee/:employeeId/attendance
 */
export const getEmployeeAttendanceStats = async (req: Request, res: Response): Promise<void> => {
    try {
        const { employeeId } = req.params;
        const { startDate, endDate } = req.query;

        const stats = await timesheetService.getAttendanceStats(
            employeeId,
            startDate ? new Date(startDate as string) : undefined,
            endDate ? new Date(endDate as string) : undefined
        );

        res.status(200).json({
            success: true,
            data: stats
        });
    } catch (error) {
        console.error('Get employee attendance stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get employee attendance stats'
        });
    }
};

export default {
    clockIn,
    clockOut,
    getClockStatus,
    getTodayTimesheet,
    getAttendanceStats,
    getWeeklySummary,
    getTimesheetHistory,
    getEmployeeTimesheet,
    getEmployeeAttendanceStats
};
