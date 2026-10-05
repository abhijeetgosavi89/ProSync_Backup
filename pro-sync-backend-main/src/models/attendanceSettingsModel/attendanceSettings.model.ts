import mongoose, { Model } from 'mongoose';

/**
 * ⚙️ AttendanceSettings Model (Singleton Pattern)
 * Global configuration for the attendance module.
 * Only Super Admin can modify these settings.
 * Includes shift timings, grace periods, approver list, and calculation rules.
 */

const attendanceSettingsSchema = new mongoose.Schema({
    // Singleton key — only one document exists
    _singleton: {
        type: String,
        default: 'attendance_settings',
        unique: true,
        immutable: true
    },

    // ========== SHIFT CONFIGURATION ==========
    shift: {
        startTime: { type: String, default: '08:45' }, // HH:mm format
        endTime: { type: String, default: '18:15' },
        dayStartTime: { type: String, default: '06:00' }, // Day logical boundary
        durationMinutes: { type: Number, default: 570 }, // 9h 30m
        // Grace period before marking as "late"
        graceMinutes: { type: Number, default: 0, min: 0, max: 60 },
        // Minimum hours to be considered "present" (vs half_day)
        halfDayThresholdMinutes: { type: Number, default: 270 }, // 4h 30m (4.5h)
        // Minimum hours to be considered "full day"
        fullDayThresholdMinutes: { type: Number, default: 480 }, // 8h
        // Multiple shifts support
        shifts: [{
            name: { type: String, required: true },
            startTime: { type: String, required: true },
            endTime: { type: String, required: true },
            departments: [{ type: String }],
            durationMinutes: { type: Number },
            halfDayThresholdMinutes: { type: Number, default: 270 },
            graceMinutes: { type: Number, default: 0 }
        }]
    },

    // ========== SYNC CONFIGURATION ==========
    sync: {
        intervalMinutes: { type: Number, default: 15, min: 1, max: 1440 },
        enableRealtime: { type: Boolean, default: true },
        // Auto-mark absent for employees with no punches after this time
        autoAbsentAfterTime: { type: String, default: '20:00' }, // 8 PM
    },

    // ========== APPROVER CONFIGURATION ==========
    // Only these employees can approve regularisation requests
    // Configured exclusively by Super Admin
    approvers: [{
        employeeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'employees',
            required: true
        },
        name: { type: String, default: '' }, // Cached for display
        email: { type: String, default: '' },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'employees' },
        addedAt: { type: Date, default: Date.now },
        // Scope: which employees this approver manages
        scope: {
            type: String,
            enum: ['all', 'department', 'specific'],
            default: 'all'
        },
        departments: [{ type: String }], // If scope == 'department'
        specificEmployees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'employees' }] // If scope == 'specific'
    }],

    // ========== CALCULATION RULES ==========
    rules: {
        // Consider weekends as non-working days
        workingDays: {
            type: [String],
            default: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
        },
        // Enable overtime calculation
        enableOvertime: { type: Boolean, default: false },
        overtimeStartAfterMinutes: { type: Number, default: 570 }, // After full shift
        // If only one punch exists for the day
        singlePunchPolicy: {
            type: String,
            enum: ['half_day', 'absent', 'mark_late'],
            default: 'half_day'
        },
        // Auto-generate absent records for employees with no punches
        autoMarkAbsent: { type: Boolean, default: true },
        // --- NEW HR RULES (PRIDE HOUSE OFFICE) ---
        lateComingPolicy: {
            enabled: { type: Boolean, default: true },
            thresholdTime: { type: String, default: '08:55' },
            limitToDeduct: { type: Number, default: 3 }, // 3 times
            deductionStatus: { type: String, default: 'half_day' }
        },
        autoHalfDayTriggers: {
            enabled: { type: Boolean, default: true },
            punchInAfter: { type: String, default: '11:00' },
            punchOutBefore: { type: String, default: '17:00' }
        },
        breaks: [{
            name: { type: String },
            startTime: { type: String },
            endTime: { type: String },
            durationMinutes: { type: Number }
        }],
        lunchDeductionMinutes: { type: Number, default: 0 },
        leaveRules: {
            autoAdjustShortLeave: { type: Boolean, default: true },
            autoRecalculateOnLeaveAction: { type: Boolean, default: true },
            fullDayLeaveWithPunches: { type: String, enum: ['prefer_leave', 'prefer_punches', 'flag_conflict'], default: 'prefer_punches' },
            halfDayLeaveCalculation: { type: String, enum: ['combine_hours', 'require_half_day_punches'], default: 'combine_hours' }
        }
    },

    // ========== ESSL CLOUD CONFIGURATION ==========
    esslCloud: {
        enabled: { type: Boolean, default: false },
        apiUrl: { type: String, default: 'http://esslcloud.com/Stepron/WebAPIService.asmx' },
        // Credentials are entered in Attendance → Settings; never hard-code them here.
        username: { type: String, default: '' },
        password: { type: String, default: '' },
        serialNumber: { type: String, default: '' },
        syncIntervalMinutes: { type: Number, default: 15, min: 5, max: 1440 },
        autoSyncEnabled: { type: Boolean, default: true },
        lastSyncTime: { type: Date },
        lastSyncStatus: { type: String, enum: ['success', 'failed', 'idle'], default: 'idle' },
        lastRecordCount: { type: Number, default: 0 },
        lastError: { type: String, default: '' },
        /** Everything up to this instant has been fetched successfully (the sync window starts a little before it). */
        syncedThrough: { type: Date },
        /** Days re-fetched by the catch-up runs (23:55 and 06:00 IST) to pick up late device uploads. */
        catchUpDays: { type: Number, default: 3, min: 1, max: 31 },
        lastCatchUpAt: { type: Date },
        /** Consecutive failed cloud syncs — drives the health alert. */
        errorStreak: { type: Number, default: 0 },
        /** Alert keys already sent (one notification per incident). */
        alertedFor: [String]
    },

    // ========== EXPORT CONFIGURATION ==========
    export: {
        companyName: { type: String, default: 'Stepron Technologies' },
        reportHeader: { type: String, default: 'Attendance Report' },
        includeDeviceLogs: { type: Boolean, default: true },
    },

    // ========== AUDIT ==========
    lastModifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees'
    },
    modificationHistory: [{
        modifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'employees' },
        modifiedAt: { type: Date, default: Date.now },
        changes: { type: String }, // JSON description of what changed
        section: { type: String } // 'shift', 'sync', 'approvers', 'rules', 'export'
    }],
    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// ========== STATICS ==========

