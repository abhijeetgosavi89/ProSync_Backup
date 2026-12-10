import mongoose, { Schema } from "mongoose";

/**
 * "Task Review Form" — 2nd QC – Rework Cause Verification
 * (docs/2nd_QC_Rework_Cause_Verification_Form_Final 1.docx).
 *
 * One document per completion of a task. Question text and labels are stored
 * with the answers (plus templateVersion) so later wording changes never
 * alter old records. A reopened task keeps its old form as `superseded`.
 */

const personSchema = new Schema({ _id: { type: Schema.Types.ObjectId }, name: String }, { _id: false });

const answerSchema = new Schema(
    {
        key: { type: String, required: true },
        question: { type: String, required: true },
        answer: { type: String, enum: ["yes", "no", "na"], required: true },
        comment: { type: String, trim: true, maxlength: 1000, default: "" },
    },
    { _id: false }
);

const causeSchema = new Schema(
    {
        key: { type: String, required: true },
        label: { type: String, required: true },
        otherText: { type: String, trim: true, maxlength: 200, default: "" },
        percent: { type: Number, min: 0, max: 100, required: true },
        remarks: { type: String, trim: true, maxlength: 500, default: "" },
    },
    { _id: false }
);

const revisionSchema = new Schema(
    {
        at: { type: Date, default: Date.now },
        by: { type: Schema.Types.ObjectId, ref: "employees" },
        byName: String,
        reason: { type: String, trim: true, maxlength: 500 },
        changes: [{ field: String, before: Schema.Types.Mixed, after: Schema.Types.Mixed, _id: false }],
    },
    { _id: false }
);

const taskReviewFormSchema = new Schema(
    {
        taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
        clientId: { type: Schema.Types.ObjectId, ref: "clients" },
        clientName: String,
        projectNumber: String,
        projectName: String,
        templateVersion: { type: Number, required: true },
        header: {
            teamMembers: [personSchema],
            firstQc: [personSchema],
            secondQc: personSchema,
        },
        answers: { type: [answerSchema], default: [] },
        causes: { type: [causeSchema], default: [] },
        noRework: { type: Boolean, default: false },
        totalPercent: { type: Number, default: 0 },
        remarks: { type: String, trim: true, maxlength: 3000, default: "" },
        /** Was the client's form mandatory when this was submitted? */
        required: { type: Boolean, default: false },
        submittedBy: { type: Schema.Types.ObjectId, ref: "employees", required: true },
        submittedByName: String,
        /** The qualifying role — the task work type (e.g. "QC+Record Owner"), "Admin", or "Super Admin". */
        submittedByRole: String,
        submittedAt: { type: Date, default: Date.now },
        status: { type: String, enum: ["active", "superseded"], default: "active" },
        supersededAt: Date,
        revisions: { type: [revisionSchema], default: [] },
    },
    { timestamps: true }
);

taskReviewFormSchema.index({ taskId: 1, status: 1 });
taskReviewFormSchema.index({ clientId: 1, submittedAt: -1 });
taskReviewFormSchema.index({ submittedAt: -1 });

export const TaskReviewForm = mongoose.model("TaskReviewForm", taskReviewFormSchema);
export default TaskReviewForm;
