import { Request, Response } from 'express';
import * as lifecycleService from '../services/taskLifecycleService';
import * as actualHoursService from '../services/actualHoursService';
import * as productivityReportService from '../services/productivityReportService';

/**
 * 🔄 Task Lifecycle Controller
 * 
 * Handles 7-stage lifecycle management, acknowledgments, actual hours,
 * and the time-elapsed progress bar.
 */

// ═══════════════════════════════════════════════════════════════
// 🔄 LIFECYCLE STAGE ENDPOINTS
// ═══════════════════════════════════════════════════════════════

/**
 * POST /task/:id/acknowledge
 * Employee acknowledges task at current stage
 */
export const acknowledgeTask = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        const result = await lifecycleService.acknowledgeTask(id, {
            _id: user.userId || user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email,
            userRole: user.userRole,
        });

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in acknowledgeTask:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * POST /task/:id/lifecycle/nudge
 * Send reminders to pending acknowledgment members
 */
export const nudgePendingAcknowledgments = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        const result = await lifecycleService.nudgePendingAcknowledgments(id, {
            _id: user.userId || user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email,
            userRole: user.userRole,
        });

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in nudgePendingAcknowledgments:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * POST /task/:id/lifecycle/nudge/:employeeId
 * Send reminder to a specific pending member
 */
export const nudgeSpecificEmployee = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id, employeeId } = req.params;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        const result = await lifecycleService.nudgeSpecificEmployee(id, employeeId, {
            _id: user.userId || user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email,
            userRole: user.userRole,
        });

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in nudgeSpecificEmployee:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * POST /task/:id/lifecycle/advance
 * Advance task to next stage (role-validated)
 */
export const advanceStage = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { notes } = req.body;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        const result = await lifecycleService.advanceStage(id, {
            _id: user.userId || user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email,
            userRole: user.userRole,
        }, notes);

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in advanceStage:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * POST /task/:id/lifecycle/revert
 * Revert task to previous stage (admin only)
 */
export const revertStage = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        if (!reason) {
            res.status(400).json({ success: false, message: 'Reason is required for reverting a stage' });
            return;
        }

        const result = await lifecycleService.revertStage(id, {
            _id: user.userId || user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email,
            userRole: user.userRole,
        }, reason);

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in revertStage:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * GET /task/:id/lifecycle/timeline
 * Get full lifecycle timeline with timestamps and dwell times
 */
export const getLifecycleTimeline = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const result = await lifecycleService.getLifecycleTimeline(id);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getLifecycleTimeline:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * GET /task/:id/lifecycle/status
 * Get lifecycle status summary (for hover tooltip cards)
 */
export const getLifecycleStatus = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const result = await lifecycleService.getLifecycleStatus(id);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getLifecycleStatus:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * GET /tasks/bottleneck-analysis
 * Get bottleneck analysis across tasks
 */
export const getBottleneckAnalysis = async (req: Request, res: Response): Promise<void> => {
    try {
        const { startDate, endDate, orderType } = req.query;
        const result = await lifecycleService.getBottleneckAnalysis({
            startDate: startDate ? new Date(startDate as string) : undefined,
            endDate: endDate ? new Date(endDate as string) : undefined,
            orderType: orderType as string,
        });
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getBottleneckAnalysis:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// ═══════════════════════════════════════════════════════════════
// ⏱️ ACTUAL HOURS ENDPOINTS
// ═══════════════════════════════════════════════════════════════

/**
 * POST /task/:id/actual-hours
 * Log actual hours against a task category
 */
export const logActualHours = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { category, hours, date, notes, isCustomCategory, onBehalfOfId, onBehalfOfName } = req.body;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        if (!category || hours === undefined || !date) {
            res.status(400).json({ success: false, message: 'Category, hours, and date are required' });
            return;
        }

        const result = await actualHoursService.logActualHours({
            taskId: id,
            category,
            hours: parseFloat(hours),
            date: new Date(date),
            notes,
            isCustomCategory,
            user: {
                _id: user.userId || user._id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
                email: user.email,
                userRole: user.userRole,
            },
            onBehalfOfId,
            onBehalfOfName,
        });

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in logActualHours:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * PUT /task/:id/actual-hours/:logId
 * Update an existing hour log
 */
export const updateActualHours = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id, logId } = req.params;
        const { hours, notes, category, date } = req.body;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        const result = await actualHoursService.updateActualHours(
            id, logId,
            { hours: hours !== undefined ? parseFloat(hours) : undefined, notes, category, date: date ? new Date(date) : undefined },
            {
                _id: user.userId || user._id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
                email: user.email,
                userRole: user.userRole,
            }
        );

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in updateActualHours:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * DELETE /task/:id/actual-hours/:logId
 * Delete an hour log (admin only)
 */
export const deleteActualHours = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id, logId } = req.params;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        const result = await actualHoursService.deleteActualHours(id, logId, {
            _id: user.userId || user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email,
            userRole: user.userRole,
        });

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in deleteActualHours:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * GET /task/:id/actual-hours/summary
 * Get est. vs actual per-category breakdown
 */
export const getActualHoursSummary = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const result = await actualHoursService.getActualHoursSummary(id);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getActualHoursSummary:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * GET /task/:id/actual-hours/categories
 * Get available categories for autocomplete
 */
export const getAvailableCategories = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { q } = req.query;
        const result = await actualHoursService.getAvailableCategories(id, q as string);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getAvailableCategories:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * POST /task/:id/actual-hours/category
 * Add a new task-local category
 */
export const addCustomCategory = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { categoryName } = req.body;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        if (!categoryName) {
            res.status(400).json({ success: false, message: 'Category name is required' });
            return;
        }

        const result = await actualHoursService.addCustomCategory(id, categoryName, {
            _id: user.userId || user._id,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            email: user.email,
            userRole: user.userRole,
        });

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in addCustomCategory:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * GET /task/:id/actual-hours/logs
 * Get all raw log entries for admin management
 */
export const getAllLogs = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const user = (req as any).user;

        if (!user) {
            res.status(401).json({ success: false, message: 'Unauthorized' });
            return;
        }

        const result = await actualHoursService.getAllLogs(id, {
            _id: user.userId || user._id,
            userRole: user.userRole,
        });

        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getAllLogs:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// ═══════════════════════════════════════════════════════════════
// 📊 PRODUCTIVITY & ANALYTICS REPORT ENDPOINTS
// ═══════════════════════════════════════════════════════════════

/**
 * POST /api/reports/productivity
 * Per-employee productivity with speed scores and variance
 */
export const getProductivityReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const result = await productivityReportService.getProductivityReport(req.body);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getProductivityReport:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * POST /api/reports/bottleneck
 * Stage dwell-time analysis with bottleneck detection and recommendations
 */
export const getBottleneckReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const result = await productivityReportService.getBottleneckReport(req.body);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getBottleneckReport:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * POST /api/reports/acknowledgment-analytics
 * Team acknowledgment response time rankings
 */
export const getAcknowledgmentAnalytics = async (req: Request, res: Response): Promise<void> => {
    try {
        const result = await productivityReportService.getAcknowledgmentAnalytics(req.body);
        res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
        console.error('Error in getAcknowledgmentAnalytics:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};
