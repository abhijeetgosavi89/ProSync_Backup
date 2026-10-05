import mongoose, { Document, Schema } from "mongoose";

/**
 * A physical asset (or a pooled stock line for quantity-tracked categories).
 *
 * Status lifecycle:
 *   ordered → in_stock → assigned → (pending_return →) in_stock
 *                     ↘ in_repair ↗          ↘ lost / retired / disposed
 */

export const ASSET_STATUSES = [
    "ordered",
    "in_stock",
    "assigned",
    "in_repair",
    "pending_return",
    "lost",
    "retired",
    "disposed",
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_CONDITIONS = ["new", "good", "fair", "poor", "damaged"] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export interface IAssetAttachment {
    name: string;
    url: string;
    mimeType?: string;
    size?: number;
    uploadedAt: Date;
}

export interface IAsset extends Document {
    assetTag: string;
    name: string;
    categoryId: mongoose.Types.ObjectId;
    manufacturer?: string;
    modelNumber?: string;
    serialNumber?: string;
    specs: Map<string, any>;

    /** 1 for individually tracked assets; the pool size for quantity-tracked ones; stock on hand for consumables. */
    quantity: number;
    assignedQuantity: number;

    /** Consumables: reorder when on-hand quantity reaches this level. */
    reorderLevel?: number;
    reorderQty?: number;
    supplier?: string;
    leadTimeDays?: number;
    /** Set when a low-stock alert was sent; cleared when stock is received above the level. */
    lowStockAlertedAt?: Date;

    status: AssetStatus;
    condition: AssetCondition;
    location?: string;

    currentAssignee?: mongoose.Types.ObjectId;
    assignedAt?: Date;
    expectedReturnDate?: Date;

    purchase: {
        vendor?: string;
        invoiceNo?: string;
        date?: Date;
        cost?: number;
        currency: string;
    };
    warrantyExpiry?: Date;
    /** Set when the warranty reminder for the current expiry date was sent. */
    warrantyAlertSentFor?: Date;

    attachments: IAssetAttachment[];
    notes?: string;

    isDeleted: boolean;
    createdBy?: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;

    /** Virtuals */
    availableQuantity?: number;
    warrantyDaysLeft?: number;
}

const assetSchema = new Schema<IAsset>(
    {
        assetTag: { type: String, required: true, trim: true, uppercase: true },
        name: { type: String, required: [true, "Asset name is required"], trim: true },
        categoryId: {
            type: Schema.Types.ObjectId,
            ref: "AssetCategory",
            required: [true, "Category is required"],
        },
        manufacturer: { type: String, trim: true },
        modelNumber: { type: String, trim: true },
        serialNumber: { type: String, trim: true },
        specs: { type: Map, of: Schema.Types.Mixed, default: {} },

        quantity: { type: Number, default: 1, min: [0, "Quantity cannot be negative"] },
        assignedQuantity: { type: Number, default: 0, min: 0 },

        reorderLevel: { type: Number, min: 0 },
        reorderQty: { type: Number, min: 0 },
        supplier: { type: String, trim: true },
        leadTimeDays: { type: Number, min: 0 },
        lowStockAlertedAt: { type: Date },

        status: { type: String, enum: ASSET_STATUSES, default: "in_stock" },
        condition: { type: String, enum: ASSET_CONDITIONS, default: "new" },
        location: { type: String, trim: true },

        currentAssignee: { type: Schema.Types.ObjectId, ref: "employees" },
        assignedAt: { type: Date },
        expectedReturnDate: { type: Date },

        purchase: {
            vendor: { type: String, trim: true },
            invoiceNo: { type: String, trim: true },
            date: { type: Date },
            cost: { type: Number, min: [0, "Cost cannot be negative"] },
            currency: { type: String, default: "INR", uppercase: true, trim: true },
        },
        warrantyExpiry: { type: Date },
        warrantyAlertSentFor: { type: Date },

        attachments: [
            {
                name: { type: String, required: true },
                url: { type: String, required: true },
                mimeType: String,
                size: Number,
                uploadedAt: { type: Date, default: Date.now },
            },
        ],
        notes: { type: String, trim: true },

        isDeleted: { type: Boolean, default: false },
        createdBy: { type: Schema.Types.ObjectId, ref: "employees" },
        updatedBy: { type: Schema.Types.ObjectId, ref: "employees" },
    },
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

assetSchema.virtual("availableQuantity").get(function (this: IAsset) {
    return Math.max(0, (this.quantity || 0) - (this.assignedQuantity || 0));
});

assetSchema.virtual("warrantyDaysLeft").get(function (this: IAsset) {
    if (!this.warrantyExpiry) return undefined;
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const exp = new Date(this.warrantyExpiry); exp.setHours(0, 0, 0, 0);
    return Math.round((exp.getTime() - today.getTime()) / MS_PER_DAY);
});

assetSchema.index({ assetTag: 1 }, { unique: true });
// Serial numbers are optional, but two live assets can never share one.
assetSchema.index(
    { serialNumber: 1 },
    { unique: true, partialFilterExpression: { serialNumber: { $type: "string", $gt: "" }, isDeleted: false } }
);
assetSchema.index({ isDeleted: 1, status: 1 });
assetSchema.index({ categoryId: 1, status: 1 });
assetSchema.index({ currentAssignee: 1 });
assetSchema.index({ warrantyExpiry: 1 });
assetSchema.index({ name: "text", assetTag: "text", serialNumber: "text", manufacturer: "text", modelNumber: "text" });

const Asset = mongoose.model<IAsset>("Asset", assetSchema);
export default Asset;
