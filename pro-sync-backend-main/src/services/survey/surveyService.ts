import mongoose from "mongoose";
import moment from "moment-timezone";
import Employee from "../../models/employeeModel/employee.model";
import { SurveyAccess, SurveyTemplate, Survey, SurveyAssignment, SurveyResponse } from "../../models/surveyModel/survey.models";
import { createNotification } from "../notificationService";
import { createAuditLog } from "../auditLogService";
import { sendMail, renderEmailShell } from "../mailer";
import { encrypt, decrypt, isPiiKeyConfigured } from "../../utils/fieldCrypto";
import { SYSTEM_TEMPLATES } from "./seed";
import { cleanAnswers, progressOf, validateSubmission, sanitizeTemplate, checkPairs, computeInsights, questionsOf, Answers, LOW_SAMPLE } from "./logic";
import { parsePeriod, periodLabel, summariesFor, toContext, CoWorkError } from "./coWork";
import { resolvePairs } from "./routing";
import { ensureHealthy } from "./repair";
import { findPeriodConflicts } from "./admin";

/**
 * 360° Survey service. Anonymity rules:
 *  - SurveyResponse holds answers with NO rater/assignment reference, a random id
 *    and a day-only date; the assignment's draft is erased on submit.
 *  - No API returns response data together with a rater.
 */

const IST = "Asia/Kolkata";
const APP_URL = (process.env.FRONTEND_URL || process.env.APP_URL || "").replace(/\/$/, "");

export class SurveyError extends Error {
    constructor(message: string, public status = 400, public fields?: Record<string, string>) { super(message); }
}

const nameOf = (e: any) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || e?.email || "—";
const isSuperDev = (u: any) => String(u?.userRole || "").toLowerCase() === "super developer";
/** Super Admin = "Super" or "Super Developer". Only they see, restore or delete cancelled surveys. */
export const isSuperAdmin = (u: any) => ["super", "super developer"].includes(String(u?.userRole || "").toLowerCase());
const dayIST = (d: Date = new Date()) => moment.tz(d, IST).startOf("day").toDate();
const oid = (id: any) => { if (!mongoose.isValidObjectId(id)) throw new SurveyError("Invalid id.", 400); return new mongoose.Types.ObjectId(String(id)); };
const audit = (user: any, action: string, entityId: any, description: string, entityName?: string) =>
    createAuditLog({
        entityType: "other", entityId, entityName, action: action as any, actionDescription: description,
        userId: user?._id, userName: nameOf(user), userEmail: user?.email || "", userRole: user?.userRole,
    }).catch(() => undefined);

// ═══════════════════════════════════════════════════════════════════════
// Access
// ═══════════════════════════════════════════════════════════════════════
export async function getAccessDoc() {
    let doc: any = await SurveyAccess.findOne({ key: "survey-access" });
    if (!doc) doc = await SurveyAccess.create({ key: "survey-access", members: [] });
    return doc;
}

export async function isSurveyManager(user: any): Promise<boolean> {
    if (!user) return false;
    if (isSuperDev(user)) return true;
    const doc: any = await SurveyAccess.findOne({ key: "survey-access", "members.employeeId": user._id }).select("_id").lean();
    return !!doc;
}

export async function listAccess() {
    const doc: any = await getAccessDoc();
    await doc.populate("members.employeeId", "firstName lastName email designation department color initials isDeleted");
    await doc.populate("members.addedBy", "firstName lastName");
    return doc.members.filter((m: any) => m.employeeId && !m.employeeId.isDeleted);
}

export async function addAccess(employeeIds: string[], actor: any) {
    const doc: any = await getAccessDoc();
    const have = new Set(doc.members.map((m: any) => String(m.employeeId)));
    const add = [...new Set((employeeIds || []).map(String))].filter((id) => mongoose.isValidObjectId(id) && !have.has(id));
    for (const id of add) doc.members.push({ employeeId: id, addedBy: actor?._id, addedAt: new Date() });
    await doc.save();
    if (add.length) {
        audit(actor, "SURVEY_ACCESS_CHANGED", doc._id, `Gave 360° Survey access to ${add.length} user(s)`);
        await Promise.all(add.map((id) => createNotification({ userId: id, type: "system", title: "📋 360° Survey access", message: "You can now create forms and launch 360° surveys.", metadata: { type: "survey_access", link: "/survey" } }).catch(() => undefined)));
    }
    return add.length;
}

export async function removeAccess(employeeId: string, actor: any) {
    const doc: any = await getAccessDoc();
    doc.members = doc.members.filter((m: any) => String(m.employeeId) !== String(employeeId));
    await doc.save();
    audit(actor, "SURVEY_ACCESS_CHANGED", doc._id, `Removed 360° Survey access from a user`);
}

async function managerIds(): Promise<string[]> {
    const [doc, devs] = await Promise.all([
        SurveyAccess.findOne({ key: "survey-access" }).lean() as any,
        Employee.find({ isDeleted: { $ne: true }, userRole: { $regex: /^super developer$/i } }).select("_id").lean(),
    ]);
    return [...new Set([...(doc?.members || []).map((m: any) => String(m.employeeId)), ...(devs as any[]).map((e) => String(e._id))])];
}

// ═══════════════════════════════════════════════════════════════════════
// Templates (forms)
// ═══════════════════════════════════════════════════════════════════════
let seeding: Promise<void> | null = null;
export function ensureSeed(): Promise<void> {
    if (!seeding) {
        seeding = (async () => {
            for (const t of SYSTEM_TEMPLATES) {
                if (await SurveyTemplate.exists({ systemKey: t.systemKey })) continue;
                await SurveyTemplate.create({ ...t, seriesId: new mongoose.Types.ObjectId(), version: 1, isLatest: true, status: "active" });
            }
        })().catch((e) => { seeding = null; throw e; });
    }
    return seeding;
}

export async function listTemplates(includeArchived = false) {
    await ensureSeed();
    const q: any = { isLatest: true };
    if (!includeArchived) q.status = "active";
    const list: any[] = await SurveyTemplate.find(q).sort({ systemKey: -1, name: 1 }).lean();
    // Usage per form series — single-form surveys and every form an auto survey froze.
    const svs: any[] = await Survey.find({}).select("status templateId formTemplateIds").lean();
    const tids = [...new Set(svs.flatMap((x) => [x.templateId, ...(x.formTemplateIds || [])]).filter(Boolean).map(String))];
    const seriesOf = new Map(((await SurveyTemplate.find({ _id: { $in: tids } }).select("seriesId").lean()) as any[]).map((t) => [String(t._id), String(t.seriesId)]));
    const bySeries = new Map<string, { surveys: number; live: number }>();
    for (const x of svs) {
        const series = new Set([x.templateId, ...(x.formTemplateIds || [])].filter(Boolean).map((id: any) => seriesOf.get(String(id))).filter(Boolean) as string[]);
        for (const sid of series) { const u = bySeries.get(sid) || { surveys: 0, live: 0 }; u.surveys++; if (x.status === "live") u.live++; bySeries.set(sid, u); }
    }
    return list.map((t) => ({
        ...t,
        questionCount: questionsOf(t).length,
        ratingCount: questionsOf(t).filter((q) => q.type === "rating").length,
        surveys: bySeries.get(String(t.seriesId))?.surveys || 0,
        liveSurveys: bySeries.get(String(t.seriesId))?.live || 0,
    }));
}

export async function getTemplate(id: string) {
    const t: any = await SurveyTemplate.findById(oid(id)).lean();
    if (!t) throw new SurveyError("Form not found.", 404);
    const versions = await SurveyTemplate.find({ seriesId: t.seriesId }).select("version isLatest updatedAt").sort({ version: -1 }).lean();
    const used = await Survey.exists({ $or: [{ templateId: t._id }, { formTemplateIds: t._id }], status: { $ne: "draft" } });
    return { template: t, versions, usedByLaunched: !!used };
}

