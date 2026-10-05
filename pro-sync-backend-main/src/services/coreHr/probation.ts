import mongoose from "mongoose";
import moment from "moment-timezone";
import { ProbationReview } from "../../models/hrModel/coreHr.models";
import Employee from "../../models/employeeModel/employee.model";
import { getHrSettings } from "../../models/hrModel/hrSettings.model";
import { HrError } from "../hrService";
import { isHrUser, getHrAccessDoc } from "../../middleware/hrAccess";
import { createNotification } from "../notificationService";

/**
 * Probation → confirmation. 30 days before an employee's probation ends a
 * review is opened for their manager; the manager rates and recommends; HR
 * decides (confirm → confirmation letter, extend → new end date, terminate →
 * an exit case).
 */

const DAY = 86400000;
const EMP = "firstName lastName designation department color initials dateOfJoining reportingTo probationEndDate confirmationStatus dateOfConfirmation";

/** Explicit probationEndDate, else joining date + default months. Null once confirmed / not applicable. */
export function probationEndFor(emp: any, defaultMonths: number): Date | null {
    if (!emp || ["confirmed", "not_applicable"].includes(emp.confirmationStatus)) return null;
    if (!emp.confirmationStatus && emp.dateOfConfirmation && new Date(emp.dateOfConfirmation) <= new Date()) return null;
    if (emp.probationEndDate) return new Date(emp.probationEndDate);
    if (!emp.dateOfJoining || !defaultMonths) return null;
    return moment.tz(emp.dateOfJoining, "Asia/Kolkata").add(defaultMonths, "months").toDate();
}

async function hrIds(): Promise<string[]> {
    const doc = await getHrAccessDoc();
    return doc.members.map((m) => String(m.employeeId));
}

const notify = (userId: any, title: string, message: string, link: string) =>
    createNotification({ userId: String(userId), type: "system", title, message, metadata: { type: "hr_probation", link } }).catch(() => undefined);

async function openReview(emp: any, end: Date) {
    const review = await ProbationReview.create({
        employeeId: emp._id,
        reviewerId: emp.reportingTo || undefined,
        probationEndDate: end,
        dueDate: new Date(end.getTime() - 7 * DAY),
        status: emp.reportingTo ? "awaiting_manager" : "awaiting_hr",
    });
    const name = `${emp.firstName} ${emp.lastName}`;
    if (emp.reportingTo) {
        await notify(emp.reportingTo, `📝 Probation review: ${name}`, `${name}'s probation ends ${moment(end).format("D MMM")}. Please submit your review.`, `/hr/probation/review/${review._id}`);
    }
    for (const id of await hrIds()) await notify(id, `📝 Probation ending: ${name}`, `Probation ends ${moment(end).format("D MMM")}.${emp.reportingTo ? "" : " No manager is set — HR needs to review."}`, "/hr/probation");
    return review;
}

/** Cron: open reviews 30 days ahead, remind managers at 7 days, escalate overdue. */
export async function runProbationCycle(): Promise<{ opened: number; reminded: number }> {
    const { probationDefaultMonths = 6 } = await getHrSettings();
    const employees: any[] = await Employee.find({ isDeleted: { $ne: true }, employmentStatus: { $ne: "exited" } }).select(EMP).lean();
    const open = new Set(((await ProbationReview.find({ status: { $in: ["awaiting_manager", "awaiting_hr"] } }).select("employeeId").lean()) as any[]).map((r) => String(r.employeeId)));
    let opened = 0;
    for (const e of employees) {
        const end = probationEndFor(e, probationDefaultMonths);
        if (!end || open.has(String(e._id))) continue;
        const daysLeft = (end.getTime() - Date.now()) / DAY;
        if (daysLeft > 30 || daysLeft < -60) continue; // far future, or long-past data we won't auto-chase
        await openReview(e, end);
        opened++;
    }

    let reminded = 0;
    const pending: any[] = await ProbationReview.find({ status: "awaiting_manager" }).populate("employeeId", "firstName lastName").lean();
    for (const r of pending) {
        const daysToEnd = Math.ceil((new Date(r.probationEndDate).getTime() - Date.now()) / DAY);
        const bucket = daysToEnd <= 0 ? "overdue" : daysToEnd <= 7 ? "7d" : null;
        if (!bucket) continue;
        const key = `${new Date(r.probationEndDate).toISOString().slice(0, 10)}:${bucket}`;
        if ((r.remindedFor || []).includes(key)) continue;
        const name = `${r.employeeId?.firstName || ""} ${r.employeeId?.lastName || ""}`.trim();
        if (r.reviewerId) await notify(r.reviewerId, `⏰ Probation review due: ${name}`, bucket === "overdue" ? "The probation period has ended — please submit your review now." : `Due in ${daysToEnd} day(s).`, `/hr/probation/review/${r._id}`);
        if (bucket === "overdue") for (const id of await hrIds()) await notify(id, `⚠️ Probation review overdue: ${name}`, "The manager hasn't submitted a review.", "/hr/probation");
        await ProbationReview.updateOne({ _id: r._id }, { $addToSet: { remindedFor: key } });
        reminded++;
    }
    return { opened, reminded };
}

