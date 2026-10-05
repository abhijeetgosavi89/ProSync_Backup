import mongoose, { Document, Schema } from "mongoose";

/**
 * A named work shift. Employees get shifts through effective-dated
 * ShiftAssignments so past days always recalculate against the shift that
 * applied at the time. The default shift covers anyone without an assignment.
 */

export interface IShift extends Document {
    name: string;
    code: string;
    color: string;
    startTime: string; // "HH:mm"
    endTime: string;
    dayStartTime: string;
    graceMinutes: number;
    halfDayThresholdMinutes: number;
    fullDayThresholdMinutes: number;
    breakMinutes: number;
    lateThresholdTime?: string;
    weeklyOffs: number[]; // 0 = Sunday
    isNightShift: boolean;
    isDefault: boolean;
    isDeleted: boolean;
    createdBy?: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const shiftSchema = new Schema<IShift>(
    {
        name: { type: String, required: [true, "Shift name is required"], trim: true },
        code: { type: String, required: true, trim: true, uppercase: true, maxlength: 8 },
        color: { type: String, default: "#3b82f6" },
        startTime: { type: String, required: true, match: [HHMM, "Start time must be HH:mm"] },
        endTime: { type: String, required: true, match: [HHMM, "End time must be HH:mm"] },
        dayStartTime: { type: String, default: "06:00", match: [HHMM, "Day start must be HH:mm"] },
        graceMinutes: { type: Number, default: 0, min: 0 },
        halfDayThresholdMinutes: { type: Number, default: 285, min: 0 },
        fullDayThresholdMinutes: { type: Number, default: 480, min: 0 },
        breakMinutes: { type: Number, default: 0, min: 0 },
        lateThresholdTime: { type: String, match: [HHMM, "Late threshold must be HH:mm"] },
        weeklyOffs: { type: [Number], default: [0] },
        isNightShift: { type: Boolean, default: false },
        isDefault: { type: Boolean, default: false },
        isDeleted: { type: Boolean, default: false },
        createdBy: { type: Schema.Types.ObjectId, ref: "employees" },
        updatedBy: { type: Schema.Types.ObjectId, ref: "employees" },
    },
    { timestamps: true }
);

shiftSchema.index({ isDeleted: 1, isDefault: -1 });

const Shift = mongoose.model<IShift>("Shift", shiftSchema);
export default Shift;