export async function saveTemplate(id: string | null, body: any, actor: any) {
    const v = sanitizeTemplate(body);
    if (!v.ok) throw new SurveyError(v.errors[0], 400, { form: v.errors.join(" ") });
    if (!id) {
        const t = await SurveyTemplate.create({ ...v.clean, seriesId: new mongoose.Types.ObjectId(), version: 1, isLatest: true, createdBy: actor?._id, updatedBy: actor?._id });
        audit(actor, "SURVEY_TEMPLATE_SAVED", t._id, `Created 360° form “${v.clean.name}”`, v.clean.name);
        return t;
    }
    const cur: any = await SurveyTemplate.findById(oid(id));
    if (!cur) throw new SurveyError("Form not found.", 404);
    const usedByLaunched = await Survey.exists({ $or: [{ templateId: cur._id }, { formTemplateIds: cur._id }], status: { $ne: "draft" } });
    if (usedByLaunched) {
        // Launched surveys keep their snapshot; still start a new version so history stays exact.
        cur.isLatest = false;
        await cur.save();
        const next = await SurveyTemplate.create({ ...v.clean, seriesId: cur.seriesId, systemKey: cur.systemKey, version: cur.version + 1, isLatest: true, createdBy: actor?._id, updatedBy: actor?._id });
        audit(actor, "SURVEY_TEMPLATE_SAVED", next._id, `Saved 360° form “${v.clean.name}” as version ${next.version}`, v.clean.name);
        return next;
    }
    Object.assign(cur, v.clean, { updatedBy: actor?._id });
    await cur.save();
    audit(actor, "SURVEY_TEMPLATE_SAVED", cur._id, `Updated 360° form “${v.clean.name}”`, v.clean.name);
    return cur;
}

export async function duplicateTemplate(id: string, actor: any) {
    const t: any = await SurveyTemplate.findById(oid(id)).lean();
    if (!t) throw new SurveyError("Form not found.", 404);
    const { _id, seriesId, systemKey, version, isLatest, createdAt, updatedAt, ...rest } = t;
    return SurveyTemplate.create({ ...rest, name: `${t.name} (copy)`.slice(0, 150), seriesId: new mongoose.Types.ObjectId(), version: 1, isLatest: true, status: "active", createdBy: actor?._id, updatedBy: actor?._id });
}

export async function setTemplateStatus(id: string, status: "active" | "archived") {
    const t = await SurveyTemplate.findByIdAndUpdate(oid(id), { $set: { status } }, { new: true });
    if (!t) throw new SurveyError("Form not found.", 404);
    return t;
}

// ═══════════════════════════════════════════════════════════════════════
// Surveys (manager side)
// ═══════════════════════════════════════════════════════════════════════
const snapPerson = (e: any) => ({ name: nameOf(e), designation: e?.designation || "", department: e?.department || "", color: e?.color || "", initials: e?.initials || "" });
const endOfDay = (d: string | Date) => moment.tz(typeof d === "string" ? d.slice(0, 10) : d, IST).endOf("day").toDate();
const startOfDay = (d: string | Date) => moment.tz(typeof d === "string" ? d.slice(0, 10) : d, IST).startOf("day").toDate();

/** The form a pair fills: the survey's single form, or the pair's own form in auto mode. */
export function formOf(s: any, templateId?: any) {
    if (s?.formMode === "auto") return (templateId && s.formSnapshots?.[String(templateId)]) || null;
    return s?.templateSnapshot || null;
}
/** Frozen copy of a form by id (archived forms allowed — a manager may have picked one before archiving). */
async function snapshotOf(templateId: any) {
    const t: any = await SurveyTemplate.findById(oid(templateId)).lean();
    if (!t) return null;
    const { createdAt, updatedAt, createdBy, updatedBy, isLatest, status, ...snap } = t;
    return snap;
}
/** auto mode: make sure every form in `ids` has a frozen copy on the survey. */
async function ensureSnapshots(s: any, ids: string[]) {
    s.formSnapshots = s.formSnapshots || {};
    let changed = false;
    for (const id of [...new Set(ids.filter(Boolean).map(String))]) {
        if (s.formSnapshots[id]) continue;
        const snap = await snapshotOf(id);
        if (snap) { s.formSnapshots[id] = snap; changed = true; }
    }
    s.formTemplateIds = Object.keys(s.formSnapshots).map((x) => new mongoose.Types.ObjectId(x));
    if (changed) s.markModified("formSnapshots");
}
/**
 * Set each not-yet-started pair's form.
 * single → the survey's form. auto → manual picks win, others are resolved from designations.
 * `manual` (key "rater|subject" → templateId) is authoritative when given; otherwise existing manual picks are kept.
 * Pairs someone has started keep their form (their answers belong to it).
 */
async function applyForms(s: any, manual?: Map<string, string>) {
    const list: any[] = await SurveyAssignment.find({ surveyId: s._id, status: { $ne: "submitted" } }).select("raterId subjectId templateId formSource progress status").lean();
    const editable = list.filter((a) => !(a.progress > 0) && a.status !== "in_progress");
    if (!editable.length) return;
    const ops: any[] = [];
    if (s.formMode !== "auto") {
        const name = s.templateSnapshot?.name || "";
        for (const a of editable) ops.push({ updateOne: { filter: { _id: a._id }, update: { $set: { templateId: s.templateId, formName: name, formSource: "single" } } } });
    } else {
        const key = (a: any) => `${a.raterId}|${a.subjectId}`;
        const manualOf = (a: any) => (manual ? manual.get(key(a)) : a.formSource === "manual" ? String(a.templateId || "") : "") || "";
        const manualIds = [...new Set(editable.map(manualOf).filter(Boolean))].filter((x) => mongoose.isValidObjectId(x));
        const names = new Map(((await SurveyTemplate.find({ _id: { $in: manualIds } }).select("name").lean()) as any[]).map((t) => [String(t._id), t.name]));
        const toResolve = editable.filter((a) => !names.has(manualOf(a)));
        const resolved = toResolve.length ? await resolvePairs(toResolve.map((a) => ({ raterId: String(a.raterId), subjectId: String(a.subjectId) }))) : new Map();
        for (const a of editable) {
            const m = manualOf(a);
            if (names.has(m)) { ops.push({ updateOne: { filter: { _id: a._id }, update: { $set: { templateId: m, formName: names.get(m), formSource: "manual" } } } }); continue; }
            const r = resolved.get(key(a));
            ops.push({ updateOne: { filter: { _id: a._id }, update: { $set: { templateId: r?.templateId || null, formName: r?.formName || "", formSource: r?.source || "closest" } } } });
        }
    }
    if (ops.length) await SurveyAssignment.bulkWrite(ops, { ordered: false });
}

/** Validate { from, to, preset?, label? } → stored rating period. */
function readPeriod(input: any) {
    if (!input || (!input.from && !input.to)) return null;
    try {
        const p = parsePeriod(input.from, input.to);
        return { from: p.from, to: p.to, preset: String(input.preset || "custom").slice(0, 30), label: String(input.label || "").trim().slice(0, 60) || periodLabel(p.from, p.to) };
    } catch (e: any) {
        throw new SurveyError(e instanceof CoWorkError ? e.message : "Choose a valid rating period.", 400, { ratingPeriod: "Invalid" });
    }
}
/** Rating period as sent to the client. */
export const periodOut = (s: any) => (s?.ratingPeriod?.from && s?.ratingPeriod?.to
    ? { from: s.ratingPeriod.from, to: s.ratingPeriod.to, preset: s.ratingPeriod.preset || "custom", label: s.ratingPeriod.label || periodLabel(s.ratingPeriod.from, s.ratingPeriod.to) }
    : null);
/** Freeze shared-work context onto assignments (all, or the given ids). Returns how many have no shared tasks. */
async function freezeContext(s: any, assignmentIds?: any[]) {
    const period = periodOut(s);
    if (!period) return { computed: 0, noSharedWork: 0 };
    const q: any = { surveyId: s._id };
    if (assignmentIds) q._id = { $in: assignmentIds };
    const list: any[] = await SurveyAssignment.find(q).select("raterId subjectId").lean();
    if (!list.length) return { computed: 0, noSharedWork: 0 };
    const sums = await summariesFor({ from: new Date(period.from), to: new Date(period.to) }, list.map((a) => ({ raterId: String(a.raterId), subjectId: String(a.subjectId) })));
    let none = 0;
    const ops = list.map((a) => {
        const sum = sums.get(`${a.raterId}|${a.subjectId}`) || null;
        if (!sum?.sharedTasks) none++;
        return { updateOne: { filter: { _id: a._id }, update: { $set: { context: toContext({ from: new Date(period.from), to: new Date(period.to) }, sum) } } } };
    });
    await SurveyAssignment.bulkWrite(ops as any, { ordered: false });
    return { computed: list.length, noSharedWork: none };
}

