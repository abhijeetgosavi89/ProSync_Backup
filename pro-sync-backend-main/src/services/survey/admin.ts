import mongoose from "mongoose";
import moment from "moment-timezone";
import { Survey, SurveyAssignment, SurveyResponse } from "../../models/surveyModel/survey.models";
import Employee from "../../models/employeeModel/employee.model";
import { decrypt } from "../../utils/fieldCrypto";
import { createAuditLog } from "../auditLogService";

/**
 * 360° Survey administration — Super Developer only.
 * Sees every submission WITH the rater's name, views answers, resets or removes
 * pairs, clears a whole period, and enforces "one rating per rater → person per
 * (overlapping) rating period".
 */

const IST = "Asia/Kolkata";
export class AdminError extends Error {
    constructor(message: string, public status = 400) { super(message); }
}
const oid = (x: any) => new mongoose.Types.ObjectId(String(x));
const nameOf = (u: any) => `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email || "—";
const audit = (actor: any, entityId: any, description: string) =>
    createAuditLog({
        entityType: "other", entityId, entityName: "360° Survey admin", action: "SURVEY_DELETED" as any, actionDescription: description,
        userId: actor?._id, userName: nameOf(actor), userEmail: actor?.email || "", userRole: actor?.userRole,
    }).catch(() => undefined);

// ── Periods ─────────────────────────────────────────────────────────────
/** A survey's rating period, or its open dates for surveys made before rating periods existed. */
export function periodOfSurvey(s: any): { from: Date; to: Date } {
    if (s?.ratingPeriod?.from && s?.ratingPeriod?.to) return { from: new Date(s.ratingPeriod.from), to: new Date(s.ratingPeriod.to) };
    return { from: new Date(s.startAt), to: new Date(s.endAt) };
}
export const overlaps = (a: { from: Date; to: Date }, b: { from: Date; to: Date }) => a.from <= b.to && b.from <= a.to;

/** Surveys (not cancelled) whose rating period overlaps [from, to]. */
async function surveysOverlapping(from: Date, to: Date, excludeId?: any) {
    const list: any[] = await Survey.find({ status: { $ne: "cancelled" }, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })
        .select("title status ratingPeriod startAt endAt").lean();
    return list.filter((s) => overlaps(periodOfSurvey(s), { from, to }));
}

// ── Once per period ─────────────────────────────────────────────────────
/**
 * For proposed pairs in survey `s`, which already exist in another active survey whose
 * rating period overlaps? → Map "rater|subject" → { surveyId, title, status }.
 */
export async function findPeriodConflicts(s: any, pairs: { raterId: string; subjectId: string }[]) {
    const out = new Map<string, { surveyId: string; title: string; status: string }>();
    if (!pairs.length || !(s?.ratingPeriod?.from || s?.startAt)) return out;
    const p = periodOfSurvey(s);
    const others = await surveysOverlapping(p.from, p.to, s._id);
    if (!others.length) return out;
    const byId = new Map(others.map((x) => [String(x._id), x]));
    const raters = [...new Set(pairs.map((x) => String(x.raterId)))].filter((x) => mongoose.isValidObjectId(x));
    const subjects = [...new Set(pairs.map((x) => String(x.subjectId)))].filter((x) => mongoose.isValidObjectId(x));
    const existing: any[] = await SurveyAssignment.find({ surveyId: { $in: others.map((x) => x._id) }, raterId: { $in: raters }, subjectId: { $in: subjects } })
        .select("surveyId raterId subjectId").lean();
    const want = new Set(pairs.map((x) => `${x.raterId}|${x.subjectId}`));
    for (const a of existing) {
        const k = `${a.raterId}|${a.subjectId}`;
        if (!want.has(k) || out.has(k)) continue;
        const o = byId.get(String(a.surveyId));
        out.set(k, { surveyId: String(a.surveyId), title: o?.title || "another survey", status: o?.status || "" });
    }
    return out;
}

// ── Submissions list ───────────────────────────────────────────────────
export interface SubmissionFilter { from?: string; to?: string; surveyId?: string; userId?: string; role?: "rater" | "subject" | "either"; status?: string; q?: string }

async function pairsFor(f: SubmissionFilter) {
    const q: any = {};
    if (f.surveyId && mongoose.isValidObjectId(f.surveyId)) q.surveyId = oid(f.surveyId);
    else if (f.from && f.to) {
        const from = moment.tz(f.from, IST).startOf("day").toDate(), to = moment.tz(f.to, IST).endOf("day").toDate();
        q.surveyId = { $in: (await surveysOverlapping(from, to)).map((s) => s._id) };
    }
    if (f.userId && mongoose.isValidObjectId(f.userId)) {
        const u = oid(f.userId);
        if (f.role === "rater") q.raterId = u;
        else if (f.role === "subject") q.subjectId = u;
        else q.$or = [{ raterId: u }, { subjectId: u }];
    }
    if (f.status && f.status !== "all") q.status = f.status;
    return q;
}

export async function listSubmissions(f: SubmissionFilter) {
    const q = await pairsFor(f);
    const pairs: any[] = await SurveyAssignment.find(q).select("-draft -context.tasks").sort({ updatedAt: -1 }).limit(3000).lean();
    const surveyIds = [...new Set(pairs.map((a) => String(a.surveyId)))];
    const surveys: any[] = await Survey.find({ _id: { $in: surveyIds } }).select("title status ratingPeriod startAt endAt formMode templateSnapshot.name").lean();
    const sById = new Map(surveys.map((s) => [String(s._id), s]));
    const linked: any[] = await SurveyResponse.find({ assignmentId: { $in: pairs.map((a) => a._id) } }).select("assignmentId submittedOn").lean();
    const respBy = new Map(linked.map((r) => [String(r.assignmentId), r]));
    const text = String(f.q || "").trim().toLowerCase();
    const rows = pairs.map((a) => {
        const s = sById.get(String(a.surveyId));
        const p = s ? periodOfSurvey(s) : null;
        return {
            _id: a._id, surveyId: a.surveyId, surveyTitle: s?.title || "(deleted survey)", surveyStatus: s?.status || "",
            period: p ? { from: p.from, to: p.to, label: s?.ratingPeriod?.label || `${moment.tz(p.from, IST).format("D MMM")} – ${moment.tz(p.to, IST).format("D MMM YYYY")}` } : null,
            rater: { _id: a.raterId, ...a.rater }, subject: { _id: a.subjectId, ...a.subject },
            formName: a.formName || s?.templateSnapshot?.name || "", status: a.status, progress: a.progress || 0,
            submittedAt: a.submittedAt || null, lastSavedAt: a.lastSavedAt || null,
            hasAnswers: a.status === "submitted" ? respBy.has(String(a._id)) : (a.progress || 0) > 0,
        };
    }).filter((r) => !text || `${r.rater.name} ${r.subject.name} ${r.surveyTitle} ${r.formName}`.toLowerCase().includes(text));
    const unlinkedOld = await SurveyResponse.countDocuments({ surveyId: { $in: surveyIds.map(oid) }, assignmentId: { $exists: false } });
    return { rows, total: rows.length, unlinkedOld };
}

/** Answers for one pair: the submitted response (linked) or the rater's draft. */
export async function pairAnswers(assignmentId: string) {
    if (!mongoose.isValidObjectId(assignmentId)) throw new AdminError("Invalid id.");
    const a: any = await SurveyAssignment.findById(assignmentId).lean();
    if (!a) throw new AdminError("Pair not found.", 404);
    const s: any = await Survey.findById(a.surveyId).lean();
    const tpl = s?.formMode === "auto" ? s?.formSnapshots?.[String(a.templateId)] : s?.templateSnapshot;
    let answers: any = null, source = "none";
    if (a.status === "submitted") {
        const r: any = await SurveyResponse.findOne({ assignmentId: a._id }).lean();
        if (r) { try { answers = JSON.parse(r.encrypted ? decrypt(r.payload) : r.payload); source = "submitted"; } catch { source = "unreadable"; } }
        else source = "unlinked"; // submitted before responses were linked — see "Link older submissions"
    } else if (a.draft) { answers = a.draft; source = "draft"; }
    return { pair: { _id: a._id, rater: a.rater, subject: a.subject, status: a.status, submittedAt: a.submittedAt, formName: a.formName }, survey: { _id: s?._id, title: s?.title }, template: tpl || null, answers, source };
}

// ── Reset / remove ──────────────────────────────────────────────────────
/**
 * reset  → the rater fills it again: response deleted, pair back to "not started".
 * remove → the pair and its response are deleted.
 * For old unlinked responses, the subject's responses in that survey are removed when
 * every submitted pair for that subject is being reset/removed (otherwise they can't be singled out).
 */
export async function changePairs(ids: string[], mode: "reset" | "remove", actor: any) {
    const list = [...new Set((ids || []).map(String))].filter((x) => mongoose.isValidObjectId(x)).slice(0, 5000);
    if (!list.length) throw new AdminError("Select at least one pair.");
    const pairs: any[] = await SurveyAssignment.find({ _id: { $in: list } }).select("surveyId subjectId status rater subject").lean();
    const linked = await SurveyResponse.deleteMany({ assignmentId: { $in: pairs.map((a) => a._id) } });
    // Old unlinked responses: clear per (survey, subject) only if ALL its submitted pairs are in this batch.
    let oldCleared = 0, oldKept = 0;
    const groups = new Map<string, any[]>();
    for (const a of pairs.filter((x) => x.status === "submitted")) { const k = `${a.surveyId}|${a.subjectId}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(a); }
    for (const [k, inBatch] of groups) {
        const [sid, subj] = k.split("|");
        const unlinked = await SurveyResponse.countDocuments({ surveyId: oid(sid), subjectId: oid(subj), assignmentId: { $exists: false } });
        if (!unlinked) continue;
        const allSubmitted = await SurveyAssignment.countDocuments({ surveyId: oid(sid), subjectId: oid(subj), status: "submitted" });
        if (allSubmitted === inBatch.length) { oldCleared += (await SurveyResponse.deleteMany({ surveyId: oid(sid), subjectId: oid(subj), assignmentId: { $exists: false } })).deletedCount || 0; }
        else oldKept += unlinked;
    }
    if (mode === "remove") await SurveyAssignment.deleteMany({ _id: { $in: pairs.map((a) => a._id) } });
    else await SurveyAssignment.updateMany({ _id: { $in: pairs.map((a) => a._id) } }, { $set: { status: "pending", draft: null, progress: 0, submittedAt: null, startedAt: null, lastSavedAt: null, remindedFor: [] } });
    audit(actor, pairs[0]?.surveyId || actor?._id, `${mode === "reset" ? "Reset" : "Removed"} ${pairs.length} pair(s); deleted ${(linked.deletedCount || 0) + oldCleared} response(s)`);
    return { pairs: pairs.length, responsesDeleted: (linked.deletedCount || 0) + oldCleared, oldKept };
}

