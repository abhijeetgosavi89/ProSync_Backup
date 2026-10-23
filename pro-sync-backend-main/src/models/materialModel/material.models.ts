import mongoose, { Schema } from "mongoose";

/**
 * Material Library.
 *
 *  MaterialCategory  tree (parentId, up to 3 levels) with a custom-field template
 *  MaterialItem      one material: unique code (= the @material tag), aliases, fields, files
 *
 * The code follows the @material tag rule [A-Za-z0-9_-.] so a library item and a tag
 * in a task comment are the same thing. `codeKey` / `aliasKeys` are lower-cased for
 * case-insensitive matching.
 */

const EMP = "employees";
const ref = (model: string) => ({ type: Schema.Types.ObjectId, ref: model });

const fieldDefSchema = new Schema(
    {
        key: { type: String, required: true, trim: true, maxlength: 40 },
        label: { type: String, required: true, trim: true, maxlength: 60 },
        type: { type: String, enum: ["text", "number", "select", "multiselect", "boolean", "date", "url"], default: "text" },
        unit: { type: String, trim: true, maxlength: 20 },
        options: [{ type: String, trim: true, maxlength: 60 }],
        required: { type: Boolean, default: false },
        filterable: { type: Boolean, default: false },
        showOnCard: { type: Boolean, default: false },
        order: { type: Number, default: 0 },
    },
    { _id: false }
);

const categorySchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        slug: { type: String, required: true, trim: true, lowercase: true },
        parentId: { ...ref("MaterialCategory"), default: null },
        /** Ancestors, root first (not including itself). */
        path: [ref("MaterialCategory")],
        depth: { type: Number, default: 0, min: 0, max: 2 },
        icon: { type: String, trim: true, maxlength: 40, default: "Layers" },
        color: { type: String, trim: true, maxlength: 20, default: "#6366f1" },
        description: { type: String, trim: true, maxlength: 500, default: "" },
        order: { type: Number, default: 0 },
        fields: { type: [fieldDefSchema], default: [] },
        archived: { type: Boolean, default: false },
        createdBy: ref(EMP),
        updatedBy: ref(EMP),
    },
    { timestamps: true }
);
categorySchema.index({ parentId: 1, order: 1 });
categorySchema.index({ path: 1 });
categorySchema.index({ slug: 1, parentId: 1 }, { unique: true });
export const MaterialCategory = mongoose.model("MaterialCategory", categorySchema);

const fileSchema = new Schema(
    {
        kind: { type: String, enum: ["image", "pdf"], required: true },
        name: { type: String, required: true, trim: true, maxlength: 200 },
        mime: { type: String, required: true },
        size: { type: Number, default: 0 },
        /** Relative to the materials upload dir. */
        path: { type: String, required: true },
        thumbPath: { type: String, default: "" },
        width: Number,
        height: Number,
        pages: Number,
        caption: { type: String, trim: true, maxlength: 300, default: "" },
        isCover: { type: Boolean, default: false },
        order: { type: Number, default: 0 },
        uploadedBy: ref(EMP),
        at: { type: Date, default: Date.now },
    },
    { _id: true }
);

const itemSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 150 },
        code: { type: String, required: true, trim: true, maxlength: 60 },
        codeKey: { type: String, required: true, lowercase: true, trim: true },
        aliases: [{ type: String, trim: true, maxlength: 60 }],
        aliasKeys: [{ type: String, lowercase: true, trim: true }],
        categoryId: { ...ref("MaterialCategory"), default: null },
        /** Category + its ancestors — so filtering a parent includes its sub-categories. */
        categoryPath: [ref("MaterialCategory")],
        tags: [{ type: String, trim: true, maxlength: 40 }],
        manufacturer: { type: String, trim: true, maxlength: 100, default: "" },
        description: { type: String, trim: true, maxlength: 5000, default: "" },
        status: { type: String, enum: ["active", "draft", "discontinued"], default: "active" },
        /** Values for the category's custom fields (key → value). */
        fields: { type: Schema.Types.Mixed, default: {} },
        files: { type: [fileSchema], default: [] },
        source: { type: String, enum: ["manual", "imported"], default: "manual" },
        usage: {
            tasks: { type: Number, default: 0 },
            lastUsedAt: Date,
            computedAt: Date,
        },
        views: { type: Number, default: 0 },
        createdBy: ref(EMP),
        updatedBy: ref(EMP),
    },
    { timestamps: true, minimize: false }
);
itemSchema.index({ codeKey: 1 }, { unique: true });
itemSchema.index({ aliasKeys: 1 });
itemSchema.index({ categoryPath: 1, status: 1 });
itemSchema.index({ tags: 1 });
itemSchema.index({ name: "text", code: "text", aliases: "text", tags: "text", manufacturer: "text", description: "text" },
    { weights: { code: 10, aliases: 8, name: 6, tags: 4, manufacturer: 2, description: 1 }, name: "material_text" });
export const MaterialItem = mongoose.model("MaterialItem", itemSchema);
