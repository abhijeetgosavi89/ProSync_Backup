import mongoose, { Document, Schema } from "mongoose";

/**
 * Singleton list of people allowed to see and edit every employee's private
 * record, onboarding answers, attendance admin and shifts.
 * Managed by the Super Developer account only.
 */

export interface IHrAccessMember {
    employeeId: mongoose.Types.ObjectId;
    addedBy?: mongoose.Types.ObjectId;
    addedAt: Date;
}

export interface IHrAccess extends Document {
    key: string;
    members: IHrAccessMember[];
    /** Set once the default members were looked up, so removals stick. */
    seededAt?: Date;
    updatedAt: Date;
}

const hrAccessSchema = new Schema<IHrAccess>(
    {
        key: { type: String, default: "hr-access", unique: true },
        members: [
            {
                employeeId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
                addedBy: { type: Schema.Types.ObjectId, ref: "employees" },
                addedAt: { type: Date, default: Date.now },
            },
        ],
        seededAt: { type: Date },
    },
    { timestamps: true }
);

const HrAccess = mongoose.model<IHrAccess>("HrAccess", hrAccessSchema);
export default HrAccess;
