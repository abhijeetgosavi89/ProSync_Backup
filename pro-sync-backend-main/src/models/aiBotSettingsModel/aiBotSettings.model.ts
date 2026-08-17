import mongoose, { Document, Schema } from "mongoose";

// FAQ Entry for Knowledge Base
interface IFAQEntry {
    _id: mongoose.Types.ObjectId;
    question: string;
    answer: string;
    category: string;
    keywords: string[];
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

// Help Desk Category (for ticket routing)
interface IHelpDeskCategory {
    name: string;
    description: string;
    assigneeId?: mongoose.Types.ObjectId;
    assigneeName?: string;
    autoAssignTo?: mongoose.Types.ObjectId; // Added property
    priority: 'low' | 'medium' | 'high';
    autoReplyTemplate?: string;
    isActive: boolean;
}

// Role-Based Data Access Matrix
interface IDataAccessRule {
    topic: string;
    employee: boolean;
    admin: boolean;
    superAdmin: boolean;
    scope?: 'own' | 'team' | 'all';
}

// Voice Settings
interface IVoiceSettings {
    voiceEngine: 'browser' | 'google-cloud' | 'unreal-speech' | 'gemini-live';
    defaultVoice: string;
    enabledForRoles: string[];
    enabledForUsers: mongoose.Types.ObjectId[];
    fallbackToText: boolean;
    personalityLevel: number; // 0 = formal, 100 = friendly
}

// Mascot Settings
interface IMascotSettings {
    avatarType: 'lottie' | 'png';
    avatarUrl: string;
    enabledAnimations: {
        idle: boolean;
        thinking: boolean;
        speaking: boolean;
        happy: boolean;
        alert: boolean;
        sleeping: boolean;
    };
    position: 'bottom-right' | 'bottom-left';
}

// Proactive Message Settings
interface IProactiveSettings {
    morningGreeting: boolean;
    deadlineWatch: boolean;
    breakReminder: boolean;
    endOfDaySummary: boolean;
    errorAlert: boolean;
    leaveBalance: boolean;
    shiftStart: string; // "08:45"
    shiftEnd: string;   // "18:15"
}

// Main AI Bot Settings Interface
export interface IAIBotSettings extends Document {
    isEnabled: boolean;
    enabledDepartments: string[];

    // Voice Configuration
    voice: IVoiceSettings;

    // Mascot Configuration
    mascot: IMascotSettings;

    // Proactive Messages
    proactive: IProactiveSettings;

    // Role-Based Data Access
    dataAccessMatrix: IDataAccessRule[];

    // Help Desk Configuration
    helpDesk: {
        isEnabled: boolean;
        categories: IHelpDeskCategory[];
        defaultAssigneeId?: mongoose.Types.ObjectId;
        defaultAssigneeName?: string;
        autoAssignByKeyword: boolean;
        requireScreenshot: boolean;
        allowAnonymous: boolean;
    };

    // FAQ / Knowledge Base
    faq: IFAQEntry[];

    // Audit Settings
    audit: {
        logAllQueries: boolean;
        anonymizeQueries: boolean;
        retentionDays: number;
    };

