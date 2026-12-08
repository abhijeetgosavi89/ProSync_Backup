import mongoose, { Document, Schema } from "mongoose";

export interface ITeam extends Document {
    name: string;
    description?: string;
    members: mongoose.Types.ObjectId[];
    leaders: mongoose.Types.ObjectId[];   // team leaders (several allowed); always also members
    clients: mongoose.Types.ObjectId[];   // clients this team works for; a client can be in many teams
    isActive: boolean;                    // false = disabled: hidden from new-work pickers, kept on old tasks and in reports
    disabledAt?: Date | null;
    disabledBy?: mongoose.Types.ObjectId | null;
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
    leaders: [{
        type: Schema.Types.ObjectId,
        ref: 'employees'
    }],
    clients: [{
        type: Schema.Types.ObjectId,
        ref: 'clients'
    }],
    isActive: {
        type: Boolean,
        default: true
    },
    disabledAt: { type: Date, default: null },
    disabledBy: { type: Schema.Types.ObjectId, ref: 'employees', default: null },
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
