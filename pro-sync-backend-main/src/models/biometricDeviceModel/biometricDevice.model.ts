import mongoose from 'mongoose';

/**
 * 🔌 BiometricDevice Model
 * Registry of ESSL/ZKTeco biometric devices connected to the system.
 * Tracks device details, connection status, and sync history.
 */

const biometricDeviceSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Device name is required'],
        trim: true,
        maxlength: [100, 'Device name cannot exceed 100 characters']
    },
    ip: {
        type: String,
        required: [true, 'Device IP address is required'],
        unique: true,
        trim: true,
        match: [/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/, 'Please enter a valid IP address']
    },
    port: {
        type: Number,
        default: 4370,
        min: [1, 'Port must be positive'],
        max: [65535, 'Port cannot exceed 65535']
    },
    model: {
        type: String,
        default: 'X2008',
        trim: true,
        maxlength: [50, 'Model name too long']
    },
    serialNumber: {
        type: String,
        trim: true,
        default: ''
    },
    firmware: {
        type: String,
        trim: true,
        default: ''
    },
    isActive: {
        type: Boolean,
        default: true
    },
    // Sync tracking
    lastSyncAt: {
        type: Date,
        default: null
    },
    lastSyncStatus: {
        type: String,
        enum: ['success', 'failed', 'pending', 'never'],
        default: 'never'
    },
    lastSyncRecordCount: {
        type: Number,
        default: 0
    },
    lastSyncError: {
        type: String,
        default: ''
    },
    totalSyncedRecords: {
        type: Number,
        default: 0
    },
    // Real-time listener status
    realtimeListenerActive: {
        type: Boolean,
        default: false
    },
    // Location/label
    location: {
        type: String,
        trim: true,
        default: '',
        maxlength: [200, 'Location too long']
    },
    // Metadata
    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees'
    },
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

// Indexes (ip already has unique:true in schema)
biometricDeviceSchema.index({ isActive: 1 });
biometricDeviceSchema.index({ lastSyncAt: -1 });

// Auto-update updatedAt
biometricDeviceSchema.pre('save', function (next) {
    if (!this.isNew) this.updatedAt = new Date();
    next();
});

const BiometricDevice = mongoose.model('biometricDevices', biometricDeviceSchema);
export default BiometricDevice;