async function counts(surveyIds: any[]) {
    const agg = await SurveyAssignment.aggregate([
        { $match: { surveyId: { $in: surveyIds } } },
        { $group: { _id: { s: "$surveyId", st: "$status" }, n: { $sum: 1 } } },
    ]);
    const out = new Map<string, any>();
    for (const a of agg) {
        const k = String(a._id.s);
        const c = out.get(k) || { total: 0, pending: 0, in_progress: 0, submitted: 0, excused: 0 };
        c[a._id.st] = a.n;
        c.total += a.n;
        out.set(k, c);
    }
    for (const c of out.values()) {
        const expected = c.total - c.excused;
        c.completion = expected ? Math.round((c.submitted / expected) * 100) : 0;
    }
    return out;
}

export async function listSurveys(status?: string, user?: any) {
    const q: any = {};
    if (status && status !== "all") q.status = status;
    // Cancelled surveys are visible to Super Admins only.
    if (!isSuperAdmin(user)) q.status = status && status !== "all" && status !== "cancelled" ? status : status === "cancelled" ? "__none__" : { $ne: "cancelled" };
    const surveys: any[] = await Survey.find(q).select("-templateSnapshot -formSnapshots").populate("createdBy", "firstName lastName").sort({ status: 1, endAt: 1, createdAt: -1 }).limit(300).lean();
    const c = await counts(surveys.map((s) => s._id));
    // Who rates in each survey, and which forms — shown on the list so identical titles are easy to tell apart.
    const raterAgg: any[] = await SurveyAssignment.aggregate([
        { $match: { surveyId: { $in: surveys.map((x) => x._id) } } },
        { $group: { _id: { s: "$surveyId", r: "$raterId" }, name: { $first: "$rater.name" }, n: { $sum: 1 }, forms: { $addToSet: "$formName" } } },
        { $sort: { n: -1 } },
    ]);
    const ratersBy = new Map<string, { names: string[]; count: number; forms: Set<string> }>();
    for (const x of raterAgg) {
        const k = String(x._id.s);
        const cur = ratersBy.get(k) || { names: [], count: 0, forms: new Set<string>() };
        cur.count++;
        if (cur.names.length < 6) cur.names.push(x.name || "—");
        for (const f of x.forms || []) if (f) cur.forms.add(f);
        ratersBy.set(k, cur);
    }
    const resp = new Map(((await SurveyResponse.aggregate([{ $match: { surveyId: { $in: surveys.map((x) => x._id) } } }, { $group: { _id: "$surveyId", n: { $sum: 1 } } }])) as any[]).map((r) => [String(r._id), r.n]));
    const tplNames = new Map(((await SurveyTemplate.find({ _id: { $in: surveys.map((s) => s.templateId) } }).select("name").lean()) as any[]).map((t) => [String(t._id), t.name]));
    const now = Date.now();
    return surveys.map((s) => {
        const cc = c.get(String(s._id)) || { total: 0, pending: 0, in_progress: 0, submitted: 0, excused: 0, completion: 0 };
        return {
            ...s,
            responses: resp.get(String(s._id)) || 0,
            raters: { count: ratersBy.get(String(s._id))?.count || 0, names: ratersBy.get(String(s._id))?.names || [] },
            forms: [...(ratersBy.get(String(s._id))?.forms || [])],
            formName: s.formMode === "auto" ? `Automatic by designation${s.formTemplateIds?.length ? ` · ${s.formTemplateIds.length} form${s.formTemplateIds.length === 1 ? "" : "s"}` : ""}` : tplNames.get(String(s.templateId)) || "",
            counts: cc,
            overdue: s.status === "live" && new Date(s.endAt).getTime() < now ? cc.pending + cc.in_progress : 0,
            daysLeft: Math.ceil((new Date(s.endAt).getTime() - now) / 864e5),
        };
    });
}

export async function getSurvey(id: string) {
    const s: any = await Survey.findById(oid(id)).populate("createdBy", "firstName lastName").lean();
    if (!s) throw new SurveyError("Survey not found.", 404);
    const [assignments, c] = await Promise.all([
        SurveyAssignment.find({ surveyId: s._id }).select("-draft -context.tasks").sort({ "rater.name": 1, "subject.name": 1 }).lean(),
        counts([s._id]),
    ]);
    const forms = new Map<string, { templateId: string; name: string; pairs: number; closest: number; manual: number }>();
    for (const a of assignments as any[]) {
        const k = String(a.templateId || "none");
        const f = forms.get(k) || { templateId: k, name: a.formName || (k === "none" ? "No form" : ""), pairs: 0, closest: 0, manual: 0 };
        f.pairs++;
        if (a.formSource === "closest") f.closest++;
        if (a.formSource === "manual") f.manual++;
        forms.set(k, f);
    }
    const { formSnapshots, ...light } = s;
    return { survey: light, forms: [...forms.values()].sort((a, b) => b.pairs - a.pairs), assignments, counts: c.get(String(s._id)) || { total: 0, pending: 0, in_progress: 0, submitted: 0, excused: 0, completion: 0 } };
}

async function loadTemplateSnapshot(templateId: any) {
    const t: any = await SurveyTemplate.findById(oid(templateId)).lean();
    if (!t || t.status === "archived") throw new SurveyError("Choose an active form.", 400);
    const { createdAt, updatedAt, createdBy, updatedBy, isLatest, status, ...snap } = t;
    return { t, snap };
}

export async function createSurvey(body: any, actor: any) {
    const title = String(body.title || "").trim();
    if (!title) throw new SurveyError("Give the survey a title.", 400, { title: "Required" });
    if (!body.endAt) throw new SurveyError("Choose an end date.", 400, { endAt: "Required" });
    const formMode = body.formMode === "auto" ? "auto" : "single";
    const { t, snap } = formMode === "auto" && !body.templateId ? { t: null as any, snap: undefined } : await loadTemplateSnapshot(body.templateId);
    const startAt = body.startAt ? startOfDay(body.startAt) : dayIST();
    const endAt = endOfDay(body.endAt);
    if (endAt < startAt) throw new SurveyError("The end date is before the start date.", 400, { endAt: "Before start" });
    const ratingPeriod = readPeriod(body.ratingPeriod);
    const s = await Survey.create({
        title, instructions: String(body.instructions || "").slice(0, 2000),
        formMode, ...(formMode === "single" ? { templateId: t._id, templateSnapshot: snap } : {}), startAt, endAt, ...(ratingPeriod ? { ratingPeriod } : {}),
        reminderPlan: Array.isArray(body.reminderPlan) ? body.reminderPlan.map(Number).filter((n: number) => Number.isInteger(n) && n >= -1 && n <= 30) : [3, 1, 0, -1],
        allowLate: !!body.allowLate, status: "draft", createdBy: actor?._id,
    });
    if (Array.isArray(body.pairs)) await setPairs(String(s._id), body.pairs, actor);
    return s;
}

