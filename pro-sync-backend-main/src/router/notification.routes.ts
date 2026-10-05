import { Router } from "express";
import {
    createSystemNotification,
    createUserNotification,
    createAdminNotification,
    createSuperNotification,
    getUserNotifications,
    getUnreadNotifications,
    getFilteredNotifications,
    getUnreadCount,
    getUrgentUnread,
    getByType,
    getByPriority,
    getPaginatedNotifications,
    getNotificationById,
    markAsViewed,
    markMultipleAsViewed,
    markAllAsViewed,
    getStatistics,
    updateNotification,
    deleteNotification,
    deleteMultipleNotifications,
    deleteAllNotifications,
    deleteOldNotifications,
    searchNotifications,
    sendNotificationController,
    sendBatchNotificationController,
    snoozeNotification,
    triggerTestReminderController,
} from "../controller/notification.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import { afterAuditMiddleware, beforeAuditMiddleware } from "../middleware/auditMiddleware";

const NotificationRouter = Router();

// ============================================
// TEST REMINDER ROUTE (Immediate & Scheduled Dual-Channel)
// ============================================
NotificationRouter.post(
    ["/notification/test-reminder", "/notifications/test-reminder"],
    requestLoggerMiddleware,
    authMiddleware,
    triggerTestReminderController
);

// ============================================
// EXISTING ROUTES - Matching Your Old Paths (MUST COME FIRST)
// ============================================

// Create notification (for testing or admin use)
NotificationRouter.post(
    "/notification/create",
    requestLoggerMiddleware,
    authMiddleware,
    beforeAuditMiddleware('Notification'),
    createUserNotification,
    afterAuditMiddleware
);

// Mark single notification as read
NotificationRouter.post(
    "/notification/mark-read/:notificationId",
    requestLoggerMiddleware,
    authMiddleware,
    beforeAuditMiddleware('Notification'),
    markAsViewed,
    afterAuditMiddleware
);

// Snooze a notification. Distinct from delete — it comes back later.
NotificationRouter.post(
    "/notification/snooze/:notificationId",
    requestLoggerMiddleware,
    authMiddleware,
    snoozeNotification
);

// Mark all notifications as read for a user
NotificationRouter.post(
    "/notification/mark-all-read/:employeeId",
    requestLoggerMiddleware,
    authMiddleware,
    beforeAuditMiddleware('Notification'),
    markAllAsViewed,
    afterAuditMiddleware
);

// Delete single notification
NotificationRouter.delete(
    "/notification/delete/:notificationId",
    requestLoggerMiddleware,
    authMiddleware,
    beforeAuditMiddleware('Notification'),
    deleteNotification,
    afterAuditMiddleware
);

// Delete all notifications for a user
NotificationRouter.delete(
    "/notification/delete-all/:employeeId",
    requestLoggerMiddleware,
    authMiddleware,
    beforeAuditMiddleware('Notification'),
    deleteAllNotifications,
    afterAuditMiddleware
);

// Get unread notification count
NotificationRouter.get(
    "/notification/unread-count/:employeeId",
    requestLoggerMiddleware,
    authMiddleware,
    beforeAuditMiddleware('Notification'),
    getUnreadCount,
    afterAuditMiddleware
);

// Get user notifications - MUST BE LAST among notification/:id routes
NotificationRouter.post(
    "/notification/:id",
    requestLoggerMiddleware,
    // authMiddleware,
    beforeAuditMiddleware('Notification'),
    getUserNotifications,
    afterAuditMiddleware
);

// ============================================
// NEW CREATE ROUTES (Different creator types)
// ============================================

NotificationRouter.post(
    "/notification/system",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    createSystemNotification,
    afterAuditMiddleware
);

NotificationRouter.post(
    "/notification/user",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    createUserNotification,
    afterAuditMiddleware
);

NotificationRouter.post(
    "/notification/admin",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    createAdminNotification,
    afterAuditMiddleware
);

NotificationRouter.post(
    "/notification/super",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    createSuperNotification,
    afterAuditMiddleware
);

// ============================================
// NEW GET ROUTES
// ============================================

NotificationRouter.get(
    "/notification/:employeeId/unread",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getUnreadNotifications,
    afterAuditMiddleware
);

NotificationRouter.post(
    "/notification/filter",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getFilteredNotifications,
    afterAuditMiddleware
);

NotificationRouter.get(
    "/notification/:employeeId/urgent",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getUrgentUnread,
    afterAuditMiddleware
);

NotificationRouter.get(
    "/notification/:employeeId/type/:type",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getByType,
    afterAuditMiddleware
);

NotificationRouter.get(
    "/notification/:employeeId/priority/:priority",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getByPriority,
    afterAuditMiddleware
);

NotificationRouter.get(
    "/notification/:employeeId/paginated",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getPaginatedNotifications,
    afterAuditMiddleware
);

