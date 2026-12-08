import mongoose from "mongoose";
import moment from "moment-timezone";
import EmployeePrivateProfile, { IEmployeePrivateProfile } from "../models/hrModel/employeePrivateProfile.model";
import Employee from "../models/employeeModel/employee.model";
import AttendanceRecord from "../models/attendanceModel/attendanceRecord.model";
import { getHrAccessDoc, clearHrAccessCache, isHrAccessMember, isHrUser } from "../middleware/hrAccess";
import { hasExactRole } from "../middleware/requireExactRoles";
import {
    encrypt, decrypt, hmac, last4, normalise, isPiiKeyConfigured, PiiKeyMissingError,
    isValidAadhaar, isValidPan, isValidIfsc, isValidBankAccount, maskAadhaar, maskPan, maskAccount,
} from "../utils/fieldCrypto";
import { createNotification } from "./notificationService";
import { createAuditLog } from "./auditLogService";
import { getCurrentShiftMap } from "./shiftService";
import { getHrSettings } from "../models/hrModel/hrSettings.model";
import { sendMail, renderEmailShell } from "./mailer";

const APP_URL = (process.env.FRONTEND_URL || process.env.APP_URL || "").replace(/\/$/, "");
const escapeHtml = (s: string) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/**
 * HR: private employee records, onboarding wizard persistence, HR Access list,
 * directory and dashboard.
 *
 * Plain Aadhaar / PAN / account numbers never leave this service except via
 * revealField(), which writes a PII_REVEAL audit entry every time.
 */

export class HrError extends Error {
    status: number;
    field?: string;
    extra?: any;
    constructor(message: string, status = 400, field?: string, extra?: any) {
        super(message);
        this.status = status;
        this.field = field;
        this.extra = extra;
    }
}

const TZ = "Asia/Kolkata";
const EMP_PUBLIC = "firstName middleName lastName email department departmentId designation userRole dateOfJoining dateOfConfirmation dateOfBirth gender color initials reportingTo isDeleted onboardingExempt biometricId";
export const CONSENT_VERSION = "2026-09";

/** Fields the wizard / HR may write directly (identity handled separately). */
const PLAIN_FIELDS = [
    "officialEmail", "personalEmail", "phone", "altPhone", "addresses", "emergencyContacts",
    "bloodGroup", "maritalStatus", "nationality", "languages", "experience", "education",
    "expertise", "tools", "certifications", "challenges", "growth", "workStyle", "about", "advancedPersonal",
];

/** What "complete" means — drives the completion ring and the required steps. */
const REQUIRED_CHECKS: { key: string; label: string; test: (p: any, e: any) => boolean }[] = [
    { key: "phone", label: "Contact number", test: (p) => !!p.phone },
    { key: "personalEmail", label: "Personal email", test: (p) => !!p.personalEmail },
    { key: "dateOfBirth", label: "Date of birth", test: (_p, e) => !!e?.dateOfBirth },
    { key: "address", label: "Current address", test: (p) => !!p.addresses?.current?.line1 && !!p.addresses?.current?.city },
    { key: "emergency", label: "Emergency contact", test: (p) => (p.emergencyContacts || []).some((c: any) => c?.name?.trim() && c?.phone?.trim()) },
    { key: "aadhaar", label: "Aadhaar", test: (p) => !!p.aadhaar?.last4 },
    { key: "pan", label: "PAN", test: (p) => !!p.pan?.last4 },
    { key: "bank", label: "Bank account", test: (p) => !!p.bank?.last4 && !!p.bank?.ifsc },
];
const OPTIONAL_CHECKS: ((p: any) => boolean)[] = [
    (p) => p.experience?.totalYears != null || (p.experience?.previousCompanies || []).length > 0,
    (p) => (p.expertise || []).length > 0,
    (p) => !!(p.challenges?.overcome || p.challenges?.current),
    (p) => !!(p.growth?.goals6m || p.growth?.goals12m),
    (p) => (p.about?.hobbies || []).length > 0 || !!p.about?.funFact,
];

export function computeCompletion(p: any, e: any) {
    const missing = REQUIRED_CHECKS.filter((c) => !c.test(p || {}, e)).map((c) => ({ key: c.key, label: c.label }));
    const done = REQUIRED_CHECKS.length - missing.length + OPTIONAL_CHECKS.filter((t) => t(p || {})).length;
    const total = REQUIRED_CHECKS.length + OPTIONAL_CHECKS.length;
    return { percent: Math.round((done / total) * 100), missing };
}

/**
 * Draft arrays arrive with cards the user has just added and not filled in.
 * Keep partly-filled rows (so typing isn't lost), drop rows with no content at all.
 */
function dropBlankRows(key: string, value: any) {
    const hasContent = (row: any) =>
        row && typeof row === "object" && Object.entries(row).some(([k, v]) => k !== "_id" && k !== "level" && v !== undefined && v !== null && String(v).trim() !== "");
    if (Array.isArray(value) && ["emergencyContacts", "education", "expertise", "certifications"].includes(key)) {
        return value.filter(hasContent);
    }
    if (key === "experience" && value && Array.isArray(value.previousCompanies)) {
        return { ...value, previousCompanies: value.previousCompanies.filter(hasContent) };
    }
    return value;
}

function assertKey() {
    if (!isPiiKeyConfigured()) throw new PiiKeyMissingError();
}

function isMaskedInput(v: any) {
    return typeof v === "string" && /X{2,}/i.test(v);
}

// ─── Access list ─────────────────────────────────────────────────────

export async function getAccessList() {
    const doc = await getHrAccessDoc();
    await doc.populate([
        { path: "members.employeeId", select: "firstName lastName email department designation color isDeleted" },
        { path: "members.addedBy", select: "firstName lastName" },
    ]);
    return doc.members;
}

export async function addAccessMembers(employeeIds: string[], actorId?: string) {
    const ids = [...new Set((employeeIds || []).filter((i) => mongoose.isValidObjectId(i)))];
    if (!ids.length) throw new HrError("Select at least one employee.");
    const doc = await getHrAccessDoc();
    const existing = new Set(doc.members.map((m) => String(m.employeeId)));
    const valid = await Employee.find({ _id: { $in: ids }, isDeleted: { $ne: true } }).select("_id").lean();
    let added = 0;
    for (const e of valid as any[]) {
        if (existing.has(String(e._id))) continue;
        doc.members.push({ employeeId: e._id, addedBy: actorId as any, addedAt: new Date() } as any);
        added++;
    }
    await doc.save();
    clearHrAccessCache();
    return { added };
}

