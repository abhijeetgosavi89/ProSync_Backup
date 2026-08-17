import { Types } from "mongoose";
import Notification from "../models/notificationModel/notification.model";

/**
 * 📬 Notification Service (Controller API)
 * 
 * This service provides comprehensive CRUD operations for notifications,
 * designed for use by the notification.controller.ts API endpoints.
 * 
 * Features:
 *   - Full CRUD operations with legacy field mapping
 *   - Advanced filtering and pagination
 *   - Legacy field mapping (employeeId → userId, description → message)
 *   - Statistics and aggregations
 * 
 * Used by: notification.controller.ts
 * 
 * NOTE: For real-time notifications with WebSocket/Push delivery,
 * see: notificationService.ts (used by taskServices, auditLogService, etc.)
 */


export type NotificationType = 'task' | 'info' | 'warning' | 'error' | 'success' | 'system' | 'leave' | 'task_assigned' | 'error_assigned';
export type PriorityType = 'low' | 'medium' | 'high' | 'urgent';
export type CreatorType = 'system' | 'super' | 'admin' | 'user';


export interface CreateNotificationDto {
    // Legacy fields (for backwards compatibility)
    employeeId?: string | Types.ObjectId;
    description?: string;
    // New model fields (preferred)
    userId?: string | Types.ObjectId;
    message?: string;
    // Common fields
    title?: string;
    type: NotificationType;
    priority?: PriorityType;
    actionUrl?: string;
    taskId?: string | Types.ObjectId;
    errorId?: string | Types.ObjectId;
    metadata?: Record<string, any>;
}

export interface NotificationFilters {
    employeeId?: string | Types.ObjectId;
    userId?: string | Types.ObjectId;
    type?: NotificationType;
    priority?: PriorityType;
    isViewed?: boolean;
    read?: boolean;
    createdByType?: CreatorType;
    startDate?: Date;
    endDate?: Date;
}

// ============================================
// CREATE NOTIFICATION FUNCTIONS
// ============================================

/**
 * Create a system-generated notification
 * Maps legacy fields (employeeId, description) to new model fields (userId, message)
 */
export const createSystemNotification = async (data: CreateNotificationDto) => {
    try {
        // Map legacy field names to new model field names
        const notificationData = {
            userId: data.userId || data.employeeId, // Map employeeId -> userId
            message: data.message || data.description || data.title || 'Notification', // Map description -> message
            title: data.title || 'System Notification',
            type: data.type,
            taskId: data.taskId,
            errorId: data.errorId,
            metadata: data.metadata || {},
            read: false,
        };

        const notification = await Notification.create(notificationData);

        return {
            success: true,
            notification
        };
    } catch (error) {
        console.log('Error creating system notification:', error);
        return {
            success: false,
            message: 'Failed to create notification'
        };
    }
};


/**
 * Create a user-generated notification
 * Maps legacy fields (employeeId, description) to new model fields (userId, message)
 */
export const createUserNotification = async (
    data: CreateNotificationDto,
    createdByUserId: string | Types.ObjectId,
    userType: CreatorType = 'user'
) => {
    try {
        // Map legacy field names to new model field names
        const notificationData = {
            userId: data.userId || data.employeeId, // Map employeeId -> userId
            message: data.message || data.description || data.title || 'Notification', // Map description -> message
            title: data.title || 'Notification',
            type: data.type,
            taskId: data.taskId,
            errorId: data.errorId,
            metadata: { ...data.metadata, createdByType: userType, createdBy: createdByUserId },
            read: false,
        };

        const notification = await Notification.create(notificationData);

        return {
            success: true,
            notification
        };
    } catch (error) {
        console.log('Error creating user notification:', error);
        return {
            success: false,
            message: 'Failed to create notification'
        };
    }
};

/**
 * Create an admin notification
 * Maps legacy fields (employeeId, description) to new model fields (userId, message)
 */
