import mongoose, { Document, Schema } from "mongoose";

export interface ITaskType extends Document {
    name: string;
    description?: string;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const taskTypeSchema = new Schema<ITaskType>({
    name: {
        type: String,
        required: [true, "Task type name is required"],
        unique: true,
        trim: true
    },
    description: {
        type: String,
        required: false,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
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

// Update the updatedAt field before saving
taskTypeSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

const TaskType = mongoose.model<ITaskType>('TaskType', taskTypeSchema);
export default TaskType;
