// src/controller/session.controller.ts
import { Request, Response } from 'express';
import * as SessionService from '../services/sessionService';

/**
 * 🔐 Session Controller
 * Handles session management API endpoints
 */

/**
 * Get all active sessions (admin only)
 * GET /api/sessions
 */
export const getAllSessions = async (req: Request, res: Response) => {
    try {
        const { limit = 100, skip = 0 } = req.query;

        const result = await SessionService.getAllActiveSessions({
            limit: parseInt(limit as string),
            skip: parseInt(skip as string)
        });

        if (!result.success) {
            return res.status(500).json({ error: 'Failed to fetch sessions' });
        }

        return res.json({
            success: true,
            sessions: result.sessions,
            total: result.total,
            count: result.count
        });
    } catch (error) {
        console.error('Error in getAllSessions:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Get current user's sessions
 * GET /api/sessions/my
 */
export const getMySessions = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user?.id || (req as any).user?._id;
        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const result = await SessionService.getUserSessions(userId.toString());

        return res.json({
            success: true,
            sessions: result.sessions,
            count: result.count
        });
    } catch (error) {
        console.error('Error in getMySessions:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Get suspicious login alerts (admin only)
 * GET /api/sessions/suspicious
 */
export const getSuspiciousLogins = async (req: Request, res: Response) => {
    try {
        const { limit = 50, onlyActive = 'true' } = req.query;

        const result = await SessionService.getSuspiciousLogins({
            limit: parseInt(limit as string),
            onlyActive: onlyActive === 'true'
        });

        if (!result.success) {
            return res.status(500).json({ error: 'Failed to fetch suspicious logins' });
        }

        return res.json({
            success: true,
            sessions: result.sessions,
            count: result.count
        });
    } catch (error) {
        console.error('Error in getSuspiciousLogins:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Get session statistics (admin only)
 * GET /api/sessions/stats
 */
export const getSessionStats = async (req: Request, res: Response) => {
    try {
        const result = await SessionService.getSessionStats();

        if (!result.success) {
            return res.status(500).json({ error: 'Failed to fetch session stats' });
        }

        return res.json({
            success: true,
            stats: result.stats
        });
    } catch (error) {
        console.error('Error in getSessionStats:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Revoke a specific session
 * DELETE /api/sessions/:id
 */
export const revokeSession = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const revokedBy = (req as any).user?.id || (req as any).user?._id;

        if (!revokedBy) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        if (!id || id.length !== 24) {
            return res.status(400).json({ error: 'Invalid session ID' });
        }

        const result = await SessionService.revokeSession(id, revokedBy.toString(), reason);

        if (!result.success) {
            return res.status(404).json({ error: result.message });
        }

        return res.json({
            success: true,
            message: result.message
        });
    } catch (error) {
        console.error('Error in revokeSession:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Revoke all sessions for a user
 * DELETE /api/sessions/user/:userId
 */
export const revokeUserSessions = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;
        const { exceptCurrent } = req.query;
        const revokedBy = (req as any).user?.id || (req as any).user?._id;

        if (!revokedBy) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        if (!userId || userId.length !== 24) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        // If revoking own sessions, optionally exclude current session
        const exceptSessionId = exceptCurrent === 'true' ? (req as any).sessionId : undefined;

        const result = await SessionService.revokeAllUserSessions(
            userId,
            revokedBy.toString(),
            exceptSessionId
        );

        if (!result.success) {
            return res.status(500).json({ error: result.message });
        }

        return res.json({
            success: true,
            message: result.message,
            revokedCount: result.revokedCount
        });
    } catch (error) {
        console.error('Error in revokeUserSessions:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Get sessions for a specific user (admin only)
 * GET /api/sessions/user/:userId
 */
export const getUserSessions = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;
        const { includeRevoked = 'false' } = req.query;

        if (!userId || userId.length !== 24) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        const result = await SessionService.getUserSessions(userId, includeRevoked === 'true');

        return res.json({
            success: true,
            sessions: result.sessions,
            count: result.count
        });
    } catch (error) {
        console.error('Error in getUserSessions:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};
