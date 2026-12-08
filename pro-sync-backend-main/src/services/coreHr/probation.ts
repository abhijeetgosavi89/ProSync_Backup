import mongoose from "mongoose";
import moment from "moment-timezone";
import { ProbationReview } from "../../models/hrModel/coreHr.models";
import Employee from "../../models/employeeModel/employee.model";
import { getHrSettings } from "../../models/hrModel/hrSettings.model";
import { HrError } from "../hrService";
import { isHrUser, getHrAccessDoc } from "../../middleware/hrAccess";
import { createNotification } from "../notificationService";
import { createAuditLog } from "../auditLogService";
import { probationState, probationEnd, joinedRecently, planDecision, TZ } from "./probationRules";
import { raiseHrAlert, announce, link } from "../alerts/hrAlerts";

/**
 * Probation → confirmation.
 * - Every new joiner is on probation (HR settings, default 6 months). HR is alerted when they join.
 * - 30 days before the end a review opens for their manager; reminders at 7 days and when it ends.
 * - HR decides: confirm (on a chosen date) → confirmation letter + a celebration so colleagues can
 *   congratulate them; extend (new end date or months) → extension letter; do not confirm → exit case.
 * - HR can also decide straight from the board (no manager review), and set the status of older records.
 * Every alert also goes to Teams (services/alerts/hrAlerts).
 */

const DAY = 86400000;
const EMP = "firstName lastName designation department color initials dateOfJoining reportingTo probationEndDate confirmationStatus dateOfConfirmation profileImage";
const fmt = (d: any) => (d ? moment.tz(d, TZ).format("D MMM YYYY") : "—");
const nameOf = (e: any) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || "Employee";
const months = async () => Number((await getHrSettings())?.probationDefaultMonths ?? 6);

/** Kept for older callers: end date while still on probation. */
export function probationEndFor(emp: any, defaultMonths: number): Date | null {
    return probationEnd(emp, defaultMonths);
}

async function hrIds(): Promise<string[]> {
    const doc = await getHrAccessDoc();
    return doc.members.map((m) => String(m.employeeId));
}

const notify = (userId: any, title: string, message: string, link: string) =>
    createNotification({ userId: String(userId), type: "system", title, message, metadata: { type: "hr_probation", link } }).catch(() => undefined);

async function notifyHr(title: string, message: string, href: string) {
    for (const id of await hrIds()) await notify(id, title, message, href);
}

async function openReview(emp: any, end: Date, batchId?: string) {
    const review = await ProbationReview.create({
        employeeId: emp._id,
        reviewerId: emp.reportingTo || undefined,
        probationEndDate: end,
        dueDate: new Date(end.getTime() - 7 * DAY),
        status: emp.reportingTo ? "awaiting_manager" : "awaiting_hr",
    });
    const name = nameOf(emp);
    if (emp.reportingTo) {
        await notify(emp.reportingTo, `📝 Probation review: ${name}`, `${name}'s probation ends ${moment(end).format("D MMM")}. Please submit your review.`, `/hr/probation/review/${review._id}`);
    }
    await notifyHr(`📝 Probation ending: ${name}`, `Probation ends ${moment(end).format("D MMM")}.${emp.reportingTo ? "" : " No manager is set — HR needs to review."}`, "/hr/probation");
    await raiseHrAlert({
        key: `probation-review:${emp._id}:${end.toISOString().slice(0, 10)}`, kind: "probation_review_opened", batchId, employeeId: emp._id,
        icon: "📝", title: name, text: `probation ends ${fmt(end)} — ${emp.reportingTo ? "manager review requested" : "no manager set, HR to review"}`, link: `/hr/probation/review/${review._id}`,
    });
    return review;
}

/**
 * Cron (daily): new-joiner alerts, open reviews 30 days ahead, remind at 7 days / when it ends,
 * flag older records with no status. All alerts of the run are grouped into one Teams card (batchId).
 */