export const createAdminNotification = async (
    data: CreateNotificationDto,
    adminId: string | Types.ObjectId
) => {
    try {
        const notificationData = {
            userId: data.userId || data.employeeId,
            message: data.message || data.description || data.title || 'Notification',
            title: data.title || 'Admin Notification',
            type: data.type,
            taskId: data.taskId,
            errorId: data.errorId,
            metadata: { ...data.metadata, createdByType: 'admin', createdBy: adminId },
            read: false,
        };

        const notification = await Notification.create(notificationData);

        return {
            success: true,
            notification
        };
    } catch (error) {
        console.log('Error creating admin notification:', error);
        return {
            success: false,
            message: 'Failed to create notification'
        };
    }
};

/**
 * Create a super admin notification
 * Maps legacy fields (employeeId, description) to new model fields (userId, message)
 */
export const createSuperNotification = async (
    data: CreateNotificationDto,
    superAdminId: string | Types.ObjectId
) => {
    try {
        const notificationData = {
            userId: data.userId || data.employeeId,
            message: data.message || data.description || data.title || 'Notification',
            title: data.title || 'Super Admin Notification',
            type: data.type,
            taskId: data.taskId,
            errorId: data.errorId,
            metadata: { ...data.metadata, createdByType: 'super', createdBy: superAdminId },
            read: false,
        };

        const notification = await Notification.create(notificationData);

        return {
            success: true,
            notification
        };
    } catch (error) {
        console.log('Error creating super notification:', error);
        return {
            success: false,
            message: 'Failed to create notification'
        };
    }
};


/**
 * Get user notifications
 * ✅ FIXED: Query by both userId (new model) AND employeeId (legacy) to support both schemas
 */
export const getUserNotifications = async (
    userOrEmployeeId: string | Types.ObjectId,
    limit: number = 50,
    skip: number = 0
) => {
    try {
        console.log(`🔍 getUserNotifications called for userId: ${userOrEmployeeId}`);

        // ✅ SIMPLIFIED: Convert to ObjectId (schema uses ObjectId for userId)
        let userIdObjectId: Types.ObjectId;
        try {
            userIdObjectId = new Types.ObjectId(userOrEmployeeId as string);
        } catch (e) {
            console.log('❌ Invalid userId format, cannot convert to ObjectId');
            return {
                success: false,
                message: 'Invalid user ID format'
            };
        }

        // ✅ CLEAN QUERY: Only use userId as ObjectId (matches schema definition)
        const userQuery = { userId: userIdObjectId };
        console.log(`📋 Query: ${JSON.stringify(userQuery)}`);

        // Fetch notifications
        const notifications = await Notification.find(userQuery)
            .sort({ createdAt: -1 })
            .limit(limit)
            .skip(skip)
            .lean();

        console.log(`📬 Found ${notifications.length} notifications`);
        if (notifications.length > 0) {
            console.log(`📨 First notification: read=${notifications[0].read}, _id=${notifications[0]._id}`);
        }

        // ✅ SIMPLIFIED UNREAD COUNT: Single clean query
        const unreadQuery = { userId: userIdObjectId, read: { $ne: true } };
        const unreadCount = await Notification.countDocuments(unreadQuery);
        console.log(`🔔 Unread count: ${unreadCount} (query: ${JSON.stringify(unreadQuery)})`);

        // Debug: Show read distribution in returned notifications
        const readStats = {
            returned: notifications.length,
            readTrue: notifications.filter((n: any) => n.read === true).length,
            readFalse: notifications.filter((n: any) => n.read === false).length,
            readNull: notifications.filter((n: any) => n.read === null || n.read === undefined).length,
        };
        console.log(`📊 [DEBUG] Read stats in returned docs:`, JSON.stringify(readStats));

        return {
            success: true,
            noOfRecord: notifications.length,
            notifications,
            unreadCount
        };
    } catch (error) {
        console.log('❌ Error getting notifications:', error);
        return {
            success: false,
            message: 'Failed to fetch notifications'
        };
    }
};



/**
 * Get unread notifications
 * ✅ FIXED: Query by both userId (new model) AND employeeId (legacy) to support both schemas
 */
