import mongoose, { Document, Schema } from "mongoose";

/**
 * Private HR record — one per employee, deliberately NOT on the Employee
 * document, which is populated all over the app.
 *
 * Aadhaar / PAN / bank account are stored encrypted (utils/fieldCrypto) with a
 * keyed hash for uniqueness and the last 4 characters for masked display.
 * Visible only to the employee, HR Access members and Super Developer.
 */

export type OnboardingStatus = "not_started" | "draft" | "submitted";

const address = {
    line1: { type: String, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    country: { type: String, trim: true, default: "India" },
};

const secret = {
    enc: { type: String, select: false },
    hash: { type: String, select: false },
    last4: { type: String },
};

export interface IEmployeePrivateProfile extends Document {
    employeeId: mongoose.Types.ObjectId;

    officialEmail?: string;
    personalEmail?: string;
    phone?: string;
    altPhone?: string;
    addresses: { current: any; permanent: any; sameAsCurrent?: boolean };
    emergencyContacts: { name: string; relation?: string; phone: string }[];

    aadhaar: { enc?: string; hash?: string; last4?: string };
    pan: { enc?: string; hash?: string; last4?: string };
    bank: {
        accountNoEnc?: string;
        accountHash?: string;
        last4?: string;
        ifsc?: string;
        bankName?: string;
        branch?: string;
        holderName?: string;
    };

    bloodGroup?: string;
    maritalStatus?: string;
    nationality?: string;
    languages: string[];

    experience: {
        totalYears?: number;
        previousCompanies: { company: string; role?: string; from?: string; to?: string; highlights?: string; reasonForLeaving?: string }[];
    };
    education: { degree: string; institution?: string; year?: string; score?: string }[];
    expertise: { skill: string; level: number; years?: number }[];
    tools: string[];
    certifications: { name: string; issuer?: string; year?: string }[];
    challenges: { overcome?: string; current?: string; supportNeeded?: string };
    growth: { goals6m?: string; goals12m?: string; learningInterests: string[] };
    workStyle: { preferredHours?: string; communication?: string; collaboration?: string };
    about: { hobbies: string[]; interests: string[]; funFact?: string; bio?: string };
    advancedPersonal: { dietary?: string; tshirtSize?: string; medicalConsent?: boolean; medicalNotes?: string; familyNotes?: string };

    onboarding: {
        status: OnboardingStatus; currentStep: number; startedAt?: Date; submittedAt?: Date; skippedSteps: number[];
        firstPromptedAt?: Date; deadlineAt?: Date; deferredAt?: Date; deferCount?: number; remindedFor?: string[];
        initiatedAt?: Date | null; initiatedBy?: mongoose.Types.ObjectId | null; initiationNote?: string;
        inviteCount?: number; lastNudgedAt?: Date; nudgeCount?: number;
    };
    consent: { accepted: boolean; at?: Date; version?: string };

    lastEditedBy?: mongoose.Types.ObjectId;
    changeLog: { at: Date; by?: mongoose.Types.ObjectId; fields: string[]; note?: string }[];
    createdAt: Date;
    updatedAt: Date;
}

const schema = new Schema<IEmployeePrivateProfile>(
    {
        employeeId: { type: Schema.Types.ObjectId, ref: "employees", required: true, unique: true },

        officialEmail: { type: String, trim: true, lowercase: true },
        personalEmail: { type: String, trim: true, lowercase: true },
        phone: { type: String, trim: true },
        altPhone: { type: String, trim: true },
        addresses: {
            current: address,
            permanent: address,
            sameAsCurrent: { type: Boolean, default: false },
        },
        emergencyContacts: [
            {
                // Not required: the wizard autosaves half-filled cards. Completeness is checked at submit.
                name: { type: String, trim: true },
                relation: { type: String, trim: true },
                phone: { type: String, trim: true },
            },
        ],

        aadhaar: secret,
        pan: secret,
        bank: {
            accountNoEnc: { type: String, select: false },
            accountHash: { type: String, select: false },
            last4: String,
            ifsc: { type: String, trim: true, uppercase: true },
            bankName: { type: String, trim: true },
            branch: { type: String, trim: true },
            holderName: { type: String, trim: true },
        },

        bloodGroup: { type: String, trim: true },
        maritalStatus: { type: String, trim: true },
        nationality: { type: String, trim: true, default: "Indian" },
        languages: [{ type: String, trim: true }],

        experience: {
            totalYears: { type: Number, min: 0, max: 60 },
            previousCompanies: [
                {
                    company: { type: String, trim: true },
                    role: { type: String, trim: true },
                    from: String,
                    to: String,
                    highlights: { type: String, trim: true },
                    reasonForLeaving: { type: String, trim: true },
                },
            ],
        },
        education: [
            {
                degree: { type: String, trim: true },
                institution: { type: String, trim: true },
                year: String,
                score: String,
            },
        ],
        expertise: [
            {
                skill: { type: String, trim: true },
                level: { type: Number, min: 1, max: 5, default: 3 },
                years: { type: Number, min: 0, max: 60 },
            },
        ],
        tools: [{ type: String, trim: true }],
        certifications: [{ name: { type: String, trim: true }, issuer: String, year: String }],
        challenges: { overcome: String, current: String, supportNeeded: String },
        growth: { goals6m: String, goals12m: String, learningInterests: [{ type: String, trim: true }] },
        workStyle: { preferredHours: String, communication: String, collaboration: String },
        about: {
            hobbies: [{ type: String, trim: true }],
            interests: [{ type: String, trim: true }],
            funFact: String,
            bio: String,
        },
        advancedPersonal: {
            dietary: String,
            tshirtSize: String,
            medicalConsent: { type: Boolean, default: false },
            medicalNotes: String,
            familyNotes: String,
        },

        onboarding: {
            status: { type: String, enum: ["not_started", "draft", "submitted"], default: "not_started" },
            currentStep: { type: Number, default: 0 },
            startedAt: Date,
            submittedAt: Date,
            skippedSteps: [{ type: Number }],
            // "Save & finish later": the wizard is optional until deadlineAt, then required again.
            firstPromptedAt: Date,
            deadlineAt: Date,
            deferredAt: Date,
            deferCount: { type: Number, default: 0 },
            /** Reminder keys already sent, e.g. "2026-10-02:3d" — stops duplicates. */
            remindedFor: [{ type: String }],
            // HR starts onboarding for a person. Until then nobody is prompted or reminded.
            initiatedAt: { type: Date, default: null },
            initiatedBy: { type: Schema.Types.ObjectId, ref: "employees", default: null },
            initiationNote: { type: String, trim: true, maxlength: 1000 },
            inviteCount: { type: Number, default: 0 },
            lastNudgedAt: Date,
            nudgeCount: { type: Number, default: 0 },
        },
        consent: { accepted: { type: Boolean, default: false }, at: Date, version: String },

        lastEditedBy: { type: Schema.Types.ObjectId, ref: "employees" },
        changeLog: [
            {
                at: { type: Date, default: Date.now },
                by: { type: Schema.Types.ObjectId, ref: "employees" },
                fields: [String],
                note: String,
            },
        ],
    },
    { timestamps: true }
);

// One ID can never belong to two employees.
schema.index({ "aadhaar.hash": 1 }, { unique: true, partialFilterExpression: { "aadhaar.hash": { $type: "string" } } });
schema.index({ "pan.hash": 1 }, { unique: true, partialFilterExpression: { "pan.hash": { $type: "string" } } });
schema.index({ "onboarding.status": 1 });
schema.index({ "onboarding.deadlineAt": 1 });
schema.index({ "onboarding.initiatedAt": 1 });

const EmployeePrivateProfile = mongoose.model<IEmployeePrivateProfile>("EmployeePrivateProfile", schema);
export default EmployeePrivateProfile;
