/**
 * Reasons offered for a QC error (Internal / External), picked in the error window (Settings → Error Reasons).
 * Reading never creates documents: until a Super user saves the list, the defaults below are returned.
 * Reasons are never deleted, only switched off, because old history entries keep their text.
 */
import mongoose, { Schema } from "mongoose";

const ErrorReasonSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 120 },
        order: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },
        updatedBy: { type: String, default: "" },
        updatedAt: { type: Date, default: Date.now },
    },
    { collection: "error_reasons", versionKey: false }
);
ErrorReasonSchema.index({ name: 1 }, { unique: true });

export const ErrorReason = mongoose.models.ErrorReason || mongoose.model("ErrorReason", ErrorReasonSchema);

export const DEFAULT_ERROR_REASONS = [
    "Missed drawing / detail",
    "Wrong dimension or measurement",
    "Scope not followed",
    "Incorrect standard / specification",
    "Template or format issue",
    "Not checked before submission",
    "Client instruction missed",
    "Software / file issue",
    "Other",
];
