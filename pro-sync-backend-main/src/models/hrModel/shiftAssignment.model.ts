import mongoose, { Document, Schema } from "mongoose";

/** Employee → shift from `effectiveFrom` (inclusive) until the next assignment. */
export interface IShiftAssignment extends Document {
    employeeId: mongoose.Types.ObjectId;
    shiftId: mongoose.Types.ObjectId;
    effectiveFrom: Date;
    assignedBy?: mongoose.Types.ObjectId;
    note?: string;
    createdAt: Date;
}

const schema = new Schema<IShiftAssignment>(
    {
        employeeId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
        shiftId: { type: Schema.Types.ObjectId, ref: "Shift", required: true },
        effectiveFrom: { type: Date, required: true },
        assignedBy: { type: Schema.Types.ObjectId, ref: "employees" },
        note: String,
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

schema.index({ employeeId: 1, effectiveFrom: -1 });
// Re-assigning on the same day replaces the earlier row.
schema.index({ employeeId: 1, effectiveFrom: 1 }, { unique: true });

const ShiftAssignment = mongoose.model<IShiftAssignment>("ShiftAssignment", schema);
export default ShiftAssignment;