export async function updateSurvey(id: string, body: any, actor: any) {
    const s: any = await Survey.findById(oid(id));
    if (!s) throw new SurveyError("Survey not found.", 404);
    if (["closed", "cancelled"].includes(s.status) && !body.reopen) throw new SurveyError("This survey is closed.", 409);
    if (body.title !== undefined) s.title = String(body.title).trim().slice(0, 150) || s.title;
    if (body.instructions !== undefined) s.instructions = String(body.instructions).slice(0, 2000);
    if (body.allowLate !== undefined) s.allowLate = !!body.allowLate;
    if (Array.isArray(body.reminderPlan)) s.reminderPlan = body.reminderPlan.map(Number).filter((n: number) => Number.isInteger(n) && n >= -1 && n <= 30);
    let formsChanged = false;
    if (s.status === "draft") {
        if (body.formMode && ["single", "auto"].includes(body.formMode) && body.formMode !== s.formMode) { s.formMode = body.formMode; formsChanged = true; }
        if (s.formMode === "single" && body.templateId && String(body.templateId) !== String(s.templateId)) {
            const { t, snap } = await loadTemplateSnapshot(body.templateId);
            s.templateId = t._id; s.templateSnapshot = snap; formsChanged = true;
        }
        if (s.formMode === "single" && !s.templateId) throw new SurveyError("Choose a form, or switch to automatic forms.", 400, { templateId: "Required" });
        if (body.startAt) s.startAt = startOfDay(body.startAt);
        if (body.ratingPeriod !== undefined) s.ratingPeriod = readPeriod(body.ratingPeriod) || undefined;
    } else if (body.ratingPeriod && JSON.stringify(readPeriod(body.ratingPeriod)?.from) !== JSON.stringify(s.ratingPeriod?.from)) {
        throw new SurveyError("The rating period is fixed once a survey is launched.", 409);
    }
    if (body.endAt) {
        const e = endOfDay(body.endAt);
        if (e < s.startAt) throw new SurveyError("The end date is before the start date.", 400);
        const extended = s.endAt && e > s.endAt;
        s.endAt = e;
        if (extended && s.status === "live") {
            audit(actor, "SURVEY_EXTENDED", s._id, `Extended “${s.title}” to ${moment.tz(e, IST).format("D MMM YYYY")}`, s.title);
            await notifyRaters(s, "pendingOnly", `⏳ Deadline extended: ${s.title}`, `You now have until ${moment.tz(e, IST).format("D MMM")} to submit.`);
        }
    }
    await s.save();
    if (formsChanged) await applyForms(s);
    return s;
}

/** Replace pairs (draft) or add/remove not-yet-submitted pairs (live). */
export async function setPairs(id: string, pairs: any[], actor: any) {
    const s: any = await Survey.findById(oid(id));
    if (!s) throw new SurveyError("Survey not found.", 404);
    if (["closed", "cancelled"].includes(s.status)) throw new SurveyError("This survey is closed.", 409);
    const { clean, rejected } = checkPairs(pairs);
    // Manual form picks (auto mode): { raterId, subjectId, templateId, manual: true }.
    const manual = new Map<string, string>();
    for (const p of pairs || []) if (p?.manual && p?.templateId && mongoose.isValidObjectId(p.templateId)) manual.set(`${p.raterId}|${p.subjectId}`, String(p.templateId));
    const ids = [...new Set(clean.flatMap((p) => [p.raterId, p.subjectId]))].filter((x) => mongoose.isValidObjectId(x));
    const emps: any[] = await Employee.find({ _id: { $in: ids }, isDeleted: { $ne: true } }).select("firstName lastName email designation department color initials").lean();
    const byId = new Map(emps.map((e) => [String(e._id), e]));
    const activeOnly = clean.filter((p) => byId.has(p.raterId) && byId.has(p.subjectId));
    const inactive = clean.length - activeOnly.length;

    const existing: any[] = await SurveyAssignment.find({ surveyId: s._id }).select("raterId subjectId status").lean();
    // One rating per rater → person per (overlapping) rating period, across all active surveys.
    // Drafts re-check every pair; live surveys only check pairs being added.
    const existingKeys = new Set(existing.map((a) => `${a.raterId}|${a.subjectId}`));
    const toCheck = s.status === "draft" ? activeOnly : activeOnly.filter((p) => !existingKeys.has(`${p.raterId}|${p.subjectId}`));
    const conflicts = await findPeriodConflicts(s, toCheck);
    const periodRejected = toCheck.filter((p) => conflicts.has(`${p.raterId}|${p.subjectId}`))
        .map((p) => ({ raterId: p.raterId, subjectId: p.subjectId, reason: `already rates this person for an overlapping period in “${conflicts.get(`${p.raterId}|${p.subjectId}`)!.title}”` }));
    const valid = activeOnly.filter((p) => !(toCheck.includes(p) && conflicts.has(`${p.raterId}|${p.subjectId}`)));
    const want = new Set(valid.map((p) => `${p.raterId}|${p.subjectId}`));
    const have = new Map(existing.map((a) => [`${a.raterId}|${a.subjectId}`, a]));

    // Remove pairs no longer wanted — never a submitted one (its response is already anonymous).
    // Never drop a submitted pair (its response is already anonymous), and on a live survey never drop one a rater has started.
    const keep = (a: any) => a.status === "submitted" || (s.status === "live" && a.status === "in_progress");
    const toRemove = existing.filter((a) => !want.has(`${a.raterId}|${a.subjectId}`) && !keep(a));
    const keptSubmitted = existing.filter((a) => !want.has(`${a.raterId}|${a.subjectId}`) && keep(a)).length;
    if (toRemove.length) await SurveyAssignment.deleteMany({ _id: { $in: toRemove.map((a) => a._id) } });

    const toAdd = valid.filter((p) => !have.has(`${p.raterId}|${p.subjectId}`));
    if (toAdd.length) {
        await SurveyAssignment.insertMany(toAdd.map((p) => ({
            surveyId: s._id, raterId: p.raterId, subjectId: p.subjectId,
            rater: snapPerson(byId.get(p.raterId)), subject: snapPerson(byId.get(p.subjectId)),
        })), { ordered: false, throwOnValidationError: true } as any).catch((e) => { if (e?.code !== 11000 && !e?.writeErrors) throw e; });
    }
    await applyForms(s, manual);
    if (s.status === "live" && s.formMode === "auto") {
        // New pairs may use a form this live survey hasn't frozen yet.
        const used = (await SurveyAssignment.distinct("templateId", { surveyId: s._id })).filter(Boolean).map(String);
        await ensureSnapshots(s, used);
        await s.save();
    }
    if (s.status === "live" && toAdd.length) {
        const added: any[] = await SurveyAssignment.find({ surveyId: s._id, $or: toAdd.map((p) => ({ raterId: p.raterId, subjectId: p.subjectId })) }).select("_id").lean();
        await freezeContext(s, added.map((a) => a._id)).catch((e) => console.error("[Survey] context", e));
        const raters = [...new Set(toAdd.map((p) => p.raterId))];
        await notifyRaters(s, raters, `📝 New feedback to give: ${s.title}`, `Please complete it by ${moment.tz(s.endAt, IST).format("D MMM")}.`);
    }
    if (toAdd.length || toRemove.length) audit(actor, "SURVEY_PAIRS_CHANGED", s._id, `Pairs for “${s.title}”: +${toAdd.length} / −${toRemove.length}`, s.title);
    return { added: toAdd.length, removed: toRemove.length, keptSubmitted, rejected: [...rejected, ...periodRejected, ...(inactive ? [{ raterId: "", subjectId: "", reason: `${inactive} inactive/unknown employee(s)` }] : [])] };
}

