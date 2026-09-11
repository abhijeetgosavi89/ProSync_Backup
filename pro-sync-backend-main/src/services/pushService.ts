// Enhanced Web Push Notification Service
// Features: Batch sending, Retry mechanism, Delivery tracking, Categories, Quiet hours

import webpush from 'web-push';
import PushToken from '../models/pushTokenModel/pushToken.model';
import Employee from '../models/employeeModel/employee.model';

// VAPID keys - Generate once and store in .env
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';

// Configure web-push
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
    webpush.setVapidDetails(
        'mailto:admin@prosync.com',
        VAPID_PUBLIC_KEY,
        VAPID_PRIVATE_KEY
    );
    console.log('✅ Web Push configured successfully');
} else {
    console.warn('⚠️ VAPID keys not configured. Run: npx web-push generate-vapid-keys');
}

// ==================== TYPES & INTERFACES ====================

export enum NotificationCategory {
    URGENT = 'urgent',           // High priority - always delivered
    TASK = 'task',               // Task-related notifications
    LEAVE = 'leave',             // Leave-related notifications  
    SYSTEM = 'system',           // System notifications
    REMINDER = 'reminder',       // Reminders
    GENERAL = 'general'          // General notifications
}

export enum NotificationPriority {
    CRITICAL = 1,    // Bypass quiet hours
    HIGH = 2,        // Important but respects quiet hours
    NORMAL = 3,      // Standard notifications
    LOW = 4          // Can be batched/delayed
}

interface PushPayload {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    url?: string;
    tag?: string;
    data?: Record<string, any>;
    category?: NotificationCategory;
    priority?: NotificationPriority;
}

interface DeliveryResult {
    userId: string;
    success: boolean;
    tokenId?: string;
    error?: string;
    timestamp: Date;
    retryCount: number;
}

interface BatchResult {
    totalSent: number;
    totalSuccess: number;
    totalFailed: number;
    details: DeliveryResult[];
    duration: number;
}

interface QuietHoursConfig {
    enabled: boolean;
    startHour: number;  // 0-23
    endHour: number;    // 0-23
    timezone: string;
    bypassCategories: NotificationCategory[];
}

// ==================== CONFIGURATION ====================

const DEFAULT_QUIET_HOURS: QuietHoursConfig = {
    enabled: true,
    startHour: 22,  // 10 PM
    endHour: 7,     // 7 AM
    timezone: 'Asia/Kolkata',
    bypassCategories: [NotificationCategory.URGENT]
};

const BATCH_SIZE = 50;  // Process 50 notifications at a time
const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 5000, 15000]; // 1s, 5s, 15s

// In-memory queue for deferred notifications
const deferredNotifications: Array<{
    userId: string;
    payload: PushPayload;
    scheduledFor: Date;
}> = [];

// ==================== QUIET HOURS ====================

/**
 * Check if current time is within quiet hours
 */
function isQuietHours(config: QuietHoursConfig = DEFAULT_QUIET_HOURS): boolean {
    if (!config.enabled) return false;
    
    const now = new Date();
    const hour = now.getHours();
    
    // Handle overnight quiet hours (e.g., 22:00 - 07:00)
    if (config.startHour > config.endHour) {
        return hour >= config.startHour || hour < config.endHour;
    }
    // Handle same-day quiet hours (e.g., 13:00 - 14:00)
    return hour >= config.startHour && hour < config.endHour;
}

/**
 * Check if notification should be delivered now or deferred
 */
function shouldDeliverNow(
    payload: PushPayload, 
    quietHoursConfig: QuietHoursConfig = DEFAULT_QUIET_HOURS
): boolean {
    // Critical priority always delivered
    if (payload.priority === NotificationPriority.CRITICAL) return true;
    
    // Check if category bypasses quiet hours
    if (payload.category && quietHoursConfig.bypassCategories.includes(payload.category)) {
        return true;
    }
    
    // If not quiet hours, deliver
    if (!isQuietHours(quietHoursConfig)) return true;
    
    // During quiet hours, defer non-critical notifications
    return false;
}

/**
 * Get next available delivery time after quiet hours
 */
function getNextDeliveryTime(config: QuietHoursConfig = DEFAULT_QUIET_HOURS): Date {
    const now = new Date();
    const result = new Date(now);
    
    if (isQuietHours(config)) {
        // Set to end of quiet hours
        result.setHours(config.endHour, 0, 0, 0);
        
        // If end hour is in the past today, schedule for tomorrow
        if (result <= now) {
            result.setDate(result.getDate() + 1);
        }
    }
    
    return result;
}

// ==================== RETRY MECHANISM ====================

/**
 * Send notification with retry logic
 */