export async function getBoard() {
    const { probationDefaultMonths = 6 } = await getHrSettings();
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
    const upcoming = (employees as any[])
        .map((e) => ({ employee: e, probationEndDate: probationEndFor(e, probationDefaultMonths) }))
        .filter((x) => x.probationEndDate && !withReview.has(String(x.employee._id)) && x.probationEndDate.getTime() - Date.now() < 90 * DAY)
        .sort((a, b) => a.probationEndDate!.getTime() - b.probationEndDate!.getTime());
    return { reviews, upcoming };
}

export async function startReview(employeeId: string) {
    const { probationDefaultMonths = 6 } = await getHrSettings();
    const emp: any = await Employee.findById(employeeId).select(EMP).lean();
    if (!emp) throw new HrError("Employee not found.", 404);
    if (await ProbationReview.exists({ employeeId, status: { $in: ["awaiting_manager", "awaiting_hr"] } })) throw new HrError("A review is already open for this employee.", 409);
    const end = probationEndFor(emp, probationDefaultMonths) || new Date();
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
    const name = `${r.employeeId?.firstName} ${r.employeeId?.lastName}`;
    for (const hid of await hrIds()) await notify(hid, `✅ Probation review submitted: ${name}`, `Manager recommends: ${body.recommendation}.`, "/hr/probation");
    return r;
}

export async function decide(id: string, body: { decision: string; extendMonths?: number; hrComments?: string; issueLetter?: boolean; lastWorkingDay?: string }, actor: any) {
    const { r, hr } = await loadForViewer(id, actor);
    if (!hr) throw new HrError("Only HR can decide.", 403);
    if (r.status === "decided") throw new HrError("Already decided.", 409);
    const decision = body.decision;
    if (!["confirm", "extend", "terminate"].includes(decision)) throw new HrError("Choose confirm, extend or terminate.", 400);

    r.hrDecision = decision;
    r.hrComments = body.hrComments;
    r.decidedBy = actor?._id;
    r.decidedAt = new Date();
    r.status = "decided";
    const empId = String(r.employeeId?._id || r.employeeId);
    const end = new Date(r.probationEndDate);
    let letter: any = null;
    let exitCase: any = null;

    if (decision === "confirm") {
        const confirmedOn = end > new Date() ? end : new Date();
        await Employee.updateOne({ _id: empId }, { $set: { confirmationStatus: "confirmed", dateOfConfirmation: confirmedOn, probationEndDate: end } });
        if (body.issueLetter !== false) {
            const { issueLetter } = await import("./letters");
            letter = await issueLetter({ templateKey: "confirmation", employeeId: empId, extra: { dateOfConfirmation: confirmedOn } }, actor).catch((e) => ({ error: e.message }));
        }
    } else if (decision === "extend") {
        const months = Math.max(1, Number(body.extendMonths) || r.recommendedExtendMonths || 3);
        const newEnd = moment(end).add(months, "months").toDate();
        r.extendMonths = months;
        await Employee.updateOne({ _id: empId }, { $set: { confirmationStatus: "extended", probationEndDate: newEnd } });
        if (body.issueLetter !== false) {
            const { issueLetter } = await import("./letters");
            letter = await issueLetter({ templateKey: "probation_extension", employeeId: empId, extra: { probationEndDate: end, newProbationEndDate: newEnd } }, actor).catch((e) => ({ error: e.message }));
        }
    } else {
        const { startExit } = await import("./exits");
        exitCase = await startExit(empId, { type: "termination", lastWorkingDay: body.lastWorkingDay || end.toISOString(), reason: body.hrComments || "Probation not confirmed" }, actor);
    }
    if (letter?.issue) r.letterIssueId = letter.issue._id;
    await r.save();
    return { review: r, letter: letter?.error ? { error: letter.error } : letter ? { refNo: letter.refNo } : null, exitCaseId: exitCase?._id };
}

export async function getForEmployee(employeeId: string) {
    const { probationDefaultMonths = 6 } = await getHrSettings();
    const emp: any = await Employee.findById(employeeId).select(EMP).lean();
    const reviews = await ProbationReview.find({ employeeId }).select("status probationEndDate hrDecision decidedAt extendMonths recommendation").sort({ createdAt: -1 }).lean();
    return { probationEndDate: probationEndFor(emp, probationDefaultMonths), confirmationStatus: emp?.confirmationStatus || null, dateOfConfirmation: emp?.dateOfConfirmation, reviews };
}

export async function myPendingReviews(managerId: string) {
    return ProbationReview.find({ reviewerId: managerId, status: "awaiting_manager" }).populate("employeeId", "firstName lastName designation").lean();
}
