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
/**
 * Which OpenRouter model handles which job.
 *
 * Kept as separate slots rather than one "model" field because the jobs have
 * genuinely different requirements: the data assistant needs `tools` +
 * `structured_outputs`, narrative prose needs neither, and image generation is a
 * different modality entirely. Storing one slug and hoping it can do everything
 * is how a capable-looking model silently breaks chart generation.
 *
 * Validated on save against the live /models endpoint — see modelRegistry.
 */
export interface IAIModelSettings {
    /** Data assistant. MUST support `tools` and `structured_outputs`. */
    primaryModel: string;
    /** Same capability requirements, different upstream provider. */
    fallbackModel: string;
    /** Paid last resort. Off by default — spending is opt-in. */
    paidFallbackModel: string;
    enablePaidFallback: boolean;
    /** Prose only (digests, summaries). No capability requirements. */
    narrativeModel: string;
    /** Image generation. */
    imageModel: string;
    /** Replaces the old hardcoded "keep responses under 150 words". */
    maxOutputTokens: number;
    /** Low by default: this is a data assistant, not a writing tool. */
    temperature: number;
}

/**
 * Safeguards against runaway usage.
 *
 * OpenRouter's free tier allows 1,000 requests/day org-wide (after the one-time
 * $10) and 20/minute, which cannot be raised. Everything here exists to keep
 * interactive use from exhausting that before scheduled jobs run.
 */
export interface IAILimitSettings {
    /** Per-run ceiling. Abort and report — never leave a request hanging. */
    requestTimeoutMs: number;
    /** Image generation is slower than text. */
    imageTimeoutMs: number;
    perUserPerHour: number;
    perUserPerDay: number;
    /** Deliberately below OpenRouter's 1,000 to leave headroom. */
    orgPerDay: number;
    /** Minimum gap between one user's requests. */
    cooldownSeconds: number;
    /** Identical query inside this window returns the cached answer. */
    duplicateWindowSeconds: number;
    /** Show a budget banner once org usage crosses this percentage. */
    warnAtPercent: number;
    /** Requests ring-fenced for scheduled digests — overrides cannot consume these. */
    digestReserve: number;
    /** Whether Supers may bypass the caps for a single request. */
    allowSuperOverride: boolean;
}

export interface IAIImageSettings {
    enabled: boolean;
    /**
     * When true (the default, and strongly recommended), anything containing
     * numbers is rendered deterministically from real query results instead of
     * being drawn by the image model. A generative model asked for a chart
     * produces plausible axes with invented figures.
     */
    routeDataVisualsToRenderer: boolean;
    /** Label every generated image so it is never mistaken for a real chart. */
    watermark: boolean;
    maxPerUserPerDay: number;
}

export interface IAIBotSettings extends Document {
    isEnabled: boolean;
    enabledDepartments: string[];

    // Model routing, safeguards and image generation
    models: IAIModelSettings;
    limits: IAILimitSettings;
    images: IAIImageSettings;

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

/**
 * Defaults verified against https://openrouter.ai/api/v1/models on 2026-08-17.
 *
 * Free-model slugs churn — providers pull or reprice them without notice — so
 * these are starting points, not guarantees. modelRegistry validates them on
 * save and the gateway falls through the chain at runtime.
 */
const aiModelSettingsSchema = new Schema<IAIModelSettings>({
    // 262K context, supports tools + structured_outputs. Free.
    primaryModel: { type: String, default: 'nvidia/nemotron-3-super-120b-a12b:free' },
    // Different upstream provider, same capabilities, so a single provider
    // outage doesn't take the assistant down.
    fallbackModel: { type: String, default: 'openai/gpt-oss-20b:free' },
    // ~$0.0001 per turn. Off unless explicitly enabled.
    paidFallbackModel: { type: String, default: 'openai/gpt-oss-20b' },
    enablePaidFallback: { type: Boolean, default: false },
    narrativeModel: { type: String, default: 'z-ai/glm-5.2:free' },
    imageModel: { type: String, default: 'google/gemini-3.1-flash-lite-image' },
    maxOutputTokens: { type: Number, default: 2048, min: 256, max: 16000 },
    temperature: { type: Number, default: 0.3, min: 0, max: 2 },
}, { _id: false });

const aiLimitSettingsSchema = new Schema<IAILimitSettings>({
    requestTimeoutMs: { type: Number, default: 45000, min: 5000, max: 300000 },
    imageTimeoutMs: { type: Number, default: 90000, min: 10000, max: 300000 },
    perUserPerHour: { type: Number, default: 20, min: 1 },
    perUserPerDay: { type: Number, default: 100, min: 1 },
    // OpenRouter allows 1,000/day; 800 leaves headroom for retries and jobs.
    orgPerDay: { type: Number, default: 800, min: 1 },
    cooldownSeconds: { type: Number, default: 5, min: 0 },
    duplicateWindowSeconds: { type: Number, default: 60, min: 0 },
    warnAtPercent: { type: Number, default: 75, min: 1, max: 99 },
    digestReserve: { type: Number, default: 100, min: 0 },
    allowSuperOverride: { type: Boolean, default: true },
}, { _id: false });

const aiImageSettingsSchema = new Schema<IAIImageSettings>({
    enabled: { type: Boolean, default: true },
    routeDataVisualsToRenderer: { type: Boolean, default: true },
    watermark: { type: Boolean, default: true },
    maxPerUserPerDay: { type: Number, default: 20, min: 0 },
}, { _id: false });

// Main AI Bot Settings Schema
const aiBotSettingsSchema = new Schema<IAIBotSettings>({
    isEnabled: { type: Boolean, default: false },
    enabledDepartments: [{ type: String }],

    models: { type: aiModelSettingsSchema, default: () => ({}) },
    limits: { type: aiLimitSettingsSchema, default: () => ({}) },
    images: { type: aiImageSettingsSchema, default: () => ({}) },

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
