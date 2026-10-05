import mongoose, { Document, Schema } from "mongoose";

/**
 * An employee asking for something — a consumable from the catalogue
 * ("2 × A4 ream") or anything else in free text ("a second monitor").
 *
 *   pending → approved → fulfilled
 *           ↘ rejected       (or cancelled by the requester while pending)
 */

export type RequestStatus = "pending" | "approved" | "rejected" | "fulfilled" | "cancelled";

export interface IItemRequest extends Document {
    requesterId: mongoose.Types.ObjectId;
    domain: "it" | "admin";
    assetId?: mongoose.Types.ObjectId;
    itemName: string;
    quantity: number;
    reason?: string;
    neededBy?: Date;
    urgency: "low" | "normal" | "high";
    status: RequestStatus;
    decidedBy?: mongoose.Types.ObjectId;
    decidedAt?: Date;
    decisionNote?: string;
    fulfilledBy?: mongoose.Types.ObjectId;
    fulfilledAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const schema = new Schema<IItemRequest>(
    {
        requesterId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
        domain: { type: String, enum: ["it", "admin"], default: "admin" },
        assetId: { type: Schema.Types.ObjectId, ref: "Asset" },
        itemName: { type: String, required: [true, "What do you need?"], trim: true, maxlength: 200 },
        quantity: { type: Number, default: 1, min: [1, "Quantity must be at least 1"], max: 1000 },
        reason: { type: String, trim: true, maxlength: 1000 },
        neededBy: { type: Date },
        urgency: { type: String, enum: ["low", "normal", "high"], default: "normal" },
        status: { type: String, enum: ["pending", "approved", "rejected", "fulfilled", "cancelled"], default: "pending" },
        decidedBy: { type: Schema.Types.ObjectId, ref: "employees" },
        decidedAt: Date,
        decisionNote: { type: String, trim: true },
        fulfilledBy: { type: Schema.Types.ObjectId, ref: "employees" },
        fulfilledAt: Date,
    },
    { timestamps: true }
);

schema.index({ status: 1, domain: 1, createdAt: -1 });
schema.index({ requesterId: 1, createdAt: -1 });

const ItemRequest = mongoose.model<IItemRequest>("ItemRequest", schema);
export default ItemRequest;
