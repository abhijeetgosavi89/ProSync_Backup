import mongoose from "mongoose";

const leaveSchema = new mongoose.Schema({
    employeeId: { type: mongoose.Schema.ObjectId, required: true, ref: 'employees' },
    employeeName: { type: String, required: true },
    type: { type: String, required: true },
    from: { type: Date, required: true },
    to: { type: Date, required: true },
    description: { type: String, required: false },
    status: {
        type: String,
        enum: ["Pending", "Approved", "Rejected"],
        default: "Pending",
    },
    approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
    },

    // New Fields for Hourly Leave System
    durationType: {
        type: String,
        enum: ["Full Day", "Half Day", "Short Leave"],
        default: "Full Day"
    },
    hours: {
        type: Number,
        default: 9 // Default to Full Day (9 hours)
    },
    leaveTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'LeaveType' },
    // Complete raw JSON from machine
    rawData: { type: mongoose.Schema.Types.Mixed }, // Optional, for audit
    createdAt: { type: Date, required: true, default: Date.now },
    createdBy: { type: String, required: true },
    modifiedAt: { type: Date, required: true, default: Date.now },
    modifiedBy: { type: String, required: true },
    isDeleted: { type: Boolean, default: false },
    history: [{
        action: { type: String, required: true }, // 'Applied', 'Approved', 'Rejected', 'Updated'
        performedBy: { type: mongoose.Schema.ObjectId, ref: 'employees' },
        performedByName: String,
        performedAt: Date,
        notes: String
    }]
});

// ========== PERFORMANCE INDEXES ==========

// Critical for leave report aggregation (date range queries)
leaveSchema.index({ from: 1, to: 1 });
leaveSchema.index({ status: 1, isDeleted: 1 });
leaveSchema.index({ employeeId: 1, status: 1 });
leaveSchema.index({ from: 1, to: 1, status: 1, isDeleted: 1 }); // Compound for report queries

const Leave = mongoose.model("leave", leaveSchema);

export default Leave;