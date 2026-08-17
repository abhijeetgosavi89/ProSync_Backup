import mongoose, { Document, Schema } from "mongoose";

export interface IErrorCategory extends Document {
    name: string;
    code: string;
    description?: string;
    color: string;
    isActive: boolean;
    isDeleted: boolean;
    createdBy: mongoose.Types.ObjectId;
    updatedBy: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const errorCategorySchema = new Schema<IErrorCategory>({
    name: {
        type: String,
        required: [true, "Category name is required"],
        trim: true,
        minlength: [2, "Category name must be at least 2 characters"],
        maxlength: [100, "Category name cannot exceed 100 characters"],
    },
    code: {
        type: String,
        required: [true, "Category code is required"],
        unique: true,
        trim: true,
        uppercase: true,
        minlength: [2, "Category code must be at least 2 characters"],
        maxlength: [10, "Category code cannot exceed 10 characters"],
        match: [/^[A-Z0-9]+$/, "Code can only contain uppercase letters and numbers"],
    },
    description: {
        type: String,
        trim: true,
        maxlength: [500, "Description cannot exceed 500 characters"],
    },
    color: {
        type: String,
        required: [true, "Color is required"],
        default: "#6366F1",
        match: [/^#[0-9A-Fa-f]{6}$/, "Color must be in hex format (#RRGGBB)"],
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: "employees",
        required: [true, "Creator is required"],
        immutable: true,
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: "employees",
        required: [true, "Updater is required"],
    },
    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true,
    },
    updatedAt: {
        type: Date,
        default: Date.now,
    },
}, {
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
});

// Indexes (code is already indexed by unique: true in schema)
// errorCategorySchema.index({ code: 1 }, { unique: true }); // Duplicate - removed
errorCategorySchema.index({ name: 1 });
errorCategorySchema.index({ isActive: 1 });
errorCategorySchema.index({ isDeleted: 1 });
errorCategorySchema.index({ isActive: 1, isDeleted: 1 });

// Text index for search
errorCategorySchema.index({
    name: "text",
    code: "text",
    description: "text",
});

// Pre-save middleware
errorCategorySchema.pre("save", function (next) {
    if (!this.isNew) {
        this.updatedAt = new Date();
    }
    next();
});

const ErrorCategory = mongoose.model<IErrorCategory>("ErrorCategory", errorCategorySchema);

export default ErrorCategory;
