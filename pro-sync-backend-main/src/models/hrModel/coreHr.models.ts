import mongoose, { Schema } from "mongoose";

/**
 * Core HR models: document vault, letters, probation reviews, exit cases,
 * policies and acknowledgements. Kept in one file because they are small and
 * always used together by services/coreHr/*.
 */

const ref = (model: string) => ({ type: Schema.Types.ObjectId, ref: model });
const EMP = "employees";

// ─── D1. Document vault ──────────────────────────────────────────────
export const DOCUMENT_CATEGORIES = [
    "id_proof", "address_proof", "education", "experience", "offer_letter", "appointment_letter",
    "confirmation_letter", "relieving_letter", "experience_letter", "certificate", "policy", "payslip", "other",
] as const;

const employeeDocumentSchema = new Schema(
    {
        employeeId: { ...ref(EMP), required: true },
        category: { type: String, enum: DOCUMENT_CATEGORIES, default: "other" },
        title: { type: String, trim: true, required: [true, "Title is required"], maxlength: 200 },
        originalName: { type: String, trim: true },
        storedName: { type: String, required: true },
        mimeType: String,
        size: Number,
        sha256: String,
        issuedOn: Date,
        expiresOn: Date,
        notes: { type: String, trim: true, maxlength: 1000 },
        source: { type: String, enum: ["upload", "generated"], default: "upload" },
        letterIssueId: ref("LetterIssue"),
        visibleToEmployee: { type: Boolean, default: true },
        verified: { by: ref(EMP), at: Date },
        uploadedBy: ref(EMP),
        /** Expiry reminder keys already sent, e.g. "2027-01-01:30d". */
        remindedFor: [String],
        isDeleted: { type: Boolean, default: false },
    },
    { timestamps: true }
);
employeeDocumentSchema.index({ employeeId: 1, isDeleted: 1, category: 1 });
employeeDocumentSchema.index({ expiresOn: 1, isDeleted: 1 });
export const EmployeeDocument = mongoose.model("EmployeeDocument", employeeDocumentSchema);

// ─── D5. Letters ─────────────────────────────────────────────────────
const letterTemplateSchema = new Schema(
    {
        key: { type: String, trim: true, required: true },
        name: { type: String, trim: true, required: [true, "Template name is required"] },
        type: { type: String, enum: ["experience", "relieving", "address_proof", "confirmation", "probation_extension", "custom"], default: "custom" },
        subject: { type: String, trim: true },
        bodyHtml: { type: String, required: [true, "Letter body is required"] },
        documentCategory: { type: String, enum: DOCUMENT_CATEGORIES, default: "other" },
        selfServiceRequestable: { type: Boolean, default: false },
        isSystem: { type: Boolean, default: false },
        isDeleted: { type: Boolean, default: false },
        updatedBy: ref(EMP),
    },
    { timestamps: true }
);
letterTemplateSchema.index({ key: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
export const LetterTemplate = mongoose.model("LetterTemplate", letterTemplateSchema);

const letterIssueSchema = new Schema(
    {
        refNo: { type: String, required: true, unique: true },
        templateId: { ...ref("LetterTemplate"), required: true },
        employeeId: { ...ref(EMP), required: true },
        renderedHtml: String,
        documentId: ref("EmployeeDocument"),
        status: { type: String, enum: ["requested", "issued", "rejected", "revoked"], default: "issued" },
        requestedBy: ref(EMP),
        requestNote: String,
        issuedBy: ref(EMP),
        issuedAt: Date,
        emailedAt: Date,
        decisionNote: String,
    },
    { timestamps: true }
);
letterIssueSchema.index({ employeeId: 1, createdAt: -1 });
letterIssueSchema.index({ status: 1, createdAt: -1 });
export const LetterIssue = mongoose.model("LetterIssue", letterIssueSchema);

const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });
export const HrCounter = mongoose.model("HrCounter", counterSchema);

