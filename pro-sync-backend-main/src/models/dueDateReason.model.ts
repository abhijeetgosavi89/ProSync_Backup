/**
 * Reasons offered when a task's Due Date (or Client End Date) is changed (Settings → Due Date Reasons).
 * Reading never creates documents: until a Super user saves the list, the defaults below are returned.
 * Reasons are never deleted, only switched off, because old history entries keep their text.
 */
import mongoose, { Schema } from "mongoose";

const DueDateReasonSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 120 },
        order: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },
        updatedBy: { type: String, default: "" },
        updatedAt: { type: Date, default: Date.now },
    },
    { collection: "due_date_reasons", versionKey: false }
);
DueDateReasonSchema.index({ name: 1 }, { unique: true });

export const DueDateReason = mongoose.models.DueDateReason || mongoose.model("DueDateReason", DueDateReasonSchema);

export const DEFAULT_DUE_DATE_REASONS = [
    "Client revised the date",
    "Scope change / additional work",
    "Waiting for client information (RFI)",
    "Resource availability",
    "Priority change",
    "Internal planning",
    "Date entered by mistake",
    "Other",
];
