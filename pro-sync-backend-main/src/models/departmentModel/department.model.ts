import mongoose, { Document, Schema } from "mongoose";

export interface IDepartment extends Document {
    name: string;
    code: string;           // Short code like "ENG", "OPS", "HR"
    description?: string;
    isActive: boolean;
    /** Tasks of this department's employees are shown by default in Task Schedule.
     *  Unset = default rule (only the Design department is shown). */
    showInTaskSchedule?: boolean;
    isDeleted: boolean;
    createdBy?: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const departmentSchema = new Schema<IDepartment>({
    name: {
        type: String,
        required: [true, "Department name is required"],
        unique: true,
        trim: true,
        maxlength: [100, "Department name cannot exceed 100 characters"]
    },
    code: {
        type: String,
        required: [true, "Department code is required"],
        unique: true,
        uppercase: true,
        trim: true,
        maxlength: [10, "Department code cannot exceed 10 characters"]
    },
    description: {
        type: String,
        required: false,
        trim: true,
        maxlength: [500, "Description cannot exceed 500 characters"]
    },
    isActive: {
        type: Boolean,
        default: true
    },
    showInTaskSchedule: {
        type: Boolean,
        required: false
    },
    isDeleted: {
        type: Boolean,
        default: false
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

// Indexes
departmentSchema.index({ isActive: 1, isDeleted: 1 });

// Pre-save middleware
departmentSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

const Department = mongoose.model<IDepartment>('Department', departmentSchema);
export default Department;