// ─── D3. Probation ───────────────────────────────────────────────────
const probationReviewSchema = new Schema(
    {
        employeeId: { ...ref(EMP), required: true },
        reviewerId: ref(EMP),
        probationEndDate: { type: Date, required: true },
        dueDate: { type: Date, required: true },
        status: { type: String, enum: ["awaiting_manager", "awaiting_hr", "decided", "cancelled"], default: "awaiting_manager" },
        ratings: {
            quality: { type: Number, min: 1, max: 5 },
            delivery: { type: Number, min: 1, max: 5 },
            attitude: { type: Number, min: 1, max: 5 },
            learning: { type: Number, min: 1, max: 5 },
        },
        managerComments: { type: String, trim: true, maxlength: 4000 },
        recommendation: { type: String, enum: ["confirm", "extend", "terminate"] },
        recommendedExtendMonths: Number,
        managerSubmittedAt: Date,
        hrDecision: { type: String, enum: ["confirm", "extend", "terminate"] },
        extendMonths: Number,
        hrComments: { type: String, trim: true, maxlength: 4000 },
        decidedBy: ref(EMP),
        decidedAt: Date,
        letterIssueId: ref("LetterIssue"),
        remindedFor: [String],
    },
    { timestamps: true }
);
probationReviewSchema.index({ employeeId: 1, status: 1 });
probationReviewSchema.index({ reviewerId: 1, status: 1 });
export const ProbationReview = mongoose.model("ProbationReview", probationReviewSchema);

// ─── D4. Exit cases ──────────────────────────────────────────────────
const exitTaskSchema = new Schema(
    {
        key: { type: String, required: true },
        title: { type: String, required: true },
        owner: { type: String, enum: ["hr", "it", "admin", "manager", "finance", "employee"], default: "hr" },
        auto: { type: Boolean, default: false },
        status: { type: String, enum: ["pending", "done", "na"], default: "pending" },
        doneBy: ref(EMP),
        doneAt: Date,
        notes: String,
    },
    { _id: false }
);
const exitCaseSchema = new Schema(
    {
        employeeId: { ...ref(EMP), required: true },
        type: { type: String, enum: ["resignation", "termination", "retirement", "contract_end", "absconding"], default: "resignation" },
        resignationDate: Date,
        lastWorkingDay: { type: Date, required: [true, "Last working day is required"] },
        noticeDays: Number,
        reason: { type: String, trim: true, maxlength: 2000 },
        status: { type: String, enum: ["in_progress", "completed", "cancelled"], default: "in_progress" },
        tasks: [exitTaskSchema],
        fnf: {
            pendingSalaryDays: Number,
            leaveEncashDays: Number,
            recoveries: { type: String, trim: true },
            amount: Number,
            notes: { type: String, trim: true },
            settledOn: Date,
        },
        exitInterview: {
            answers: [{ question: String, answer: String }],
            rating: { type: Number, min: 1, max: 5 },
            submittedAt: Date,
        },
        initiatedBy: ref(EMP),
        completedBy: ref(EMP),
        completedAt: Date,
        remindedFor: [String],
    },
    { timestamps: true }
);
exitCaseSchema.index({ employeeId: 1, status: 1 });
exitCaseSchema.index({ status: 1, lastWorkingDay: 1 });
export const ExitCase = mongoose.model("ExitCase", exitCaseSchema);

// ─── D6. Policies ────────────────────────────────────────────────────
const policySchema = new Schema(
    {
        seriesId: { type: Schema.Types.ObjectId, required: true }, // same across versions
        title: { type: String, trim: true, required: [true, "Title is required"] },
        category: { type: String, trim: true, default: "General" },
        version: { type: Number, default: 1 },
        summary: { type: String, trim: true, maxlength: 1000 },
        contentHtml: String,
        documentId: ref("EmployeeDocument"),
        effectiveFrom: Date,
        audience: {
            type: { type: String, enum: ["all", "departments", "roles", "employees"], default: "all" },
            values: [String],
        },
        requireAck: { type: Boolean, default: true },
        ackDueDays: { type: Number, default: 7 },
        status: { type: String, enum: ["draft", "published", "archived"], default: "draft" },
        publishedAt: Date,
        publishedBy: ref(EMP),
        createdBy: ref(EMP),
        recipientIds: [ref(EMP)],
        remindedFor: [String],
    },
    { timestamps: true }
);
policySchema.index({ status: 1, publishedAt: -1 });
policySchema.index({ seriesId: 1, version: -1 });
export const Policy = mongoose.model("Policy", policySchema);

const policyAckSchema = new Schema(
    {
        policyId: { ...ref("Policy"), required: true },
        version: { type: Number, required: true },
        employeeId: { ...ref(EMP), required: true },
        acknowledgedAt: { type: Date, default: Date.now },
        ip: String,
        userAgent: String,
    },
    { timestamps: false }
);
policyAckSchema.index({ policyId: 1, version: 1, employeeId: 1 }, { unique: true });
policyAckSchema.index({ employeeId: 1 });
export const PolicyAck = mongoose.model("PolicyAck", policyAckSchema);
