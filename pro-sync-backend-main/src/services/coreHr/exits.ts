import mongoose from "mongoose";
import moment from "moment-timezone";
import { ExitCase } from "../../models/hrModel/coreHr.models";
import Employee from "../../models/employeeModel/employee.model";
import { HrError } from "../hrService";
import { getHrAccessDoc } from "../../middleware/hrAccess";
import { createNotification } from "../notificationService";

/**
 * Exit checklist (offboarding). Replaces "delete employee": a case tracks
 * every step, auto-tasks tick themselves off from live data (assets returned,
 * license seats revoked, biometric unlinked), and completing the case
 * finally deactivates the account via removeUser().
 */

const DAY = 86400000;

const DEFAULT_TASKS = [
    { key: "assets", title: "Return company assets", owner: "admin", auto: true },
    { key: "licenses", title: "Revoke software license seats", owner: "it", auto: true },
    { key: "handover", title: "Hand over open tasks & projects", owner: "manager" },
    { key: "knowledge_transfer", title: "Knowledge transfer / documentation", owner: "manager" },
    { key: "email_access", title: "Disable email & third-party accounts", owner: "it" },
    { key: "biometric", title: "Remove biometric access", owner: "it", auto: true },
    { key: "exit_interview", title: "Exit interview", owner: "employee" },
    { key: "fnf", title: "Full & final settlement", owner: "finance" },
    { key: "letters", title: "Issue experience & relieving letters", owner: "hr" },
];

export const EXIT_INTERVIEW_QUESTIONS = [
    "What is the main reason you're leaving?",
    "What did you enjoy most about working here?",
    "What could we have done better?",
    "How would you describe your relationship with your manager?",
    "Would you recommend us as a place to work? Why?",
    "Anything else you'd like to share?",
];

async function notifyHr(title: string, message: string, link: string) {
    const doc = await getHrAccessDoc();
    await Promise.all(doc.members.map((m) => createNotification({ userId: String(m.employeeId), type: "system", title, message, metadata: { type: "hr_exit", link } }).catch(() => undefined)));
}

export async function startExit(employeeId: string, data: any, actor: any) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee.");
    const emp: any = await Employee.findOne({ _id: employeeId, isDeleted: { $ne: true } }).select("firstName lastName reportingTo").lean();
    if (!emp) throw new HrError("Employee not found or already removed.", 404);
    if (await ExitCase.exists({ employeeId, status: "in_progress" })) throw new HrError("An exit is already in progress for this employee.", 409);
    const lwd = data.lastWorkingDay ? new Date(data.lastWorkingDay) : null;
    if (!lwd || isNaN(lwd.getTime())) throw new HrError("Last working day is required.", 400, "lastWorkingDay");

    const exit = await ExitCase.create({
        employeeId,
        type: data.type || "resignation",
        resignationDate: data.resignationDate ? new Date(data.resignationDate) : new Date(),
        lastWorkingDay: lwd,
        noticeDays: data.noticeDays,
        reason: data.reason,
        tasks: DEFAULT_TASKS.map((t) => ({ ...t, status: "pending" })),
        initiatedBy: actor?._id,
    });
    await Employee.updateOne({ _id: employeeId }, { $set: { employmentStatus: "notice" } });

    const name = `${emp.firstName} ${emp.lastName}`;
    await notifyHr(`🚪 Exit started: ${name}`, `Last working day ${moment(lwd).format("D MMM YYYY")}.`, `/hr/exits/${exit._id}`);
    if (emp.reportingTo) {
        createNotification({ userId: String(emp.reportingTo), type: "system", title: `🚪 ${name} is leaving`, message: `Last working day ${moment(lwd).format("D MMM")}. Please plan the handover.`, metadata: { type: "hr_exit", link: `/hr/exits/${exit._id}` } }).catch(() => undefined);
    }
    createNotification({ userId: employeeId, type: "system", title: "📝 Exit interview", message: "Please share your feedback before your last working day.", metadata: { type: "hr_exit_interview", link: "/employee/profile?tab=exit" } }).catch(() => undefined);
    return exit;
}