export async function removeAccessMember(employeeId: string) {
    const doc = await getHrAccessDoc();
    const before = doc.members.length;
    doc.members = doc.members.filter((m) => String(m.employeeId) !== String(employeeId)) as any;
    await doc.save();
    clearHrAccessCache();
    return before !== doc.members.length;
}

/** Recipients for HR notifications: list members + Super Developers. */
async function hrRecipients(): Promise<string[]> {
    const doc = await getHrAccessDoc();
    const superDevs = await Employee.find({ isDeleted: { $ne: true }, userRole: { $regex: /^super developer$/i } }).select("_id").lean();
    return [...new Set([...doc.members.map((m) => String(m.employeeId)), ...(superDevs as any[]).map((s) => String(s._id))])];
}

// ─── Flags for login / session ───────────────────────────────────────

/**
 * Onboarding has started for a person once HR initiated it — or they already
 * began / finished the wizard themselves (records from before initiation existed).
 */
export function isOnboardingInitiated(onboarding: any): boolean {
    return !!onboarding?.initiatedAt || ["draft", "submitted"].includes(onboarding?.status);
}

/**
 * Onboarding gate:
 *   initiated = HR started it (or the person already began the wizard)
 *   pending   = initiated, not exempt and not submitted
 *   required  = pending and NOT (deferred and before the deadline)
 * Nobody is prompted, redirected or reminded until HR initiates their onboarding.
 * "Save & finish later" lets them use the app until the deadline, after which
 * the wizard is required again.
 */
export function onboardingState(onboarding: any, exempt: boolean, now = new Date()) {
    const status = onboarding?.status || "not_started";
    const initiated = isOnboardingInitiated(onboarding);
    const pending = !exempt && initiated && status !== "submitted";
    const deadline: Date | null = onboarding?.deadlineAt ? new Date(onboarding.deadlineAt) : null;
    const snoozed = !!onboarding?.deferredAt && !!deadline && now < deadline;
    return { status, initiated, pending, required: pending && !snoozed, deadline, overdue: pending && !!deadline && now >= deadline };
}

/** One label for HR screens: exempt | not_initiated | not_started | draft | submitted. */
export function trackerStatus(onboarding: any, exempt: boolean): string {
    if (exempt) return "exempt";
    const status = onboarding?.status || "not_started";
    if (status === "not_started" && !isOnboardingInitiated(onboarding)) return "not_initiated";
    return status;
}

export async function getUserHrFlags(user: any): Promise<{
    isHrAccess: boolean; onboardingRequired: boolean; onboardingPending: boolean; onboardingStatus: string;
    onboardingDeadline: Date | null; onboardingProgress: number; onboardingInitiated: boolean;
}> {
    const [hr, emp, profile] = await Promise.all([
        isHrUser(user),
        Employee.findById(user?._id).select("onboardingExempt dateOfBirth").lean() as any,
        EmployeePrivateProfile.findOne({ employeeId: user?._id }).select("-changeLog").lean() as any,
    ]);
    const st = onboardingState(profile?.onboarding, !!emp?.onboardingExempt);
    return {
        isHrAccess: hr,
        onboardingRequired: st.required,
        onboardingPending: st.pending,
        onboardingStatus: st.status,
        onboardingInitiated: st.initiated,
        onboardingDeadline: st.pending ? st.deadline : null,
        onboardingProgress: computeCompletion(profile || {}, emp).percent,
    };
}

/** First time the wizard is opened, start the grace period. */
export async function ensureOnboardingDeadline(employeeId: string) {
    const profile: any = await EmployeePrivateProfile.findOne({ employeeId }).select("onboarding").lean();
    // Opening the wizard voluntarily doesn't start the clock — only HR initiation (or a saved draft) does.
    if (!isOnboardingInitiated(profile?.onboarding)) return;
    if (profile?.onboarding?.deadlineAt || profile?.onboarding?.status === "submitted") return;
    const { onboardingGraceDays } = await getHrSettings();
    const now = new Date();
    await EmployeePrivateProfile.updateOne(
        { employeeId },
        {
            $set: { "onboarding.firstPromptedAt": now, "onboarding.deadlineAt": new Date(now.getTime() + (onboardingGraceDays ?? 7) * 86400000) },
            $setOnInsert: { employeeId },
        },
        { upsert: true }
    );
}

/** "Save & finish later" — allowed only before the deadline. */
export async function deferOnboarding(employeeId: string) {
    await ensureOnboardingDeadline(employeeId);
    const profile: any = await EmployeePrivateProfile.findOne({ employeeId }).select("onboarding").lean();
    if (profile?.onboarding?.status === "submitted") throw new HrError("Your onboarding is already complete.", 409);
    const deadline = profile?.onboarding?.deadlineAt ? new Date(profile.onboarding.deadlineAt) : null;
    if (deadline && new Date() >= deadline) {
        throw new HrError("The deadline to complete onboarding has passed — please finish it now, or ask HR for more time.", 409, undefined, { deadline });
    }
    await EmployeePrivateProfile.updateOne(
        { employeeId },
        { $set: { "onboarding.deferredAt": new Date() }, $inc: { "onboarding.deferCount": 1 } }
    );
    return { deadline };
}

/** HR moves someone's deadline (extend, or bring forward). */
export async function setOnboardingDeadline(employeeId: string, deadline: string, actor: any) {
    const d = new Date(deadline);
    if (isNaN(d.getTime())) throw new HrError("Pick a valid date.", 400, "deadline");
    d.setHours(23, 59, 59, 999);
    await EmployeePrivateProfile.updateOne(
        { employeeId },
        {
            $set: { "onboarding.deadlineAt": d, "onboarding.remindedFor": [] },
            $setOnInsert: { employeeId },
            $push: { changeLog: { at: new Date(), by: actor?._id, fields: ["onboarding.deadlineAt"], note: `Deadline set to ${d.toDateString()}` } },
        },
        { upsert: true }
    );
    createNotification({
        userId: employeeId, type: "system",
        title: "📅 Onboarding deadline updated",
        message: `Please complete your onboarding profile by ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.`,
        metadata: { type: "hr_onboarding_deadline", link: "/onboarding" },
    }).catch(() => undefined);
    return d;
}