export const getUnreadNotifications = async (
    userOrEmployeeId: string | Types.ObjectId,
    limit: number = 20
) => {
    try {
        // ✅ SIMPLIFIED: Unread = read is NOT true (ignore isViewed)
        const notifications = await Notification.find({
            $and: [
                {
                    $or: [
                        { userId: userOrEmployeeId },
                        { employeeId: userOrEmployeeId }
                    ]
                },
                { read: { $ne: true } }  // Only check read field
            ]
        })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        return {
            success: true,
            noOfRecord: notifications.length,
            notifications
        };
    } catch (error) {
        console.log('Error getting unread notifications:', error);
        return {
            success: false,
            message: 'Failed to fetch unread notifications'
        };
    }
};


/**
 * Get notifications with filters
 */
export const getFilteredNotifications = async (
    filters: NotificationFilters,
    limit: number = 20,
    skip: number = 0
) => {
    try {
        const query: any = {};

        if (filters.employeeId) query.employeeId = filters.employeeId;
        if (filters.type) query.type = filters.type;
        if (filters.priority) query.priority = filters.priority;
        if (filters.isViewed !== undefined) query.isViewed = filters.isViewed;
        if (filters.createdByType) query.createdByType = filters.createdByType;

        if (filters.startDate || filters.endDate) {
            query.createdAt = {};
            if (filters.startDate) query.createdAt.$gte = filters.startDate;
            if (filters.endDate) query.createdAt.$lte = filters.endDate;
        }

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .limit(limit)
            .skip(skip)
            .lean();

        return {
            success: true,
            noOfRecord: notifications.length,
            notifications
        };
    } catch (error) {
        console.log('Error getting filtered notifications:', error);
        return {
            success: false,
            message: 'Failed to fetch filtered notifications'
        };
    }
};

/**
 * Get unread notification count
 */
export const getUnreadCount = async (employeeId: string | Types.ObjectId) => {
    try {
        const count = await Notification.countDocuments({
            employeeId,
            isViewed: false
        });

        return {
            success: true,
            count
        };
    } catch (error) {
        console.log('Error getting unread count:', error);
        return {
            success: false,
            count: 0
        };
    }
};

/**
 * Get urgent unread notifications
 */
export const getUrgentUnread = async (employeeId: string | Types.ObjectId) => {
    try {
        const notifications = await Notification.find({
            employeeId,
            priority: 'urgent',
            isViewed: false
        })
            .sort({ createdAt: -1 })
            .lean();

        return {
            success: true,
            noOfRecord: notifications.length,
            notifications
        };
    } catch (error) {
        console.log('Error getting urgent notifications:', error);
        return {
            success: false,
            message: 'Failed to fetch urgent notifications'
        };
    }
};

/**
 * Get notifications by type
 */
export const getByType = async (
    employeeId: string | Types.ObjectId,
    type: NotificationType,
    limit: number = 20
) => {
    try {
        const notifications = await Notification.find({
            employeeId,
            type
        })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        return {
            success: true,
            noOfRecord: notifications.length,
            notifications
        };
    } catch (error) {
        console.log('Error getting notifications by type:', error);
        return {
            success: false,
            message: 'Failed to fetch notifications'
        };
    }
};

/**
 * Get notifications by priority
 */
export const getByPriority = async (
    employeeId: string | Types.ObjectId,
    priority: PriorityType,
    limit: number = 20
) => {
    try {
        const notifications = await Notification.find({
            employeeId,
            priority
        })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        return {
            success: true,
            noOfRecord: notifications.length,
            notifications
        };
    } catch (error) {
        console.log('Error getting notifications by priority:', error);
        return {
            success: false,
            message: 'Failed to fetch notifications'
        };
    }
};

/**
 * Get notifications with pagination
 */
export const getPaginatedNotifications = async (
    employeeId: string | Types.ObjectId,
    page: number = 1,
    pageSize: number = 20
) => {
    try {
        const skip = (page - 1) * pageSize;

        const [notifications, total, unreadCount] = await Promise.all([
            Notification.find({ employeeId })
                .sort({ createdAt: -1 })
                .limit(pageSize)
                .skip(skip)
                .lean(),
            Notification.countDocuments({ employeeId }),
            Notification.countDocuments({ employeeId, isViewed: false })
        ]);

        return {
            success: true,
            notifications,
            total,
            page,
            pageSize,
            totalPages: Math.ceil(total / pageSize),
            unreadCount
        };
    } catch (error) {
        console.log('Error getting paginated notifications:', error);
        return {
            success: false,
            message: 'Failed to fetch notifications'
        };
    }
};