export async function runProbationCycle(batchId?: string): Promise<{ started: number; opened: number; reminded: number; needsStatus: number }> {
    const m = await months();
    const employees: any[] = await Employee.find({ isDeleted: { $ne: true }, employmentStatus: { $ne: "exited" } }).select(EMP).lean();
    const openReviews: any[] = await ProbationReview.find({ status: { $in: ["awaiting_manager", "awaiting_hr"] } }).select("employeeId").lean();
    const open = new Set(openReviews.map((r) => String(r.employeeId)));
    let started = 0, opened = 0, needsStatus = 0;

    for (const e of employees) {
        const s = probationState(e, m);
        const name = nameOf(e);

        // New joiner (joined in the last 14 days): record the probation and tell HR once.
        if (joinedRecently(e, 14) && s.end && ["on_probation", "due_soon"].includes(s.phase)) {
            const alert = await raiseHrAlert({
                key: `probation-started:${e._id}:${moment.tz(e.dateOfJoining, TZ).format("YYYY-MM-DD")}`, kind: "probation_started", batchId, employeeId: e._id,
                icon: "🧑‍💼", title: name, text: `joined ${fmt(e.dateOfJoining)}${e.designation ? ` as ${e.designation}` : ""} — ${m}-month probation ends ${fmt(s.end)}`, link: `/hr/employee/${e._id}`,
            });
            if (alert) {
                started++;
                if (!e.confirmationStatus) await Employee.updateOne({ _id: e._id, confirmationStatus: { $in: [null, undefined] } }, { $set: { confirmationStatus: "on_probation", probationEndDate: s.end } });
                await notifyHr(`🧑‍💼 New joiner on probation: ${name}`, `Probation (${m} months) ends ${fmt(s.end)}.`, "/hr/probation");
            }
        }

        if (s.phase === "needs_status") {
            const alert = await raiseHrAlert({
                key: `probation-needs-status:${e._id}:${s.end!.toISOString().slice(0, 10)}`, kind: "probation_needs_status", batchId, employeeId: e._id,
                icon: "❓", title: name, text: `probation ended ${fmt(s.end)} — confirm, extend or mark not applicable`, link: "/hr/probation", tone: "warning",
            });
            if (alert) needsStatus++;
            continue;
        }

        if (!s.end || open.has(String(e._id))) continue;
        if ((s.phase === "due_soon" || s.phase === "overdue") && (s.daysLeft ?? 0) >= -60) {
            await openReview(e, s.end, batchId);
            opened++;
        }
    }

    // Reminders on open reviews: 7 days before, and once the probation has ended.
    let reminded = 0;
    const pending: any[] = await ProbationReview.find({ status: { $in: ["awaiting_manager", "awaiting_hr"] } }).populate("employeeId", "firstName lastName isDeleted").lean();
    for (const r of pending) {
        if (!r.employeeId || r.employeeId.isDeleted) continue;
        const daysToEnd = Math.ceil((new Date(r.probationEndDate).getTime() - Date.now()) / DAY);
        const bucket = daysToEnd <= 0 ? "overdue" : daysToEnd <= 7 ? "7d" : null;
        if (!bucket) continue;
        const key = `${new Date(r.probationEndDate).toISOString().slice(0, 10)}:${bucket}:${r.status}`;
        if ((r.remindedFor || []).includes(key)) continue;
        const name = nameOf(r.employeeId);
        const withManager = r.status === "awaiting_manager";
        if (withManager && r.reviewerId) await notify(r.reviewerId, `⏰ Probation review due: ${name}`, bucket === "overdue" ? "The probation period has ended — please submit your review now." : `Due in ${daysToEnd} day(s).`, `/hr/probation/review/${r._id}`);
        if (bucket === "overdue") await notifyHr(`⚠️ Probation ended: ${name}`, withManager ? "The manager hasn't submitted a review." : "Waiting for HR's decision.", "/hr/probation");
        await raiseHrAlert({
            key: `probation-${bucket}:${r._id}:${r.status}`, kind: bucket === "overdue" ? "probation_overdue" : "probation_due_7d", batchId, employeeId: r.employeeId._id,
            icon: bucket === "overdue" ? "⚠️" : "⏰", tone: bucket === "overdue" ? "attention" : "warning",
            title: name,
            text: `${bucket === "overdue" ? `probation ended ${fmt(r.probationEndDate)}` : `probation ends ${fmt(r.probationEndDate)} (${daysToEnd} day${daysToEnd === 1 ? "" : "s"})`} — ${withManager ? "waiting for the manager's review" : "waiting for HR's decision"}`,
            link: `/hr/probation/review/${r._id}`,
        });
        await ProbationReview.updateOne({ _id: r._id }, { $addToSet: { remindedFor: key } });
        reminded++;
    }
    return { started, opened, reminded, needsStatus };
}

