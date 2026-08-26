import mongoose, { Schema, Document, Model } from 'mongoose';

/**
 * Email Digest Configuration Model
 * Stores user preferences for email digest notifications
 */

export interface IDailyDigestConfig {
    enabled: boolean;
    time: string; // HH:MM format
    timezone: string;
    includeTaskSummary: boolean;
    includeDeadlines: boolean;
    includeTeamUpdates: boolean;
    /** Concurrency claim + audit. See the schema comment. */
    lastSentAt?: Date | null;
}

export interface IWeeklyDigestConfig {
    enabled: boolean;
    dayOfWeek: number; // 0 = Sunday, 1 = Monday, etc.
    time: string;
    includeProductivityStats: boolean;
    includeTeamPerformance: boolean;
    includeGoalProgress: boolean;
    lastSentAt?: Date | null;
}

export interface IMonthlyDigestConfig {
    enabled: boolean;
    dayOfMonth: number; // 1-28 for safety
    time: string;
    includeMonthlyReport: boolean;
    includeLeaveBalance: boolean;
    includeAchievements: boolean;
    lastSentAt?: Date | null;
}

export interface IInstantAlerts {
    taskAssigned: boolean;
    taskOverdue: boolean;
    mentionedInComment: boolean;
    leaveStatusChange: boolean;
    taskCompleted: boolean;
    errorReported: boolean;
    broadcastMessage: boolean;
}

export interface IEmailDigestConfig extends Document {
    userId: mongoose.Types.ObjectId;
    email: string;
    dailyDigest: IDailyDigestConfig;
    weeklyDigest: IWeeklyDigestConfig;
    monthlyDigest: IMonthlyDigestConfig;
    role: 'employee' | 'manager' | 'admin' | 'super-admin';
    department: string;
    instantAlerts: IInstantAlerts;
    unsubscribedCategories: string[];
    globalUnsubscribe: boolean;
    createdAt: Date;
    updatedAt: Date;
}

/**
 * `lastSentAt` is the concurrency claim, not just an audit field.
 *
 * PM2 runs the API with `instances: 2` in cluster mode, so BOTH workers execute
 * the digest cron on the same tick. Without an atomic claim every user receives
 * two copies of every digest. The processors use a conditional
 * findOneAndUpdate on this field to ensure exactly one worker wins per period.
 */
const DailyDigestConfigSchema = new Schema({
    enabled: { type: Boolean, default: true },
    time: { type: String, default: '08:00' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    includeTaskSummary: { type: Boolean, default: true },
    includeDeadlines: { type: Boolean, default: true },
    includeTeamUpdates: { type: Boolean, default: false },
    lastSentAt: { type: Date, default: null }
}, { _id: false });

const WeeklyDigestConfigSchema = new Schema({
    enabled: { type: Boolean, default: true },
    // 0 = Sunday … 6 = Saturday (JavaScript convention, matches moment().day()).
    // NOTE: the processor previously compared this against moment().isoWeekday(),
    // which is 1 = Monday … 7 = Sunday — so a Sunday digest (0) could never fire.
    dayOfWeek: { type: Number, default: 1, min: 0, max: 6 }, // Monday
    time: { type: String, default: '09:00' },
    includeProductivityStats: { type: Boolean, default: true },
    includeTeamPerformance: { type: Boolean, default: true },
    includeGoalProgress: { type: Boolean, default: true },
    lastSentAt: { type: Date, default: null }
}, { _id: false });

const MonthlyDigestConfigSchema = new Schema({
    enabled: { type: Boolean, default: true },
    // Capped at 28 so every month has the day — avoids skipping February.
    dayOfMonth: { type: Number, default: 1, min: 1, max: 28 },
    time: { type: String, default: '10:00' },
    includeMonthlyReport: { type: Boolean, default: true },
    includeLeaveBalance: { type: Boolean, default: true },
    includeAchievements: { type: Boolean, default: true },
    lastSentAt: { type: Date, default: null }
}, { _id: false });

const InstantAlertsSchema = new Schema({
    taskAssigned: { type: Boolean, default: true },
    taskOverdue: { type: Boolean, default: true },
    mentionedInComment: { type: Boolean, default: true },
    leaveStatusChange: { type: Boolean, default: true },
    taskCompleted: { type: Boolean, default: false },
    errorReported: { type: Boolean, default: true },
    broadcastMessage: { type: Boolean, default: true }
}, { _id: false });

const EmailDigestConfigSchema: Schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'employees', required: true, unique: true },
    email: { type: String, required: true },

    dailyDigest: { type: DailyDigestConfigSchema, default: () => ({}) },
    weeklyDigest: { type: WeeklyDigestConfigSchema, default: () => ({}) },
    monthlyDigest: { type: MonthlyDigestConfigSchema, default: () => ({}) },

    role: {
        type: String,
        enum: ['employee', 'manager', 'admin', 'super-admin'],
        default: 'employee'
    },
    department: { type: String },

    instantAlerts: { type: InstantAlertsSchema, default: () => ({}) },

    unsubscribedCategories: [{ type: String }],
    globalUnsubscribe: { type: Boolean, default: false },

    createdAt: { type: Date, default: Date.now, immutable: true },
    updatedAt: { type: Date, default: Date.now }
});