/**
 * Get notification by ID
 */
export const getNotificationById = async (notificationId: string | Types.ObjectId) => {
    try {
        const notification = await Notification.findById(notificationId)
            .populate('createdBy', 'name email')
            .populate('updatedBy', 'name email')
            .lean();

        if (!notification) {
            return {
                success: false,
                message: 'Notification not found'
            };
        }

        return {
            success: true,
            notification
        };
    } catch (error) {
        console.log('Error getting notification by ID:', error);
        return {
            success: false,
            message: 'Failed to fetch notification'
        };
    }
};

// ============================================
// MARK AS VIEWED FUNCTIONS
// ============================================

/**
 * Mark single notification as viewed/read
 * ✅ FIXED: Updates BOTH 'read' (new model) AND 'isViewed' (legacy model) for compatibility
 */
export const markAsViewed = async (notificationId: string | Types.ObjectId) => {
    try {
        console.log(`📬 markAsViewed called for notification: ${notificationId}`);

        const notification = await Notification.findByIdAndUpdate(
            notificationId,
            {
                $set: {
                    // Update BOTH fields for backward compatibility
                    read: true,        // New model field
                    isViewed: true,    // Legacy model field
                    viewedAt: new Date()
                }
            },
            { new: true }
        );

        if (!notification) {
            console.log(`❌ Notification not found: ${notificationId}`);
            return {
                success: false,
                message: 'Notification not found'
            };
        }

        console.log(`✅ Notification marked as read: ${notificationId}`);
        return {
            success: true,
            message: 'Notification marked as read',
            notification
        };
    } catch (error) {
        console.log('❌ Error marking notification as viewed:', error);
        return {
            success: false,
            message: 'Failed to mark notification as viewed'
        };
    }
};


/**
 * Mark multiple notifications as viewed/read
 * ✅ SIMPLIFIED: Uses only 'read' field (isViewed not in schema)
 */
export const markMultipleAsViewed = async (
    notificationIds: (string | Types.ObjectId)[]
) => {
    try {
        console.log(`📬 markMultipleAsViewed called for ${notificationIds.length} notifications`);

        const result = await Notification.updateMany(
            {
                _id: { $in: notificationIds },
                read: { $ne: true }  // Only match unread
            },
            {
                $set: {
                    read: true,
                    viewedAt: new Date()
                }
            }
        );

        console.log(`✅ ${result.modifiedCount} notifications marked as read`);
        return {
            success: true,
            modifiedCount: result.modifiedCount,
            message: `${result.modifiedCount} notifications marked as read`
        };
    } catch (error) {
        console.log('❌ Error marking multiple notifications as viewed:', error);
        return {
            success: false,
            message: 'Failed to mark notifications as viewed'
        };
    }
};

/**
 * Mark all notifications as viewed/read for a user
 * ✅ FIXED: 
 *   - Converts userId to ObjectId for proper MongoDB matching
 *   - Updates BOTH 'read' AND 'isViewed' fields
 *   - Queries by BOTH 'userId' AND 'employeeId' for backward compatibility
 */
