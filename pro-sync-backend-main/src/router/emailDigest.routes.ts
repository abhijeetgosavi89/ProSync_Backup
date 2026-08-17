import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { authMiddleware } from '../middleware/authMiddleware';
import { EmailDigestConfig, EmailDigestLog, DigestDefinition, NotificationTrigger } from '../models/emailDigestModel/emailDigest.model';
import { sendDailyDigest, sendWeeklyDigest, processDigestTrigger } from '../services/emailDigestService';
import {
    createBroadcast,
    updateBroadcast,
    cancelBroadcast,
    getBroadcasts,
    getBroadcastById,
    sendBroadcast,
    trackBroadcastInteraction
} from '../services/broadcastService';
import Employee from '../models/employeeModel/employee.model';
import logger from '../utils/logger';

const router = Router();

// ============================================
// EMAIL DIGEST CONFIGURATION ROUTES
// ============================================

/**
 * GET /email-digest/config
 * Get current user's email digest configuration
 */
router.get('/config', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        let config = await EmailDigestConfig.findOne({ userId });

        // Create default config if doesn't exist
        if (!config) {
            const user = await Employee.findById(userId);
            if (!user) {
                res.status(404).json({ message: 'User not found' });
                return;
            }

            config = await EmailDigestConfig.create({
                userId,
                email: user.email,
                role: user.userRole?.toLowerCase() || 'employee',
                department: user.department
            });
        }

        res.status(200).json(config);
    } catch (error) {
        logger.error('Error getting email digest config:', error);
        res.status(500).json({ message: 'Failed to get email digest configuration' });
    }
});

/**
 * PUT /email-digest/config
 * Update current user's email digest configuration
 */
router.put('/config', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;
        const updates = req.body;

        const config = await EmailDigestConfig.findOneAndUpdate(
            { userId },
            { $set: updates },
            { new: true, upsert: true }
        );

        res.status(200).json(config);
    } catch (error) {
        logger.error('Error updating email digest config:', error);
        res.status(500).json({ message: 'Failed to update email digest configuration' });
    }
});

/**
 * POST /email-digest/unsubscribe/:category
 * Unsubscribe from a specific category
 */
router.post('/unsubscribe/:category', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;
        const { category } = req.params;

        await EmailDigestConfig.findOneAndUpdate(
            { userId },
            { $addToSet: { unsubscribedCategories: category } }
        );

        res.status(200).json({ message: `Unsubscribed from ${category}` });
    } catch (error) {
        logger.error('Error unsubscribing:', error);
        res.status(500).json({ message: 'Failed to unsubscribe' });
    }
});

/**
 * POST /email-digest/test-daily
 * Send a test daily digest to the current user
 */
router.post('/test-daily', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        let config = await EmailDigestConfig.findOne({ userId });
        if (!config) {
            res.status(404).json({ message: 'Email digest configuration not found' });
            return;
        }

        const result = await sendDailyDigest(config);

        if (result) {
            res.status(200).json({ message: 'Test daily digest sent successfully' });
        } else {
            res.status(500).json({ message: 'Failed to send test digest' });
        }
    } catch (error) {
        logger.error('Error sending test daily digest:', error);
        res.status(500).json({ message: 'Failed to send test digest' });
    }
});

/**
 * GET /email-digest/logs
 * Get email digest logs for current user
 */
router.get('/logs', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;
        const { page = 1, limit = 20, type } = req.query;

        const query: any = { userId };
        if (type) {
            query.digestType = type;
        }

        const logs = await EmailDigestLog.find(query)
            .sort({ sentAt: -1 })
            .skip((Number(page) - 1) * Number(limit))
            .limit(Number(limit));

        const total = await EmailDigestLog.countDocuments(query);

        res.status(200).json({
            logs,
            total,
            pages: Math.ceil(total / Number(limit))
        });
    } catch (error) {
        logger.error('Error getting email digest logs:', error);
        res.status(500).json({ message: 'Failed to get email digest logs' });
    }
});

// ============================================
// BROADCAST MESSAGE ROUTES (Admin Only)
// ============================================

/**
 * Check if user is admin
 */
const isAdmin = async (userId: string): Promise<boolean> => {
    const user = await Employee.findById(userId);
    const adminRoles = ['admin', 'super-admin', 'super', 'super developer'];
    return adminRoles.includes(user?.userRole?.toLowerCase() || '');
};

