import mongoose, { Document, Schema } from "mongoose";

/**
 * A seat of a Subscription handed to an employee (or a device, for
 * per-device licenses). Active + pending_revoke rows count as "used".
 */

export type LicenseAssignmentStatus = "active" | "pending_revoke" | "revoked";

export interface ILicenseAssignment extends Document {
    subscriptionId: mongoose.Types.ObjectId;
    employeeId: mongoose.Types.ObjectId;
    assetId?: mongoose.Types.ObjectId;
    accountEmail?: string;
    licenseKey?: string;

    assignedAt: Date;
    assignedBy?: mongoose.Types.ObjectId;
    revokedAt?: Date;
    revokedBy?: mongoose.Types.ObjectId;

    status: LicenseAssignmentStatus;
    pendingReason?: string;
    notes?: string;
    createdAt: Date;
    updatedAt: Date;
}

const licenseAssignmentSchema = new Schema<ILicenseAssignment>(
    {
        subscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription", required: true },
        employeeId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
        assetId: { type: Schema.Types.ObjectId, ref: "Asset" },
        accountEmail: { type: String, trim: true, lowercase: true },
        licenseKey: { type: String, trim: true, select: false },

        assignedAt: { type: Date, default: Date.now },
        assignedBy: { type: Schema.Types.ObjectId, ref: "employees" },
        revokedAt: { type: Date },
        revokedBy: { type: Schema.Types.ObjectId, ref: "employees" },

        status: {
            type: String,
            enum: ["active", "pending_revoke", "revoked"],
            default: "active",
        },
        pendingReason: { type: String, trim: true },
        notes: { type: String, trim: true },
    },
    { timestamps: true }
);

// One live seat per employee per subscription.
licenseAssignmentSchema.index(
    { subscriptionId: 1, employeeId: 1 },
    { unique: true, partialFilterExpression: { status: { $in: ["active", "pending_revoke"] } } }
);
licenseAssignmentSchema.index({ employeeId: 1, status: 1 });
licenseAssignmentSchema.index({ subscriptionId: 1, status: 1 });

const LicenseAssignment = mongoose.model<ILicenseAssignment>("LicenseAssignment", licenseAssignmentSchema);
export default LicenseAssignment;