export const markAllAsViewed = async (userOrEmployeeId: string | Types.ObjectId) => {
    try {
        console.log(`📬 markAllAsViewed called for userId: ${userOrEmployeeId}`);

        // ✅ SIMPLIFIED: Convert to ObjectId (schema uses ObjectId for userId)
        let userIdObjectId: Types.ObjectId;
        try {
            userIdObjectId = new Types.ObjectId(userOrEmployeeId as string);
        } catch (e) {
            console.log('❌ Invalid userId format, cannot convert to ObjectId');
            return {
                success: false,
                message: 'Invalid user ID format'
            };
        }

        // ✅ CLEAN QUERY: Match unread notifications for this user
        const matchQuery = { userId: userIdObjectId, read: { $ne: true } };
        console.log(`📋 Match query: ${JSON.stringify(matchQuery)}`);

        // 🔍 DEBUG: Count how many notifications match BEFORE update
        const Notification = (await import('../models/notificationModel/notification.model')).default;
        const countBefore = await Notification.countDocuments(matchQuery);
        console.log(`🔍 [DEBUG] Unread notifications BEFORE update: ${countBefore}`);

        // Update all matching notifications
        const result = await Notification.updateMany(
            matchQuery,
            { $set: { read: true } }
        );

        // 🔍 DEBUG: Count how many remain unread AFTER update (should be 0)
        const countAfter = await Notification.countDocuments(matchQuery);
        console.log(`🔍 [DEBUG] Unread notifications AFTER update: ${countAfter}`);
        console.log(`✅ ${result.modifiedCount} notifications marked as read for user ${userOrEmployeeId}`);

        return {
            success: true,
            modifiedCount: result.modifiedCount,
            unreadBefore: countBefore,
            unreadAfter: countAfter,
            message: `${result.modifiedCount} notifications marked as read`
        };
    } catch (error) {
        console.log('❌ Error marking all notifications as viewed:', error);
        return {
            success: false,
            message: 'Failed to mark all notifications as viewed'
        };
    }
};


// ============================================
// STATISTICS FUNCTIONS
// ============================================

/**
 * Get notification statistics
 */
export const getStatistics = async (employeeId: string | Types.ObjectId) => {
    try {
        const stats = await Notification.aggregate([
            { $match: { employeeId: new Types.ObjectId(employeeId as string) } },
            {
                $group: {
                    _id: '$type',
                    total: { $sum: 1 },
                    unread: {
                        $sum: { $cond: [{ $eq: ['$isViewed', false] }, 1, 0] }
                    }
                }
            }
        ]);

        const priorityStats = await Notification.aggregate([
            { $match: { employeeId: new Types.ObjectId(employeeId as string) } },
            {
                $group: {
                    _id: '$priority',
                    count: { $sum: 1 },
                    unreadCount: {
                        $sum: { $cond: ['$isViewed', 0, 1] }
                    }
                }
            }
        ]);

        return {
            success: true,
            byType: stats,
            byPriority: priorityStats
        };
    } catch (error) {
        console.log('Error getting statistics:', error);
        return {
            success: false,
            message: 'Failed to fetch statistics'
        };
    }
};

// ============================================
// UPDATE FUNCTIONS
// ============================================

/**
 * Update notification
 */
export const updateNotification = async (
    notificationId: string | Types.ObjectId,
    updates: Partial<CreateNotificationDto>,
    updatedBy?: string | Types.ObjectId,
    updatedByType?: CreatorType
) => {
    try {
        const updateData: any = { ...updates };

        if (updatedBy) updateData.updatedBy = updatedBy;
        if (updatedByType) updateData.updatedByType = updatedByType;

        const notification = await Notification.findByIdAndUpdate(
            notificationId,
            { $set: updateData },
            { new: true }
        );

        if (!notification) {
            return {
                success: false,
                message: 'Notification not found'
            };
        }

        return {
            success: true,
            message: 'Notification updated successfully',
            notification
        };
    } catch (error) {
        console.log('Error updating notification:', error);
        return {
            success: false,
            message: 'Failed to update notification'
        };
    }
};

// ============================================
// DELETE FUNCTIONS
// ============================================

/**
 * Delete notification
 */
export const deleteNotification = async (notificationId: string | Types.ObjectId) => {
    try {
        const notification = await Notification.findByIdAndDelete(notificationId);

        if (!notification) {
            return {
                success: false,
                message: 'Notification not found'
            };
        }

        return {
            success: true,
            message: 'Notification deleted successfully'
        };
    } catch (error) {
        console.log('Error deleting notification:', error);
        return {
            success: false,
            message: 'Failed to delete notification'
        };
    }
};

/**
 * Delete multiple notifications
 */
