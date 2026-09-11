import Notification, { INotification } from "../models/notificationModel/notification.model";
import mongoose from "mongoose";
import WebSocketService from "../utils/webSocket";

/**
 * 📬 Notification Service (Real-time Delivery)
 * 
 * This service handles notification creation with REAL-TIME delivery via:
 *   - WebSocket (for in-app instant notifications)
 *   - Web Push (for background/mobile notifications)
 * 
 * Used by: taskServices, auditLogService, taskFlowService, broadcastService
 * 
 * NOTE: For controller API endpoints (CRUD operations, advanced queries),
 * see: notification.service.ts (used by notification.controller.ts)
 */

// Create a new notification
export const createNotification = async (data: {
    userId: string;
    type: INotification["type"];
    title: string;
    message: string;
    taskId?: string;
    errorId?: string;
    metadata?: Record<string, any>;
}) => {
    try {
        const notification = new Notification({
            userId: new mongoose.Types.ObjectId(data.userId),
            type: data.type,
            title: data.title,
            message: data.message,
            taskId: data.taskId ? new mongoose.Types.ObjectId(data.taskId) : undefined,
            errorId: data.errorId ? new mongoose.Types.ObjectId(data.errorId) : undefined,
            metadata: data.metadata,
        });

        await notification.save();

        // ✅ NEW: Emit real-time WebSocket notification (for in-app)
        try {
            await WebSocketService.sendNotification(data.userId, {
                _id: notification._id,
                type: data.type,
                title: data.title,
                message: data.message,
                taskId: data.taskId,
                errorId: data.errorId,
                read: false,
                createdAt: notification.createdAt,
            });
            console.log(`📬 WebSocket notification sent to user ${data.userId}: ${data.title}`);
        } catch (wsError) {
            console.log('WebSocket not available, notification saved to DB only');
        }

        // ✅ NEW: Send Web Push notification asynchronously (never block request/response cycle)
        import('./pushService').then(({ sendPushToUser }) => {
            sendPushToUser(data.userId, {
                title: data.title,
                body: data.message,
                icon: '/icon-192.png',
                badge: '/icon-192.png',
                tag: data.type || 'notification',
                data: {
                    url: data.taskId ? `/super-admin/tasks?taskId=${data.taskId}` : '/',
                    notificationId: notification._id?.toString(),
                    type: data.type,
                }
            }).then(() => {
                console.log(`🔔 Web Push sent to user ${data.userId}: ${data.title}`);
            }).catch((pushError) => {
                console.log('Web Push not available or user not subscribed:', (pushError as any)?.message || pushError);
            });
        }).catch(() => {});

        return notification;
    } catch (error) {
        console.error("Error creating notification:", error);
        throw error;
    }
};

// Get notifications for a user
export const getNotifications = async (userId: string, options?: {
    limit?: number;
    skip?: number;
    unreadOnly?: boolean;
}) => {
    try {
        const query: any = { userId: new mongoose.Types.ObjectId(userId) };
        if (options?.unreadOnly) {
            query.read = false;
        }

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .skip(options?.skip || 0)
            .limit(options?.limit || 50);

        const unreadCount = await Notification.countDocuments({
            userId: new mongoose.Types.ObjectId(userId),
            read: false,
        });

        return {
            notifications,
            unreadCount,
            total: await Notification.countDocuments(query),
        };
    } catch (error) {
        console.error("Error fetching notifications:", error);
        throw error;
    }
};

// Mark notification as read
export const markAsRead = async (notificationId: string, userId: string) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            {
                _id: new mongoose.Types.ObjectId(notificationId),
                userId: new mongoose.Types.ObjectId(userId),
            },
            { read: true },
            { new: true }
        );
        return notification;
    } catch (error) {
        console.error("Error marking notification as read:", error);
        throw error;
    }
};

// Mark all notifications as read for a user
export const markAllAsRead = async (userId: string) => {
    try {
        const result = await Notification.updateMany(
            { userId: new mongoose.Types.ObjectId(userId), read: false },
            { read: true }
        );
        return result;
    } catch (error) {
        console.error("Error marking all as read:", error);
        throw error;
    }
};

// Delete a notification
export const deleteNotification = async (notificationId: string, userId: string) => {
    try {
        const result = await Notification.findOneAndDelete({
            _id: new mongoose.Types.ObjectId(notificationId),
            userId: new mongoose.Types.ObjectId(userId),
        });
        return result;
    } catch (error) {
        console.error("Error deleting notification:", error);
        throw error;
    }
};

// Create QC error notification - helper for sending error alerts
export const createErrorNotification = async (
    recipientUserId: string,
    taskId: string,
    errorId: string,
    errorType: string,
    projectName: string,
    assignedBy: string
) => {
    return createNotification({
        userId: recipientUserId,
        type: "error_assigned",
        title: "QC Error Assigned",
        message: `Error ${errorType} has been assigned to you on "${projectName}" by ${assignedBy}`,
        taskId,
        errorId,
        metadata: {
            errorType,
            projectName,
            assignedBy,
        },
    });
};

// Create task due soon notification
export const createDueSoonNotification = async (
    recipientUserId: string,
    taskId: string,
    projectName: string,
    daysRemaining: number
) => {
    return createNotification({
        userId: recipientUserId,
        type: daysRemaining < 0 ? "task_overdue" : "task_due_soon",
        title: daysRemaining < 0 ? "Task Overdue!" : "Task Due Soon",
        message: daysRemaining < 0
            ? `"${projectName}" is ${Math.abs(daysRemaining)} day(s) overdue!`
            : `"${projectName}" is due in ${daysRemaining} day(s)`,
        taskId,
        metadata: {
            projectName,
            daysRemaining,
        },
    });
};