/** Refresh auto tasks from live data and attach holdings for the case page. */
async function withLiveData(exit: any) {
    const empId = String(exit.employeeId?._id || exit.employeeId);
    const [{ getEmployeeHoldings }, emp] = await Promise.all([
        import("../inventoryService"),
        Employee.findById(empId).select("biometricId").lean() as any,
    ]);
    const holdings: any = await getEmployeeHoldings(empId).catch(() => null);
    const assetsLeft = holdings?.assets?.length || 0;
    const seatsLeft = holdings?.licenses?.length || 0;
    const live: Record<string, boolean> = { assets: assetsLeft === 0, licenses: seatsLeft === 0, biometric: !emp?.biometricId };
    let changed = false;
    for (const t of exit.tasks) {
        if (!t.auto || t.status === "na") continue;
        const done = live[t.key];
        if (done && t.status !== "done") { t.status = "done"; t.doneAt = new Date(); changed = true; }
        if (!done && t.status === "done") { t.status = "pending"; t.doneAt = undefined; changed = true; }
    }
    if (changed && exit.save) await exit.save();
    return { holdings: { assets: holdings?.assets || [], licenses: holdings?.licenses || [] }, biometricId: emp?.biometricId || null };
}

export async function listExits(status = "in_progress") {
    const q: any = status === "all" ? {} : { status };
    const cases: any[] = await ExitCase.find(q)
        .populate("employeeId", "firstName lastName designation department color initials")
        .sort({ status: 1, lastWorkingDay: 1 })
        .limit(200)
        .lean();
    return cases.map((c) => {
        const applicable = c.tasks.filter((t: any) => t.status !== "na");
        const done = applicable.filter((t: any) => t.status === "done").length;
        return { ...c, progress: applicable.length ? Math.round((done / applicable.length) * 100) : 100 };
    });
}

async function load(id: string) {
    if (!mongoose.isValidObjectId(id)) throw new HrError("Invalid exit case.");
    const exit: any = await ExitCase.findById(id)
        .populate("employeeId", "firstName lastName designation department color initials email dateOfJoining reportingTo")
        .populate("initiatedBy", "firstName lastName")
        .populate("tasks.doneBy", "firstName lastName");
    if (!exit) throw new HrError("Exit case not found.", 404);
    return exit;
}

export async function getExit(id: string) {
    const exit = await load(id);
    const live = await withLiveData(exit);
    return { exit, ...live, questions: EXIT_INTERVIEW_QUESTIONS };
}

export async function updateExit(id: string, patch: any) {
    const exit = await load(id);
    if (exit.status !== "in_progress") throw new HrError("This exit is closed.", 409);
    for (const k of ["type", "reason", "noticeDays"]) if (patch[k] !== undefined) exit[k] = patch[k];
    for (const k of ["lastWorkingDay", "resignationDate"]) if (patch[k]) exit[k] = new Date(patch[k]);
    if (patch.fnf) exit.fnf = { ...(exit.fnf?.toObject?.() || exit.fnf || {}), ...patch.fnf, ...(patch.fnf.settledOn ? { settledOn: new Date(patch.fnf.settledOn) } : {}) };
    if (patch.fnf?.settledOn) {
        const t = exit.tasks.find((x: any) => x.key === "fnf");
        if (t) { t.status = "done"; t.doneAt = new Date(); }
    }
    await exit.save();
    return exit;
}

export async function updateTask(id: string, key: string, body: { status: string; notes?: string }, actor: any) {
    const exit = await load(id);
    if (exit.status !== "in_progress") throw new HrError("This exit is closed.", 409);
    const t = exit.tasks.find((x: any) => x.key === key);
    if (!t) throw new HrError("Task not found.", 404);
    if (!["pending", "done", "na"].includes(body.status)) throw new HrError("Invalid status.");
    if (t.auto && body.status === "done") throw new HrError("This task completes automatically once the items are cleared.", 400);
    t.status = body.status;
    t.notes = body.notes ?? t.notes;
    t.doneBy = body.status === "done" ? actor?._id : undefined;
    t.doneAt = body.status === "done" ? new Date() : undefined;
    await exit.save();
    return exit;
}

/** Flag everything the leaver holds for return (inventory) — the assets/licenses tasks then track it. */
export async function startReclaim(id: string, actor: any) {
    const exit = await load(id);
    const { reclaimForEmployee } = await import("../inventoryService");
    return reclaimForEmployee(String(exit.employeeId._id), actor, "offboarding");
}

export async function removeBiometric(id: string) {
    const exit = await load(id);
    await Employee.updateOne({ _id: exit.employeeId._id }, { $set: { biometricId: null } });
    const { clearBiometricEmployeeCache } = await import("../biometricSyncService");
    clearBiometricEmployeeCache();
    await withLiveData(exit);
    return exit;
}

