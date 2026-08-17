import mongoose from 'mongoose';

/**
 * 📊 AttendanceRecord Model
 * Daily computed attendance for each employee.
 * Calculated from BiometricLog entries — first punch = check-in, last punch = check-out.
 * Compound unique index on (employeeId, date) ensures one record per employee per day.
 */

const ATTENDANCE_STATUSES = ['present', 'absent', 'half_day', 'late', 'on_leave', 'holiday', 'weekend', 'regularised', 'short_leave', 'holiday_work'];

const attendanceRecordSchema = new mongoose.Schema({
    employeeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        required: [true, 'Employee ID is required'],
        index: true
    },
    // Date normalized to midnight (UTC)
    date: {
        type: Date,
        required: [true, 'Date is required'],
        index: true
    },
    // First and last punch times
    firstPunch: {
        type: Date,
        default: null
    },
    lastPunch: {
        type: Date,
        default: null
    },
    // All punches for the day (for detailed view)
    punchLog: [{
        time: { type: Date, required: true },
        source: { type: String, enum: ['sync', 'realtime', 'manual', 'regularisation', 'web'], default: 'sync' },
        deviceIp: { type: String, default: '' },
        location: {
            latitude: Number,
            longitude: Number,
            address: String,
            accuracy: Number
        },
        browser: { type: String, default: '' }
    }],
    totalPunches: {
        type: Number,
        default: 0
    },
    // Calculated work duration
    workedHours: {
        type: Number,
        default: 0,
        min: 0
    },
    workedMinutes: {
        type: Number,
        default: 0,
        min: 0
    },
    // Formatted display (e.g., "8h 45m")
    workedDisplay: {
        type: String,
        default: '0h 0m'
    },
    // Shift info (from settings at time of calculation)
    shiftStart: {
        type: String,
        default: '08:45'
    },
    shiftEnd: {
        type: String,
        default: '18:15'
    },
    shiftDurationMinutes: {
        type: Number,
        default: 570  // 9h 30m
    },
    // Status
    status: {
        type: String,
        enum: {
            values: ATTENDANCE_STATUSES,
            message: '{VALUE} is not a valid attendance status'
        },
        default: 'absent',
        index: true
    },
    // Late tracking
    isLate: {
        type: Boolean,
        default: false,
        index: true
    },
    lateByMinutes: {
        type: Number,
        default: 0
    },
    // Early leave tracking
    isEarlyLeave: {
        type: Boolean,
        default: false
    },
    earlyLeaveByMinutes: {
        type: Number,
        default: 0
    },
    // Overtime tracking
    isOvertime: {
        type: Boolean,
        default: false
    },
    overtimeMinutes: {
        type: Number,
        default: 0
    },
    // Regularisation link
    isRegularised: {
        type: Boolean,
        default: false
    },
    regularisationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'regularisationRequests',
        default: null
    },
    // Manual override (by Super Admin)
    isManualOverride: {
        type: Boolean,
        default: false
    },
    manualOverrideBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        default: null
    },
    manualOverrideReason: {
        type: String,
        default: ''
    },
    // Leave info
    leaveInfo: {
        isOnLeave: { type: Boolean, default: false },
        leaveId: { type: mongoose.Schema.Types.ObjectId, ref: 'leave' },
        leaveType: { type: String },
        leaveDuration: { type: String }, // 'Full Day', 'Half Day', 'Short Leave'
        leaveHours: { type: Number },
        adjustedExpectedMinutes: { type: Number }
    },
    // Holiday info
    holidayInfo: {
        isHoliday: { type: Boolean, default: false },
        holidayName: { type: String },
        holidayId: { type: mongoose.Schema.Types.ObjectId, ref: 'specialholiday' }
    },
    // Audit trail
    lastCalculatedAt: {
        type: Date,
        default: Date.now
    },
    modificationHistory: [{
        modifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'employees' },
        modifiedAt: { type: Date, default: Date.now },
        action: { type: String }, // 'calculated', 'regularised', 'manual_override'
        previousStatus: { type: String },
        newStatus: { type: String },
        reason: { type: String, default: '' }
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

// ========== INDEXES ==========
// One record per employee per day
attendanceRecordSchema.index({ employeeId: 1, date: 1 }, { unique: true });

// Common query patterns
attendanceRecordSchema.index({ date: -1 });
attendanceRecordSchema.index({ status: 1, date: -1 });
attendanceRecordSchema.index({ employeeId: 1, date: -1 });
attendanceRecordSchema.index({ isLate: 1, date: -1 });
attendanceRecordSchema.index({ isRegularised: 1 });

// Auto-update updatedAt
attendanceRecordSchema.pre('save', function (next) {
    if (!this.isNew) this.updatedAt = new Date();
    // Calculate worked display
    const hours = Math.floor(this.workedMinutes / 60);
    const mins = this.workedMinutes % 60;
    this.workedDisplay = `${hours}h ${mins}m`;
    this.workedHours = parseFloat((this.workedMinutes / 60).toFixed(2));
    next();
});

const AttendanceRecord = mongoose.model('attendanceRecords', attendanceRecordSchema);
export default AttendanceRecord;
