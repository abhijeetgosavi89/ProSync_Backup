import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import timesheetController from '../controller/timesheet.controller';

const router = express.Router();

/**
 * ⏰ TimeSheet Routes - Clock-in/out and attendance tracking
 */

// ============ Employee Routes ============

// Clock in
router.post('/clock-in', authMiddleware, timesheetController.clockIn);

// Clock out
router.post('/clock-out', authMiddleware, timesheetController.clockOut);

// Get current clock status
router.get('/status', authMiddleware, timesheetController.getClockStatus);

// Get today's timesheet
router.get('/today', authMiddleware, timesheetController.getTodayTimesheet);

// Get attendance stats (for current user)
router.get('/attendance-stats', authMiddleware, timesheetController.getAttendanceStats);

// Get weekly summary (for current user)
router.get('/weekly-summary', authMiddleware, timesheetController.getWeeklySummary);

// Get timesheet history (for current user)
router.get('/history', authMiddleware, timesheetController.getTimesheetHistory);

// ============ Admin Routes ============

// Get specific employee's timesheet
router.get('/employee/:employeeId', authMiddleware, timesheetController.getEmployeeTimesheet);

// Get specific employee's attendance stats
router.get('/employee/:employeeId/attendance', authMiddleware, timesheetController.getEmployeeAttendanceStats);

export default router;