/** Notify raters (in-app + one email each), grouped so each person gets one message. */
async function notifyRaters(s: any, who: "all" | "pendingOnly" | string[], title: string, message: string) {
    const q: any = { surveyId: s._id };
    if (who === "pendingOnly") q.status = { $in: ["pending", "in_progress"] };
    else if (Array.isArray(who)) { q.raterId = { $in: who }; q.status = { $in: ["pending", "in_progress"] }; }
    const list: any[] = await SurveyAssignment.find(q).select("raterId subject").lean();
    const byRater = new Map<string, string[]>();
    for (const a of list) { const k = String(a.raterId); if (!byRater.has(k)) byRater.set(k, []); byRater.get(k)!.push(a.subject?.name || ""); }
    const emps: any[] = await Employee.find({ _id: { $in: [...byRater.keys()] } }).select("email firstName").lean();
    const email = new Map(emps.map((e) => [String(e._id), e]));
    const due = moment.tz(s.endAt, IST).format("dddd, D MMM YYYY");
    await Promise.all([...byRater.entries()].map(async ([raterId, subjects]) => {
        await createNotification({
            userId: raterId, type: "system", title,
            message: `${message} ${subjects.length} ${subjects.length === 1 ? "person" : "people"}: ${subjects.slice(0, 4).join(", ")}${subjects.length > 4 ? "…" : ""}.`,
            metadata: { type: "survey", surveyId: s._id, link: "/survey/my" },
        }).catch(() => undefined);
        const e = email.get(raterId);
        if (e?.email) {
            sendMail({
                to: [e.email],
                subject: title.replace(/^\S+\s/, ""),
                html: renderEmailShell({
                    title: s.title,
                    bodyHtml: `<p>Hi ${e.firstName || ""},</p><p>${message}</p><p>You are giving feedback on: <b>${subjects.join(", ")}</b>.</p><p>Due: <b>${due}</b>. Your answers are <b>confidential</b> — the person you rate and survey managers never see your name. You can save and finish later.</p>${APP_URL ? `<p><a href="${APP_URL}/survey/my">Open my surveys →</a></p>` : "<p>Open ProSync → My Surveys.</p>"}`,
                }),
            }).catch(() => undefined);
        }
    }));
    return byRater.size;
}

export async function launch(id: string, actor: any) {
    const s: any = await Survey.findById(oid(id));
    if (!s) throw new SurveyError("Survey not found.", 404);
    // Safe to call twice (double-click, retry after a timeout): an already-launched survey is a success, not an error.
    if (s.status === "live") {
        const pairs = await SurveyAssignment.countDocuments({ surveyId: s._id });
        const raters = (await SurveyAssignment.distinct("raterId", { surveyId: s._id })).length;
        return { survey: s, raters, pairs, noSharedWork: 0, alreadyLive: true };
    }
    if (s.status !== "draft") throw new SurveyError(`This survey is ${s.status} — only a draft can be launched.`, 409);
    const n = await SurveyAssignment.countDocuments({ surveyId: s._id });
    if (!n) throw new SurveyError("Add at least one rater → person pair before launching.", 400, { pairs: "Required" });
    if (s.endAt < new Date()) throw new SurveyError("The end date has passed — choose a later date.", 400, { endAt: "Past" });
    if (!periodOut(s)) throw new SurveyError("Choose the rating period (which month or dates this feedback is about) before launching.", 400, { ratingPeriod: "Required" });
    // Another survey may have launched the same rater → person pairs for this period since the draft was saved.
    const mine: any[] = await SurveyAssignment.find({ surveyId: s._id }).select("raterId subjectId rater subject").lean();
    const clash = await findPeriodConflicts(s, mine.map((a) => ({ raterId: String(a.raterId), subjectId: String(a.subjectId) })));
    if (clash.size) {
        const eg = mine.filter((a) => clash.has(`${a.raterId}|${a.subjectId}`)).slice(0, 3).map((a) => `${a.rater?.name} → ${a.subject?.name}`).join(", ");
        throw new SurveyError(`${clash.size} pair(s) already rate the same person for an overlapping period in another survey (e.g. ${eg}). Remove them on “Who rates whom”.`, 409, { pairs: "Duplicate for period" });
    }
    const log = (step: string) => console.log(`[Survey] launch ${s._id} · ${step}`);

    // 1. Forms — prepared on the draft; nothing is visible to raters yet.
    const set: any = {};
    if (s.formMode === "auto") {
        // Re-pick forms (latest versions, current designations) for everyone not manually set, then freeze each form.
        await applyForms(s);
        const missing = await SurveyAssignment.countDocuments({ surveyId: s._id, $or: [{ templateId: null }, { templateId: { $exists: false } }] });
        if (missing) throw new SurveyError(`${missing} pair(s) have no form — pick one for them, or add a form rule in Survey → Form routing.`, 400, { pairs: "Missing form" });
        const used = (await SurveyAssignment.distinct("templateId", { surveyId: s._id })).filter(Boolean).map(String);
        s.formSnapshots = {};
        await ensureSnapshots(s, used);
        if (!Object.keys(s.formSnapshots).length) throw new SurveyError("None of the forms for these pairs could be loaded — check Form routing.", 400, { pairs: "Missing form" });
        set.formSnapshots = s.formSnapshots;
        set.formTemplateIds = s.formTemplateIds;
    } else {
        // Freeze the latest copy of the form at launch.
        const { snap } = await loadTemplateSnapshot(s.templateId);
        s.templateSnapshot = snap;
        set.templateSnapshot = snap;
        set.formTemplateIds = [s.templateId];
        await applyForms(s);
    }
    log("forms ready");

    // 2. Shared work for the rating period — frozen BEFORE going live, so a failure leaves a clean draft.
    const ctx = await freezeContext(s);
    log(`shared work frozen (${ctx.computed} pairs)`);

    // 3. Go live atomically — if two launch requests race, only one wins (and only one notifies).
    const won = await Survey.updateOne({ _id: s._id, status: "draft" }, { $set: { ...set, status: "live", launchedAt: new Date(), launchedBy: actor?._id } });
    const raterIds = (await SurveyAssignment.distinct("raterId", { surveyId: s._id })).map(String);
    const fresh: any = await Survey.findById(s._id).select("-formSnapshots -templateSnapshot");
    if (!won.modifiedCount) return { survey: fresh, raters: raterIds.length, pairs: n, noSharedWork: ctx.noSharedWork, alreadyLive: true };
    log("live");

    // 4. Notify raters after responding — launch time doesn't grow with the number of raters, and slow email can't time it out.
    const period = periodOut(s);
    const live: any = await Survey.findById(s._id);
    setImmediate(() => {
        notifyRaters(live, "all", `📝 360° feedback: ${s.title}`, `Your feedback on work during ${period?.label} has been requested. Please complete it by ${moment.tz(s.endAt, IST).format("D MMM")}.`)
            .then((count) => console.log(`[Survey] launch ${s._id} · notified ${count} rater(s)`))
            .catch((e) => console.error(`[Survey] launch ${s._id} · notify failed`, e));
    });
    audit(actor, "SURVEY_LAUNCHED", s._id, `Launched “${s.title}” to ${raterIds.length} rater(s), ${n} pair(s) · period ${period?.label}`, s.title);
    return { survey: fresh, raters: raterIds.length, pairs: n, noSharedWork: ctx.noSharedWork, forms: s.formMode === "auto" ? Object.keys(s.formSnapshots || {}).length : 1, alreadyLive: false };
}

export async function remind(id: string, actor: any, assignmentIds?: string[]) {
    const s: any = await Survey.findById(oid(id));
    if (!s || s.status !== "live") throw new SurveyError("Only a live survey can send reminders.", 409);
    const q: any = { surveyId: s._id, status: { $in: ["pending", "in_progress"] } };
    if (assignmentIds?.length) q._id = { $in: assignmentIds.filter((x) => mongoose.isValidObjectId(x)) };
    // 12 h throttle per assignment so nobody is spammed by repeated clicks.
    q.$or = [{ lastRemindedAt: null }, { lastRemindedAt: { $lt: new Date(Date.now() - 12 * 3600_000) } }];
    const list: any[] = await SurveyAssignment.find(q).select("raterId").lean();
    if (!list.length) return { reminded: 0, message: "Everyone selected was reminded in the last 12 hours." };
    const raters = [...new Set(list.map((a) => String(a.raterId)))];
    const late = s.endAt < new Date();
    await notifyRaters(s, raters, late ? `⚠️ Overdue: ${s.title}` : `⏰ Reminder: ${s.title}`, late ? "This feedback is overdue — please complete it as soon as possible." : `Please complete your feedback by ${moment.tz(s.endAt, IST).format("D MMM")}.`);
    await SurveyAssignment.updateMany({ _id: { $in: list.map((a) => a._id) } }, { $set: { lastRemindedAt: new Date() } });
    s.lastBulkRemindAt = new Date();
    await s.save();
    audit(actor, "SURVEY_REMINDED", s._id, `Reminded ${raters.length} rater(s) for “${s.title}”`, s.title);
    return { reminded: raters.length };
}