async function sendWithRetry(
    token: any,
    payload: string,
    maxRetries: number = MAX_RETRIES
): Promise<{ success: boolean; error?: string; retries: number }> {
    let lastError: any;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            await webpush.sendNotification(token.subscription, payload, { timeout: 3000 });
            return { success: true, retries: attempt };
        } catch (error: any) {
            lastError = error;
            
            // Don't retry on permanent client/auth failures
            if (
                error.statusCode === 410 ||
                error.statusCode === 404 ||
                error.statusCode === 400 ||
                error.statusCode === 401 ||
                error.statusCode === 403 ||
                (error.message && error.message.includes('unexpected response code'))
            ) {
                // Token is invalid or rejected by push service, mark as inactive
                await PushToken.findByIdAndUpdate(token._id, { isActive: false }).catch(() => {});
                return { 
                    success: false, 
                    error: error.message || 'Token expired or invalid',
                    retries: attempt 
                };
            }
            
            // Don't retry on the last attempt
            if (attempt < maxRetries) {
                await sleep(Math.min(RETRY_DELAYS[attempt] || 1000, 2000));
            }
        }
    }
    
    return { 
        success: false, 
        error: lastError?.message || 'Max retries exceeded',
        retries: maxRetries 
    };
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ==================== BATCH PROCESSING ====================

/**
 * Process notifications in batches for better performance
 */
async function processBatch(
    tokens: any[],
    payload: string
): Promise<DeliveryResult[]> {
    const results: DeliveryResult[] = [];
    
    // Process in parallel batches
    for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
        const batch = tokens.slice(i, i + BATCH_SIZE);
        
        const batchPromises = batch.map(async (token) => {
            const result = await sendWithRetry(token, payload);
            return {
                userId: token.userId,
                success: result.success,
                tokenId: token._id?.toString(),
                error: result.error,
                timestamp: new Date(),
                retryCount: result.retries
            } as DeliveryResult;
        });
        
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);
        
        // Small delay between batches to avoid rate limiting
        if (i + BATCH_SIZE < tokens.length) {
            await sleep(100);
        }
    }
    
    return results;
}

// ==================== MAIN SEND FUNCTIONS ====================

/**
 * Send push notification to a specific user with all enhancements
 */
export async function sendPushToUser(
    userId: string,
    payload: PushPayload,
    options?: { 
        respectQuietHours?: boolean;
        trackDelivery?: boolean;
    }
): Promise<BatchResult> {
    const startTime = Date.now();
    const respectQuietHours = options?.respectQuietHours ?? true;
    
    // Check quiet hours
    if (respectQuietHours && !shouldDeliverNow(payload)) {
        // Defer notification
        deferredNotifications.push({
            userId,
            payload,
            scheduledFor: getNextDeliveryTime()
        });
        
        return {
            totalSent: 0,
            totalSuccess: 0,
            totalFailed: 0,
            details: [{
                userId,
                success: false,
                error: 'Deferred due to quiet hours',
                timestamp: new Date(),
                retryCount: 0
            }],
            duration: Date.now() - startTime
        };
    }
    
    const tokens = await PushToken.find({
        userId,
        isActive: true
    });

    if (tokens.length === 0) {
        return {
            totalSent: 0,
            totalSuccess: 0,
            totalFailed: 0,
            details: [],
            duration: Date.now() - startTime
        };
    }
    
    const payloadString = JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: payload.icon || '/favicon.ico',
        badge: payload.badge || '/badge-icon.png',
        data: {
            url: payload.url || '/',
            category: payload.category || NotificationCategory.GENERAL,
            priority: payload.priority || NotificationPriority.NORMAL,
            ...payload.data
        },
        tag: payload.tag || `notification-${Date.now()}`
    });
    
    const results = await processBatch(tokens, payloadString);
    
    const successCount = results.filter(r => r.success).length;
    const failedCount = results.filter(r => !r.success).length;
    
    return {
        totalSent: tokens.length,
        totalSuccess: successCount,
        totalFailed: failedCount,
        details: results,
        duration: Date.now() - startTime
    };
}

/**
 * Send push notification to multiple users with batch processing
 */
export async function sendPushToUsers(
    userIds: string[],
    payload: PushPayload,
    options?: {
        respectQuietHours?: boolean;
        trackDelivery?: boolean;
    }
): Promise<BatchResult> {
    const startTime = Date.now();
    const allDetails: DeliveryResult[] = [];
    let totalSuccess = 0;
    let totalFailed = 0;
    let totalSent = 0;
    
    // Batch users for better performance
    for (let i = 0; i < userIds.length; i += 10) {
        const userBatch = userIds.slice(i, i + 10);
        
        const batchPromises = userBatch.map(userId => 
            sendPushToUser(userId, payload, options)
        );
        
        const results = await Promise.all(batchPromises);
        
        for (const result of results) {
            totalSent += result.totalSent;
            totalSuccess += result.totalSuccess;
            totalFailed += result.totalFailed;
            allDetails.push(...result.details);
        }
    }
    
    return {
        totalSent,
        totalSuccess,
        totalFailed,
        details: allDetails,
        duration: Date.now() - startTime
    };
}

