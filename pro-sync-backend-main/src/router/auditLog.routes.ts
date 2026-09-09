import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import auditLogController from '../controller/auditLog.controller';

const router = express.Router();

/**
 * 📋 Audit Log Routes - For viewing detailed change history
 */

// Get all audit logs with filters (admin only)
router.get('/', authMiddleware, auditLogController.getAuditLogs);

// Create audit log entry
router.post('/', authMiddleware, auditLogController.createAuditLog);

// Get audit logs for a specific entity
router.get('/:entityType/:entityId', authMiddleware, auditLogController.getEntityAuditLogs);

// Get user's activity history
router.get('/user/:userId', authMiddleware, auditLogController.getUserActivityHistory);

// Get task history (all changes for a specific task)
router.get('/task/:taskId', authMiddleware, auditLogController.getTaskHistory);

// Get project history (all changes for a specific project)
router.get('/project/:projectId', authMiddleware, auditLogController.getProjectHistory);

export default router;
