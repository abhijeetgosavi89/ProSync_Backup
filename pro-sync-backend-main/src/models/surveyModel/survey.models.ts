import mongoose, { Schema } from "mongoose";
import crypto from "crypto";

/**
 * 360° Survey.
 *
 *  SurveyAccess      who may manage surveys (Super Developer + this list)
 *  SurveyTemplate    a form: rating scale + sections of questions (versioned)
 *  Survey            one launch of a form, with a frozen copy of the questions
 *  SurveyAssignment  one rater → person-being-rated pair (status, draft, reminders)
 *  SurveyResponse    a submitted answer set — deliberately NOT linked to the rater
 *
 * Anonymity: on submit the answers are copied into SurveyResponse (without any
 * rater or assignment reference, time rounded to the day) and the assignment's
 * draft is erased, so nothing links a response back to who wrote it.
 */

const EMP = "employees";
const ref = (model: string) => ({ type: Schema.Types.ObjectId, ref: model });

// ── Access ─────────────────────────────────────────────────────────────
const surveyAccessSchema = new Schema(
    {
        key: { type: String, default: "survey-access", unique: true },
        members: [{ employeeId: { ...ref(EMP), required: true }, addedBy: ref(EMP), addedAt: { type: Date, default: Date.now } }],
    },
    { timestamps: true }
);
export const SurveyAccess = mongoose.model("SurveyAccess", surveyAccessSchema);

// ── Template ───────────────────────────────────────────────────────────
export const QUESTION_TYPES = ["rating", "single_choice", "text"] as const;

const questionSchema = new Schema(
    {
        key: { type: String, required: true },
        title: { type: String, trim: true, required: true, maxlength: 200 },
        prompt: { type: String, trim: true, maxlength: 600, default: "" },
        type: { type: String, enum: QUESTION_TYPES, default: "rating" },
        required: { type: Boolean, default: true },
        options: [{ type: String, trim: true, maxlength: 100 }],
        allowOther: { type: Boolean, default: false },
        maxLength: { type: Number, default: 1000 },
    },
    { _id: false }
);
const sectionSchema = new Schema(
    { key: { type: String, required: true }, title: { type: String, trim: true, required: true, maxlength: 120 }, description: { type: String, trim: true, maxlength: 400, default: "" }, questions: [questionSchema] },
    { _id: false }
);
const scaleSchema = new Schema({ value: { type: Number, required: true }, label: { type: String, required: true }, short: String, guide: String }, { _id: false });

const surveyTemplateSchema = new Schema(
    {
        /** Same across versions of one form. */
        seriesId: { type: Schema.Types.ObjectId, required: true },
        version: { type: Number, default: 1 },
        systemKey: { type: String }, // seeded forms from the document
        name: { type: String, trim: true, required: [true, "Form name is required"], maxlength: 150 },
        description: { type: String, trim: true, maxlength: 600, default: "" },
        raterLabel: { type: String, trim: true, maxlength: 60, default: "Reviewer" },
        subjectLabel: { type: String, trim: true, maxlength: 60, default: "Employee" },
        ratingScale: { type: [scaleSchema], default: [] },
        sections: { type: [sectionSchema], default: [] },
        includeOverall: { type: Boolean, default: true },
        status: { type: String, enum: ["active", "archived"], default: "active" },
        /** Newest version of the series (the one shown in the library). */
        isLatest: { type: Boolean, default: true },
        createdBy: ref(EMP),
        updatedBy: ref(EMP),
    },
    { timestamps: true }
);
surveyTemplateSchema.index({ seriesId: 1, version: -1 });
surveyTemplateSchema.index({ isLatest: 1, status: 1 });
export const SurveyTemplate = mongoose.model("SurveyTemplate", surveyTemplateSchema);