/**
 * Broadcast push notification to all users with category filtering
 */
export async function broadcastPush(
    payload: PushPayload,
    options?: {
        respectQuietHours?: boolean;
        excludeUserIds?: string[];
        includeRoles?: string[];
    }
): Promise<BatchResult> {
    const startTime = Date.now();
    
    let tokenQuery: any = { isActive: true };
    
    // Filter by roles if specified
    if (options?.includeRoles && options.includeRoles.length > 0) {
        const employees = await Employee.find({ 
            userRole: { $in: options.includeRoles } 
        }).select('_id');
        const employeeIds = employees.map(e => e._id.toString());
        tokenQuery.userId = { $in: employeeIds };
    }
    
    // Exclude specific users
    if (options?.excludeUserIds && options.excludeUserIds.length > 0) {
        if (tokenQuery.userId) {
            tokenQuery.userId.$nin = options.excludeUserIds;
        } else {
            tokenQuery.userId = { $nin: options.excludeUserIds };
        }
    }
    
    const tokens = await PushToken.find(tokenQuery);
    
    const payloadString = JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: payload.icon || '/favicon.ico',
        badge: payload.badge || '/badge-icon.png',
        data: {
            url: payload.url || '/',
            category: payload.category || NotificationCategory.SYSTEM,
            priority: payload.priority || NotificationPriority.NORMAL,
            broadcast: true,
            ...payload.data
        },
        tag: payload.tag || `broadcast-${Date.now()}`
    });
    
    const results = await processBatch(tokens, payloadString);
    
    return {
        totalSent: tokens.length,
        totalSuccess: results.filter(r => r.success).length,
        totalFailed: results.filter(r => !r.success).length,
        details: results,
        duration: Date.now() - startTime
    };
}

/**
 * Send category-specific notification
 */
export async function sendCategoryNotification(
    userIds: string[],
    category: NotificationCategory,
    payload: Omit<PushPayload, 'category'>
): Promise<BatchResult> {
    const categoryPriority: Record<NotificationCategory, NotificationPriority> = {
        [NotificationCategory.URGENT]: NotificationPriority.CRITICAL,
        [NotificationCategory.TASK]: NotificationPriority.HIGH,
        [NotificationCategory.LEAVE]: NotificationPriority.NORMAL,
        [NotificationCategory.SYSTEM]: NotificationPriority.NORMAL,
        [NotificationCategory.REMINDER]: NotificationPriority.LOW,
        [NotificationCategory.GENERAL]: NotificationPriority.LOW
    };
    
    return sendPushToUsers(userIds, {
        ...payload,
        category,
        priority: categoryPriority[category]
    });
}

// ==================== DEFERRED NOTIFICATION PROCESSOR ====================

/**
 * Process deferred notifications (call this periodically)
 */
export async function processDeferredNotifications(): Promise<number> {
    const now = new Date();
    let processed = 0;
    
    // Find notifications ready to send
    const readyToSend = deferredNotifications.filter(n => n.scheduledFor <= now);
    
    for (const notification of readyToSend) {
        await sendPushToUser(notification.userId, notification.payload, {
            respectQuietHours: false  // Already deferred once
        });
        processed++;
        
        // Remove from queue
        const index = deferredNotifications.indexOf(notification);
        if (index > -1) {
            deferredNotifications.splice(index, 1);
        }
    }
    
    return processed;
}

/**
 * Get count of deferred notifications
 */
export function getDeferredCount(): number {
    return deferredNotifications.length;
}

// ==================== SUBSCRIPTION MANAGEMENT ====================

/**
 * Save push subscription for a user
 */
export async function savePushSubscription(
    userId: string,
    subscription: webpush.PushSubscription,
    device: string = 'web',
    browser?: string
): Promise<void> {
    const existing = await PushToken.findOne({
        userId,
        'subscription.endpoint': subscription.endpoint
    });

    if (existing) {
        existing.subscription = subscription;
        existing.isActive = true;
        existing.updatedAt = new Date();
        await existing.save();
    } else {
        await PushToken.create({
            userId,
            subscription,
            device,
            browser,
            isActive: true
        });
    }
    
    console.log(`✅ Push subscription saved for user ${userId}`);
}

/**
 * Remove push subscription
 */
export async function removePushSubscription(
    userId: string,
    endpoint?: string
): Promise<void> {
    if (endpoint) {
        await PushToken.findOneAndUpdate(
            { userId, 'subscription.endpoint': endpoint },
            { isActive: false }
        );
    } else {
        // Remove all subscriptions for user
        await PushToken.updateMany(
            { userId },
            { isActive: false }
        );
    }
}