/** Start fresh for a period: preview or apply. scope.userId optional (all users when empty). */
export async function clearPeriod(f: SubmissionFilter & { mode: "reset" | "remove" | "delete-surveys"; apply?: boolean; confirm?: string }, actor: any) {
    if (!f.from || !f.to) throw new AdminError("Choose the period to clear.");
    const q = await pairsFor({ ...f, status: undefined });
    const pairs: any[] = await SurveyAssignment.find(q).select("_id surveyId status").lean();
    const surveyIds = [...new Set(pairs.map((a) => String(a.surveyId)))];
    const responses = await SurveyResponse.countDocuments({ $or: [{ assignmentId: { $in: pairs.map((a) => a._id) } }, ...(f.userId ? [] : [{ surveyId: { $in: surveyIds.map(oid) } }])] });
    const preview = {
        surveys: surveyIds.length, pairs: pairs.length,
        submitted: pairs.filter((a) => a.status === "submitted").length,
        inProgress: pairs.filter((a) => a.status === "in_progress").length,
        responses,
    };
    if (!f.apply) return { preview };
    const need = `CLEAR ${pairs.length}`;
    if (String(f.confirm || "").trim().toUpperCase() !== need) throw new AdminError(`Type ${need} to confirm.`);
    if (f.mode === "delete-surveys") {
        if (f.userId) throw new AdminError("Deleting whole surveys is only for all users — pick reset or remove for one person.");
        await SurveyResponse.deleteMany({ surveyId: { $in: surveyIds.map(oid) } });
        await SurveyAssignment.deleteMany({ surveyId: { $in: surveyIds.map(oid) } });
        await Survey.deleteMany({ _id: { $in: surveyIds.map(oid) } });
        audit(actor, actor?._id, `Start fresh ${f.from} → ${f.to}: deleted ${surveyIds.length} survey(s), ${pairs.length} pair(s), ${responses} response(s)`);
        return { preview, done: true };
    }
    const r = await changePairs(pairs.map((a) => String(a._id)), f.mode, actor);
    return { preview, done: true, ...r };
}

