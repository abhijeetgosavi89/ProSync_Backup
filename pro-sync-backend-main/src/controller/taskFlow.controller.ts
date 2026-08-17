import { Request, Response } from 'express';
import * as taskFlowService from '../services/taskFlowService';

/**
 * 🔄 Task Flow Controller - QC Workflow Endpoints
 */

// Helper to extract user info from request
const getUserFromRequest = (req: Request) => ({
    _id: req.body._id || req.body.userId,
    firstName: req.body.firstName || 'Unknown',
    lastName: req.body.lastName || '',
    email: req.body.email || '',
    userRole: req.body.userRole
});

const getRequestMeta = (req: Request) => ({
    ip: req.ip,
    userAgent: req.headers['user-agent']
});

/**
 * Start QC Review
 * POST /task/:id/qc/start
 */
export const startQcReview = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { reviewerId, reviewerName } = req.body;
        const user = getUserFromRequest(req);

        if (!reviewerId || !reviewerName) {
            res.status(400).json({ success: false, message: 'Reviewer ID and name are required' });
            return;
        }

        const result = await taskFlowService.startQcReview(
            id,
            reviewerId,
            reviewerName,
            user,
            getRequestMeta(req)
        );

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in startQcReview:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Add QC Error
 * POST /task/:id/qc/error
 */
export const addQcError = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { employeeId, errorTypeId, errorColor, description } = req.body;
        const user = getUserFromRequest(req);

        if (!employeeId || !errorTypeId || !errorColor) {
            res.status(400).json({
                success: false,
                message: 'Employee ID, error type ID, and error color are required'
            });
            return;
        }

        const result = await taskFlowService.addQcError(
            id,
            employeeId,
            { errorTypeId, errorColor, description },
            user,
            getRequestMeta(req)
        );

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in addQcError:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Submit Error Rectification
 * POST /task/:id/rectify/:errorId
 */
export const submitRectification = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id, errorId } = req.params;
        const { notes } = req.body;
        const user = getUserFromRequest(req);

        if (!notes) {
            res.status(400).json({ success: false, message: 'Rectification notes are required' });
            return;
        }

        const result = await taskFlowService.submitRectification(
            id,
            errorId,
            notes,
            user,
            getRequestMeta(req)
        );

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in submitRectification:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Verify Rectification
 * POST /task/:id/verify/:errorId
 */
export const verifyRectification = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id, errorId } = req.params;
        const { verified, notes } = req.body;
        const user = getUserFromRequest(req);

        if (verified === undefined) {
            res.status(400).json({ success: false, message: 'Verification status is required' });
            return;
        }

        const result = await taskFlowService.verifyRectification(
            id,
            errorId,
            verified,
            notes || '',
            user,
            getRequestMeta(req)
        );

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in verifyRectification:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Clear Task (QC Complete)
 * POST /task/:id/qc/clear
 */
export const clearTask = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { notes } = req.body;
        const user = getUserFromRequest(req);

        const result = await taskFlowService.clearTask(
            id,
            notes || 'No additional notes',
            user,
            getRequestMeta(req)
        );

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in clearTask:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Reopen Task
 * POST /task/:id/reopen
 */
export const reopenTask = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const user = getUserFromRequest(req);

        if (!reason) {
            res.status(400).json({ success: false, message: 'Reason for reopening is required' });
            return;
        }

        const result = await taskFlowService.reopenTask(
            id,
            reason,
            user,
            getRequestMeta(req)
        );

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in reopenTask:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Get Task Flow History
 * GET /task/:id/flow-history
 */
export const getTaskFlowHistory = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;

        const result = await taskFlowService.getTaskFlowHistory(id);

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in getTaskFlowHistory:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Get Task Insights
 * GET /tasks/insights
 */
export const getTaskInsights = async (req: Request, res: Response): Promise<void> => {
    try {
        const { startDate, endDate, employeeId } = req.query;

        const filters: any = {};
        if (startDate) filters.startDate = new Date(startDate as string);
        if (endDate) filters.endDate = new Date(endDate as string);
        if (employeeId) filters.employeeId = employeeId;

        const result = await taskFlowService.getTaskInsights(filters);

        if (result.success) {
            res.status(200).json(result);
        } else {
            res.status(400).json(result);
        }
    } catch (error) {
        console.error('Error in getTaskInsights:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

export default {
    startQcReview,
    addQcError,
    submitRectification,
    verifyRectification,
    clearTask,
    reopenTask,
    getTaskFlowHistory,
    getTaskInsights
};