NotificationRouter.get(
    "/notification/:employeeId/statistics",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getStatistics,
    afterAuditMiddleware
);

NotificationRouter.get(
    "/notification/:employeeId/search/:searchTerm",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    searchNotifications,
    afterAuditMiddleware
);

NotificationRouter.get(
    "/notification/detail/:id",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getNotificationById,
    afterAuditMiddleware
);

// Get all notifications for employee (alternative to POST)
NotificationRouter.get(
    "/notification/:employeeId",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    getUserNotifications,
    afterAuditMiddleware
);

// ============================================
// NEW MARK AS VIEWED ROUTES
// ============================================

NotificationRouter.put(
    "/notification/:id/view",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    markAsViewed,
    afterAuditMiddleware
);

NotificationRouter.put(
    "/notification/view/multiple",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    markMultipleAsViewed,
    afterAuditMiddleware
);

NotificationRouter.put(
    "/notification/:employeeId/view/all",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    markAllAsViewed,
    afterAuditMiddleware
);

// ============================================
// NEW UPDATE ROUTES
// ============================================

NotificationRouter.put(
    "/notification/:id",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    updateNotification,
    afterAuditMiddleware
);

// ============================================
// NEW DELETE ROUTES
// ============================================

NotificationRouter.delete(
    "/notification/:id",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    deleteNotification,
    afterAuditMiddleware
);

NotificationRouter.delete(
    "/notification/multiple",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    deleteMultipleNotifications,
    afterAuditMiddleware
);

NotificationRouter.delete(
    "/notification/:employeeId/all",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    deleteAllNotifications,
    afterAuditMiddleware
);

NotificationRouter.delete(
    "/notification/cleanup/old",
    authMiddleware,
    requestLoggerMiddleware,
    beforeAuditMiddleware('Notification'),
    deleteOldNotifications,
    afterAuditMiddleware
);

NotificationRouter.delete(
    "/notification/send",
    sendNotificationController
);

NotificationRouter.delete(
    "/notification/send-batch",
    sendBatchNotificationController
);

// ============================================
// FRONTEND-COMPATIBLE ROUTES (NotificationCenter.jsx expects these)
// ============================================

// PUT notifications/:id/read - Mark single as read (frontend uses PUT)
NotificationRouter.put(
    "/notifications/:notificationId/read",
    authMiddleware,
    requestLoggerMiddleware,
    markAsViewed  // Uses the fixed function that updates both read and isViewed
);

// POST notifications/mark-all-read - Mark all as read (no employeeId in URL, get from auth)
NotificationRouter.post(
    "/notifications/mark-all-read",
    (req: any, res: any, next: any) => { console.log(`🚀 [DEBUG] Hit /notifications/mark-all-read BODY: ${JSON.stringify(req.body)}`); next(); },
    authMiddleware,
    requestLoggerMiddleware,
    async (req: any, res: any) => {
        try {
            // ✅ FIXED: JWT token uses 'userId' field, not 'id' or '_id'
            console.log('📬 mark-all-read called');
            console.log('👤 req.user:', req.user);

            // ✅ FIXED: Prioritize req.body.userId (frontend explicit ID) over token ID
            // This ensures consistency with getUserNotifications which uses explicit ID
            const bodyUserId = req.body?.userId;
            const tokenUserId = req.user?.userId || req.user?.id || req.user?._id;

            console.log(`🔍 ID Resolution - Body: ${bodyUserId}, Token: ${tokenUserId}`);

            const userId = bodyUserId || tokenUserId;

            console.log('🔍 Final Resolved userId:', userId);

            if (!userId) {
                console.log('❌ No userId found in request');
                return res.status(400).json({ success: false, message: 'User ID required' });
            }

            const { markAllAsViewed } = await import('../services/notification.service');
            const result = await markAllAsViewed(userId);

            console.log('✅ markAllAsViewed result:', result);

            if (result.success) {
                return res.status(200).json(result);
            } else {
                return res.status(400).json(result);
            }
        } catch (error) {
            console.error('❌ Error in mark-all-read route:', error);
            return res.status(500).json({ success: false, message: 'Server error' });
        }
    }
);


// POST notifications/:id/delete - Delete notification (frontend uses POST)
NotificationRouter.post(
    "/notifications/:notificationId/delete",
    authMiddleware,
    requestLoggerMiddleware,
    deleteNotification
);

// ✅ ADDED: POST route for delete-all (frontend uses PostCall with POST method)
NotificationRouter.post(
    "/notification/delete-all/:employeeId",
    authMiddleware,
    requestLoggerMiddleware,
    deleteAllNotifications
);

// ✅ ADDED: POST route for delete single (frontend uses PostCall with POST method)
NotificationRouter.post(
    "/notification/delete/:notificationId",
    authMiddleware,
    requestLoggerMiddleware,
    deleteNotification
);


export default NotificationRouter;

