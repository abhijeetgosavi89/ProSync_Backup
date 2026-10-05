import mongoose from 'mongoose';

/**
 * 🛡️ RawBiometricLog Model
 * Stores EVERY raw record received from devices without any logic or mapping.
 * Acts as an immutable source of truth for audit and recovery purposes.
 */

const rawBiometricLogSchema = new mongoose.Schema({
    deviceUserId: { type: String, required: true },
    punchTime: { type: Date, required: true },
    deviceIp: { type: String, required: true },
    deviceName: { type: String },
    source: { type: String, enum: ['sync', 'realtime', 'recovery'], default: 'sync' },
    // Complete raw JSON from machine
    rawData: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now, immutable: true }
}, {
    versionKey: false
});

// Unique index to prevent duplicate raw storage
rawBiometricLogSchema.index({ deviceUserId: 1, deviceIp: 1, punchTime: 1 }, { unique: true });

// Retention: the raw archive is a safety net, not the source of truth (BiometricLog is).
// Defaults to 180 days; override with RAW_BIOMETRIC_RETENTION_DAYS.
const RAW_RETENTION_DAYS = Math.max(7, parseInt(process.env.RAW_BIOMETRIC_RETENTION_DAYS || "180", 10) || 180);
rawBiometricLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: RAW_RETENTION_DAYS * 24 * 60 * 60 });

const RawBiometricLog = mongoose.model('rawBiometricLogs', rawBiometricLogSchema);
export default RawBiometricLog;
