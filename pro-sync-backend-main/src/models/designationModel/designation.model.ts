import mongoose, { Document, Schema } from "mongoose";

/**
 * Designation Model - Comprehensive designation management
 * 
 * Features:
 * - Hierarchy levels for organizational structure
 * - Soft delete support
 * - Unique name constraint
 * - Employee count tracking via virtual
 */

export interface IDesignation extends Document {
    name: string;
    code: string;           // Short code like "SE", "DE", "TL"
    level: number;          // Hierarchy level (1 = highest like Manager)
    description?: string;
    color: string;          // Color for visual representation
    isActive: boolean;
    createdBy: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const designationSchema = new Schema<IDesignation>({
    name: {
        type: String,
        required: [true, "Designation name is required"],
        unique: true,
        trim: true,
        maxlength: [100, "Designation name cannot exceed 100 characters"]
    },
    code: {
        type: String,
        required: [true, "Designation code is required"],
        unique: true,
        uppercase: true,
        trim: true,
        maxlength: [10, "Designation code cannot exceed 10 characters"]
    },
    level: {
        type: Number,
        required: true,
        default: 5,
        min: [1, "Level must be at least 1"],
        max: [10, "Level cannot exceed 10"]
    },
    description: {
        type: String,
        required: false,
        trim: true,
        maxlength: [500, "Description cannot exceed 500 characters"]
    },
    color: {
        type: String,
        required: true,
        default: "#3498DB",
        match: [/^#[0-9A-Fa-f]{6}$/, "Color must be in hex format (#RRGGBB)"]
    },
    isActive: {
        type: Boolean,
        default: true
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: 'employees',
        required: false
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: 'employees',
        required: false
    },
    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Indexes (name and code already indexed by unique: true)
// designationSchema.index({ name: 1 }); // Duplicate - removed
// designationSchema.index({ code: 1 }); // Duplicate - removed
designationSchema.index({ level: 1 });
designationSchema.index({ isActive: 1 });

// Pre-save middleware
designationSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

// Static method to get all active designations sorted by level
designationSchema.statics.getActiveDesignations = function () {
    return this.find({ isActive: true }).sort({ level: 1, name: 1 });
};

const Designation = mongoose.model<IDesignation>('Designation', designationSchema);
export default Designation;