// Update timestamp on save
EmailDigestConfigSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

// Indexes (userId already indexed by unique: true)
// EmailDigestConfigSchema.index({ userId: 1 }); // Duplicate - removed
EmailDigestConfigSchema.index({ email: 1 });
EmailDigestConfigSchema.index({ role: 1, department: 1 });
EmailDigestConfigSchema.index({ 'dailyDigest.enabled': 1, 'dailyDigest.time': 1 });
EmailDigestConfigSchema.index({ 'weeklyDigest.enabled': 1, 'weeklyDigest.dayOfWeek': 1 });

/**
 * Email Digest Log Model
 * Tracks sent emails for analytics and debugging
 */
export interface IEmailDigestLog extends Document {
    userId: mongoose.Types.ObjectId;
    email: string;
    digestType: 'daily' | 'weekly' | 'monthly' | 'instant' | 'broadcast';
    subject: string;
    templateUsed: string;
    sentAt: Date;
    delivered: boolean;
    deliveredAt?: Date;
    opened: boolean;
    openedAt?: Date;
    clicked: boolean;
    clickedLinks: string[];
    bounced: boolean;
    bounceReason?: string;
    metadata?: Record<string, any>;
}

const EmailDigestLogSchema: Schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'employees' },
    email: { type: String, required: true },
    digestType: {
        type: String,
        enum: ['daily', 'weekly', 'monthly', 'instant', 'broadcast'],
        required: true
    },
    subject: { type: String, required: true },
    templateUsed: { type: String },
    sentAt: { type: Date, default: Date.now },
    delivered: { type: Boolean, default: false },
    deliveredAt: { type: Date },
    opened: { type: Boolean, default: false },
    openedAt: { type: Date },
    clicked: { type: Boolean, default: false },
    clickedLinks: [{ type: String }],
    bounced: { type: Boolean, default: false },
    bounceReason: { type: String },
    metadata: { type: Schema.Types.Mixed }
});

// Indexes for analytics
EmailDigestLogSchema.index({ userId: 1, digestType: 1, sentAt: -1 });
EmailDigestLogSchema.index({ digestType: 1, sentAt: -1 });
EmailDigestLogSchema.index({ email: 1, sentAt: -1 });
EmailDigestLogSchema.index({ bounced: 1 });

/**
 * Broadcast Message Model
 * Stores admin broadcast messages
 */
export interface IBroadcastMessage extends Document {
    title: string;
    message: string;
    type: 'announcement' | 'alert' | 'update' | 'celebration';
    priority: 'low' | 'normal' | 'high' | 'urgent';
    createdBy: mongoose.Types.ObjectId;
    recipients: {
        type: 'all' | 'department' | 'role' | 'custom';
        departments?: string[];
        roles?: string[];
        users?: mongoose.Types.ObjectId[];
    };
    channels: {
        inApp: boolean;
        push: boolean;
        email: boolean;
    };
    styling: {
        icon: string;
        color: string;
        showConfetti: boolean;
    };
    actions?: {
        primaryButton?: { label: string; url: string };
        secondaryButton?: { label: string; url: string };
    };
    schedule: {
        sendNow: boolean;
        scheduledTime?: Date;
    };
    status: 'draft' | 'scheduled' | 'sent' | 'cancelled';
    sentAt?: Date;
    expiresAt?: Date;
    stats: {
        totalRecipients: number;
        delivered: number;
        read: number;
        clicked: number;
    };
    deliveryLogs: {
        userId: mongoose.Types.ObjectId;
        status: 'sent' | 'failed';
        error?: string;
        timestamp: Date;
    }[];
    createdAt: Date;
    updatedAt: Date;
}

