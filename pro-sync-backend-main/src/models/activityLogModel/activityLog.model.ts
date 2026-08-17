import mongoose from 'mongoose';

// ✅ Activity Log Schema - Tracks user presence and session events
const activityLogSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        required: true
        // index: true - Covered by compound indexes below
    },
    action: {
        type: String,
        enum: ['login', 'logout', 'status_online', 'status_away', 'status_offline', 'heartbeat'],
        required: true
    },
    fromStatus: {
        type: String,
        enum: ['online', 'away', 'offline', null],
        default: null
    },
    toStatus: {
        type: String,
        enum: ['online', 'away', 'offline', null],
        default: null
    },
    metadata: {
        browser: { type: String },
        device: { type: String },
        ip: { type: String },
        userAgent: { type: String }
    },
    timestamp: {
        type: Date,
        default: Date.now
        // index: true - Covered by compound indexes and TTL index below
    }
}, {
    versionKey: false
});

// Indexes for performance
activityLogSchema.index({ userId: 1, timestamp: -1 });
activityLogSchema.index({ action: 1, timestamp: -1 });
// activityLogSchema.index({ timestamp: -1 }); // Removed - covered by TTL index

// TTL Index - Auto-delete logs older than 90 days
activityLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

const ActivityLog = mongoose.model('activitylogs', activityLogSchema);

export default ActivityLog;