/** Board: open/decided reviews, everyone on probation (with days left), older records needing a status, counts. */
export async function getBoard() {
    const m = await months();
    const [reviews, employees] = await Promise.all([
        ProbationReview.find({ status: { $ne: "cancelled" } })
            .populate("employeeId", EMP)
            .populate("reviewerId", "firstName lastName")
            .populate("decidedBy", "firstName lastName")
            .sort({ probationEndDate: 1 })
            .limit(300)
            .lean(),
        Employee.find({ isDeleted: { $ne: true }, employmentStatus: { $ne: "exited" } }).select(EMP).lean(),
    ]);
    const withReview = new Set((reviews as any[]).filter((r) => r.status !== "decided").map((r) => String(r.employeeId?._id)));
    const rows = (employees as any[]).map((e) => ({ employee: e, ...probationState(e, m) }));
    const upcoming = rows
        .filter((x) => ["on_probation", "due_soon", "overdue"].includes(x.phase) && !withReview.has(String(x.employee._id)))
        .map((x) => ({ employee: x.employee, probationEndDate: x.end, daysLeft: x.daysLeft, phase: x.phase, extended: x.extended }))
        .sort((a, b) => a.probationEndDate!.getTime() - b.probationEndDate!.getTime());
    const needsStatus = rows
        .filter((x) => x.phase === "needs_status")
        .map((x) => ({ employee: x.employee, probationEndDate: x.end, daysLeft: x.daysLeft, phase: x.phase }))
        .sort((a, b) => a.probationEndDate!.getTime() - b.probationEndDate!.getTime());
    const monthStart = moment.tz(TZ).startOf("month").toDate();
    const stats = {
        onProbation: rows.filter((x) => ["on_probation", "due_soon", "overdue"].includes(x.phase)).length,
        dueIn30: rows.filter((x) => x.phase === "due_soon").length,
        overdue: rows.filter((x) => x.phase === "overdue").length,
        needsStatus: needsStatus.length,
        awaitingManager: (reviews as any[]).filter((r) => r.status === "awaiting_manager" && r.employeeId).length,
        awaitingHr: (reviews as any[]).filter((r) => r.status === "awaiting_hr" && r.employeeId).length,
        confirmedThisMonth: (reviews as any[]).filter((r) => r.status === "decided" && r.hrDecision === "confirm" && r.decidedAt && new Date(r.decidedAt) >= monthStart).length,
    };
    return { reviews, upcoming, needsStatus, stats, defaultMonths: m };
}

export async function startReview(employeeId: string) {
    const emp: any = await Employee.findById(employeeId).select(EMP).lean();
    if (!emp) throw new HrError("Employee not found.", 404);
    if (await ProbationReview.exists({ employeeId, status: { $in: ["awaiting_manager", "awaiting_hr"] } })) throw new HrError("A review is already open for this employee.", 409);
    const end = probationEnd(emp, await months()) || new Date();
    return openReview(emp, end);
}