export async function excuse(assignmentId: string, excused: boolean, actor: any) {
    const a: any = await SurveyAssignment.findById(oid(assignmentId));
    if (!a) throw new SurveyError("Not found.", 404);
    if (a.status === "submitted") throw new SurveyError("Already submitted.", 409);
    a.status = excused ? "excused" : a.progress > 0 ? "in_progress" : "pending";
    if (excused) a.draft = null;
    await a.save();
    return a;
}

export async function setStatus(id: string, status: "closed" | "cancelled" | "live", actor: any) {
    const s: any = await Survey.findById(oid(id));
    if (!s) throw new SurveyError("Survey not found.", 404);
    if (status === "live") {
        if (s.status !== "closed") throw new SurveyError("Only a closed survey can be reopened.", 409);
        if (s.endAt < new Date()) throw new SurveyError("Extend the end date before reopening.", 400);
    }
    if (status === "cancelled") {
        if (s.status === "cancelled") return s;
        s.statusBeforeCancel = s.status;
        s.cancelledAt = new Date();
        s.cancelledBy = actor?._id;
    }
    s.status = status;
    if (status === "closed") s.closedAt = new Date();
    await s.save();
    audit(actor, status === "closed" ? "SURVEY_CLOSED" : status === "cancelled" ? "SURVEY_CLOSED" : "SURVEY_LAUNCHED", s._id, `${status === "live" ? "Reopened" : status === "closed" ? "Closed" : "Cancelled"} “${s.title}”`, s.title);
    return s;
}

/**
 * Undo a cancel. Nothing was deleted by cancelling (pairs, drafts and responses stay),
 * so the survey comes back exactly as it was:
 *   never launched → draft · launched and still open → live · past its end date → closed.
 */
function restoreTarget(s: any): "draft" | "live" | "closed" {
    if (!s.launchedAt) return "draft";
    if (s.statusBeforeCancel === "closed") return "closed";
    const open = s.allowLate || new Date(s.endAt).getTime() >= Date.now();
    return open ? "live" : "closed";
}
export async function restoreSurvey(id: string, actor: any) {
    const s: any = await Survey.findById(oid(id));
    if (!s) throw new SurveyError("Survey not found.", 404);
    if (s.status !== "cancelled") throw new SurveyError("Only a cancelled survey can be restored.", 409);
    const to = restoreTarget(s);
    s.status = to;
    if (to === "closed" && !s.closedAt) s.closedAt = new Date();
    s.cancelledAt = undefined; s.cancelledBy = undefined; s.statusBeforeCancel = undefined;
    await s.save();
    audit(actor, "SURVEY_RESTORED", s._id, `Restored “${s.title}” (now ${to})`, s.title);
    return s;
}
/** Restore every survey cancelled in the last `hours` hours. */
export async function restoreRecent(hours: number, actor: any) {
    const h = Math.max(1, Math.min(24 * 30, Number(hours) || 3));
    const since = new Date(Date.now() - h * 3600_000);
    // Surveys cancelled before cancelledAt existed: fall back to their last update time.
    const list: any[] = await Survey.find({ status: "cancelled", $or: [{ cancelledAt: { $gte: since } }, { cancelledAt: { $exists: false }, updatedAt: { $gte: since } }] }).select("_id").lean();
    const restored: { _id: any; title: string; status: string }[] = [];
    for (const x of list) {
        const s = await restoreSurvey(String(x._id), actor);
        restored.push({ _id: s._id, title: s.title, status: s.status });
    }
    return { hours: h, restored };
}

/**
 * Super Admin only: remove a survey and EVERYTHING belonging to it —
 * its pairs (incl. drafts) and its anonymous responses. Other surveys are untouched.
 */
export async function deleteSurveyPermanently(id: string, confirmTitle: string, actor: any, opts: { confirmed?: boolean } = {}) {
    if (!isSuperAdmin(actor)) throw new SurveyError("Only a Super Admin can delete a survey permanently.", 403);
    const s: any = await Survey.findById(oid(id)).select("title status").lean();
    if (!s) throw new SurveyError("Survey not found.", 404);
    if (!opts.confirmed && String(confirmTitle || "").trim() !== String(s.title).trim()) throw new SurveyError("Type the survey title exactly to confirm.", 400, { confirm: "Mismatch" });
    const [responses, assignments] = await Promise.all([
        SurveyResponse.deleteMany({ surveyId: s._id }),
        SurveyAssignment.deleteMany({ surveyId: s._id }),
    ]);
    await Survey.deleteOne({ _id: s._id });
    audit(actor, "SURVEY_DELETED", s._id, `Permanently deleted “${s.title}” (${s.status}) — ${assignments.deletedCount} pair(s), ${responses.deletedCount} response(s)`, s.title);
    return { title: s.title, pairs: assignments.deletedCount, responses: responses.deletedCount };
}

export async function releaseResults(id: string, release: boolean, actor: any) {
    const s: any = await Survey.findById(oid(id));
    if (!s) throw new SurveyError("Survey not found.", 404);
    if (release && s.status === "draft") throw new SurveyError("Launch the survey first.", 409);
    s.resultsReleased = release;
    s.releasedAt = release ? new Date() : undefined;
    await s.save();
    audit(actor, "SURVEY_RELEASED", s._id, `${release ? "Released" : "Withdrew"} results of “${s.title}”`, s.title);
    if (release) {
        const subjects: string[] = (await SurveyResponse.distinct("subjectId", { surveyId: s._id })).map(String);
        await Promise.all(subjects.map((uid) => createNotification({ userId: uid, type: "system", title: "📊 Your 360° feedback is ready", message: `Results for “${s.title}” are now available.`, metadata: { type: "survey_results", link: "/survey/my/results" } }).catch(() => undefined)));
    }
    return s;
}

export async function copySurvey(id: string, actor: any) {
    const s: any = await Survey.findById(oid(id)).lean();
    if (!s) throw new SurveyError("Survey not found.", 404);
    const pairs: any[] = await SurveyAssignment.find({ surveyId: s._id }).select("raterId subjectId templateId formSource").lean();
    const days = Math.max(1, Math.round((new Date(s.endAt).getTime() - new Date(s.startAt).getTime()) / 864e5));
    // Next period: whole months move by their length in months; other ranges by their length in days.
    let ratingPeriod: any;
    const per = periodOut(s);
    if (per) {
        const f = moment.tz(per.from, IST), t = moment.tz(per.to, IST);
        const wholeMonths = f.date() === 1 && t.isSame(t.clone().endOf("month"), "day");
        let nf, nt;
        if (wholeMonths) {
            const months = t.diff(f, "months") + 1;
            nf = f.clone().add(months, "months");
            nt = nf.clone().add(months - 1, "months").endOf("month");
        } else {
            const len = t.clone().startOf("day").diff(f.clone().startOf("day"), "days") + 1;
            nf = f.clone().add(len, "days");
            nt = t.clone().add(len, "days");
        }
        // Never point the copy at the future — keep it if the shifted range hasn't happened yet.
        if (nt.isAfter(moment.tz(IST).endOf("day"))) { nf = f; nt = t; }
        ratingPeriod = { from: nf.format("YYYY-MM-DD"), to: nt.format("YYYY-MM-DD"), preset: per.preset };
    }
    const created: any = await createSurvey({
        title: `${s.title} (copy)`.slice(0, 150), instructions: s.instructions, templateId: s.templateId, formMode: s.formMode || "single",
        startAt: moment.tz(IST).format("YYYY-MM-DD"), endAt: moment.tz(IST).add(days, "days").format("YYYY-MM-DD"),
        reminderPlan: s.reminderPlan, allowLate: s.allowLate, ratingPeriod,
        pairs: pairs.map((p) => ({ raterId: String(p.raterId), subjectId: String(p.subjectId), ...(p.formSource === "manual" ? { templateId: String(p.templateId), manual: true } : {}) })),
    }, actor);
    created.copiedFrom = s._id;
    await created.save();
    return created;
}

// ═══════════════════════════════════════════════════════════════════════
// Rater side
// ═══════════════════════════════════════════════════════════════════════
const acceptingAnswers = (s: any) => s.status === "live" && (s.allowLate || new Date(s.endAt).getTime() >= Date.now());