/**
 * POST /email-digest/broadcast
 * Create a new broadcast message (Admin only)
 */
router.post('/broadcast', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can create broadcasts' });
            return;
        }

        const broadcast = await createBroadcast(req.body, userId);
        res.status(201).json(broadcast);
    } catch (error) {
        logger.error('Error creating broadcast:', error);
        res.status(500).json({ message: 'Failed to create broadcast' });
    }
});

/**
 * GET /email-digest/broadcasts
 * Get all broadcasts (Admin only)
 */
router.get('/broadcasts', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can view broadcasts' });
            return;
        }

        const { page = 1, limit = 20, status } = req.query;
        const result = await getBroadcasts(
            Number(page),
            Number(limit),
            status as string | undefined
        );

        res.status(200).json(result);
    } catch (error) {
        logger.error('Error getting broadcasts:', error);
        res.status(500).json({ message: 'Failed to get broadcasts' });
    }
});

/**
 * GET /email-digest/broadcast/triggers
 * Get all notification triggers (Admin only)
 */
router.get('/broadcast/triggers', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can view triggers' });
            return;
        }

        const triggers = await NotificationTrigger.find().sort({ createdAt: -1 });
        res.status(200).json(triggers);
    } catch (error) {
        logger.error('Error getting triggers:', error);
        res.status(500).json({ message: 'Failed to get triggers' });
    }
});

/**
 * POST /email-digest/broadcast/triggers
 * Create a new notification trigger (Admin only)
 */
router.post('/broadcast/triggers', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can create triggers' });
            return;
        }

        const trigger = new NotificationTrigger({
            ...req.body,
            createdBy: userId
        });

        await trigger.save();
        res.status(201).json(trigger);
    } catch (error: any) {
        logger.error('Error creating trigger:', error);
        res.status(400).json({ message: error.message || 'Failed to create trigger' });
    }
});

/**
 * PUT /email-digest/broadcast/triggers/:id
 * Update a notification trigger (Admin only)
 */
router.put('/broadcast/triggers/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can update triggers' });
            return;
        }

        const trigger = await NotificationTrigger.findByIdAndUpdate(
            req.params.id,
            { $set: req.body },
            { new: true }
        );

        if (!trigger) {
            res.status(404).json({ message: 'Trigger not found' });
            return;
        }

        res.status(200).json(trigger);
    } catch (error) {
        logger.error('Error updating trigger:', error);
        res.status(500).json({ message: 'Failed to update trigger' });
    }
});

/**
 * DELETE /email-digest/broadcast/triggers/:id
 * Delete a notification trigger (Admin only)
 */
router.delete('/broadcast/triggers/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can delete triggers' });
            return;
        }

        const trigger = await NotificationTrigger.findByIdAndDelete(req.params.id);

        if (!trigger) {
            res.status(404).json({ message: 'Trigger not found' });
            return;
        }

        res.status(200).json({ message: 'Trigger deleted' });
    } catch (error) {
        logger.error('Error deleting trigger:', error);
        res.status(500).json({ message: 'Failed to delete trigger' });
    }
});

/**
 * GET /email-digest/broadcast/:id
 * Get broadcast by ID (Admin only)
 */
router.get('/broadcast/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can view broadcasts' });
            return;
        }

        const broadcast = await getBroadcastById(req.params.id);

        if (!broadcast) {
            res.status(404).json({ message: 'Broadcast not found' });
            return;
        }

        res.status(200).json(broadcast);
    } catch (error) {
        logger.error('Error getting broadcast:', error);
        res.status(500).json({ message: 'Failed to get broadcast' });
    }
});

/**
 * PUT /email-digest/broadcast/:id
 * Update broadcast (Admin only)
 */
router.put('/broadcast/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can update broadcasts' });
            return;
        }

        const broadcast = await updateBroadcast(req.params.id, req.body);
        res.status(200).json(broadcast);
    } catch (error: any) {
        logger.error('Error updating broadcast:', error);
        res.status(400).json({ message: error.message || 'Failed to update broadcast' });
    }
});

/**
 * DELETE /email-digest/broadcast/:id
 * Cancel/Delete broadcast (Admin only)
 */