async function loadForViewer(id: string, viewer: any) {
    if (!mongoose.isValidObjectId(id)) throw new HrError("Invalid review.");
    const r: any = await ProbationReview.findById(id).populate("employeeId", EMP).populate("reviewerId", "firstName lastName").populate("decidedBy", "firstName lastName");
    if (!r) throw new HrError("Review not found.", 404);
    const hr = await isHrUser(viewer);
    const isReviewer = String(r.reviewerId?._id || r.reviewerId) === String(viewer?._id);
    if (!hr && !isReviewer) throw new HrError("Only the reviewing manager or HR can open this review.", 403);
    return { r, hr, isReviewer };
}

export async function getReview(id: string, viewer: any) {
    const { r, hr, isReviewer } = await loadForViewer(id, viewer);
    return { review: r, canEditManager: isReviewer && r.status === "awaiting_manager", canDecide: hr && r.status !== "decided" };
}

export async function submitManagerReview(id: string, body: any, viewer: any) {
    const { r, isReviewer, hr } = await loadForViewer(id, viewer);
    if (!isReviewer && !hr) throw new HrError("Not allowed.", 403);
    if (r.status !== "awaiting_manager") throw new HrError("This review has already been submitted.", 409);
    if (!["confirm", "extend", "terminate"].includes(body.recommendation)) throw new HrError("Choose a recommendation.", 400, "recommendation");
    r.ratings = {
        quality: Number(body.ratings?.quality) || undefined,
        delivery: Number(body.ratings?.delivery) || undefined,
        attitude: Number(body.ratings?.attitude) || undefined,
        learning: Number(body.ratings?.learning) || undefined,
    };
    r.managerComments = body.managerComments;
    r.recommendation = body.recommendation;
    r.recommendedExtendMonths = body.recommendation === "extend" ? Number(body.recommendedExtendMonths) || 3 : undefined;
    r.managerSubmittedAt = new Date();
    r.status = "awaiting_hr";
    await r.save();
    const name = nameOf(r.employeeId);
    await notifyHr(`✅ Probation review submitted: ${name}`, `Manager recommends: ${body.recommendation}.`, "/hr/probation");
    await raiseHrAlert({
        key: `probation-submitted:${r._id}`, kind: "probation_submitted", employeeId: r.employeeId?._id,
        icon: "✅", title: `Probation review submitted: ${name}`,
        text: `Manager recommends: ${body.recommendation === "terminate" ? "do not confirm" : body.recommendation}${body.recommendation === "extend" ? ` (+${r.recommendedExtendMonths} months)` : ""}. Waiting for HR's decision.`,
        link: `/hr/probation/review/${r._id}`,
    });
    return r;
}

/** A confirmation is also a celebration: shows on Celebrations, the home banner and in Teams on the day. */
export async function recordConfirmationCelebration(emp: any, confirmedOn: Date, actor: any, { celebrate = true } = {}) {
    const Celebration = (await import("../../models/celebrationModel/celebration.model")).default;
    const existing: any = await Celebration.findOne({ type: "probation_confirmed", employeeId: emp._id, isDeleted: false });
    const fields = {
        type: "probation_confirmed", employeeId: emp._id, date: confirmedOn, recurring: false, visibility: "public",
        icon: "🎊", customLabel: "Probation completed", reminders: [], isActive: celebrate, updatedBy: actor?._id,
    };
    if (existing) { Object.assign(existing, fields); await existing.save(); }
    else await Celebration.create({ ...fields, createdBy: actor?._id });
    // Confirmed today or earlier (and recent): congratulate now. Future dates are announced on the day by the morning job.
    const today = moment.tz(TZ).startOf("day");
    const when = moment.tz(confirmedOn, TZ).startOf("day");
    if (celebrate && !when.isAfter(today) && today.diff(when, "days") <= 7) await congratulateConfirmed(emp, confirmedOn);
}

