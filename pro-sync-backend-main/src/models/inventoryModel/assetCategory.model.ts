import mongoose, { Document, Schema } from "mongoose";

/**
 * Asset categories are user-managed (seeded with sensible defaults).
 *
 * A category decides how its assets are tracked:
 *  - "individual": one record per serial-numbered device (laptops, monitors)
 *  - "quantity":   pooled stock with a count, issued and returned (mice, cables)
 *  - "consumable": stock that is used up — issued, never returned (paper, toner, pantry)
 * and which extra spec fields its assets carry (CPU/RAM for laptops, IMEI for phones).
 * `domain` splits the register into IT inventory and Admin (office) inventory.
 */

export type CategoryKind = "computer" | "peripheral" | "mobile" | "network" | "other";
export type TrackingMode = "individual" | "quantity" | "consumable";
export type InventoryDomain = "it" | "admin";
export type CustomFieldType = "text" | "number" | "date" | "select";

export interface ICategoryField {
    key: string;
    label: string;
    type: CustomFieldType;
    options?: string[];
    required?: boolean;
}

export interface IAssetCategory extends Document {
    name: string;
    domain: InventoryDomain;
    unit: string;
    kind: CategoryKind;
    icon?: string;
    color?: string;
    tagPrefix: string;
    trackingMode: TrackingMode;
    minStock: number;
    usefulLifeMonths: number;
    customFields: ICategoryField[];
    isSystem: boolean;
    isDeleted: boolean;
    createdBy?: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const fieldSchema = new Schema<ICategoryField>(
    {
        key: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        type: { type: String, enum: ["text", "number", "date", "select"], default: "text" },
        options: [{ type: String, trim: true }],
        required: { type: Boolean, default: false },
    },
    { _id: false }
);

const assetCategorySchema = new Schema<IAssetCategory>(
    {
        name: { type: String, required: [true, "Category name is required"], trim: true },
        domain: { type: String, enum: ["it", "admin"], default: "it" },
        unit: { type: String, trim: true, default: "pcs" },
        kind: {
            type: String,
            enum: ["computer", "peripheral", "mobile", "network", "other"],
            default: "other",
        },
        icon: { type: String, trim: true },
        color: { type: String, trim: true, default: "#6366f1" },
        tagPrefix: {
            type: String,
            required: [true, "Tag prefix is required"],
            trim: true,
            uppercase: true,
            maxlength: [6, "Tag prefix cannot exceed 6 characters"],
        },
        trackingMode: { type: String, enum: ["individual", "quantity", "consumable"], default: "individual" },
        minStock: { type: Number, default: 0, min: [0, "Minimum stock cannot be negative"] },
        usefulLifeMonths: { type: Number, default: 36, min: [0, "Useful life cannot be negative"] },
        customFields: { type: [fieldSchema], default: [] },
        isSystem: { type: Boolean, default: false },
        isDeleted: { type: Boolean, default: false },
        createdBy: { type: Schema.Types.ObjectId, ref: "employees" },
        updatedBy: { type: Schema.Types.ObjectId, ref: "employees" },
    },
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

assetCategorySchema.index({ isDeleted: 1, name: 1 });
assetCategorySchema.index({ domain: 1, isDeleted: 1 });

const AssetCategory = mongoose.model<IAssetCategory>("AssetCategory", assetCategorySchema);
export default AssetCategory;
