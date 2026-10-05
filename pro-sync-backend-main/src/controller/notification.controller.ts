import { Request, Response } from "express";
import * as NotificationService from "../services/notification.service";
import Employee from "../models/employeeModel/employee.model";
import { sendPushToUser, sendPushToUsers, NotificationCategory, NotificationPriority } from "../services/pushService";

// ============================================
// CREATE CONTROLLER
// ============================================

export const createUserNotification = async (req: Request, res: Response) => {
  try {
    const {
      employeeId,
      description,
      type = "info",
      title,
      priority,
      actionUrl,
      userId,
      userType,
    } = req.body;

    if (!employeeId || !description) {
      res
        .status(400)
        .json({ message: "employeeId and description are required" });
    }

    const data = {
      employeeId,
      description,
      type,
      title,
      priority,
      actionUrl,
    };

    // If userId is provided, create user notification, otherwise system notification
    const result = userId
      ? await NotificationService.createUserNotification(
        data,
        userId,
        userType || "user"
      )
      : await NotificationService.createSystemNotification(data);

    if (result.success) {
      res.status(201).json({
        success: true,
        data: result.notification,
        message: "Notification created successfully",
      });
    }

    res.status(500).json({ message: "Failed to create notification" });
  } catch (error) {
    console.log("Issue in create notification api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// GET CONTROLLER
// ============================================

export const getUserNotifications = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { limit } = req.body;

    const result = await NotificationService.getUserNotifications(
      id,
      limit ? parseInt(limit) : 20,
      0
    );

    if (!result.success) {
      res.status(204).json({ message: "Notification not found" });
    } else if (result.message === "Failed to fetch notifications") {
      res.status(500).json({ message: "Something went wrong" });
    } else if ((result?.noOfRecord ?? 0) === 0) {
      res.status(204).json({ message: "No Data" });
    } else if ((result?.noOfRecord ?? 0) > 0) {
      res.status(200).json(result);
    } else {
      res.status(500).json({ message: "Something went wrong" });
    }
  } catch (error) {
    console.log("Issue in notification get api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// MARK AS VIEWED CONTROLLERS
// ============================================

export const markAsViewed = async (req: Request, res: Response): Promise<void> => {
  try {
    const { notificationId } = req.params;

    const result = await NotificationService.markAsViewed(notificationId);

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result.notification,
        message: "Notification marked as read",
      });
      return;
    }

    res.status(404).json({ message: "Notification not found" });
  } catch (error) {
    console.log("Issue in mark notification as read api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const markAllAsViewed = async (req: Request, res: Response): Promise<void> => {
  try {
    const { employeeId } = req.params;
    console.log(`🔔 [CONTROLLER] markAllAsViewed called for employeeId: ${employeeId}`);
    console.log(`👤 [CONTROLLER] req.user:`, (req as any).user);

    const result = await NotificationService.markAllAsViewed(employeeId);
    console.log(`✅ [CONTROLLER] markAllAsViewed result:`, JSON.stringify(result));

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: result.message,
      });
      return;
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("❌ [CONTROLLER] Issue in mark all notifications as read api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// DELETE CONTROLLERS
// ============================================

export const deleteNotification = async (req: Request, res: Response) => {
  try {
    const { notificationId } = req.params;

    const result = await NotificationService.deleteNotification(notificationId);

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: result.message,
      });
    }

    res.status(404).json({ message: "Notification not found" });
  } catch (error) {
    console.log("Issue in delete notification api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const deleteAllNotifications = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;

    const result = await NotificationService.deleteAllNotifications(employeeId);

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: result.message,
      });
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in delete all notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// COUNT CONTROLLER
// ============================================

export const getUnreadCount = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;

    const result = await NotificationService.getUnreadCount(employeeId);

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: "Unread count retrieved successfully",
      });
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in unread count api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// ADDITIONAL CREATE CONTROLLERS
// ============================================

