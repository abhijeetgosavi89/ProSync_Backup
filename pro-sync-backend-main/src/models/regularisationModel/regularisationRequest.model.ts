import mongoose from 'mongoose';

/**
 * 📝 RegularisationRequest Model
 * Employees raise requests to correct missing/incorrect attendance entries.
 * Only designated approvers (configured by Super Admin) can approve/reject.
 * All actions are logged for auditing.
 */

const regularisationRequestSchema = new mongoose.Schema({
    // Employee who raised the request
    employeeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        required: [true, 'Employee ID is required'],
        index: true
    },
    // The date being regularised
    date: {
        type: Date,
        required: [true, 'Date is required']
    },
    // Reason for regularisation
    reason: {
        type: String,
        required: [true, 'Reason is required'],
        trim: true,
        maxlength: [1000, 'Reason too long']
    },
    // Requested times
    requestedCheckIn: {
        type: Date,
        default: null
    },
    requestedCheckOut: {
        type: Date,
        default: null
    },
    // Type of regularisation
    type: {
        type: String,
        enum: ['missing_punch', 'wrong_time', 'forgot_punch', 'device_error', 'work_from_home', 'other'],
        default: 'missing_punch'
    },
    // Approver (the designated person who can approve/reject)
    approverId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        required: [true, 'Approver ID is required'],
        index: true
    },
    // Status
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'cancelled'],
        default: 'pending',
        index: true
    },
    // Approval/Rejection details
    approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        default: null
    },
    approvedAt: {
        type: Date,
        default: null
    },
    rejectedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'employees',
        default: null
    },
    rejectedAt: {
        type: Date,
        default: null
    },
    rejectionReason: {
        type: String,
        trim: true,
        default: ''
    },
    // Linked attendance record
    attendanceRecordId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'attendanceRecords',
        default: null
    },
    // Audit trail
    auditLog: [{
        action: { type: String }, // 'created', 'approved', 'rejected', 'cancelled', 'modified'
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'employees' },
        performedAt: { type: Date, default: Date.now },
        details: { type: String, default: '' },
        previousStatus: { type: String },
        newStatus: { type: String }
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
regularisationRequestSchema.index({ employeeId: 1, date: 1 });
regularisationRequestSchema.index({ approverId: 1, status: 1 });
regularisationRequestSchema.index({ status: 1, createdAt: -1 });
regularisationRequestSchema.index({ date: -1 });

// Auto-update updatedAt
regularisationRequestSchema.pre('save', function (next) {
    if (!this.isNew) this.updatedAt = new Date();
    next();
});

const RegularisationRequest = mongoose.model('regularisationRequests', regularisationRequestSchema);
export default RegularisationRequest;