/**
 * Link responses submitted before raterId/assignmentId existed, where it's unambiguous:
 * same survey + subject + submission day, exactly one submitted pair and one response.
 */
export async function linkOlderSubmissions(actor: any) {
    const old: any[] = await SurveyResponse.find({ assignmentId: { $exists: false } }).select("surveyId subjectId submittedOn").lean();
    const day = (d: any) => (d ? moment.tz(d, IST).format("YYYY-MM-DD") : "");
    const groups = new Map<string, any[]>();
    for (const r of old) { const k = `${r.surveyId}|${r.subjectId}|${day(r.submittedOn)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r); }
    let linked = 0, ambiguous = 0;
    for (const [k, rs] of groups) {
        const [sid, subj, d] = k.split("|");
        const pairs: any[] = await SurveyAssignment.find({ surveyId: oid(sid), subjectId: oid(subj), status: "submitted" }).select("raterId submittedAt").lean();
        const sameDay = pairs.filter((p) => day(p.submittedAt) === d);
        const taken = new Set(((await SurveyResponse.find({ assignmentId: { $in: sameDay.map((p) => p._id) } }).select("assignmentId").lean()) as any[]).map((x) => String(x.assignmentId)));
        const free = sameDay.filter((p) => !taken.has(String(p._id)));
        if (rs.length === 1 && free.length === 1) {
            await SurveyResponse.updateOne({ _id: rs[0]._id }, { $set: { assignmentId: free[0]._id, raterId: free[0].raterId } });
            linked++;
        } else ambiguous += rs.length;
    }
    if (linked) audit(actor, actor?._id, `Linked ${linked} older 360° response(s) to their raters`);
    return { linked, ambiguous, checked: old.length };
}

/** People for the admin filters. */
export async function adminPeople() {
    const list: any[] = await Employee.find({ isDeleted: { $ne: true } }).select("firstName lastName designation").sort({ firstName: 1 }).lean();
    return list.map((e) => ({ _id: e._id, name: nameOf(e), designation: e.designation || "" }));
}