export const createSystemNotification = async (req: Request, res: Response) => {
  try {
    const result = await NotificationService.createSystemNotification(req.body);

    if (result.success) {
      res.status(201).json({
        success: true,
        data: result.notification,
        message: "System notification created successfully",
      });
    }
    res.status(400).json(result);
  } catch (error) {
    console.log("Issue in create system notification api :: ", error);
    res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const createAdminNotification = async (req: Request, res: Response) => {
  try {
    const { adminId, ...data } = req.body;

    if (!adminId) {
      res.status(400).json({ message: "adminId is required" });
    }

    const result = await NotificationService.createAdminNotification(
      data,
      adminId
    );

    if (result.success) {
      res.status(201).json({
        success: true,
        data: result.notification,
        message: "Admin notification created successfully",
      });
    }
    res.status(400).json(result);
  } catch (error) {
    console.log("Issue in create admin notification api :: ", error);
    res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const createSuperNotification = async (req: Request, res: Response) => {
  try {
    const { superAdminId, ...data } = req.body;

    if (!superAdminId) {
      res.status(400).json({ message: "superAdminId is required" });
    }

    const result = await NotificationService.createSuperNotification(
      data,
      superAdminId
    );

    if (result.success) {
      res.status(201).json({
        success: true,
        data: result.notification,
        message: "Super admin notification created successfully",
      });
    }
    res.status(400).json(result);
  } catch (error) {
    console.log("Issue in create super notification api :: ", error);
    res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

// ============================================
// ADDITIONAL GET CONTROLLERS
// ============================================

export const getUnreadNotifications = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;
    const { limit = 20 } = req.query;

    const result = await NotificationService.getUnreadNotifications(
      employeeId,
      Number(limit)
    );

    if (result.success) {
      res.status(200).json(result);
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in get unread notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const getFilteredNotifications = async (req: Request, res: Response) => {
  try {
    const { filters, limit = 20, skip = 0 } = req.body;

    const result = await NotificationService.getFilteredNotifications(
      filters,
      Number(limit),
      Number(skip)
    );

    if (result.success) {
      res.status(200).json(result);
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in get filtered notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const getUrgentUnread = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;
    const result = await NotificationService.getUrgentUnread(employeeId);

    if (result.success) {
      res.status(200).json(result);
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in get urgent unread notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const getByType = async (req: Request, res: Response) => {
  try {
    const { employeeId, type } = req.params;
    const { limit = 20 } = req.query;

    const result = await NotificationService.getByType(
      employeeId,
      type as any,
      Number(limit)
    );

    if (result.success) {
      res.status(200).json(result);
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in get notifications by type api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const getByPriority = async (req: Request, res: Response) => {
  try {
    const { employeeId, priority } = req.params;
    const { limit = 20 } = req.query;

    const result = await NotificationService.getByPriority(
      employeeId,
      priority as any,
      Number(limit)
    );

    if (result.success) {
      res.status(200).json(result);
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in get notifications by priority api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const getPaginatedNotifications = async (
  req: Request,
  res: Response
) => {
  try {
    const { employeeId } = req.params;
    const { page = 1, pageSize = 20 } = req.query;

    const result = await NotificationService.getPaginatedNotifications(
      employeeId,
      Number(page),
      Number(pageSize)
    );

    if (result.success) {
      res.status(200).json(result);
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in get paginated notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const getNotificationById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await NotificationService.getNotificationById(id);

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result.notification,
        message: "Notification retrieved successfully",
      });
    }

    res.status(404).json({ message: "Notification not found" });
  } catch (error) {
    console.log("Issue in get notification by id api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const getStatistics = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;
    const result = await NotificationService.getStatistics(employeeId);

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: "Statistics retrieved successfully",
      });
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in get statistics api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const searchNotifications = async (req: Request, res: Response) => {
  try {
    const { employeeId, searchTerm } = req.params;
    const { limit = 20 } = req.query;

    const result = await NotificationService.searchNotifications(
      employeeId,
      searchTerm,
      Number(limit)
    );

    if (result.success) {
      res.status(200).json(result);
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in search notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// ADDITIONAL MARK AS VIEWED CONTROLLER
// ============================================

export const markMultipleAsViewed = async (req: Request, res: Response) => {
  try {
    const { notificationIds } = req.body;

    if (!notificationIds || !Array.isArray(notificationIds)) {
      res.status(400).json({ message: "notificationIds array is required" });
    }

    const result = await NotificationService.markMultipleAsViewed(
      notificationIds
    );

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: result.message,
      });
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log(
      "Issue in mark multiple notifications as viewed api :: ",
      error
    );
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// UPDATE CONTROLLER
// ============================================

export const updateNotification = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { updates, updatedBy, updatedByType } = req.body;

    if (!updates) {
      res.status(400).json({ message: "updates object is required" });
    }

    const result = await NotificationService.updateNotification(
      id,
      updates,
      updatedBy,
      updatedByType
    );

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result.notification,
        message: result.message,
      });
    }

    res.status(404).json({ message: "Notification not found" });
  } catch (error) {
    console.log("Issue in update notification api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// ============================================
// ADDITIONAL DELETE CONTROLLERS
// ============================================

export const deleteMultipleNotifications = async (
  req: Request,
  res: Response
) => {
  try {
    const { notificationIds } = req.body;

    if (!notificationIds || !Array.isArray(notificationIds)) {
      res.status(400).json({ message: "notificationIds array is required" });
    }

    const result = await NotificationService.deleteMultipleNotifications(
      notificationIds
    );

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: result.message,
      });
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in delete multiple notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const deleteOldNotifications = async (req: Request, res: Response) => {
  try {
    const { daysOld = 30 } = req.body;

    const result = await NotificationService.deleteOldNotifications(
      Number(daysOld)
    );

    if (result.success) {
      res.status(200).json({
        success: true,
        data: result,
        message: result.message,
      });
    }

    res.status(500).json({ message: "Something went wrong" });
  } catch (error) {
    console.log("Issue in delete old notifications api :: ", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};




// -------------- WEB PUSH NOTIFICATION CODE BELOW -------------------

/**
 * Controller: Send push notification to a single user (using Web Push)
 */
export const sendNotificationController = async (
  req: Request,
  res: Response
) => {
  try {
    const { userId, title, body, data } = req.body;

    // Validation
    if (!userId || !title || !body) {
      res.status(400).json({
        success: false,
        message: "userId, title, and body are required",
      });
      return;
    }

    // Send notification via Web Push service
    const result = await sendPushToUser(
      userId,
      {
        title,
        body,
        url: data?.url || "/",
        data: data || {},
        category: NotificationCategory.GENERAL,
      },
      { respectQuietHours: true, trackDelivery: true }
    );

    console.log(`✅ Notification sent via Web Push: ${result.totalSuccess}/${result.totalSent}`);

    res.status(200).json({
      success: true,
      message: "Notification sent successfully",
      data: result,
    });
  } catch (error: any) {
    console.error("❌ Error sending notification:", error);
    res.status(500).json({
      success: false,
      message: "Failed to send notification",
      error: error.message,
    });
  }
};

/**
 * Controller: Send batch notifications to multiple users
 */
export const sendBatchNotificationController = async (
  req: Request,
  res: Response
) => {
  try {
    const { userIds, title, body, data } = req.body;

    // Validation
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      res.status(400).json({
        success: false,
        message: "userIds array is required and must not be empty",
      });
      return;
    }

    if (!title || !body) {
      res.status(400).json({
        success: false,
        message: "title and body are required",
      });
      return;
    }

    // Send via Web Push service
    const result = await sendPushToUsers(
      userIds,
      {
        title,
        body,
        data: data || {},
        category: NotificationCategory.GENERAL,
      },
      { respectQuietHours: true, trackDelivery: true }
    );

    console.log(`✅ Batch notification sent via Web Push: ${result.totalSuccess}/${result.totalSent}`);

    res.status(200).json({
      success: true,
      message: "Batch notifications sent",
      data: {
        totalRequested: userIds.length,
        successCount: result.totalSuccess,
        failureCount: result.totalFailed,
      },
    });
  } catch (error: any) {
    console.error("❌ Error sending batch notifications:", error);
    res.status(500).json({
      success: false,
      message: "Failed to send batch notifications",
      error: error.message,
    });
  }
};


/**
 * Send push notification for task assignment (using Web Push)
 */
export const sendTaskAssignmentPushNotifications = async (
  employeeIds: string[],
  projectName: string,
  priority: string,
  taskId: string
) => {
  try {
    if (!employeeIds || employeeIds.length === 0) {
      console.log('No employees to notify');
      return;
    }

    console.log(`📤 Sending task assignment push notifications to ${employeeIds.length} employees`);

    const urgencyIcon = priority === 'urgent' ? '🔴' : '📋';
    const title = `${urgencyIcon} New Task Assignment`;
    const body = `You are scheduled on ${projectName}`;

    // Use Web Push service instead of Firebase FCM
    const result = await sendPushToUsers(
      employeeIds,
      {
        title,
        body,
        icon: '/favicon.ico',
        url: `/live/taskSchedule/${taskId}`,
        category: NotificationCategory.TASK,
        priority: priority === 'urgent' ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
        data: {
          type: 'task-assignment',
          taskId: String(taskId),
          projectName: String(projectName),
          priority: String(priority),
          timestamp: new Date().toISOString(),
        }
      },
      { respectQuietHours: priority !== 'urgent', trackDelivery: true }
    );

    console.log(`✅ Push notifications sent via Web Push: ${result.totalSuccess}/${result.totalSent}`);

    return {
      success: true,
      totalSent: result.totalSuccess,
      failed: result.totalFailed,
    };
  } catch (error: any) {
    console.error('❌ Error sending task assignment push notifications:', error);
    throw error;
  }
};

/**
 * Send push notification for task update (using Web Push)
 */
export const sendTaskUpdatePushNotification = async (
  employeeIds: string[],
  projectName: string,
  updateType: 'modified' | 'cancelled' | 'completed',
  taskId: string,
  changeSummary?: string
) => {
  try {
    if (employeeIds.length === 0) {
      return;
    }

    const titles = {
      modified: '📝 Task Updated',
      cancelled: '❌ Task Cancelled',
      completed: '✅ Task Completed',
    };

    const bodyText = changeSummary
      ? `${projectName} has been ${updateType}\n${changeSummary}`
      : `${projectName} has been ${updateType}`;

    // Use Web Push service instead of Firebase FCM
    const result = await sendPushToUsers(
      employeeIds,
      {
        title: titles[updateType],
        body: bodyText,
        url: `/employee/task/${taskId}`,
        category: NotificationCategory.TASK,
        data: {
          type: `task-${updateType}`,
          taskId,
          projectName,
          timestamp: new Date().toISOString(),
        }
      },
      { respectQuietHours: true, trackDelivery: true }
    );

    console.log(`✅ Task update notifications sent via Web Push: ${result.totalSuccess}/${result.totalSent}`);

    return result;
  } catch (error) {
    console.error('Error sending task update notifications:', error);
    throw error;
  }
};

/**
 * Send urgent notification to specific users (using Web Push)
 */
export const sendUrgentNotification = async (
  employeeIds: string[],
  title: string,
  body: string,
  actionUrl?: string
) => {
  try {
    if (employeeIds.length === 0) {
      console.log('No employees to send urgent notification to');
      return;
    }

    // Use Web Push service instead of Firebase FCM
    // Critical priority bypasses quiet hours
    const result = await sendPushToUsers(
      employeeIds,
      {
        title: `🚨 ${title}`,
        body,
        url: actionUrl || '/',
        category: NotificationCategory.SYSTEM,
        priority: NotificationPriority.CRITICAL, // Bypasses quiet hours
        data: {
          type: 'urgent',
          actionUrl: actionUrl || '/',
          timestamp: new Date().toISOString(),
        }
      },
      { respectQuietHours: false, trackDelivery: true } // Never respect quiet hours for urgent
    );

    console.log(`✅ Urgent notifications sent via Web Push: ${result.totalSuccess}/${result.totalSent}`);

    return result;
  } catch (error) {
    console.error('Error sending urgent notification:', error);
    throw error;
  }
};

// ============================================
// SNOOZE
// ============================================

/**
 * Snooze a notification for N minutes.
 * POST /notification/snooze/:notificationId   { minutes }
 *
 * Deliberately distinct from delete: a reminder someone isn't ready to act on
 * should come back, not disappear. Passing 0 un-snoozes.
 */
export const snoozeNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const { notificationId } = req.params;
    const minutes = Number(req.body?.minutes);

    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 60 * 24 * 30) {
      res.status(400).json({
        success: false,
        message: "`minutes` must be between 0 (un-snooze) and 43200 (30 days).",
      });
      return;
    }

    const NotificationModel = (await import("../models/notificationModel/notification.model")).default;

    const updated = await NotificationModel.findOneAndUpdate(
      // Scope to the caller so one user cannot snooze another's notification.
      { _id: notificationId, userId: (req as any).user?._id },
      { $set: { snoozedUntil: minutes > 0 ? new Date(Date.now() + minutes * 60_000) : null } },
      { new: true }
    );

    if (!updated) {
      res.status(404).json({ success: false, message: "Notification not found" });
      return;
    }

    res.status(200).json({
      success: true,
      snoozedUntil: updated.snoozedUntil,
      message: minutes > 0 ? `Snoozed for ${minutes} minute(s).` : "Snooze cleared.",
    });
  } catch (error: any) {
    console.error("Snooze notification error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================
// TEST REMINDER (In-App + Email Dual Channel)
// ============================================

/**
 * Trigger a test reminder (Immediate or Scheduled).
 * POST /notification/test-reminder
 * Body: { email?: string, delaySeconds?: number, title?: string, message?: string }
 */
export const triggerTestReminderController = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = (req as any).user;
    const userId = user?._id || user?.userId || req.body.userId;
    const email = req.body.email || user?.email;
    const delaySeconds = Number(req.body.delaySeconds) || 0;
    const title = req.body.title || "⏰ Test Reminder: Action Required";
    const message = req.body.message || "This is a live test alert verifying both your in-app real-time notification and email reminder systems in ProSync.";

    if (!userId) {
      res.status(400).json({ success: false, message: "User authentication required" });
      return;
    }

    const { scheduleTestReminder, sendDualReminder } = await import("../services/reminderService");

    if (delaySeconds > 0) {
      const scheduleResult = scheduleTestReminder({
        userId: userId.toString(),
        email,
        title,
        message,
        delaySeconds,
      });

      res.status(200).json({
        success: true,
        message: `Reminder scheduled! You will receive an in-app alert and email in ${delaySeconds} seconds.`,
        scheduled: true,
        willFireAt: scheduleResult.willFireAt,
        delaySeconds,
        recipientEmail: email,
      });
      return;
    }

    // Immediate dispatch
    const result = await sendDualReminder({
      userId: userId.toString(),
      email,
      title,
      message,
    });

    res.status(200).json({
      success: true,
      message: "Test reminder fired successfully!",
      inAppSuccess: result.inAppSuccess,
      emailSuccess: result.emailSuccess,
      recipientEmail: result.recipientEmail,
      notificationId: result.notificationId,
      emailMessageId: result.emailMessageId,
      error: result.error,
    });
  } catch (error: any) {
    console.error("❌ Error in triggerTestReminderController:", error);
    res.status(500).json({ success: false, message: error.message || "Failed to trigger test reminder" });
  }
};

