import { Router, RequestHandler } from 'express';
import * as BiometricController from '../controller/biometric.controller';
import { authMiddleware, authorizeRoles } from '../middleware/authMiddleware';
import { rolesOrHr } from '../middleware/hrAccess';

/**
 * 🔌 Biometric Routes
 * Device management, sync operations, and log viewing.
 * All routes require authentication. Device management requires admin/Super roles.
 */

const router = Router();

// ========== DEVICE MANAGEMENT (Admin/Super Only) ==========

router.post('/test-connection',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.testDeviceConnection as RequestHandler
);

router.post('/devices',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.addDevice as RequestHandler
);

router.get('/devices',
    authMiddleware as RequestHandler,
    BiometricController.getAllDevices as RequestHandler
);

router.put('/devices/:id',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.updateDevice as RequestHandler
);

router.delete('/devices/:id',
    authMiddleware as RequestHandler,
    authorizeRoles('Super', 'Super Developer') as RequestHandler,
    BiometricController.deleteDevice as RequestHandler
);

// ========== SYNC OPERATIONS (Admin/Super Only) ==========

router.post('/sync/:deviceId',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.triggerSync as RequestHandler
);

router.post('/sync-all',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.triggerSyncAll as RequestHandler
);

// ========== LOG VIEWING ==========

router.get('/logs',
    authMiddleware as RequestHandler,
    BiometricController.getRawLogs as RequestHandler
);

router.get('/unmapped-logs',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.getUnmappedLogs as RequestHandler
);

// ========== EMPLOYEE LINKING (Admin/Super Only) ==========

router.post('/link-employee',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.linkEmployeeToDevice as RequestHandler
);

router.post('/unlink-employee',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.unlinkEmployee as RequestHandler
);

router.get('/employee-mappings',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.getEmployeeMappings as RequestHandler
);

router.post('/web-punch',
    authMiddleware as RequestHandler,
    BiometricController.webPunch as RequestHandler
);

router.get('/device-users/:deviceId',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.getDeviceUsers as RequestHandler
);

// ========== ADVANCED CLOUD & DIRECT INGESTION ==========

router.post('/test-direct',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.testDirectTcp as RequestHandler
);

router.post('/test-cloud',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.testCloud as RequestHandler
);

router.post('/sync-cloud',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.syncCloud as RequestHandler
);

router.post('/recalculate-range',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.recalculateAttendanceRange as RequestHandler
);

// Repair one person's day (admins + HR) and sync health for the dashboard.
router.post('/resync-day',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.resyncEmployeeDay as RequestHandler
);

router.get('/health',
    authMiddleware as RequestHandler,
    rolesOrHr('admin', 'Super', 'Super Developer') as RequestHandler,
    BiometricController.getHealth as RequestHandler
);

export default router;

