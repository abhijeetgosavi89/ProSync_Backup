// src/router/session.routes.ts
import { Router, RequestHandler } from 'express';
import * as SessionController from '../controller/session.controller';
import { authMiddleware, authorizeRoles } from '../middleware/authMiddleware';

/**
 * 🔐 Session Management Routes
 * 
 * Admin endpoints for viewing and managing user sessions.
 * Includes suspicious login alerts and remote session revocation.
 */

const router = Router();

// ========== USER ROUTES ==========

// Get current user's sessions
router.get('/my', authMiddleware as RequestHandler, SessionController.getMySessions as RequestHandler);

// ========== ADMIN ROUTES ==========

// Get all active sessions (admin/super only)
router.get('/',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    SessionController.getAllSessions as RequestHandler
);

// Get session statistics
router.get('/stats',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    SessionController.getSessionStats as RequestHandler
);

// Get suspicious login alerts
router.get('/suspicious',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    SessionController.getSuspiciousLogins as RequestHandler
);

// Get sessions for a specific user
router.get('/user/:userId',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    SessionController.getUserSessions as RequestHandler
);

// Revoke a specific session
router.delete('/:id',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    SessionController.revokeSession as RequestHandler
);

// Revoke all sessions for a user
router.delete('/user/:userId',
    authMiddleware as RequestHandler,
    authorizeRoles('admin', 'Super', 'Super Developer') as RequestHandler,
    SessionController.revokeUserSessions as RequestHandler
);

export default router;