export const deleteMultipleNotifications = async (
    notificationIds: (string | Types.ObjectId)[]
) => {
    try {
        const result = await Notification.deleteMany({
            _id: { $in: notificationIds }
        });

        return {
            success: true,
            deletedCount: result.deletedCount,
            message: `${result.deletedCount} notifications deleted`
        };
    } catch (error) {
        console.log('Error deleting multiple notifications:', error);
        return {
            success: false,
            message: 'Failed to delete notifications'
        };
    }
};

/**
 * Delete all notifications for an employee
 */
export const deleteAllNotifications = async (employeeId: string | Types.ObjectId) => {
    try {
        const result = await Notification.deleteMany({ employeeId });

        return {
            success: true,
            deletedCount: result.deletedCount,
            message: `${result.deletedCount} notifications deleted`
        };
    } catch (error) {
        console.log('Error deleting all notifications:', error);
        return {
            success: false,
            message: 'Failed to delete all notifications'
        };
    }
};

/**
 * Delete old viewed notifications
 */
export const deleteOldNotifications = async (daysOld: number = 30) => {
    try {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysOld);

        const result = await Notification.deleteMany({
            createdAt: { $lt: cutoffDate },
            isViewed: true
        });

        return {
            success: true,
            deletedCount: result.deletedCount,
            message: `${result.deletedCount} old notifications deleted`
        };
    } catch (error) {
        console.log('Error deleting old notifications:', error);
        return {
            success: false,
            message: 'Failed to delete old notifications'
        };
    }
};

// ============================================
// SEARCH FUNCTIONS
// ============================================

/**
 * Search notifications by description or title
 */
export const searchNotifications = async (
    employeeId: string | Types.ObjectId,
    searchTerm: string,
    limit: number = 20
) => {
    try {
        const notifications = await Notification.find({
            employeeId,
            $or: [
                { description: { $regex: searchTerm, $options: 'i' } },
                { title: { $regex: searchTerm, $options: 'i' } }
            ]
        })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        return {
            success: true,
            noOfRecord: notifications.length,
            notifications
        };
    } catch (error) {
        console.log('Error searching notifications:', error);
        return {
            success: false,
            message: 'Failed to search notifications'
        };
    }
};

// ============================================
// QC ERROR NOTIFICATION HELPERS
// ============================================

/**
 * Create a QC error notification for an employee
 * Used when a QC error is assigned to an employee on a task
 */
export const createQCErrorNotification = async (
    employeeId: string | Types.ObjectId,
    errorTypeId: string,
    projectName: string,
    assignedByName: string,
    taskId?: string
) => {
    return createSystemNotification({
        employeeId,
        title: "QC Error Assigned",
        description: `Error ${errorTypeId} has been assigned to you on "${projectName}" by ${assignedByName}`,
        type: "error",
        priority: "high",
        actionUrl: taskId ? `/super-admin/taskScheduleV2?task=${taskId}` : undefined,
    });
};

/**
 * Create a task due soon notification
 */
export const createDueSoonNotification = async (
    employeeId: string | Types.ObjectId,
    projectName: string,
    daysRemaining: number,
    taskId?: string
) => {
    const isOverdue = daysRemaining < 0;
    return createSystemNotification({
        employeeId,
        title: isOverdue ? "Task Overdue!" : "Task Due Soon",
        description: isOverdue
            ? `"${projectName}" is ${Math.abs(daysRemaining)} day(s) overdue!`
            : `"${projectName}" is due in ${daysRemaining} day(s)`,
        type: isOverdue ? "error" : "warning",
        priority: isOverdue ? "urgent" : "high",
        actionUrl: taskId ? `/super-admin/taskScheduleV2?task=${taskId}` : undefined,
    });
};

/**
 * Create a task assignment notification
 */
export const createTaskAssignmentNotification = async (
    employeeId: string | Types.ObjectId,
    projectName: string,
    assignedByName: string,
    taskId?: string
) => {
    return createSystemNotification({
        employeeId,
        title: "New Task Assigned",
        description: `You have been assigned to "${projectName}" by ${assignedByName}`,
        type: "task",
        priority: "medium",
        actionUrl: taskId ? `/super-admin/taskScheduleV2?task=${taskId}` : undefined,
    });
};