/**
 * Get or create the singleton settings document
 */
attendanceSettingsSchema.statics.getSettings = async function () {
    let settings = await this.findOne({ _singleton: 'attendance_settings' });
    if (!settings) {
        settings = await this.create({ _singleton: 'attendance_settings' });
        console.log('✅ Created default attendance settings');
    }
    return settings;
};

/**
 * Update settings (with audit logging)
 */
attendanceSettingsSchema.statics.updateSettings = async function (
    updates: Record<string, any>,
    modifiedBy: string,
    section: string
) {
    const settings: any = await this.findOne({ _singleton: 'attendance_settings' })
        || await this.create({ _singleton: 'attendance_settings' });
    const previousValues = JSON.stringify(
        Object.keys(updates).reduce((acc: any, key: string) => {
            acc[key] = settings[key];
            return acc;
        }, {})
    );

    Object.assign(settings, updates);
    settings.lastModifiedBy = new mongoose.Types.ObjectId(modifiedBy);
    settings.updatedAt = new Date();
    settings.modificationHistory.push({
        modifiedBy: new mongoose.Types.ObjectId(modifiedBy),
        modifiedAt: new Date(),
        changes: `Changed: ${JSON.stringify(updates)}. Previous: ${previousValues}`,
        section
    });

    await settings.save();
    return settings;
};

// Auto-update updatedAt
attendanceSettingsSchema.pre('save', function (next) {
    if (!this.isNew) this.updatedAt = new Date();
    next();
});

interface IAttendanceSettingsModel extends Model<any> {
    getSettings(): Promise<any>;
    updateSettings(updates: Record<string, any>, modifiedBy: string, section: string): Promise<any>;
}

const AttendanceSettings = mongoose.model('attendanceSettings', attendanceSettingsSchema) as unknown as IAttendanceSettingsModel;
export default AttendanceSettings;