// ── Survey (launch) ────────────────────────────────────────────────────
const surveySchema = new Schema(
    {
        title: { type: String, trim: true, required: [true, "Survey title is required"], maxlength: 150 },
        instructions: { type: String, trim: true, maxlength: 2000, default: "" },
        templateId: { ...ref("SurveyTemplate"), required: true },
        /** Frozen copy of the form at launch — later template edits never change it. */
        templateSnapshot: { type: Schema.Types.Mixed, required: true },
        startAt: { type: Date, required: true },
        endAt: { type: Date, required: true },
        /** What the feedback is ABOUT (work done in this period) — separate from when people can answer. */
        ratingPeriod: {
            from: Date,
            to: Date,
            preset: { type: String, trim: true, maxlength: 30 },
            label: { type: String, trim: true, maxlength: 60 },
        },
        status: { type: String, enum: ["draft", "live", "closed", "cancelled"], default: "draft" },
        /** Days relative to the end date: positive = before, 0 = due day, -1 = daily while overdue. */
        reminderPlan: { type: [Number], default: [3, 1, 0, -1] },
        allowLate: { type: Boolean, default: false },
        resultsReleased: { type: Boolean, default: false },
        releasedAt: Date,
        createdBy: ref(EMP),
        launchedAt: Date,
        launchedBy: ref(EMP),
        closedAt: Date,
        lastBulkRemindAt: Date,
        /** Copied from another survey (rerun). */
        copiedFrom: ref("Survey"),
    },
    { timestamps: true }
);
surveySchema.index({ status: 1, endAt: 1 });
export const Survey = mongoose.model("Survey", surveySchema);

// ── Assignment (rater → subject) ───────────────────────────────────────
const personSnap = { name: String, designation: String, department: String, color: String, initials: String };
const surveyAssignmentSchema = new Schema(
    {
        surveyId: { ...ref("Survey"), required: true },
        raterId: { ...ref(EMP), required: true },
        subjectId: { ...ref(EMP), required: true },
        rater: personSnap,
        subject: personSnap,
        status: { type: String, enum: ["pending", "in_progress", "submitted", "excused"], default: "pending" },
        /** Answers in progress (key → { value, text }). Erased on submit. */
        draft: { type: Schema.Types.Mixed, default: null },
        progress: { type: Number, default: 0 },
        startedAt: Date,
        lastSavedAt: Date,
        /** Day only (IST) once submitted, like SurveyResponse.submittedOn — see the note at the top. */
        submittedAt: Date,
        remindedFor: [String],
        lastRemindedAt: Date,
        /**
         * Work the rater and subject shared in the rating period, frozen at launch.
         * Lives ONLY here (the assignment already names the rater) — never on SurveyResponse.
         * `tasks` holds every shared task (no cap).
         */
        context: {
            from: Date,
            to: Date,
            sharedTasks: { type: Number, default: 0 },
            hours: { type: Number, default: 0 },
            raterHours: { type: Number, default: 0 },
            subjectHours: { type: Number, default: 0 },
            raterRoles: [String],
            subjectRoles: [String],
            firstWorked: Date,
            lastWorked: Date,
            tasks: { type: [Schema.Types.Mixed], default: undefined },
            computedAt: Date,
        },
    },
    { timestamps: true }
);
surveyAssignmentSchema.index({ surveyId: 1, raterId: 1, subjectId: 1 }, { unique: true });
surveyAssignmentSchema.index({ raterId: 1, status: 1 });
surveyAssignmentSchema.index({ surveyId: 1, status: 1 });
export const SurveyAssignment = mongoose.model("SurveyAssignment", surveyAssignmentSchema);

// ── Response (anonymous) ───────────────────────────────────────────────
const surveyResponseSchema = new Schema(
    {
        // Random id: a default ObjectId embeds the exact creation second, which could be
        // matched to the moment a rater's assignment turned "submitted".
        _id: { type: String, default: () => crypto.randomUUID() },
        surveyId: { ...ref("Survey"), required: true },
        subjectId: { ...ref(EMP), required: true },
        /** Answers JSON, AES-256-GCM encrypted when PII_ENCRYPTION_KEY is set. */
        payload: { type: String, required: true },
        encrypted: { type: Boolean, default: false },
        /** Day only (IST midnight) — an exact time could be matched to a rater's activity. */
        submittedOn: { type: Date, required: true },
    },
    // No timestamps: createdAt would record the exact submission time.
    { timestamps: false }
);
surveyResponseSchema.index({ surveyId: 1, subjectId: 1 });
export const SurveyResponse = mongoose.model("SurveyResponse", surveyResponseSchema);