/** Cron: reminders 3 days before, 1 day before and on the deadline (once each). */
export async function runOnboardingReminders(batchId?: string): Promise<number> {
    const now = new Date();
    const horizon = new Date(now.getTime() + 3 * 86400000 + 3600000);
    const profiles: any[] = await EmployeePrivateProfile.find({
        "onboarding.status": { $ne: "submitted" },
        "onboarding.deadlineAt": { $lte: horizon },
        $or: [{ "onboarding.initiatedAt": { $ne: null } }, { "onboarding.status": "draft" }],
    }).select("employeeId onboarding").lean();
    if (!profiles.length) return 0;
    const exempt = new Set(
        ((await Employee.find({ _id: { $in: profiles.map((p) => p.employeeId) }, $or: [{ onboardingExempt: true }, { isDeleted: true }] }).select("_id").lean()) as any[]).map((e) => String(e._id))
    );
    let sent = 0;
    for (const p of profiles) {
        if (exempt.has(String(p.employeeId))) continue;
        const deadline = new Date(p.onboarding.deadlineAt);
        const days = Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
        const bucket = days <= 0 ? "due" : days <= 1 ? "1d" : days <= 3 ? "3d" : null;
        if (!bucket) continue;
        const key = `${deadline.toISOString().slice(0, 10)}:${bucket}`;
        if ((p.onboarding.remindedFor || []).includes(key)) continue;
        await createNotification({
            userId: String(p.employeeId), type: "system",
            title: bucket === "due" ? "⏰ Onboarding is now due" : `⏳ ${days} day(s) left to finish onboarding`,
            message: bucket === "due" ? "Please complete your onboarding profile today." : `Finish your onboarding profile by ${deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.`,
            metadata: { type: "hr_onboarding_reminder", link: "/onboarding" },
        }).catch(() => undefined);
        if (bucket === "due") {
            const emp: any = await Employee.findById(p.employeeId).select("firstName lastName").lean();
            const { raiseHrAlert } = await import("./alerts/hrAlerts");
            await raiseHrAlert({
                key: `onboarding-due:${p.employeeId}:${key}`, kind: "onboarding_due", batchId, employeeId: p.employeeId,
                icon: "🗂️", tone: "warning", title: `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim() || "Employee",
                text: `onboarding profile was due ${deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} and isn't submitted yet`, link: `/hr/employee/${p.employeeId}`,
            });
        }
        await EmployeePrivateProfile.updateOne({ _id: p._id }, { $addToSet: { "onboarding.remindedFor": key } });
        sent++;
    }
    return sent;
}

// ─── Private record read ─────────────────────────────────────────────

/** Shape sent to the client: never contains encrypted blobs or plain IDs. */
function toClient(p: any, employee: any) {
    const obj = p ? (typeof p.toObject === "function" ? p.toObject() : { ...p }) : {};
    delete obj.aadhaar; delete obj.pan;
    const bank = obj.bank || {};
    return {
        ...obj,
        employee,
        identity: {
            aadhaar: { masked: maskAadhaar(p?.aadhaar?.last4), hasValue: !!p?.aadhaar?.last4 },
            pan: { masked: maskPan(p?.pan?.last4), hasValue: !!p?.pan?.last4 },
            bankAccount: { masked: maskAccount(bank.last4), hasValue: !!bank.last4 },
        },
        bank: { ifsc: bank.ifsc, bankName: bank.bankName, branch: bank.branch, holderName: bank.holderName },
        onboarding: { ...(obj.onboarding || { status: "not_started", currentStep: 0, skippedSteps: [] }), initiated: isOnboardingInitiated(obj.onboarding) },
        completion: computeCompletion(p || {}, employee),
        piiEnabled: isPiiKeyConfigured(),
    };
}

export async function getPrivateProfile(employeeId: string) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee id.");
    const [employee, profile]: [any, any] = await Promise.all([
        Employee.findById(employeeId).select(EMP_PUBLIC).lean(),
        EmployeePrivateProfile.findOne({ employeeId }).lean(),
    ]);
    if (!employee) return null;
    // Resolve the manager separately so a stale/invalid reportingTo can't fail the whole record.
    if (employee.reportingTo) {
        employee.reportingTo = mongoose.isValidObjectId(employee.reportingTo)
            ? await Employee.findById(employee.reportingTo).select("firstName lastName designation").lean().catch(() => null)
            : null;
    }
    return toClient(profile, employee);
}

// ─── Job / employment details (HR direct edit) ───────────────────────

const JOB_TEXT_FIELDS = ["firstName", "middleName", "lastName", "designation", "department"] as const;
const JOB_DATE_FIELDS = ["dateOfJoining", "dateOfConfirmation", "dateOfBirth", "probationEndDate"] as const;
const GENDER_VALUES = ["male", "female", "other", "prefer-not-to-say"];
const CONFIRMATION_VALUES = ["on_probation", "extended", "confirmed", "not_applicable"];

/**
 * HR updates the public employee record (name, designation, department, key
 * dates, gender, biometric ID). Role, email and password stay with the
 * Super Admin employee screen; manager uses PUT /hr/employees/:id/manager.
 * Every change is audit-logged with before → after values.
 */