/**
 * 📣 Notify ALL employees assigned to a task when it's updated
 * This ensures everyone working on a task stays informed of changes
 */
export const notifyAllTaskEmployees = async (
    task: {
        _id: string;
        projectName?: string;
        employee?: Array<{ employeeId?: string; _id?: string; name?: string }>;
    },
    updateType: "task_updated" | "task_status_changed" | "task_assigned" | "error_assigned" | "worklog_updated" | "stage_changed" | "task_acknowledged" | "hours_overbudget" | "acknowledgment_reminder" | "bottleneck_warning",
    title: string,
    message: string,
    updatedByUserId?: string, // Exclude the user who made the update
    metadata?: Record<string, any>
) => {
    try {
        if (!task.employee || !Array.isArray(task.employee)) {
            console.log("📭 No employees assigned to task, skipping notification");
            return [];
        }

        const projectName = task.projectName || "Task";

        // ✅ OPTIMIZED: Filter employees first, then send all notifications in PARALLEL
        const eligibleEmployees = task.employee.filter(emp => {
            const employeeId = emp.employeeId || emp._id;
            if (!employeeId) return false;
            // Skip the user who made the update
            if (updatedByUserId && employeeId.toString() === updatedByUserId.toString()) {
                console.log(`📭 Skipping notification for updater: ${emp.name || employeeId}`);
                return false;
            }
            return true;
        });

        // ⚡ Send ALL notifications in parallel using Promise.allSettled
        const notificationPromises = eligibleEmployees.map(async (emp) => {
            const employeeId = emp.employeeId || emp._id;
            try {
                const notification = await createNotification({
                    userId: employeeId!.toString(),
                    type: updateType,
                    title,
                    message,
                    taskId: task._id.toString(),
                    metadata: {
                        ...metadata,
                        projectName,
                        recipientName: emp.name,
                    },
                });
                return { success: true, name: emp.name, notification };
            } catch (empError) {
                console.error(`Error notifying employee ${emp.name}:`, empError);
                return { success: false, name: emp.name, error: empError };
            }
        });

        const results = await Promise.allSettled(notificationPromises);
        const successful = results.filter(r =>
            r.status === 'fulfilled' && (r.value as any)?.success
        ).length;

        console.log(`✅ Notified ${successful}/${eligibleEmployees.length} employees about task update`);

        return results
            .filter(r => r.status === 'fulfilled' && (r.value as any)?.notification)
            .map(r => (r as any).value.notification);
    } catch (error) {
        console.error("Error notifying task employees:", error);
        throw error;
    }
};


// ─── LIFECYCLE NOTIFICATION HELPERS ───────────────────────────────────────

/**
 * 🔄 Notify stage change to all task employees
 */
export const notifyStageChanged = async (
    task: { _id: string; projectName?: string; employee?: Array<{ employeeId?: string; _id?: string; name?: string }> },
    fromStage: number,
    toStage: number,
    stageLabel: string,
    triggeredByUserId?: string,
    triggeredByName?: string
) => {
    return notifyAllTaskEmployees(
        task,
        "stage_changed",
        `Stage ${toStage}: ${stageLabel}`,
        `${triggeredByName || 'System'} advanced "${task.projectName || 'Task'}" from Stage ${fromStage} to Stage ${toStage} (${stageLabel})`,
        triggeredByUserId,
        { fromStage, toStage, stageLabel, triggeredByName }
    );
};

/**
 * ✋ Notify task leader when an employee acknowledges the task
 */
export const notifyTaskAcknowledged = async (
    taskId: string,
    projectName: string,
    acknowledgedByName: string,
    recipientUserId: string,
    responseTimeMinutes?: number
) => {
    return createNotification({
        userId: recipientUserId,
        type: "task_acknowledged",
        title: "Team Member Acknowledged Task",
        message: `${acknowledgedByName} acknowledged "${projectName}"${responseTimeMinutes != null ? ` (response time: ${responseTimeMinutes}m)` : ''}`,
        taskId,
        metadata: { projectName, acknowledgedByName, responseTimeMinutes },
    });
};

/**
 * 🚨 Notify admins when actual hours exceed estimated by threshold %
 */
export const notifyHoursOverbudget = async (
    recipientUserId: string,
    taskId: string,
    projectName: string,
    category: string,
    estimatedHours: number,
    actualHours: number,
    overagePercentage: number
) => {
    return createNotification({
        userId: recipientUserId,
        type: "hours_overbudget",
        title: "⚠️ Hours Over Budget",
        message: `"${projectName}" category "${category}" is ${overagePercentage}% over budget (${actualHours}h actual vs ${estimatedHours}h estimated)`,
        taskId,
        metadata: { projectName, category, estimatedHours, actualHours, overagePercentage },
    });
};

/**
 * 📣 Notify specific employees (e.g., only QC members or only the Task Leader)
 */
export const notifySpecificEmployees = async (
    recipientUserIds: string[],
    type: INotification["type"],
    title: string,
    message: string,
    taskId: string,
    metadata?: Record<string, any>
) => {
    const promises = recipientUserIds.map(userId =>
        createNotification({ userId, type, title, message, taskId, metadata }).catch(err => {
            console.error(`Failed to notify user ${userId}:`, err);
            return null;
        })
    );
    return Promise.allSettled(promises);
};