/** In-app message to the employee + a Teams card (each once). */
export async function congratulateConfirmed(emp: any, confirmedOn: Date) {
    const name = nameOf(emp);
    const sent = await announce({
        key: `celebration-confirmed:${emp._id}:${moment.tz(confirmedOn, TZ).format("YYYY-MM-DD")}`,
        channel: "celebration", kind: "probation_confirmed", employeeId: emp._id,
        card: {
            icon: "🎊", tone: "good",
            title: `Congratulations ${name}!`,
            subtitle: `${name}${emp.designation ? ` (${emp.designation})` : ""} has successfully completed probation and is now a confirmed member of the team.`,
            facts: [
                { title: "Joined", value: fmt(emp.dateOfJoining) },
                { title: "Confirmed on", value: fmt(confirmedOn) },
                ...(emp.department ? [{ title: "Department", value: String(emp.department) }] : []),
            ],
            text: "Please join us in congratulating them! 🎉",
            url: link("/super-admin/celebrations"), urlLabel: "Send your wishes in ProSync",
            footer: "ProSync · Celebrations",
        },
    });
    if (sent) {
        await createNotification({
            userId: String(emp._id), type: "system",
            title: "🎊 Congratulations — you're confirmed!",
            message: `You have successfully completed your probation (confirmed on ${fmt(confirmedOn)}). Thank you for your great work — here's to many more milestones!`,
            metadata: { type: "probation_confirmed" },
        }).catch(() => undefined);
    }
}

export async function decide(
    id: string,
    body: { decision: string; extendMonths?: number; newEndDate?: string; confirmationDate?: string; hrComments?: string; issueLetter?: boolean; lastWorkingDay?: string; celebrate?: boolean },
    actor: any
) {
    const { r, hr } = await loadForViewer(id, actor);
    if (!hr) throw new HrError("Only HR can decide.", 403);
    if (r.status === "decided") throw new HrError("Already decided.", 409);
    const emp: any = r.employeeId;
    const end = new Date(r.probationEndDate);
    const plan = planDecision(body, { end, dateOfJoining: emp?.dateOfJoining });
    if (!plan.ok) throw new HrError(plan.error, 400, plan.field);

    r.hrDecision = plan.decision;
    r.hrComments = body.hrComments;
    r.decidedBy = actor?._id;
    r.decidedAt = new Date();
    r.status = "decided";
    const empId = String(emp?._id || r.employeeId);
    const name = nameOf(emp);
    let letter: any = null;
    let exitCase: any = null;

    if (plan.decision === "confirm") {
        const confirmedOn = plan.confirmedOn!;
        await Employee.updateOne({ _id: empId }, { $set: { confirmationStatus: "confirmed", dateOfConfirmation: confirmedOn, probationEndDate: end } });
        if (body.issueLetter !== false) {
            const { issueLetter } = await import("./letters");
            letter = await issueLetter({ templateKey: "confirmation", employeeId: empId, extra: { dateOfConfirmation: confirmedOn } }, actor).catch((e) => ({ error: e.message }));
        }
        await recordConfirmationCelebration(emp, confirmedOn, actor, { celebrate: body.celebrate !== false });
    } else if (plan.decision === "extend") {
        r.extendMonths = plan.months;
        await Employee.updateOne({ _id: empId }, { $set: { confirmationStatus: "extended", probationEndDate: plan.newEnd } });
        if (body.issueLetter !== false) {
            const { issueLetter } = await import("./letters");
            letter = await issueLetter({ templateKey: "probation_extension", employeeId: empId, extra: { probationEndDate: end, newProbationEndDate: plan.newEnd } }, actor).catch((e) => ({ error: e.message }));
        }
    } else {
        const { startExit } = await import("./exits");
        exitCase = await startExit(empId, { type: "termination", lastWorkingDay: body.lastWorkingDay || end.toISOString(), reason: body.hrComments || "Probation not confirmed" }, actor);
    }
    if (letter?.issue) r.letterIssueId = letter.issue._id;
    await r.save();

    const what = plan.decision === "confirm" ? `confirmed from ${fmt(plan.confirmedOn)}` : plan.decision === "extend" ? `probation extended to ${fmt(plan.newEnd)}` : "not confirmed — exit started";
    createAuditLog({
        entityType: "other", entityId: r._id, entityName: name, action: (plan.decision === "confirm" ? "PROBATION_CONFIRM" : plan.decision === "extend" ? "PROBATION_EXTEND" : "PROBATION_TERMINATE") as any,
        actionDescription: `${name}: ${what}${body.hrComments ? ` · ${body.hrComments}` : ""}`,
        userId: actor?._id, userName: nameOf(actor) || "HR", userEmail: actor?.email || "", userRole: actor?.userRole,
    }).catch(() => undefined);
    await raiseHrAlert({
        key: `probation-decided:${r._id}`, kind: `probation_${plan.decision}`, employeeId: empId,
        icon: plan.decision === "confirm" ? "🎊" : plan.decision === "extend" ? "📅" : "🚪",
        tone: plan.decision === "confirm" ? "good" : plan.decision === "extend" ? "warning" : "attention",
        title: `Probation decision: ${name}`,
        text: `${what.charAt(0).toUpperCase()}${what.slice(1)} (by ${nameOf(actor) || "HR"}).`,
        link: `/hr/probation/review/${r._id}`,
        createdBy: actor?._id,
    });
    return { review: r, letter: letter?.error ? { error: letter.error } : letter ? { refNo: letter.refNo } : null, exitCaseId: exitCase?._id };
}

