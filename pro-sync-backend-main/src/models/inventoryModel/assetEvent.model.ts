import mongoose, { Document, Schema } from "mongoose";

/** Timeline entry for an asset or license — powers history views and the activity feed. */

export type AssetEventType =
    | "created"
    | "updated"
    | "assigned"
    | "returned"
    | "status_changed"
    | "deleted"
    | "imported"
    | "acknowledged"
    | "license_assigned"
    | "license_revoked"
    | "reclaim_flagged"
    | "attachment_added";

export interface IAssetEvent extends Document {
    assetId?: mongoose.Types.ObjectId;
    subscriptionId?: mongoose.Types.ObjectId;
    employeeId?: mongoose.Types.ObjectId;
    type: AssetEventType;
    message: string;
    from?: string;
    to?: string;
    by?: mongoose.Types.ObjectId;
    meta?: Record<string, any>;
    createdAt: Date;
}

const assetEventSchema = new Schema<IAssetEvent>(
    {
        assetId: { type: Schema.Types.ObjectId, ref: "Asset" },
        subscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription" },
        employeeId: { type: Schema.Types.ObjectId, ref: "employees" },
        type: { type: String, required: true },
        message: { type: String, required: true },
        from: String,
        to: String,
        by: { type: Schema.Types.ObjectId, ref: "employees" },
        meta: { type: Schema.Types.Mixed },
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

assetEventSchema.index({ assetId: 1, createdAt: -1 });
assetEventSchema.index({ subscriptionId: 1, createdAt: -1 });
assetEventSchema.index({ createdAt: -1 });

const AssetEvent = mongoose.model<IAssetEvent>("AssetEvent", assetEventSchema);
export default AssetEvent;
