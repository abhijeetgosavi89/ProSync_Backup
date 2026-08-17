import mongoose from 'mongoose';

/**
 * 📋 BiometricLog Model
 * Stores raw punch data from ESSL/ZKTeco devices.
 * Compound unique index on (deviceUserId, deviceIp, punchTime) prevents duplicates.
 * Each record represents a single biometric punch event.
 */

const biometricLogSchema = new mongoose.Schema({
    // Device-side user ID (the ID assigned on the biometric device)
    deviceUserId: {
        type: String,
        required: [true, 'Device user ID is required'],
        trim: true,
        index: true
    },
    // Punch timestamp from device
    punchTime: {
        type: Date,
        required: [true, 'Punch time is required'],
        index: true
    },
    // Device identification
    deviceIp: {
        type: String,
        required: [true, 'Device IP is required'],
        trim: true
    },
    deviceName: {
        type: String,
        trim: true,
        default: ''
    },
    // Mapped employee (populated after linking)
    employeeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        default: null,
        index: true
    },
    // Whether this log has been mapped to an employee
    isMapped: {
        type: Boolean,
        default: false,
        index: true
    },
    // How this log was captured
    source: {
        type: String,
        enum: ['sync', 'realtime', 'web', 'manual'],
        default: 'sync'
    },
    // Location Data for Web Punches
    location: {
        latitude: { type: Number },
        longitude: { type: Number },
        accuracy: { type: Number },
        address: { type: String }
    },
    browserInfo: { type: String },
    // Verification mode from device (if available)
    verifyMode: {
        type: Number,
        default: null
    },
    // In/Out status from device (if supported)
    inOutStatus: {
        type: Number,
        default: null
    },
    // Raw device payload for debugging
    rawData: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },
    // Processing metadata
    processedForAttendance: {
        type: Boolean,
        default: false
    },
    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true
    }
}, {
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// ========== INDEXES ==========
// Prevent duplicate punches from same user on same device at same time
biometricLogSchema.index(
    { deviceUserId: 1, deviceIp: 1, punchTime: 1 },
    { unique: true }
);

// Common query patterns
biometricLogSchema.index({ punchTime: -1 });
biometricLogSchema.index({ employeeId: 1, punchTime: -1 });
biometricLogSchema.index({ isMapped: 1, deviceUserId: 1 });
biometricLogSchema.index({ processedForAttendance: 1 }, { partialFilterExpression: { processedForAttendance: false } }); // Optimization for orphan logs

// Date-based queries for daily attendance calculation
biometricLogSchema.index({ employeeId: 1, punchTime: 1 });

const BiometricLog = mongoose.model('biometricLogs', biometricLogSchema);
export default BiometricLog;
