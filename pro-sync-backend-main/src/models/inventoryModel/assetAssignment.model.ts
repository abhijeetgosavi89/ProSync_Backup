import mongoose, { Document, Schema } from "mongoose";

/**
 * One checkout of an asset to an employee — the chain of custody.
 * Never deleted: returning an asset closes the record instead.
 */

export type AssignmentStatus = "active" | "pending_return" | "returned" | "lost";

export interface IAssetAssignment extends Document {
    assetId: mongoose.Types.ObjectId;
    employeeId: mongoose.Types.ObjectId;
    quantity: number;

    assignedAt: Date;
    assignedBy?: mongoose.Types.ObjectId;
    expectedReturnDate?: Date;
    conditionOut?: string;

    returnedAt?: Date;
    returnedBy?: mongoose.Types.ObjectId;
    conditionIn?: string;

    status: AssignmentStatus;
    /** Why a return is pending ("offboarding", "overdue", "manual"). */
    pendingReason?: string;

    acknowledgement: {
        status: "pending" | "acknowledged";
        at?: Date;
        /** Last time the employee was nudged to acknowledge — throttles reminders. */
        remindedAt?: Date;
    };

    notes?: string;
    createdAt: Date;
    updatedAt: Date;
}

const assetAssignmentSchema = new Schema<IAssetAssignment>(
    {
        assetId: { type: Schema.Types.ObjectId, ref: "Asset", required: true },
        employeeId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
        quantity: { type: Number, default: 1, min: 1 },

        assignedAt: { type: Date, default: Date.now },
        assignedBy: { type: Schema.Types.ObjectId, ref: "employees" },
        expectedReturnDate: { type: Date },
        conditionOut: { type: String, trim: true },

        returnedAt: { type: Date },
        returnedBy: { type: Schema.Types.ObjectId, ref: "employees" },
        conditionIn: { type: String, trim: true },

        status: {
            type: String,
            enum: ["active", "pending_return", "returned", "lost"],
            default: "active",
        },
        pendingReason: { type: String, trim: true },

        acknowledgement: {
            status: { type: String, enum: ["pending", "acknowledged"], default: "pending" },
            at: { type: Date },
            remindedAt: { type: Date },
        },

        notes: { type: String, trim: true },
    },
    { timestamps: true }
);

assetAssignmentSchema.index({ assetId: 1, status: 1 });
assetAssignmentSchema.index({ employeeId: 1, status: 1 });
assetAssignmentSchema.index({ status: 1, "acknowledgement.status": 1 });

const AssetAssignment = mongoose.model<IAssetAssignment>("AssetAssignment", assetAssignmentSchema);
export default AssetAssignment;
