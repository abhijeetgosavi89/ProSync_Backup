import mongoose, { Document, Schema } from "mongoose";

/**
 * HR-wide settings (singleton), edited by Super Developer and HR Access:
 * onboarding grace period, probation default, company letterhead for
 * generated letters, and the documents every employee must have on file.
 */
export interface IHrSettings extends Document {
    key: string;
    onboardingGraceDays: number;
    probationDefaultMonths: number;
    company: {
        name?: string;
        address?: string;
        phone?: string;
        email?: string;
        website?: string;
        logoUrl?: string;
        signatoryName?: string;
        signatoryDesignation?: string;
        signatureUrl?: string;
    };
    letterRefPrefix: string;
    requiredDocuments: string[];
    /** Microsoft Teams channel messages (the webhook URL itself lives in .env: TEAMS_WEBHOOK_URL). */
    teams?: { enabled?: boolean; celebrations?: boolean; hrAlerts?: boolean };
    updatedBy?: mongoose.Types.ObjectId;
    updatedAt: Date;
}

const schema = new Schema<IHrSettings>(
    {
        key: { type: String, default: "hr-settings", unique: true },
        onboardingGraceDays: { type: Number, default: 7, min: 0, max: 90 },
        probationDefaultMonths: { type: Number, default: 6, min: 0, max: 24 },
        company: {
            name: { type: String, trim: true, default: "Stepron" },
            address: { type: String, trim: true },
            phone: { type: String, trim: true },
            email: { type: String, trim: true },
            website: { type: String, trim: true },
            logoUrl: { type: String, trim: true },
            signatoryName: { type: String, trim: true },
            signatoryDesignation: { type: String, trim: true, default: "HR Manager" },
            signatureUrl: { type: String, trim: true },
        },
        letterRefPrefix: { type: String, trim: true, default: "STP/HR" },
        requiredDocuments: { type: [String], default: ["id_proof", "address_proof", "education", "offer_letter"] },
        teams: {
            enabled: { type: Boolean, default: true },
            celebrations: { type: Boolean, default: true },
            hrAlerts: { type: Boolean, default: true },
        },
        updatedBy: { type: Schema.Types.ObjectId, ref: "employees" },
    },
    { timestamps: true }
);

const HrSettings = mongoose.model<IHrSettings>("HrSettings", schema);
export default HrSettings;

let cache: { doc: any; at: number } | null = null;

/** Read-mostly settings, cached for 60s (cleared on update). */
export async function getHrSettings(): Promise<any> {
    if (cache && Date.now() - cache.at < 60_000) return cache.doc;
    let doc: any = await HrSettings.findOne({ key: "hr-settings" }).lean();
    if (!doc) doc = (await HrSettings.create({ key: "hr-settings" })).toObject();
    cache = { doc, at: Date.now() };
    return doc;
}

export async function updateHrSettings(patch: any, userId?: string) {
    const allowed: any = {};
    if (patch.onboardingGraceDays !== undefined) allowed.onboardingGraceDays = Number(patch.onboardingGraceDays);
    if (patch.probationDefaultMonths !== undefined) allowed.probationDefaultMonths = Number(patch.probationDefaultMonths);
    if (patch.letterRefPrefix !== undefined) allowed.letterRefPrefix = String(patch.letterRefPrefix).trim();
    if (Array.isArray(patch.requiredDocuments)) allowed.requiredDocuments = patch.requiredDocuments.map(String);
    if (patch.teams && typeof patch.teams === "object") {
        for (const k of ["enabled", "celebrations", "hrAlerts"]) if (typeof patch.teams[k] === "boolean") allowed[`teams.${k}`] = patch.teams[k];
    }
    if (patch.company && typeof patch.company === "object") {
        for (const k of ["name", "address", "phone", "email", "website", "logoUrl", "signatoryName", "signatoryDesignation", "signatureUrl"]) {
            if (patch.company[k] !== undefined) allowed[`company.${k}`] = patch.company[k];
        }
    }
    const doc = await HrSettings.findOneAndUpdate(
        { key: "hr-settings" },
        { $set: { ...allowed, updatedBy: userId } },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    cache = null;
    return doc;
}