export async function updateEmployeeJob(employeeId: string, data: any, actor: any) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee id.");
    const emp: any = await Employee.findOne({ _id: employeeId, isDeleted: { $ne: true } });
    if (!emp) throw new HrError("Employee not found.", 404);
    data = data || {};

    const before: Record<string, any> = {};
    const after: Record<string, any> = {};
    const put = (key: string, value: any) => {
        // Compare dates as IST calendar days: new dates are IST midnight (18:30Z the day before), so a
        // UTC slice would treat e.g. 04-Nov (stored at UTC midnight) → 05-Nov as "no change".
        const prev = emp[key] instanceof Date ? moment.tz(emp[key], TZ).format("YYYY-MM-DD") : emp[key] ?? null;
        const next = value instanceof Date ? moment.tz(value, TZ).format("YYYY-MM-DD") : value ?? null;
        if (String(prev ?? "") === String(next ?? "")) return;
        before[key] = prev;
        after[key] = next;
        emp.set(key, value);
    };

    for (const key of JOB_TEXT_FIELDS) {
        if (data[key] === undefined) continue;
        const v = String(data[key] ?? "").trim().slice(0, 100);
        if (!v && key !== "middleName") throw new HrError(`${key === "firstName" ? "First name" : key === "lastName" ? "Last name" : key[0].toUpperCase() + key.slice(1)} can't be empty.`, 400, key);
        put(key, v);
    }
    if (data.departmentId !== undefined) {
        const id = data.departmentId && mongoose.isValidObjectId(data.departmentId) ? data.departmentId : null;
        if (String(emp.departmentId || "") !== String(id || "")) { before.departmentId = emp.departmentId || null; after.departmentId = id; emp.departmentId = id; }
    }

    for (const key of JOB_DATE_FIELDS) {
        if (data[key] === undefined) continue;
        if (!data[key]) {
            if (key === "dateOfJoining") throw new HrError("Date of joining is required.", 400, key);
            put(key, null);
            continue;
        }
        const d = moment.tz(String(data[key]).slice(0, 10), "YYYY-MM-DD", true, TZ);
        if (!d.isValid()) throw new HrError("Please enter a valid date.", 400, key);
        put(key, d.startOf("day").toDate());
    }
    const doj = emp.dateOfJoining ? new Date(emp.dateOfJoining) : null;
    if (doj && doj > moment.tz(TZ).endOf("day").toDate()) throw new HrError("Date of joining can't be in the future.", 400, "dateOfJoining");
    if (doj && emp.dateOfConfirmation && new Date(emp.dateOfConfirmation) < doj) throw new HrError("Confirmation date can't be before the joining date.", 400, "dateOfConfirmation");
    if (doj && emp.probationEndDate && new Date(emp.probationEndDate) < doj) throw new HrError("Probation end can't be before the joining date.", 400, "probationEndDate");
    if (emp.dateOfBirth && new Date(emp.dateOfBirth) > new Date()) throw new HrError("Date of birth can't be in the future.", 400, "dateOfBirth");

    if (data.gender !== undefined) {
        if (!GENDER_VALUES.includes(data.gender)) throw new HrError("Pick a gender from the list.", 400, "gender");
        put("gender", data.gender);
    }
    if (data.confirmationStatus !== undefined) {
        if (data.confirmationStatus && !CONFIRMATION_VALUES.includes(data.confirmationStatus)) throw new HrError("Unknown confirmation status.", 400, "confirmationStatus");
        put("confirmationStatus", data.confirmationStatus || undefined);
    }
    if (data.biometricId !== undefined) {
        const bio = String(data.biometricId ?? "").trim();
        if (bio) {
            const clash: any = await Employee.findOne({ biometricId: bio, _id: { $ne: employeeId } }).select("firstName lastName").lean();
            if (clash) throw new HrError(`Biometric ID ${bio} is already used by ${`${clash.firstName || ""} ${clash.lastName || ""}`.trim()}.`, 409, "biometricId");
        }
        put("biometricId", bio || undefined);
    }

    const changed = Object.keys(after);
    if (!changed.length) return { changed, profile: await getPrivateProfile(employeeId) };

    if (["firstName", "middleName", "lastName"].some((k) => changed.includes(k))) {
        const parts = [emp.firstName, emp.middleName, emp.lastName].map((x: any) => String(x || "").trim()).filter(Boolean);
        if (parts.length >= 2) emp.initials = parts.map((p: string) => p[0].toUpperCase()).join("").slice(0, 3);
    }
    emp.updatedAt = new Date();
    emp.updatedBy = actor?._id;
    try {
        await emp.save({ validateModifiedOnly: true });
    } catch (err: any) {
        if (err?.code === 11000) throw new HrError("That biometric ID is already in use.", 409, "biometricId");
        if (err?.name === "ValidationError") throw new HrError(Object.values(err.errors || {}).map((e: any) => e.message).join(" ") || "Some values are invalid.", 400);
        throw err;
    }

    createAuditLog({
        entityType: "employee",
        entityId: employeeId,
        action: "UPDATE",
        actionDescription: `HR updated job details: ${changed.join(", ")}`,
        userId: actor?._id,
        userName: `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "HR",
        userEmail: actor?.email || "",
        userRole: actor?.userRole,
        entityName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim(),
        previousState: before,
        newState: after,
    }).catch(() => undefined);

    return { changed, profile: await getPrivateProfile(employeeId) };
}

// ─── Private record write ────────────────────────────────────────────

/**
 * Save part of a record. `asSelf` = the employee editing their own record via
 * the wizard — only allowed until they submit it.
 */
export async function savePrivateProfile(employeeId: string, data: any, actor: any, opts: { asSelf: boolean }) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee id.");
    const employee: any = await Employee.findById(employeeId).select("_id isDeleted email").lean();
    if (!employee) throw new HrError("Employee not found.", 404);

    let profile = await EmployeePrivateProfile.findOne({ employeeId }).select("+aadhaar.hash +pan.hash +bank.accountHash");
    if (!profile) profile = new EmployeePrivateProfile({ employeeId, officialEmail: employee.email });

    if (opts.asSelf && profile.onboarding?.status === "submitted") {
        throw new HrError("Your record is locked after submission. Use “Request a change” and HR will update it.", 403);
    }

    const changed: string[] = [];
    for (const key of PLAIN_FIELDS) {
        if (data[key] === undefined) continue;
        (profile as any)[key] = dropBlankRows(key, data[key]);
        changed.push(key);
    }

    // Bank metadata (non-secret)
    if (data.bank && typeof data.bank === "object") {
        for (const k of ["ifsc", "bankName", "branch", "holderName"]) {
            if (data.bank[k] !== undefined) {
                if (k === "ifsc" && data.bank.ifsc && !isValidIfsc(data.bank.ifsc)) throw new HrError("IFSC looks invalid (e.g. HDFC0001234).", 400, "bank.ifsc");
                profile.set(`bank.${k}`, k === "ifsc" ? normalise(data.bank[k] || "") || undefined : data.bank[k]);
                changed.push(`bank.${k}`);
            }
        }
    }

    // Secrets — accept only fresh plain values; ignore masked echoes.
    const secretInputs: [string, any][] = [["aadhaar", data.aadhaar], ["pan", data.pan], ["bankAccount", data.bankAccount]];
    for (const [field, raw] of secretInputs) {
        if (raw === undefined || raw === null || isMaskedInput(raw)) continue;
        assertKey();
        const value = normalise(String(raw));
        if (!value) {
            if (field === "bankAccount") {
                profile.set("bank.accountNoEnc", undefined);
                profile.set("bank.accountHash", undefined);
                profile.set("bank.last4", undefined);
            } else {
                profile.set(field, { enc: undefined, hash: undefined, last4: undefined });
            }
            changed.push(field);
            continue;
        }
        if (field === "aadhaar" && !isValidAadhaar(value)) throw new HrError("That Aadhaar number isn't valid — please re-check the 12 digits.", 400, "aadhaar");
        if (field === "pan" && !isValidPan(value)) throw new HrError("PAN must look like ABCDE1234F.", 400, "pan");
        if (field === "bankAccount" && !isValidBankAccount(value)) throw new HrError("Bank account number should be 9–18 digits.", 400, "bankAccount");

        const hash = hmac(value);
        if (field !== "bankAccount") {
            const clash = await EmployeePrivateProfile.exists({ employeeId: { $ne: employeeId }, [`${field}.hash`]: hash });
            if (clash) throw new HrError(`This ${field === "pan" ? "PAN" : "Aadhaar"} is already registered to another employee.`, 409, field);
            profile.set(field, { enc: encrypt(value), hash, last4: last4(value) });
        } else {
            profile.set("bank.accountNoEnc", encrypt(value));
            profile.set("bank.accountHash", hash);
            profile.set("bank.last4", last4(value));
        }
        changed.push(field);
    }

    // Public employee fields collected by the wizard.
    if (data.employee && typeof data.employee === "object") {
        const upd: any = {};
        if (data.employee.dateOfBirth !== undefined) upd.dateOfBirth = data.employee.dateOfBirth || null;
        if (data.employee.gender) upd.gender = data.employee.gender;
        if (data.employee.color && /^#[0-9a-fA-F]{6}$/.test(data.employee.color)) {
            // Avatar colours are unique per active employee (same rule as PUT /user).
            const taken: any = await Employee.findOne({ color: data.employee.color, isDeleted: false, _id: { $ne: employeeId } }).select("firstName").lean();
            if (taken) throw new HrError(`That colour is already used by ${taken.firstName}. Pick another one.`, 409, "color");
            upd.color = data.employee.color;
        }
        if (Object.keys(upd).length) {
            await Employee.updateOne({ _id: employeeId }, { $set: upd }, { runValidators: true });
            changed.push(...Object.keys(upd).map((k) => `employee.${k}`));
        }
    }

    // Wizard progress
    if (opts.asSelf) {
        if (typeof data.currentStep === "number") profile.onboarding.currentStep = Math.max(0, Math.min(20, data.currentStep));
        if (Array.isArray(data.skippedSteps)) profile.onboarding.skippedSteps = data.skippedSteps.filter((n: any) => Number.isInteger(n));
        if (profile.onboarding.status === "not_started") {
            profile.onboarding.status = "draft";
            profile.onboarding.startedAt = new Date();
        }
    }

    if (changed.length) {
        profile.lastEditedBy = actor?._id;
        profile.changeLog.push({ at: new Date(), by: actor?._id, fields: [...new Set(changed)] } as any);
        if (profile.changeLog.length > 200) profile.changeLog = profile.changeLog.slice(-200) as any;
    }
    try {
        await profile.save();
    } catch (err: any) {
        if (err?.code === 11000) throw new HrError("This ID number is already registered to another employee.", 409);
        throw err;
    }

    // HR edits of someone else's record are audited.
    if (!opts.asSelf && changed.length) {
        createAuditLog({
            entityType: "employee",
            entityId: employeeId,
            action: "UPDATE",
            actionDescription: `HR updated private record fields: ${[...new Set(changed)].join(", ")}`,
            userId: actor?._id,
            userName: `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "HR",
            userEmail: actor?.email || "",
            userRole: actor?.userRole,
        }).catch(() => undefined);
    }

    return getPrivateProfile(employeeId);
}

