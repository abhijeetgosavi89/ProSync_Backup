import { Router, RequestHandler } from 'express';
import * as AttendanceController from '../controller/attendance.controller';
import { authMiddleware, authorizeRoles } from '../middleware/authMiddleware';
import { rolesOrHr, selfOrAttendanceViewer } from '../middleware/hrAccess';

/**
 * 📊 Attendance Routes
 * Personal attendance, team view, settings, regularisation, and export.
 * Settings modification restricted to Super Admin only.
 * Approver config restricted to Super Admin only (not even regular Admin).
 */

const router = Router();

// ========== PERSONAL ATTENDANCE (Any Employee) ==========

router.get('/my',
    authMiddleware as RequestHandler,
    AttendanceController.getMyAttendance as RequestHandler
);

router.get('/my/summary',
    authMiddleware as RequestHandler,
    AttendanceController.getMySummary as RequestHandler
);

router.get('/check-approver',
    authMiddleware as RequestHandler,
    AttendanceController.checkApproverStatus as RequestHandler
);

// ========== TEAM / ADMIN VIEWS ==========

router.get('/team',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    AttendanceController.getTeamAttendance as RequestHandler
);

router.get('/employee/:employeeId',
    authMiddleware as RequestHandler,
    selfOrAttendanceViewer,
    AttendanceController.getEmployeeAttendance as RequestHandler
);

router.get('/summary/:employeeId',
    authMiddleware as RequestHandler,
    selfOrAttendanceViewer,
    AttendanceController.getAttendanceSummary as RequestHandler
);

router.get('/punches/:employeeId',
    authMiddleware as RequestHandler,
    selfOrAttendanceViewer,
    AttendanceController.getPunchLogs as RequestHandler
);

// ========== SETTINGS (Super Admin ONLY) ==========

router.get('/settings',
    authMiddleware as RequestHandler,
    AttendanceController.getSettings as RequestHandler
);

router.put('/settings/shift',
    authMiddleware as RequestHandler,
    authorizeRoles('Super', 'Super Developer') as RequestHandler,
    AttendanceController.updateShiftSettings as RequestHandler
);

router.put('/settings/sync',
    authMiddleware as RequestHandler,
    authorizeRoles('Super', 'Super Developer') as RequestHandler,
    AttendanceController.updateSyncSettings as RequestHandler
);

router.put('/settings/rules',
    authMiddleware as RequestHandler,
    authorizeRoles('Super', 'Super Developer') as RequestHandler,
    AttendanceController.updateRules as RequestHandler
);

router.put('/settings/essl-cloud',
    authMiddleware as RequestHandler,
    authorizeRoles('Super', 'Super Developer') as RequestHandler,
    AttendanceController.updateEsslCloudSettings as RequestHandler
);


// ========== APPROVER MANAGEMENT (Super Admin ONLY — not even Admin) ==========

router.post('/settings/approvers',
    authMiddleware as RequestHandler,
    authorizeRoles('Super', 'Super Developer') as RequestHandler,
    AttendanceController.addApprover as RequestHandler
);

router.delete('/settings/approvers/:employeeId',
    authMiddleware as RequestHandler,
    authorizeRoles('Super', 'Super Developer') as RequestHandler,
    AttendanceController.removeApprover as RequestHandler
);

// ========== REGULARISATION (Any Employee Can Raise, Approvers Can Act) ==========

router.post('/regularisation',
    authMiddleware as RequestHandler,
    AttendanceController.raiseRegularisation as RequestHandler
);

router.get('/regularisation/my',
    authMiddleware as RequestHandler,
    AttendanceController.getMyRegularisations as RequestHandler
);

router.get('/regularisation/pending',
    authMiddleware as RequestHandler,
    AttendanceController.getPendingApprovals as RequestHandler
);

router.get('/regularisation/all',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    AttendanceController.getAllRegularisations as RequestHandler
);

router.put('/regularisation/:id/approve',
    authMiddleware as RequestHandler,
    AttendanceController.approveRegularisation as RequestHandler
);

router.put('/regularisation/:id/reject',
    authMiddleware as RequestHandler,
    AttendanceController.rejectRegularisation as RequestHandler
);

// ========== EXPORT & TOOLS (Admin/Super) ==========

router.get('/export',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    AttendanceController.exportAttendance as RequestHandler
);

router.get('/monthly-report/days',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    AttendanceController.getMonthlyReportDays as RequestHandler
);

router.post('/monthly-report',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    AttendanceController.downloadMonthlyReport as RequestHandler
);

router.post('/holidays/apply',
    authMiddleware as RequestHandler,
    rolesOrHr('Super', 'Super Developer') as RequestHandler,
    AttendanceController.applyHolidays as RequestHandler
);

router.post('/recalculate',
    authMiddleware as RequestHandler,
    rolesOrHr('Super', 'Super Developer') as RequestHandler,
    AttendanceController.recalculateAttendance as RequestHandler
);

router.post('/logsheet',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    AttendanceController.getAttendanceLogSheet as RequestHandler
);

export default router;
