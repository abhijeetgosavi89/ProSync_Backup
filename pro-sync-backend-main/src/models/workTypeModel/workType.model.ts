import mongoose, { Schema, Document } from "mongoose";

export interface IWorkType extends Document {
    name: string;
    description?: string;
    color: string;
    icon: string;
    pointsMultiplier: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const workTypeSchema = new Schema<IWorkType>(
    {
        name: { type: String, required: true, unique: true },
        description: { type: String, default: "" },
        color: { type: String, default: "#3B82F6" },
        icon: { type: String, default: "Briefcase" },
        pointsMultiplier: { type: Number, default: 1.0 },
        isActive: { type: Boolean, default: true },
    },
    { timestamps: true }
);

const WorkType = mongoose.model<IWorkType>("WorkType", workTypeSchema);

export default WorkType;