export async function myAssignments(userId: string) {
    const list: any[] = await SurveyAssignment.find({ raterId: userId, status: { $ne: "excused" } }).select("-draft -context.tasks").sort({ createdAt: -1 }).limit(200).lean();
    const surveys: any[] = await Survey.find({ _id: { $in: [...new Set(list.map((a) => String(a.surveyId)))] }, status: { $in: ["live", "closed"] } })
        .select("title instructions endAt status allowLate ratingPeriod formMode formSnapshots templateSnapshot.name templateSnapshot.subjectLabel templateSnapshot.sections").lean();
    const byId = new Map(surveys.map((s) => [String(s._id), s]));
    const now = Date.now();
    return list.filter((a) => byId.has(String(a.surveyId))).map((a) => {
        const s = byId.get(String(a.surveyId));
        const tpl = formOf(s, a.templateId) || {};
        const qCount = questionsOf(tpl).length;
        return {
            _id: a._id, status: a.status, progress: a.progress, lastSavedAt: a.lastSavedAt, submittedAt: a.submittedAt,
            subject: a.subject, subjectId: a.subjectId,
            context: a.context?.computedAt ? { sharedTasks: a.context.sharedTasks || 0, hours: a.context.hours || 0 } : null,
            survey: { _id: s._id, title: s.title, endAt: s.endAt, status: s.status, formName: tpl.name || a.formName, subjectLabel: tpl.subjectLabel, questionCount: qCount, ratingPeriod: periodOut(s) },
            open: a.status !== "submitted" && acceptingAnswers(s),
            overdue: a.status !== "submitted" && new Date(s.endAt).getTime() < now,
            daysLeft: Math.ceil((new Date(s.endAt).getTime() - now) / 864e5),
        };
    });
}

export async function myPendingSummary(userId: string) {
    const list = (await myAssignments(userId)).filter((a) => a.open);
    const soonest = list.reduce((m: any, a) => (!m || new Date(a.survey.endAt) < new Date(m) ? a.survey.endAt : m), null);
    return { pending: list.length, inProgress: list.filter((a) => a.status === "in_progress").length, overdue: list.filter((a) => a.overdue).length, soonestDue: soonest, items: list.slice(0, 8) };
}

async function ownAssignment(id: string, user: any) {
    const a: any = await SurveyAssignment.findById(oid(id));
    if (!a || String(a.raterId) !== String(user?._id)) throw new SurveyError("This survey isn't assigned to you.", 404);
    const s: any = await Survey.findById(a.surveyId).lean();
    if (!s || !["live", "closed"].includes(s.status)) throw new SurveyError("This survey isn't available.", 404);
    return { a, s };
}

export async function getMyAssignment(id: string, user: any) {
    const { a, s } = await ownAssignment(id, user);
    if (!formOf(s, a.templateId)) throw new SurveyError("This form isn't available yet — please contact the survey manager.", 409);
    const subj: any = await Employee.findById(a.subjectId).select("firstName lastName designation department color initials").lean();
    return {
        assignment: { _id: a._id, status: a.status, progress: a.progress, lastSavedAt: a.lastSavedAt, submittedAt: a.submittedAt, subject: { ...a.subject, ...(subj ? snapPerson(subj) : {}) } },
        survey: { _id: s._id, title: s.title, instructions: s.instructions, endAt: s.endAt, status: s.status, allowLate: s.allowLate, ratingPeriod: periodOut(s) },
        // Shared work with the person being rated (only the rater ever sees this pair's details).
        context: a.context?.computedAt ? {
            sharedTasks: a.context.sharedTasks || 0, hours: a.context.hours || 0, raterHours: a.context.raterHours || 0, subjectHours: a.context.subjectHours || 0,
            raterRoles: a.context.raterRoles || [], subjectRoles: a.context.subjectRoles || [], firstWorked: a.context.firstWorked, lastWorked: a.context.lastWorked,
            tasks: a.context.tasks || [],
        } : null,
        template: formOf(s, a.templateId),
        // Submitted answers are anonymous and not kept on the assignment.
        answers: a.status === "submitted" ? null : a.draft || {},
        open: a.status !== "submitted" && a.status !== "excused" && acceptingAnswers(s),
    };
}

export async function saveDraft(id: string, user: any, input: any) {
    const { a, s } = await ownAssignment(id, user);
    if (a.status === "submitted") throw new SurveyError("Already submitted.", 409);
    if (a.status === "excused") throw new SurveyError("You were excused from this feedback.", 409);
    if (!acceptingAnswers(s)) throw new SurveyError("This survey is closed for answers.", 409);
    const tpl = formOf(s, a.templateId);
    if (!tpl) throw new SurveyError("This form isn't available yet — please contact the survey manager.", 409);
    const answers = cleanAnswers(tpl, input);
    const p = progressOf(tpl, answers);
    a.draft = answers;
    a.progress = p.percent;
    a.status = "in_progress";
    a.startedAt = a.startedAt || new Date();
    a.lastSavedAt = new Date();
    a.markModified("draft");
    await a.save();
    return { progress: p, lastSavedAt: a.lastSavedAt };
}

export async function submit(id: string, user: any, input: any) {
    const { a, s } = await ownAssignment(id, user);
    if (a.status === "submitted") throw new SurveyError("Already submitted.", 409);
    if (a.status === "excused") throw new SurveyError("You were excused from this feedback.", 409);
    if (!acceptingAnswers(s)) throw new SurveyError("This survey is closed for answers.", 409);
    const tpl = formOf(s, a.templateId);
    if (!tpl) throw new SurveyError("This form isn't available yet — please contact the survey manager.", 409);
    const answers = cleanAnswers(tpl, input);
    const v = validateSubmission(tpl, answers);
    if (!v.ok) throw new SurveyError("Please answer every required question.", 400, v.errors);

    const json = JSON.stringify(answers);
    const encrypted = isPiiKeyConfigured();
    const response: any = await SurveyResponse.create({
        surveyId: s._id, subjectId: a.subjectId, templateId: s.formMode === "auto" ? a.templateId : s.templateId,
        assignmentId: a._id, raterId: a.raterId, // Super Developer only (survey admin)
        payload: encrypted ? encrypt(json) : json, encrypted,
        submittedOn: dayIST(),
    });
    // Claim the assignment; if someone else submitted meanwhile, undo our response.
    const claimed = await SurveyAssignment.updateOne(
        { _id: a._id, status: { $in: ["pending", "in_progress"] } },
        { $set: { status: "submitted", submittedAt: dayIST(), lastSavedAt: dayIST(), progress: 100, draft: null } }
    );
    if (!claimed.modifiedCount) {
        await SurveyResponse.deleteOne({ _id: response._id });
        throw new SurveyError("Already submitted.", 409);
    }
    const next: any = await SurveyAssignment.findOne({ raterId: user._id, status: { $in: ["pending", "in_progress"] }, surveyId: s._id }).select("_id subject").lean();
    return { submitted: true, next: next ? { _id: next._id, subject: next.subject } : null };
}

// ═══════════════════════════════════════════════════════════════════════
// Insights
// ═══════════════════════════════════════════════════════════════════════
export async function loadResponses(surveyId: any, subjectId?: string, opts: { withRater?: boolean } = {}) {
    const q: any = { surveyId };
    if (subjectId) q.subjectId = subjectId;
    const rows: any[] = await SurveyResponse.find(q).lean();
    return rows.map((r) => {
        let answers: Answers = {};
        try { answers = JSON.parse(r.encrypted ? decrypt(r.payload) : r.payload); } catch { /* unreadable → skip */ }
        return { subjectId: String(r.subjectId), templateId: r.templateId ? String(r.templateId) : "", submittedOn: r.submittedOn, answers, ...(opts.withRater ? { raterId: r.raterId ? String(r.raterId) : "" } : {}) };
    });
}

