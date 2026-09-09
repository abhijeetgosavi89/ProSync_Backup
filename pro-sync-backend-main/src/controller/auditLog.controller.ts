import { Request, Response } from 'express';
import auditLogService from '../services/auditLogService';

/**
 * 📋 AuditLog Controller - Endpoints for viewing audit logs
 */

/**
 * Get audit logs with filters
 * GET /api/audit-logs
 */
export const getAuditLogs = async (req: Request, res: Response): Promise<void> => {
    try {
        const {
            entityType,
            entityId,
            userId,
            action,
            startDate,
            endDate,
            projectId,
            taskId,
            page = 1,
            limit = 50
        } = req.query;

        const filters = {
            entityType: entityType as string | undefined,
            entityId: entityId as string | undefined,
            userId: userId as string | undefined,
            action: action as string | undefined,
            projectId: projectId as string | undefined,
            taskId: taskId as string | undefined,
            startDate: startDate ? new Date(startDate as string) : undefined,
            endDate: endDate ? new Date(endDate as string) : undefined
        };

        const options = {
            limit: parseInt(limit as string),
            skip: (parseInt(page as string) - 1) * parseInt(limit as string),
            sort: { createdAt: -1 as const }
        };

        const { logs, total } = await auditLogService.getAuditLogs(filters, options);

        res.status(200).json({
            success: true,
            data: {
                logs,
                pagination: {
                    page: parseInt(page as string),
                    limit: parseInt(limit as string),
                    total,
                    totalPages: Math.ceil(total / parseInt(limit as string))
                }
            }
        });
    } catch (error) {
        console.error('Error fetching audit logs:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch audit logs',
            error: (error as Error).message
        });
    }
};

/**
 * Get audit logs for a specific entity
 * GET /api/audit-logs/:entityType/:entityId
 */
export const getEntityAuditLogs = async (req: Request, res: Response): Promise<void> => {
    try {
        const { entityType, entityId } = req.params;
        const { page = 1, limit = 50 } = req.query;

        const options = {
            limit: parseInt(limit as string),
            skip: (parseInt(page as string) - 1) * parseInt(limit as string)
        };

        const { logs, total } = await auditLogService.getEntityAuditLogs(
            entityType,
            entityId,
            options
        );

        res.status(200).json({
            success: true,
            data: {
                logs,
                pagination: {
                    page: parseInt(page as string),
                    limit: parseInt(limit as string),
                    total,
                    totalPages: Math.ceil(total / parseInt(limit as string))
                }
            }
        });
    } catch (error) {
        console.error('Error fetching entity audit logs:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch entity audit logs',
            error: (error as Error).message
        });
    }
};

/**
 * Get user's activity history
 * GET /api/audit-logs/user/:userId
 */
export const getUserActivityHistory = async (req: Request, res: Response): Promise<void> => {
    try {
        const { userId } = req.params;
        const { page = 1, limit = 50 } = req.query;

        const options = {
            limit: parseInt(limit as string),
            skip: (parseInt(page as string) - 1) * parseInt(limit as string)
        };

        const { logs, total } = await auditLogService.getUserActivityHistory(
            userId,
            options
        );

        res.status(200).json({
            success: true,
            data: {
                logs,
                pagination: {
                    page: parseInt(page as string),
                    limit: parseInt(limit as string),
                    total,
                    totalPages: Math.ceil(total / parseInt(limit as string))
                }
            }
        });
    } catch (error) {
        console.error('Error fetching user activity history:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch user activity history',
            error: (error as Error).message
        });
    }
};

/**
 * Get task history (all changes for a specific task)
 * GET /api/audit-logs/task/:taskId
 */
export const getTaskHistory = async (req: Request, res: Response): Promise<void> => {
    try {
        const { taskId } = req.params;
        const { page = 1, limit = 100 } = req.query;

        const { logs, total } = await auditLogService.getAuditLogs(
            { taskId },
            {
                limit: parseInt(limit as string),
                skip: (parseInt(page as string) - 1) * parseInt(limit as string)
            }
        );

        res.status(200).json({
            success: true,
            data: {
                taskId,
                history: logs,
                pagination: {
                    page: parseInt(page as string),
                    limit: parseInt(limit as string),
                    total,
                    totalPages: Math.ceil(total / parseInt(limit as string))
                }
            }
        });
    } catch (error) {
        console.error('Error fetching task history:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch task history',
            error: (error as Error).message
        });
    }
};

/**
 * Get project history (all changes for a specific project and its tasks)
 * GET /api/audit-logs/project/:projectId
 */
export const getProjectHistory = async (req: Request, res: Response): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { page = 1, limit = 100 } = req.query;

        const { logs, total } = await auditLogService.getAuditLogs(
            { projectId },
            {
                limit: parseInt(limit as string),
                skip: (parseInt(page as string) - 1) * parseInt(limit as string)
            }
        );

        res.status(200).json({
            success: true,
            data: {
                projectId,
                history: logs,
                pagination: {
                    page: parseInt(page as string),
                    limit: parseInt(limit as string),
                    total,
                    totalPages: Math.ceil(total / parseInt(limit as string))
                }
            }
        });
    } catch (error) {
        console.error('Error fetching project history:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch project history',
            error: (error as Error).message
        });
    }
};

/**
 * Create an audit log entry
 * POST /api/audit-logs
 */
export const createAuditLog = async (req: Request, res: Response): Promise<void> => {
    try {
        const { action, entityId, entityType, user, details, changes, metadata } = req.body;
        const log = await auditLogService.createAuditLog({
            action: action || 'UPDATE',
            entityId: entityId || req.body._id,
            entityType: entityType || 'Task',
            actionDescription: details || 'Action logged via API',
            changes: changes || [],
            userId: user?._id || (req as any).user?._id,
            userName: user?.name || (req as any).user?.name || 'System',
            userEmail: user?.email || (req as any).user?.email || 'system@prosync.com',
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'] as string,
            metadata: metadata || {}
        });
        res.status(201).json({ success: true, data: log });
    } catch (error) {
        console.error('Error creating audit log:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create audit log',
            error: (error as Error).message
        });
    }
};

export default {
    getAuditLogs,
    getEntityAuditLogs,
    getUserActivityHistory,
    getTaskHistory,
    getProjectHistory,
    createAuditLog
};
