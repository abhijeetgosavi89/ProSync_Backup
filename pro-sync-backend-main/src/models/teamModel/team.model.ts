import mongoose, { Document, Schema } from "mongoose";

export interface ITeam extends Document {
    name: string;
    description?: string;
    members: mongoose.Types.ObjectId[];
    isActive: boolean;
    createdBy: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const teamSchema = new Schema<ITeam>({
    name: {
        type: String,
        required: [true, "Team name is required"],
        unique: true,
        trim: true
    },
    description: {
        type: String,
        required: false,
        trim: true
    },
    members: [{
        type: Schema.Types.ObjectId,
        ref: 'employees'
    }],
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

// Update the updatedAt field before saving
teamSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

const Team = mongoose.model<ITeam>('Team', teamSchema);
export default Team;