export async function submitInterview(employeeId: string, body: { answers: { question: string; answer: string }[]; rating?: number }) {
    const exit: any = await ExitCase.findOne({ employeeId, status: "in_progress" });
    if (!exit) throw new HrError("No exit in progress.", 404);
    exit.exitInterview = { answers: (body.answers || []).slice(0, 20).map((a) => ({ question: String(a.question).slice(0, 300), answer: String(a.answer || "").slice(0, 3000) })), rating: Number(body.rating) || undefined, submittedAt: new Date() };
    const t = exit.tasks.find((x: any) => x.key === "exit_interview");
    if (t) { t.status = "done"; t.doneAt = new Date(); }
    await exit.save();
    await notifyHr("📝 Exit interview submitted", "An employee submitted their exit interview.", `/hr/exits/${exit._id}`);
    return { submitted: true };
}

export async function myExit(employeeId: string) {
    const exit: any = await ExitCase.findOne({ employeeId, status: "in_progress" }).select("lastWorkingDay type exitInterview status").lean();
    return exit ? { ...exit, questions: EXIT_INTERVIEW_QUESTIONS } : null;
}

export async function completeExit(id: string, actor: any, force = false) {
    const exit = await load(id);
    if (exit.status !== "in_progress") throw new HrError("This exit is already closed.", 409);
    await withLiveData(exit);
    const open = exit.tasks.filter((t: any) => t.status === "pending");
    if (open.length && !force) throw new HrError(`Still open: ${open.map((t: any) => t.title).join(", ")}. Mark them done or N/A first.`, 409, undefined, { open: open.map((t: any) => t.key) });
    exit.status = "completed";
    exit.completedBy = actor?._id;
    exit.completedAt = new Date();
    await exit.save();
    await Employee.updateOne({ _id: exit.employeeId._id }, { $set: { employmentStatus: "exited" } });
    const { removeUser } = await import("../userService");
    await removeUser(String(exit.employeeId._id));
    return exit;
}

export async function cancelExit(id: string) {
    const exit = await load(id);
    if (exit.status !== "in_progress") throw new HrError("Only an open exit can be cancelled.", 409);
    exit.status = "cancelled";
    await exit.save();
    await Employee.updateOne({ _id: exit.employeeId._id }, { $set: { employmentStatus: "active" } });
    return exit;
}

/** Cron: remind HR 7 days and 1 day before the last working day; flag open tasks on the day. */
export async function runExitReminders(batchId?: string): Promise<number> {
    const cases: any[] = await ExitCase.find({ status: "in_progress", lastWorkingDay: { $lte: new Date(Date.now() + 7 * DAY + 3600000) } })
        .populate("employeeId", "firstName lastName")
        .lean();
    let sent = 0;
    for (const c of cases) {
        const days = Math.ceil((new Date(c.lastWorkingDay).getTime() - Date.now()) / DAY);
        const bucket = days <= 0 ? "lwd" : days <= 1 ? "1d" : days <= 7 ? "7d" : null;
        if (!bucket) continue;
        const key = `${new Date(c.lastWorkingDay).toISOString().slice(0, 10)}:${bucket}`;
        if ((c.remindedFor || []).includes(key)) continue;
        const openTasks = c.tasks.filter((t: any) => t.status === "pending").length;
        const name = `${c.employeeId?.firstName || ""} ${c.employeeId?.lastName || ""}`.trim();
        await notifyHr(
            bucket === "lwd" ? `🚪 Last working day: ${name}` : `🚪 ${name} leaves in ${days} day(s)`,
            openTasks ? `${openTasks} exit task(s) still open.` : "All exit tasks are complete — close the case.",
            `/hr/exits/${c._id}`
        );
        const { raiseHrAlert } = await import("../alerts/hrAlerts");
        await raiseHrAlert({
            key: `exit:${c._id}:${key}`, kind: "exit_upcoming", batchId, employeeId: c.employeeId?._id,
            icon: "🚪", tone: bucket === "lwd" ? "attention" : "warning",
            title: name, text: `${bucket === "lwd" ? "last working day is today" : `leaves in ${days} day(s)`} — ${openTasks ? `${openTasks} exit task(s) still open` : "all exit tasks done, close the case"}`,
            link: `/hr/exits/${c._id}`,
        });
        await ExitCase.updateOne({ _id: c._id }, { $addToSet: { remindedFor: key } });
        sent++;
    }
    return sent;
}
