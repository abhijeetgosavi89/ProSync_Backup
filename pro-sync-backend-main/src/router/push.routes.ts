// Push Notification Routes
// Handles Web Push subscription management

import { Router, Request, Response } from 'express';
import { savePushSubscription, removePushSubscription, getVapidPublicKey } from '../services/pushService';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

/**
 * GET /push/vapid-public-key
 * Returns the VAPID public key for client-side push subscription
 */
router.get('/vapid-public-key', (req: Request, res: Response): void => {
    try {
        const publicKey = getVapidPublicKey();

        if (!publicKey) {
            res.status(500).json({
                success: false,
                message: 'VAPID keys not configured. Please run: npx web-push generate-vapid-keys'
            });
            return;
        }

        res.json({
            success: true,
            publicKey
        });
    } catch (error: any) {
        console.error('Error getting VAPID key:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get VAPID public key'
        });
    }
});

/**
 * POST /push/subscribe
 * Save push subscription for authenticated user
 */
router.post('/subscribe', authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const user = (req as any).user;
        const { subscription, device, browser } = req.body;

        if (!subscription || !subscription.endpoint || !subscription.keys) {
            res.status(400).json({
                success: false,
                message: 'Invalid subscription object'
            });
            return;
        }

        await savePushSubscription(
            user._id || user.userId,
            subscription,
            device || 'web',
            browser
        );

        console.log(`✅ Push subscription saved for user ${user._id || user.userId}`);

        res.json({
            success: true,
            message: 'Push subscription saved successfully'
        });
    } catch (error: any) {
        console.error('Error saving push subscription:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to save push subscription'
        });
    }
});

/**
 * POST /push/unsubscribe
 * Remove push subscription for authenticated user
 */
router.post('/unsubscribe', authMiddleware, async (req: Request, res: Response): Promise<void> => {
    try {
        const user = (req as any).user;
        const { endpoint } = req.body;

        if (!endpoint) {
            res.status(400).json({
                success: false,
                message: 'Endpoint is required'
            });
            return;
        }

        await removePushSubscription(user._id || user.userId, endpoint);

        console.log(`🔕 Push subscription removed for user ${user._id || user.userId}`);

        res.json({
            success: true,
            message: 'Push subscription removed successfully'
        });
    } catch (error: any) {
        console.error('Error removing push subscription:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to remove push subscription'
        });
    }
});

export default router;