/**
 * HR decides straight from the board (no manager review), or sets the status of an older record.
 * decision "not_applicable" = this person has no probation.
 */
export async function quickDecide(employeeId: string, body: any, actor: any) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee.");
    const emp: any = await Employee.findById(employeeId).select(EMP).lean();
    if (!emp) throw new HrError("Employee not found.", 404);
    if (body?.decision === "not_applicable") {
        await Employee.updateOne({ _id: employeeId }, { $set: { confirmationStatus: "not_applicable" } });
        await ProbationReview.updateMany({ employeeId, status: { $in: ["awaiting_manager", "awaiting_hr"] } }, { $set: { status: "cancelled" } });
        createAuditLog({
            entityType: "other", entityId: emp._id, entityName: nameOf(emp), action: "PROBATION_NOT_APPLICABLE",
            actionDescription: `${nameOf(emp)}: probation marked not applicable`,
            userId: actor?._id, userName: nameOf(actor) || "HR", userEmail: actor?.email || "", userRole: actor?.userRole,
        }).catch(() => undefined);
        return { review: null };
    }
    let review: any = await ProbationReview.findOne({ employeeId, status: { $in: ["awaiting_manager", "awaiting_hr"] } });
    let created = false;
    if (!review) {
        const end = probationEnd(emp, await months());
        if (!end) throw new HrError("This employee is not on probation.", 409);
        review = await ProbationReview.create({ employeeId: emp._id, reviewerId: emp.reportingTo || undefined, probationEndDate: end, dueDate: end, status: "awaiting_hr" });
        created = true;
    }
    try {
        return await decide(String(review._id), body, actor);
    } catch (e) {
        // Don't leave an empty review behind when the decision was invalid.
        if (created) await ProbationReview.deleteOne({ _id: review._id, status: "awaiting_hr" });
        throw e;
    }
}

export async function getForEmployee(employeeId: string) {
    const m = await months();
    const emp: any = await Employee.findById(employeeId).select(EMP).lean();
    const reviews = await ProbationReview.find({ employeeId }).select("status probationEndDate hrDecision decidedAt extendMonths recommendation").sort({ createdAt: -1 }).lean();
    const s = probationState(emp, m);
    return { probationEndDate: probationEnd(emp, m), phase: s.phase, daysLeft: s.daysLeft, confirmationStatus: emp?.confirmationStatus || null, dateOfConfirmation: s.confirmedOn || (emp?.confirmationStatus === "confirmed" ? emp?.dateOfConfirmation : null), reviews };
}

export async function myPendingReviews(managerId: string) {
    return ProbationReview.find({ reviewerId: managerId, status: "awaiting_manager" }).populate("employeeId", "firstName lastName designation").lean();
}