/**
 * Get VAPID public key for frontend
 */
export function getVapidPublicKey(): string {
    return VAPID_PUBLIC_KEY;
}

// ==================== NOTIFICATION TEMPLATES ====================

export const NotificationTemplates = {
    // Task notifications
    taskAssigned: (taskName: string, projectName: string) => ({
        title: '📋 New Task Assigned',
        body: `You have been assigned to "${taskName}" in ${projectName}`,
        category: NotificationCategory.TASK,
        priority: NotificationPriority.HIGH,
        tag: 'task-assigned'
    }),
    
    taskUpdated: (taskName: string, updatedBy: string) => ({
        title: '📝 Task Updated',
        body: `"${taskName}" was updated by ${updatedBy}`,
        category: NotificationCategory.TASK,
        priority: NotificationPriority.NORMAL,
        tag: 'task-updated'
    }),

    taskCompleted: (taskName: string, employeeName: string) => ({
        title: '✅ Task Completed',
        body: `${employeeName} completed "${taskName}"`,
        category: NotificationCategory.TASK,
        priority: NotificationPriority.NORMAL,
        tag: 'task-completed'
    }),
    
    taskOverdue: (taskName: string, dueDate: string) => ({
        title: '⚠️ Task Overdue',
        body: `"${taskName}" was due on ${dueDate}`,
        category: NotificationCategory.URGENT,
        priority: NotificationPriority.CRITICAL,
        tag: 'task-overdue'
    }),
    
    taskDueSoon: (taskName: string, dueDate: string) => ({
        title: '⏰ Task Due Soon',
        body: `"${taskName}" is due on ${dueDate}`,
        category: NotificationCategory.REMINDER,
        priority: NotificationPriority.NORMAL,
        tag: 'task-due-soon'
    }),

    // Leave notifications
    leaveApproved: (fromDate: string, toDate: string) => ({
        title: '🎉 Leave Approved',
        body: `Your leave from ${fromDate} to ${toDate} has been approved`,
        category: NotificationCategory.LEAVE,
        priority: NotificationPriority.NORMAL,
        tag: 'leave-approved'
    }),

    leaveRejected: (reason?: string) => ({
        title: '❌ Leave Rejected',
        body: reason ? `Your leave was rejected: ${reason}` : 'Your leave request was rejected',
        category: NotificationCategory.LEAVE,
        priority: NotificationPriority.NORMAL,
        tag: 'leave-rejected'
    }),
    
    leaveRequest: (employeeName: string, dates: string) => ({
        title: '📅 New Leave Request',
        body: `${employeeName} requested leave for ${dates}`,
        category: NotificationCategory.LEAVE,
        priority: NotificationPriority.NORMAL,
        tag: 'leave-request'
    }),

    // System notifications
    systemMaintenance: (message: string, time: string) => ({
        title: '🔧 System Maintenance',
        body: `${message}. Scheduled for ${time}`,
        category: NotificationCategory.SYSTEM,
        priority: NotificationPriority.HIGH,
        tag: 'system-maintenance'
    }),
    
    systemAlert: (message: string) => ({
        title: '🚨 System Alert',
        body: message,
        category: NotificationCategory.URGENT,
        priority: NotificationPriority.CRITICAL,
        tag: 'system-alert'
    }),

    // Reminder notifications
    reminder: (message: string) => ({
        title: '⏰ Reminder',
        body: message,
        category: NotificationCategory.REMINDER,
        priority: NotificationPriority.LOW,
        tag: 'reminder'
    }),
    
    dailyDigest: (summary: string) => ({
        title: '📊 Daily Summary',
        body: summary,
        category: NotificationCategory.GENERAL,
        priority: NotificationPriority.LOW,
        tag: 'daily-digest'
    }),
    
    // Broadcast messages
    broadcast: (title: string, message: string) => ({
        title: `📢 ${title}`,
        body: message,
        category: NotificationCategory.GENERAL,
        priority: NotificationPriority.NORMAL,
        tag: 'broadcast'
    }),
    
    urgentBroadcast: (title: string, message: string) => ({
        title: `🚨 ${title}`,
        body: message,
        category: NotificationCategory.URGENT,
        priority: NotificationPriority.CRITICAL,
        tag: 'urgent-broadcast'
    })
};

// ==================== EXPORTS ====================

export default {
    // Core functions
    sendPushToUser,
    sendPushToUsers,
    broadcastPush,
    sendCategoryNotification,
    
    // Subscription management
    savePushSubscription,
    removePushSubscription,
    getVapidPublicKey,
    
    // Deferred notifications
    processDeferredNotifications,
    getDeferredCount,
    
    // Utilities
    isQuietHours,
    shouldDeliverNow,
    
    // Templates
    NotificationTemplates,
    
    // Enums
    NotificationCategory,
    NotificationPriority
};