/** Final wizard submission — checks the required fields and locks the record. */
export async function submitOnboarding(employeeId: string, consent: boolean, actor: any) {
    if (!consent) throw new HrError("Please accept the data consent to submit.", 400, "consent");
    const profile = await EmployeePrivateProfile.findOne({ employeeId });
    if (!profile) throw new HrError("Nothing to submit yet — please fill in the steps first.", 400);
    if (profile.onboarding?.status === "submitted") return getPrivateProfile(employeeId);

    const employee = await Employee.findById(employeeId).select("dateOfBirth").lean();
    let { missing } = computeCompletion(profile.toObject(), employee);
    // Without the encryption key nobody can store IDs — don't trap everyone in the wizard.
    if (!isPiiKeyConfigured()) missing = missing.filter((m) => !["aadhaar", "pan", "bank"].includes(m.key));
    if (missing.length) {
        throw new HrError(`Please complete: ${missing.map((m) => m.label).join(", ")}.`, 400, undefined, { missing });
    }

    profile.consent = { accepted: true, at: new Date(), version: CONSENT_VERSION };
    profile.onboarding.status = "submitted";
    profile.onboarding.submittedAt = new Date();
    profile.changeLog.push({ at: new Date(), by: actor?._id, fields: ["onboarding.submitted"] } as any);
    await profile.save();

    const name = `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim();
    for (const id of await hrRecipients()) {
        if (id === String(employeeId)) continue;
        createNotification({
            userId: id,
            type: "system",
            title: "🎉 Onboarding completed",
            message: `${name || "An employee"} completed their onboarding profile.`,
            metadata: { type: "hr_onboarding_submitted", employeeId, link: `/super-admin/employee/${employeeId}` },
        }).catch(() => undefined);
    }
    return getPrivateProfile(employeeId);
}

export async function requestChange(employeeId: string, message: string, actor: any) {
    if (!message?.trim()) throw new HrError("Tell HR what needs to change.", 400, "message");
    const name = `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "An employee";
    const recipients = await hrRecipients();
    await Promise.all(
        recipients.map((id) =>
            createNotification({
                userId: id,
                type: "system",
                title: `✏️ Profile change request — ${name}`,
                message: message.trim().slice(0, 500),
                metadata: { type: "hr_change_request", employeeId, link: `/super-admin/employee/${employeeId}?tab=personal` },
            }).catch(() => undefined)
        )
    );
    await EmployeePrivateProfile.updateOne(
        { employeeId },
        { $push: { changeLog: { at: new Date(), by: actor?._id, fields: [], note: `Change requested: ${message.trim().slice(0, 300)}` } } }
    );
    return { notified: recipients.length };
}