router.delete('/broadcast/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can delete broadcasts' });
            return;
        }

        const broadcast = await cancelBroadcast(req.params.id);
        res.status(200).json(broadcast);
    } catch (error: any) {
        logger.error('Error cancelling broadcast:', error);
        res.status(400).json({ message: error.message || 'Failed to cancel broadcast' });
    }
});

/**
 * POST /email-digest/broadcast/:id/send
 * Send broadcast immediately (Admin only)
 */
router.post('/broadcast/:id/send', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can send broadcasts' });
            return;
        }

        const result = await sendBroadcast(req.params.id);
        res.status(200).json(result);
    } catch (error: any) {
        logger.error('Error sending broadcast:', error);
        res.status(400).json({ message: error.message || 'Failed to send broadcast' });
    }
});

/**
 * POST /email-digest/broadcast/:id/track
 * Track broadcast interaction (read/click)
 */
router.post('/broadcast/:id/track', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;
        const { action } = req.body; // 'read' or 'click'

        if (!['read', 'click'].includes(action)) {
            res.status(400).json({ message: 'Invalid action' });
            return;
        }

        await trackBroadcastInteraction(req.params.id, userId, action);
        res.status(200).json({ message: 'Tracked successfully' });
    } catch (error) {
        logger.error('Error tracking broadcast interaction:', error);
        res.status(500).json({ message: 'Failed to track interaction' });
    }
});

// ============================================
// ADMIN CONFIGURATION ROUTES (SYSTEM DIGESTS)
// ============================================

/**
 * GET /email-digest/admin/configs
 * Get all system digest definitions (Admin only)
 */
router.get('/admin/configs', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can view configs' });
            return;
        }

        const { page = 1, limit = 50, frequency } = req.query;

        const query: any = {};
        if (frequency) query.frequency = frequency;

        const DigestDefinitionModel = mongoose.model('DigestDefinition');
        const configs = await DigestDefinitionModel.find(query)
            .populate('createdBy', 'firstName lastName email')
            .sort({ createdAt: -1 })
            .skip((Number(page) - 1) * Number(limit))
            .limit(Number(limit));

        const total = await DigestDefinitionModel.countDocuments(query);

        res.status(200).json({
            configs,
            total,
            pages: Math.ceil(total / Number(limit))
        });
    } catch (error) {
        logger.error('Error getting admin configs:', error);
        res.status(500).json({ message: 'Failed to get configurations' });
    }
});

/**
 * POST /email-digest/configs
 * Create a new system digest definition (Admin only)
 */
router.post('/configs', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can create digests' });
            return;
        }

        const DigestDefinitionModel = mongoose.model('DigestDefinition');
        const digest = new DigestDefinitionModel({
            ...req.body,
            createdBy: userId
        });

        await digest.save();
        res.status(201).json(digest);
    } catch (error: any) {
        logger.error('Error creating digest config:', error);
        res.status(400).json({ message: error.message || 'Failed to create digest' });
    }
});

/**
 * GET /email-digest/configs/:id
 * Get system digest definition by ID (Admin only)
 */
router.get('/configs/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can view digests' });
            return;
        }

        const DigestDefinitionModel = mongoose.model('DigestDefinition');
        const digest = await DigestDefinitionModel.findById(req.params.id);

        if (!digest) {
            res.status(404).json({ message: 'Digest configuration not found' });
            return;
        }

        res.status(200).json(digest);
    } catch (error) {
        logger.error('Error getting digest config:', error);
        res.status(500).json({ message: 'Failed to get digest' });
    }
});

/**
 * PUT /email-digest/configs/:id
 * Update a system digest definition (Admin only)
 */
router.put('/configs/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can update digests' });
            return;
        }

        const DigestDefinitionModel = mongoose.model('DigestDefinition');
        const digest = await DigestDefinitionModel.findByIdAndUpdate(
            req.params.id,
            { $set: req.body },
            { new: true }
        );

        if (!digest) {
            res.status(404).json({ message: 'Digest configuration not found' });
            return;
        }

        res.status(200).json(digest);
    } catch (error) {
        logger.error('Error updating digest config:', error);
        res.status(500).json({ message: 'Failed to update digest' });
    }
});

/**
 * DELETE /email-digest/configs/:id
 * Delete a system digest definition (Admin only)
 */