    // Metadata
    createdAt: Date;
    updatedAt: Date;
    updatedBy?: mongoose.Types.ObjectId;
}

// FAQ Entry Schema
const faqEntrySchema = new Schema<IFAQEntry>({
    question: { type: String, required: true },
    answer: { type: String, required: true },
    category: { type: String, default: 'General' },
    keywords: [{ type: String }],
    isActive: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

// Help Desk Category Schema
const helpDeskCategorySchema = new Schema<IHelpDeskCategory>({
    name: { type: String, required: true },
    description: { type: String },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'employees' },
    assigneeName: { type: String },
    autoAssignTo: { type: Schema.Types.ObjectId, ref: 'employees' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    autoReplyTemplate: { type: String },
    isActive: { type: Boolean, default: true }
});

// Data Access Rule Schema
const dataAccessRuleSchema = new Schema<IDataAccessRule>({
    topic: { type: String, required: true },
    employee: { type: Boolean, default: false },
    admin: { type: Boolean, default: false },
    superAdmin: { type: Boolean, default: true },
    scope: { type: String, enum: ['own', 'team', 'all'] }
});

// Voice Settings Schema
const voiceSettingsSchema = new Schema<IVoiceSettings>({
    voiceEngine: { type: String, enum: ['browser', 'google-cloud', 'unreal-speech', 'gemini-live'], default: 'browser' },
    defaultVoice: { type: String, default: 'Google UK English Female' },
    enabledForRoles: [{ type: String }],
    enabledForUsers: [{ type: Schema.Types.ObjectId, ref: 'employees' }],
    fallbackToText: { type: Boolean, default: true },
    personalityLevel: { type: Number, default: 50, min: 0, max: 100 }
});

// Mascot Settings Schema
const mascotSettingsSchema = new Schema<IMascotSettings>({
    avatarType: { type: String, enum: ['lottie', 'png'], default: 'lottie' },
    avatarUrl: { type: String, default: '/mascots/probot.json' },
    enabledAnimations: {
        idle: { type: Boolean, default: true },
        thinking: { type: Boolean, default: true },
        speaking: { type: Boolean, default: true },
        happy: { type: Boolean, default: true },
        alert: { type: Boolean, default: true },
        sleeping: { type: Boolean, default: true }
    },
    position: { type: String, enum: ['bottom-right', 'bottom-left'], default: 'bottom-right' }
});

// Proactive Settings Schema
const proactiveSettingsSchema = new Schema<IProactiveSettings>({
    morningGreeting: { type: Boolean, default: true },
    deadlineWatch: { type: Boolean, default: true },
    breakReminder: { type: Boolean, default: true },
    endOfDaySummary: { type: Boolean, default: true },
    errorAlert: { type: Boolean, default: true },
    leaveBalance: { type: Boolean, default: true },
    shiftStart: { type: String, default: '08:45' },
    shiftEnd: { type: String, default: '18:15' }
});

// Main AI Bot Settings Schema
const aiBotSettingsSchema = new Schema<IAIBotSettings>({
    isEnabled: { type: Boolean, default: false },
    enabledDepartments: [{ type: String }],

    voice: { type: voiceSettingsSchema, default: () => ({}) },
    mascot: { type: mascotSettingsSchema, default: () => ({}) },
    proactive: { type: proactiveSettingsSchema, default: () => ({}) },

    dataAccessMatrix: {
        type: [dataAccessRuleSchema],
        default: [
            { topic: 'My Tasks', employee: true, admin: true, superAdmin: true, scope: 'own' },
            { topic: 'Team Performance', employee: false, admin: true, superAdmin: true, scope: 'team' },
            { topic: 'Company Revenue', employee: false, admin: false, superAdmin: true, scope: 'all' },
            { topic: 'Error Reports', employee: true, admin: true, superAdmin: true, scope: 'own' },
            { topic: 'Leave Balances', employee: true, admin: true, superAdmin: true, scope: 'own' },
            { topic: 'Salary Info', employee: false, admin: false, superAdmin: true, scope: 'all' }
        ]
    },

    helpDesk: {
        isEnabled: { type: Boolean, default: true },
        categories: {
            type: [helpDeskCategorySchema],
            default: [
                { name: 'IT Support', description: 'Technical issues, login problems', priority: 'high', isActive: true },
                { name: 'HR', description: 'Leave, attendance, policies', priority: 'medium', isActive: true },
                { name: 'General', description: 'Other inquiries', priority: 'low', isActive: true }
            ]
        },
        defaultAssigneeId: { type: Schema.Types.ObjectId, ref: 'employees' },
        defaultAssigneeName: { type: String },
        autoAssignByKeyword: { type: Boolean, default: true },
        requireScreenshot: { type: Boolean, default: false },
        allowAnonymous: { type: Boolean, default: false }
    },

    faq: { type: [faqEntrySchema], default: [] },

    audit: {
        logAllQueries: { type: Boolean, default: true },
        anonymizeQueries: { type: Boolean, default: false },
        retentionDays: { type: Number, default: 90 }
    },

    createdAt: { type: Date, default: Date.now, immutable: true },
    updatedAt: { type: Date, default: Date.now },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'employees' }
});

// Ensure only one settings document exists (singleton pattern)
aiBotSettingsSchema.statics.getSettings = async function () {
    let settings = await this.findOne();
    if (!settings) {
        settings = await this.create({});
    }
    return settings;
};

const AIBotSettings = mongoose.model<IAIBotSettings>('AIBotSettings', aiBotSettingsSchema);
export default AIBotSettings;