/** HR-only: reopen a submitted record so the employee can edit it in the wizard again. */
export async function reopenOnboarding(employeeId: string, actor: any) {
    const res = await EmployeePrivateProfile.findOneAndUpdate(
        { employeeId, "onboarding.status": "submitted" },
        {
            $set: { "onboarding.status": "draft" },
            $push: { changeLog: { at: new Date(), by: actor?._id, fields: ["onboarding.reopened"] } },
        },
        { new: true }
    );
    if (res) {
        createNotification({
            userId: employeeId,
            type: "system",
            title: "📝 Please update your profile",
            message: "HR has reopened your onboarding profile for updates.",
            metadata: { type: "hr_reopened", link: "/onboarding" },
        }).catch(() => undefined);
    }
    return !!res;
}

/** Decrypt one identifier for an authorised viewer — always audit-logged. */
export async function revealField(employeeId: string, field: string, actor: any, meta: { ip?: string; userAgent?: string } = {}) {
    assertKey();
    if (!["aadhaar", "pan", "bankAccount"].includes(field)) throw new HrError("Unknown field.", 400);
    const profile: any = await EmployeePrivateProfile.findOne({ employeeId }).select("+aadhaar.enc +pan.enc +bank.accountNoEnc").lean();
    const enc = field === "bankAccount" ? profile?.bank?.accountNoEnc : profile?.[field]?.enc;
    if (!enc) throw new HrError("No value stored.", 404);
    const value = decrypt(enc);

    const target: any = await Employee.findById(employeeId).select("firstName lastName").lean();
    await createAuditLog({
        entityType: "employee",
        entityId: employeeId,
        entityName: target ? `${target.firstName} ${target.lastName}` : undefined,
        action: "PII_REVEAL",
        actionDescription: `Revealed ${field === "bankAccount" ? "bank account number" : field.toUpperCase()}`,
        userId: actor?._id,
        userName: `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "Unknown",
        userEmail: actor?.email || "",
        userRole: actor?.userRole,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
    });
    return value;
}

export async function setOnboardingExempt(employeeId: string, exempt: boolean) {
    const res = await Employee.updateOne({ _id: employeeId }, { $set: { onboardingExempt: !!exempt } });
    return res.matchedCount > 0;
}

// ─── Directory & dashboard ───────────────────────────────────────────

export async function getDirectory() {
    const [employees, profiles] = await Promise.all([
        Employee.find({ isDeleted: { $ne: true } }).select(EMP_PUBLIC).sort({ firstName: 1 }).lean(),
        EmployeePrivateProfile.find({}).select("-changeLog").lean(),
    ]);
    const byEmp = new Map((profiles as any[]).map((p) => [String(p.employeeId), p]));
    const shiftMap = await getCurrentShiftMap((employees as any[]).map((e) => String(e._id)));
    const hrDoc = await getHrAccessDoc();
    const hrIds = new Set(hrDoc.members.map((m) => String(m.employeeId)));

    return (employees as any[]).map((e) => {
        const p = byEmp.get(String(e._id));
        const shift: any = shiftMap.get(String(e._id));
        return {
            employee: e,
            phone: p?.phone || null,
            onboardingStatus: trackerStatus(p?.onboarding, !!e.onboardingExempt),
            submittedAt: p?.onboarding?.submittedAt || null,
            deadlineAt: isOnboardingInitiated(p?.onboarding) ? p?.onboarding?.deadlineAt || null : null,
            initiatedAt: p?.onboarding?.initiatedAt || null,
            startedAt: p?.onboarding?.startedAt || null,
            currentStep: p?.onboarding?.currentStep || 0,
            lastActivityAt: p?.onboarding?.status === "draft" ? p?.updatedAt || null : null,
            lastNudgedAt: p?.onboarding?.lastNudgedAt || null,
            nudgeCount: p?.onboarding?.nudgeCount || 0,
            overdue: onboardingState(p?.onboarding, !!e.onboardingExempt).overdue,
            deferCount: p?.onboarding?.deferCount || 0,
            completion: computeCompletion(p || {}, e),
            shift: shift ? { _id: shift._id, name: shift.name, code: shift.code, color: shift.color, startTime: shift.startTime, endTime: shift.endTime } : null,
            isHrAccess: hrIds.has(String(e._id)) || hasExactRole(e.userRole, "super developer"),
        };
    });
}

export async function getHrDashboard() {
    const directory = await getDirectory();
    const now = moment.tz(TZ);
    const todayStart = now.clone().startOf("day");

    const funnel = { not_initiated: 0, not_started: 0, draft: 0, submitted: 0, exempt: 0 } as Record<string, number>;
    const missingByField: Record<string, number> = {};
    for (const d of directory) {
        funnel[d.onboardingStatus] = (funnel[d.onboardingStatus] || 0) + 1;
        if (!["exempt", "not_initiated"].includes(d.onboardingStatus)) for (const m of d.completion.missing) missingByField[m.label] = (missingByField[m.label] || 0) + 1;
    }

    const within = (date: any, days: number) => {
        if (!date) return null;
        const d = moment.tz(date, TZ);
        let next = d.clone().year(now.year());
        if (next.isBefore(todayStart)) next.add(1, "year");
        const diff = next.diff(todayStart, "days");
        return diff <= days ? { next: next.toDate(), inDays: diff, years: next.year() - d.year() } : null;
    };

    const birthdays: any[] = [];
    const anniversaries: any[] = [];
    const probation: any[] = [];
    let joinersThisMonth = 0;
    for (const { employee: e } of directory) {
        const b = within(e.dateOfBirth, 30);
        if (b) birthdays.push({ employee: e, ...b });
        const a = within(e.dateOfJoining, 30);
        if (a && a.years > 0) anniversaries.push({ employee: e, ...a });
        // probation: see below (same rules as the HR Probation board)
        if (e.dateOfJoining && moment.tz(e.dateOfJoining, TZ).isSame(now, "month")) joinersThisMonth++;
    }
    {
        // Probation ending in the next 30 days, or ended without a decision (HR Probation board rules).
        const { probationState } = await import("./coreHr/probationRules");
        const months = Number((await getHrSettings())?.probationDefaultMonths ?? 6);
        const extra: any[] = await Employee.find({ isDeleted: { $ne: true }, employmentStatus: { $ne: "exited" } }).select("dateOfJoining dateOfConfirmation probationEndDate confirmationStatus").lean();
        const byId = new Map(directory.map((d: any) => [String(d.employee._id), d.employee]));
        for (const x of extra) {
            const st = probationState(x, months);
            const e = byId.get(String(x._id));
            if (!e || !st.end || !["due_soon", "overdue"].includes(st.phase)) continue;
            probation.push({ employee: e, date: st.end, inDays: st.daysLeft, overdue: st.phase === "overdue" });
        }
    }
    birthdays.sort((x, y) => x.inDays - y.inDays);
    anniversaries.sort((x, y) => x.inDays - y.inDays);
    probation.sort((x, y) => x.inDays - y.inDays);

    const attendanceToday = await AttendanceRecord.aggregate([
        { $match: { date: { $gte: todayStart.toDate(), $lt: todayStart.clone().add(1, "day").toDate() } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);

    const byDept: Record<string, number> = {};
    for (const { employee: e } of directory) byDept[e.department || "Unassigned"] = (byDept[e.department || "Unassigned"] || 0) + 1;

    return {
        headcount: directory.length,
        joinersThisMonth,
        funnel,
        avgCompletion: directory.length ? Math.round(directory.reduce((s, d) => s + d.completion.percent, 0) / directory.length) : 0,
        missingByField: Object.entries(missingByField).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
        birthdays: birthdays.slice(0, 8),
        anniversaries: anniversaries.slice(0, 8),
        probation,
        attendanceToday: Object.fromEntries((attendanceToday as any[]).map((r) => [r._id, r.count])),
        byDepartment: Object.entries(byDept).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        byShift: Object.values(
            directory.reduce((acc: any, d) => {
                const k = d.shift?.name || "Default";
                acc[k] = acc[k] || { name: k, color: d.shift?.color, count: 0 };
                acc[k].count++;
                return acc;
            }, {})
        ),
    };
}

/** Remind employees to finish onboarding — only people whose onboarding is initiated and still open. */
export async function nudgeOnboarding(employeeIds: string[]) {
    const wanted = [...new Set((employeeIds || []).map(String).filter((i) => mongoose.isValidObjectId(i)))];
    const [emps, profiles]: [any[], any[]] = await Promise.all([
        Employee.find({ _id: { $in: wanted }, isDeleted: { $ne: true } }).select("onboardingExempt").lean(),
        EmployeePrivateProfile.find({ employeeId: { $in: wanted } }).select("employeeId onboarding").lean(),
    ]);
    const byEmp = new Map(profiles.map((p) => [String(p.employeeId), p]));
    const ids = emps.filter((e) => onboardingState(byEmp.get(String(e._id))?.onboarding, !!e.onboardingExempt).pending).map((e) => String(e._id));
    if (ids.length) {
        await EmployeePrivateProfile.updateMany({ employeeId: { $in: ids } }, { $set: { "onboarding.lastNudgedAt": new Date() }, $inc: { "onboarding.nudgeCount": 1 } });
    }
    await Promise.all(
        ids.map((id) =>
            createNotification({
                userId: id,
                type: "system",
                title: "👋 Please complete your onboarding profile",
                message: "It takes about 10 minutes and saves as you go.",
                metadata: { type: "hr_onboarding_nudge", link: "/onboarding" },
            }).catch(() => undefined)
        )
    );
    return { notified: ids.length, skipped: wanted.length - ids.length };
}

// ─── Initiate / withdraw (HR) ────────────────────────────────────────

export const MAX_BATCH = 500;
type SkipReason = "not_found" | "exempt" | "completed" | "not_initiated" | "already_started";
const SKIP_LABEL: Record<SkipReason, string> = {
    not_found: "Employee not found or removed",
    exempt: "Exempt from onboarding",
    completed: "Already completed",
    not_initiated: "Onboarding wasn't initiated",
    already_started: "Already started — can't withdraw",
};

/** "YYYY-MM-DD" (IST) → end of that day; must be today…180 days ahead. */
function parseDeadline(input: any, graceDays: number): Date {
    const today = moment.tz(TZ).startOf("day");
    const m = input ? moment.tz(String(input).slice(0, 10), "YYYY-MM-DD", true, TZ) : today.clone().add(graceDays, "days");
    if (!m.isValid()) throw new HrError("Pick a valid deadline.", 400, "deadline");
    if (m.isBefore(today)) throw new HrError("The deadline can't be in the past.", 400, "deadline");
    if (m.diff(today, "days") > 180) throw new HrError("Pick a deadline within the next 6 months.", 400, "deadline");
    return m.endOf("day").toDate();
}

/**
 * HR starts onboarding for one or many people. Each person gets an in-app
 * notification and an email with the deadline; from then on they're prompted
 * by the app and reminded by the cron (3 days, 1 day, due). Re-initiating
 * someone who hasn't finished re-sends the invite with the new deadline.
 */
export async function initiateOnboarding(employeeIds: string[], opts: { deadline?: string; note?: string; sendEmail?: boolean }, actor: any) {
    const ids = [...new Set((employeeIds || []).map(String).filter((i) => mongoose.isValidObjectId(i)))];
    if (!ids.length) throw new HrError("Select at least one employee.", 400);
    if (ids.length > MAX_BATCH) throw new HrError(`You can initiate up to ${MAX_BATCH} people at once.`, 400);
    const { onboardingGraceDays } = await getHrSettings();
    const deadline = parseDeadline(opts.deadline, onboardingGraceDays ?? 7);
    const note = String(opts.note || "").trim().slice(0, 1000);

    const [emps, profiles]: [any[], any[]] = await Promise.all([
        Employee.find({ _id: { $in: ids }, isDeleted: { $ne: true } }).select("firstName lastName email onboardingExempt").lean(),
        EmployeePrivateProfile.find({ employeeId: { $in: ids } }).select("employeeId onboarding").lean(),
    ]);
    const empById = new Map(emps.map((e) => [String(e._id), e]));
    const profById = new Map(profiles.map((p) => [String(p.employeeId), p]));

    const initiated: any[] = [];
    const reinvited: any[] = [];
    const skipped: { employeeId: string; name: string; reason: SkipReason; label: string }[] = [];
    const now = new Date();
    const ops: any[] = [];

    for (const id of ids) {
        const e = empById.get(id);
        const name = e ? `${e.firstName || ""} ${e.lastName || ""}`.trim() : "";
        const skip = (reason: SkipReason) => skipped.push({ employeeId: id, name, reason, label: SKIP_LABEL[reason] });
        if (!e) { skip("not_found"); continue; }
        if (e.onboardingExempt) { skip("exempt"); continue; }
        const ob = profById.get(id)?.onboarding;
        if (ob?.status === "submitted") { skip("completed"); continue; }

        const again = isOnboardingInitiated(ob);
        (again ? reinvited : initiated).push(e);
        const set: any = {
            "onboarding.deadlineAt": deadline,
            "onboarding.remindedFor": [],
            "onboarding.initiatedBy": actor?._id || null,
            "onboarding.initiationNote": note,
        };
        // Keep the original start date on re-invites; clear a stale snooze so the new deadline applies.
        if (!ob?.initiatedAt) set["onboarding.initiatedAt"] = now;
        ops.push({
            updateOne: {
                filter: { employeeId: new mongoose.Types.ObjectId(id) },
                update: {
                    $set: set,
                    $unset: { "onboarding.deferredAt": "" },
                    $inc: { "onboarding.inviteCount": 1 },
                    $setOnInsert: { employeeId: new mongoose.Types.ObjectId(id), officialEmail: e.email },
                    $push: { changeLog: { at: now, by: actor?._id, fields: ["onboarding.initiated"], note: `${again ? "Re-invited" : "Initiated"} by HR · due ${moment.tz(deadline, TZ).format("D MMM YYYY")}` } },
                },
                upsert: true,
            },
        });
    }
    if (ops.length) await EmployeePrivateProfile.bulkWrite(ops, { ordered: false });

    // Tell each person — in-app always, email unless turned off.
    const dueText = moment.tz(deadline, TZ).format("dddd, D MMM YYYY");
    const actorName = `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "HR";
    const people = [...initiated, ...reinvited];
    let emailed = 0;
    await Promise.all(people.map(async (e) => {
        await createNotification({
            userId: String(e._id), type: "system",
            title: "📋 Please complete your onboarding profile",
            message: `HR has started your onboarding. Please finish it by ${moment.tz(deadline, TZ).format("D MMM")}. It takes about 10 minutes and saves as you go.${note ? ` Note from HR: ${note.slice(0, 200)}` : ""}`,
            metadata: { type: "hr_onboarding_initiated", link: "/onboarding" },
        }).catch(() => undefined);
        if (opts.sendEmail !== false && e.email) {
            const r = await sendMail({
                to: [e.email],
                subject: "Action needed: complete your ProSync onboarding profile",
                html: renderEmailShell({
                    title: "Complete your onboarding profile",
                    bodyHtml: `<p>Hi ${escapeHtml(e.firstName || "")},</p>
<p>${escapeHtml(actorName)} from HR has started your onboarding on ProSync. Please fill in your profile — contact details, emergency contacts, ID and bank details, experience and skills.</p>
${note ? `<p style="padding:12px 14px;background:#f8fafc;border-left:3px solid #2563eb;border-radius:6px;"><b>Note from HR:</b><br/>${escapeHtml(note).replace(/\n/g, "<br/>")}</p>` : ""}
<p>Please finish by <b>${dueText}</b>. It takes about 10 minutes, and you can save and finish later.</p>
${APP_URL ? `<p><a href="${APP_URL}/onboarding" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600;">Start onboarding →</a></p>` : "<p>Open ProSync — you'll be taken to the onboarding wizard.</p>"}
<p style="color:#64748b;font-size:12px;">Your ID numbers are encrypted and visible only to you and HR.</p>`,
                }),
            }).catch(() => ({ success: false }));
            if ((r as any)?.success) emailed++;
        }
        createAuditLog({
            entityType: "employee", entityId: String(e._id),
            entityName: `${e.firstName || ""} ${e.lastName || ""}`.trim(),
            action: "UPDATE",
            actionDescription: `HR ${reinvited.includes(e) ? "re-sent" : "initiated"} onboarding · due ${dueText}`,
            userId: actor?._id,
            userName: actorName,
            userEmail: actor?.email || "",
            userRole: actor?.userRole,
        }).catch(() => undefined);
    }));

    return { initiated: initiated.length, reinvited: reinvited.length, emailed, skipped, deadline };
}

/** Undo an initiation for people who haven't started yet (e.g. selected by mistake). */
export async function withdrawOnboarding(employeeIds: string[], actor: any) {
    const ids = [...new Set((employeeIds || []).map(String).filter((i) => mongoose.isValidObjectId(i)))];
    if (!ids.length) throw new HrError("Select at least one employee.", 400);
    if (ids.length > MAX_BATCH) throw new HrError(`You can withdraw up to ${MAX_BATCH} people at once.`, 400);
    const [emps, profiles]: [any[], any[]] = await Promise.all([
        Employee.find({ _id: { $in: ids } }).select("firstName lastName").lean(),
        EmployeePrivateProfile.find({ employeeId: { $in: ids } }).select("employeeId onboarding").lean(),
    ]);
    const nameOf = new Map(emps.map((e) => [String(e._id), `${e.firstName || ""} ${e.lastName || ""}`.trim()]));
    const profById = new Map(profiles.map((p) => [String(p.employeeId), p]));
    const ok: string[] = [];
    const skipped: { employeeId: string; name: string; reason: SkipReason; label: string }[] = [];
    for (const id of ids) {
        const ob = profById.get(id)?.onboarding;
        const reason: SkipReason | null = !nameOf.has(id) ? "not_found"
            : ob?.status === "submitted" ? "completed"
                : ob?.status === "draft" ? "already_started"
                    : !ob?.initiatedAt ? "not_initiated" : null;
        if (reason) skipped.push({ employeeId: id, name: nameOf.get(id) || "", reason, label: SKIP_LABEL[reason] });
        else ok.push(id);
    }
    if (ok.length) {
        await EmployeePrivateProfile.updateMany(
            { employeeId: { $in: ok }, "onboarding.status": "not_started" },
            {
                $set: { "onboarding.initiatedAt": null, "onboarding.initiatedBy": null, "onboarding.remindedFor": [] },
                $unset: { "onboarding.deadlineAt": "", "onboarding.deferredAt": "", "onboarding.firstPromptedAt": "", "onboarding.initiationNote": "" },
                $push: { changeLog: { at: new Date(), by: actor?._id, fields: ["onboarding.withdrawn"], note: "Onboarding initiation withdrawn by HR" } },
            }
        );
    }
    return { withdrawn: ok.length, skipped };
}

export { isHrAccessMember, isHrUser };
export type { IEmployeePrivateProfile };