router.delete('/configs/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can delete digests' });
            return;
        }

        const DigestDefinitionModel = mongoose.model('DigestDefinition');

        logger.info(`Attempting to delete digest config: ${req.params.id}`);
        const digest = await DigestDefinitionModel.findByIdAndDelete(req.params.id);

        if (!digest) {
            logger.warn(`Digest config not found during delete: ${req.params.id}`);
            res.status(404).json({ message: 'Digest configuration not found' });
            return;
        }

        logger.info(`Successfully deleted digest config: ${req.params.id}`);
        res.status(200).json({ message: 'Digest configuration deleted' });
    } catch (error: any) {
        logger.error('Error deleting digest config:', error);
        const modelNames = mongoose.modelNames();
        res.status(500).json({
            message: 'Failed to delete digest',
            error: error.message,
            stack: error.stack,
            registeredModels: modelNames
        });
    }
});

/**
 * POST /email-digest/trigger/:id
 * Manually trigger a system digest (Admin only)
 */
router.post('/trigger/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can trigger digests' });
            return;
        }

        const digest = await DigestDefinition.findById(req.params.id);
        if (!digest) {
            res.status(404).json({ message: 'Digest configuration not found' });
            return;
        }

        // Process the trigger using the service
        logger.info(`Manually triggering digest: ${digest.name}`);
        const result = await processDigestTrigger(req.params.id);

        res.status(200).json({
            message: 'Digest triggered successfully',
            recipientCount: result.recipientCount,
            sent: result.sent,
            failed: result.failed
        });
    } catch (error) {
        logger.error('Error triggering digest:', error);
        res.status(500).json({ message: 'Failed to trigger digest' });
    }
});

/**
 * POST /email-digest/send-test/:id
 * Send test email for a config (Admin only)
 */
router.post('/send-test/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;
        const user = await Employee.findById(userId);

        if (!await isAdmin(userId) || !user) {
            res.status(403).json({ message: 'Permission denied' });
            return;
        }

        const digest = await DigestDefinition.findById(req.params.id);
        if (!digest) {
            res.status(404).json({ message: 'Digest configuration not found' });
            return;
        }

        // Mock sending test email
        logger.info(`Sending test digest '${digest.name}' to ${user.email}`);

        res.status(200).json({ message: 'Test email sent' });
    } catch (error) {
        logger.error('Error sending test email:', error);
        res.status(500).json({ message: 'Failed to send test email' });
    }
});



/**
 * GET /email-digest/admin/stats
 * Get email digest statistics (Admin only)
 */
router.get('/admin/stats', authMiddleware, async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user._id;

        if (!await isAdmin(userId)) {
            res.status(403).json({ message: 'Only administrators can view stats' });
            return;
        }

        const { startDate, endDate } = req.query;

        const dateQuery: any = {};
        if (startDate) dateQuery.$gte = new Date(startDate as string);
        if (endDate) dateQuery.$lte = new Date(endDate as string);

        const query = Object.keys(dateQuery).length > 0 ? { sentAt: dateQuery } : {};

        const stats = await EmailDigestLog.aggregate([
            { $match: query },
            {
                $group: {
                    _id: '$digestType',
                    total: { $sum: 1 },
                    delivered: { $sum: { $cond: ['$delivered', 1, 0] } },
                    opened: { $sum: { $cond: ['$opened', 1, 0] } },
                    clicked: { $sum: { $cond: ['$clicked', 1, 0] } },
                    bounced: { $sum: { $cond: ['$bounced', 1, 0] } }
                }
            }
        ]);

        // Get enabled counts
        const enabledCounts = await EmailDigestConfig.aggregate([
            {
                $group: {
                    _id: null,
                    dailyEnabled: { $sum: { $cond: ['$dailyDigest.enabled', 1, 0] } },
                    weeklyEnabled: { $sum: { $cond: ['$weeklyDigest.enabled', 1, 0] } },
                    monthlyEnabled: { $sum: { $cond: ['$monthlyDigest.enabled', 1, 0] } },
                    globalUnsubscribed: { $sum: { $cond: ['$globalUnsubscribe', 1, 0] } }
                }
            }
        ]);

        res.status(200).json({
            deliveryStats: stats,
            subscriptionStats: enabledCounts[0] || {}
        });
    } catch (error) {
        logger.error('Error getting admin stats:', error);
        res.status(500).json({ message: 'Failed to get statistics' });
    }
});

export default router;