const BroadcastMessageSchema: Schema = new Schema({
    title: { type: String, required: true, maxlength: 200 },
    message: { type: String, required: true, maxlength: 2000 },
    type: {
        type: String,
        enum: ['announcement', 'alert', 'update', 'celebration'],
        default: 'announcement'
    },
    priority: {
        type: String,
        enum: ['low', 'normal', 'high', 'urgent'],
        default: 'normal'
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    recipients: {
        type: {
            type: String,
            enum: ['all', 'department', 'role', 'custom'],
            default: 'all'
        },
        departments: [{ type: String }],
        roles: [{ type: String }],
        users: [{ type: Schema.Types.ObjectId, ref: 'employees' }]
    },
    channels: {
        inApp: { type: Boolean, default: true },
        push: { type: Boolean, default: true },
        email: { type: Boolean, default: false }
    },
    styling: {
        icon: { type: String, default: '📢' },
        color: { type: String, default: '#3b82f6' },
        showConfetti: { type: Boolean, default: false }
    },
    actions: {
        primaryButton: {
            label: { type: String },
            url: { type: String }
        },
        secondaryButton: {
            label: { type: String },
            url: { type: String }
        }
    },
    schedule: {
        sendNow: { type: Boolean, default: true },
        scheduledTime: { type: Date }
    },
    status: {
        type: String,
        enum: ['draft', 'scheduled', 'sent', 'cancelled'],
        default: 'draft'
    },
    sentAt: { type: Date },
    expiresAt: { type: Date },
    stats: {
        totalRecipients: { type: Number, default: 0 },
        delivered: { type: Number, default: 0 },
        read: { type: Number, default: 0 },
        clicked: { type: Number, default: 0 }
    },
    deliveryLogs: [{
        userId: { type: Schema.Types.ObjectId, ref: 'employees' },
        status: { type: String, enum: ['sent', 'failed'] },
        error: { type: String },
        timestamp: { type: Date, default: Date.now }
    }],
    createdAt: { type: Date, default: Date.now, immutable: true },
    updatedAt: { type: Date, default: Date.now }
});

BroadcastMessageSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

// Indexes
BroadcastMessageSchema.index({ status: 1, 'schedule.scheduledTime': 1 });
BroadcastMessageSchema.index({ createdBy: 1, createdAt: -1 });
BroadcastMessageSchema.index({ type: 1, status: 1 });

// Create models
/**
 * System Digest Configuration Model
 * Admin-defined digest rules for teams/departments
 */
export interface IDigestDefinition extends Document {
    name: string;
    description?: string;
    frequency: 'daily' | 'weekly' | 'monthly';
    sendTime: string;
    dayOfWeek?: number;
    dayOfMonth?: number;
    timezone: string;
    recipientType: 'all' | 'department' | 'role' | 'custom';
    selectedDepartments?: string[];
    selectedRoles?: string[];
    selectedUsers?: mongoose.Types.ObjectId[];
    contentTypes: string[];
    isActive: boolean;
    subject?: string;
    customHeader?: string;
    customFooter?: string;
    createdBy: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const DigestDefinitionSchema: Schema = new Schema({
    name: { type: String, required: true },
    description: { type: String },
    frequency: {
        type: String,
        enum: ['daily', 'weekly', 'monthly'],
        required: true
    },
    sendTime: { type: String, required: true },
    dayOfWeek: { type: Number },
    dayOfMonth: { type: Number },
    timezone: { type: String, default: 'Asia/Kolkata' },
    recipientType: {
        type: String,
        enum: ['all', 'department', 'role', 'custom'],
        default: 'all'
    },
    selectedDepartments: [{ type: String }],
    selectedRoles: [{ type: String }],
    selectedUsers: [{ type: Schema.Types.ObjectId, ref: 'employees' }],
    contentTypes: [{ type: String }],
    isActive: { type: Boolean, default: true },
    subject: { type: String },
    customHeader: { type: String },
    customFooter: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'employees' },
    createdAt: { type: Date, default: Date.now, immutable: true },
    updatedAt: { type: Date, default: Date.now }
});

DigestDefinitionSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

/**
 * Notification Trigger Model
 * rules for automated system notifications
 */
export interface INotificationTrigger extends Document {
    name: string;
    description?: string;
    eventType: string;
    triggerType: 'event' | 'schedule' | 'manual';
    category: string;
    channels: string[];
    titleTemplate: string;
    messageTemplate: string;
    isActive: boolean;
    conditions?: Record<string, any>;
    createdBy: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const NotificationTriggerSchema: Schema = new Schema({
    name: { type: String, required: true },
    description: { type: String },
    eventType: { type: String, required: true },
    triggerType: {
        type: String,
        enum: ['event', 'schedule', 'manual'],
        default: 'event'
    },
    category: { type: String, default: 'general' },
    channels: [{ type: String }],
    titleTemplate: { type: String, required: true },
    messageTemplate: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    conditions: { type: Schema.Types.Mixed },
    createdBy: { type: Schema.Types.ObjectId, ref: 'employees' },
    createdAt: { type: Date, default: Date.now, immutable: true },
    updatedAt: { type: Date, default: Date.now }
});

NotificationTriggerSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

// Create models
export const EmailDigestConfig = (mongoose.models.EmailDigestConfig as Model<IEmailDigestConfig>) || mongoose.model<IEmailDigestConfig>('EmailDigestConfig', EmailDigestConfigSchema);
export const EmailDigestLog = (mongoose.models.EmailDigestLog as Model<IEmailDigestLog>) || mongoose.model<IEmailDigestLog>('EmailDigestLog', EmailDigestLogSchema);
export const BroadcastMessage = (mongoose.models.BroadcastMessage as Model<IBroadcastMessage>) || mongoose.model<IBroadcastMessage>('BroadcastMessage', BroadcastMessageSchema);
export const DigestDefinition = (mongoose.models.DigestDefinition as Model<IDigestDefinition>) || mongoose.model<IDigestDefinition>('DigestDefinition', DigestDefinitionSchema);
export const NotificationTrigger = (mongoose.models.NotificationTrigger as Model<INotificationTrigger>) || mongoose.model<INotificationTrigger>('NotificationTrigger', NotificationTriggerSchema);

export default { EmailDigestConfig, EmailDigestLog, BroadcastMessage, DigestDefinition, NotificationTrigger };

