import mongoose from 'mongoose';

/**
 * 🛡️ RawBiometricLog Model
 * Stores EVERY raw record received from devices without any logic or mapping.
 * Acts as an immutable source of truth for audit and recovery purposes.
 */

const rawBiometricLogSchema = new mongoose.Schema({
    deviceUserId: { type: String, required: true, index: true },
    punchTime: { type: Date, required: true, index: true },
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

const RawBiometricLog = mongoose.model('rawBiometricLogs', rawBiometricLogSchema);
export default RawBiometricLog;