/** Forms in a survey with response counts (responses from single-form surveys have no templateId). */
export function surveyForms(s: any, responses: { templateId?: string }[]) {
    const ids = s.formMode === "auto" ? Object.keys(s.formSnapshots || {}) : [String(s.templateId)];
    return ids.map((tid) => ({ templateId: tid, name: formOf(s, tid)?.name || "Form", responses: responses.filter((r) => (r.templateId || String(s.templateId)) === tid).length }))
        .sort((a, b) => b.responses - a.responses);
}

export async function insights(id: string, templateId?: string) {
    const s: any = await Survey.findById(oid(id)).lean();
    if (!s) throw new SurveyError("Survey not found.", 404);
    const all = await loadResponses(s._id);
    const forms = surveyForms(s, all);
    const formId = forms.some((f) => f.templateId === templateId) ? String(templateId) : forms[0]?.templateId;
    const tplSel = formOf(s, formId) || s.templateSnapshot;
    const responses = all.filter((r) => (r.templateId || String(s.templateId)) === formId);
    const subjectIds = [...new Set([...responses.map((r) => r.subjectId), ...((await SurveyAssignment.distinct("subjectId", { surveyId: s._id })) as any[]).map(String)])];
    const emps: any[] = await Employee.find({ _id: { $in: subjectIds } }).select("firstName lastName designation department color initials").lean();
    const subjects = new Map(emps.map((e) => [String(e._id), { _id: e._id, ...snapPerson(e) }]));
    const c = (await counts([s._id])).get(String(s._id));
    const result: any = computeInsights(tplSel, responses, subjects);
    // Average shared work per person — only with enough submissions that no single rater stands out.
    const ctx: any[] = await SurveyAssignment.find({ surveyId: s._id, status: "submitted", ...(s.formMode === "auto" ? { templateId: formId } : {}) }).select("subjectId context.sharedTasks context.computedAt").lean();
    const bySubject = new Map<string, number[]>();
    for (const a of ctx) { if (!a.context?.computedAt) continue; const k = String(a.subjectId); if (!bySubject.has(k)) bySubject.set(k, []); bySubject.get(k)!.push(a.context.sharedTasks || 0); }
    for (const p of result.people || []) {
        const list = bySubject.get(String(p.subjectId)) || [];
        p.avgSharedTasks = list.length >= LOW_SAMPLE ? Math.round((list.reduce((x, y) => x + y, 0) / list.length) * 10) / 10 : null;
    }
    return { survey: { _id: s._id, title: s.title, status: s.status, endAt: s.endAt, resultsReleased: s.resultsReleased, ratingPeriod: periodOut(s), formMode: s.formMode || "single" }, forms, formId, template: tplSel, counts: c, ...result };
}

/** A person's own results — released surveys only, never who answered. */
export async function myResults(userId: string) {
    const surveyIds = (await SurveyResponse.distinct("surveyId", { subjectId: userId })) as any[];
    const surveys: any[] = await Survey.find({ _id: { $in: surveyIds }, resultsReleased: true }).sort({ releasedAt: -1 }).lean();
    const out = [];
    for (const s of surveys) {
        const [mineAll, everyone] = await Promise.all([loadResponses(s._id, userId), loadResponses(s._id)]);
        // One result per form this person was rated on (auto surveys can mix forms).
        const formIds = [...new Set(mineAll.map((r) => r.templateId || String(s.templateId)))];
        for (const fid of formIds) {
        const tpl = formOf(s, fid) || s.templateSnapshot;
        const mine = mineAll.filter((r) => (r.templateId || String(s.templateId)) === fid);
        const all = everyone.filter((r) => (r.templateId || String(s.templateId)) === fid);
        const me = computeInsights(tpl, mine).people[0];
        const company = computeInsights(tpl, all);
        if (!me) continue;
        out.push({
            survey: { _id: s._id, title: s.title, releasedAt: s.releasedAt, endAt: s.endAt, formName: tpl?.name, formId: fid, ratingPeriod: periodOut(s) },
            scale: tpl?.ratingScale || [],
            responses: me.responses, overall: me.overall, overallLabel: me.overallLabel, companyAvg: company.companyAvg,
            sections: me.sections, top: me.top, bottom: me.bottom, distribution: me.distribution, choices: me.choices, comments: me.comments,
            lowSample: me.lowSample,
        });
        }
    }
    return out;
}

// ═══════════════════════════════════════════════════════════════════════
// Cron: reminders + auto-close
// ═══════════════════════════════════════════════════════════════════════
export async function runSurveyCron(): Promise<{ reminded: number; closed: number }> {
    await ensureHealthy();
    const now = moment.tz(IST);
    let reminded = 0, closed = 0;
    const live: any[] = await Survey.find({ status: "live" }).lean();
    for (const s of live) {
        const end = moment.tz(s.endAt, IST);
        if (now.isAfter(end) && !s.allowLate) {
            await Survey.updateOne({ _id: s._id }, { $set: { status: "closed", closedAt: new Date() } });
            closed++;
            const c = (await counts([s._id])).get(String(s._id));
            const ids = await managerIds();
            await Promise.all(ids.map((uid) => createNotification({ userId: uid, type: "system", title: `📋 Survey closed: ${s.title}`, message: `Completion ${c?.completion ?? 0}% (${c?.submitted ?? 0}/${(c?.total ?? 0) - (c?.excused ?? 0)}). Insights and Excel export are ready.`, metadata: { type: "survey", link: `/survey/${s._id}` } }).catch(() => undefined)));
            continue;
        }
        const daysLeft = end.clone().startOf("day").diff(now.clone().startOf("day"), "days");
        const plan: number[] = s.reminderPlan?.length ? s.reminderPlan : [3, 1, 0, -1];
        let bucket: string | null = null;
        if (daysLeft > 0 && plan.includes(daysLeft)) bucket = `d${daysLeft}`;
        else if (daysLeft === 0 && plan.includes(0)) bucket = "due";
        else if (daysLeft < 0 && plan.includes(-1)) bucket = `late:${now.format("YYYY-MM-DD")}`;
        if (!bucket) continue;
        const key = `${end.format("YYYY-MM-DD")}:${bucket}`;
        const due: any[] = await SurveyAssignment.find({ surveyId: s._id, status: { $in: ["pending", "in_progress"] }, remindedFor: { $ne: key } }).select("raterId").lean();
        if (!due.length) continue;
        const raters = [...new Set(due.map((a) => String(a.raterId)))];
        const msg = daysLeft > 0 ? `Due in ${daysLeft} day${daysLeft === 1 ? "" : "s"} (${end.format("D MMM")}).` : daysLeft === 0 ? "Due today." : "This feedback is overdue — please complete it now.";
        await notifyRaters(s, raters, daysLeft < 0 ? `⚠️ Overdue: ${s.title}` : `⏰ Reminder: ${s.title}`, msg);
        await SurveyAssignment.updateMany({ _id: { $in: due.map((a) => a._id) } }, { $addToSet: { remindedFor: key }, $set: { lastRemindedAt: new Date() } });
        reminded += raters.length;
    }
    return { reminded, closed };
}

/**
 * Super Admin bulk actions (e.g. clearing duplicate launches).
 * delete needs the typed confirmation "DELETE <count>".
 */
export async function bulkSurveys(ids: string[], action: "cancel" | "delete", confirm: string, actor: any) {
    if (!isSuperAdmin(actor)) throw new SurveyError("Only a Super Admin can do this.", 403);
    const list = [...new Set((ids || []).map(String))].filter((x) => mongoose.isValidObjectId(x)).slice(0, 200);
    if (!list.length) throw new SurveyError("Select at least one survey.", 400);
    if (action === "delete" && String(confirm || "").trim().toUpperCase() !== `DELETE ${list.length}`) {
        throw new SurveyError(`Type DELETE ${list.length} to confirm.`, 400, { confirm: "Mismatch" });
    }
    const done: string[] = [], failed: { id: string; message: string }[] = [];
    for (const id of list) {
        try {
            if (action === "delete") await deleteSurveyPermanently(id, "", actor, { confirmed: true });
            else await setStatus(id, "cancelled", actor);
            done.push(id);
        } catch (e: any) { failed.push({ id, message: e?.message || "Failed" }); }
    }
    return { action, done: done.length, failed };
}
