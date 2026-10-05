import { Request, Response } from "express";
import * as hr from "../services/hrService";
import * as shifts from "../services/shiftService";
import { canViewPrivate, isHrUser, getMissingDefaultMembers } from "../middleware/hrAccess";
import { PiiKeyMissingError } from "../utils/fieldCrypto";

function fail(res: Response, status: number, message: string, extra: any = {}) {
    res.status(status).json({ success: false, message, ...extra });
}

function handleError(res: Response, error: any, fallback: string) {
    if (error instanceof hr.HrError) return fail(res, error.status, error.message, { ...(error.field ? { field: error.field } : {}), ...(error.extra || {}) });
    if (error instanceof shifts.ShiftError) return fail(res, error.status, error.message);
    if (error instanceof PiiKeyMissingError) return fail(res, 503, "Secure storage isn't configured yet — ask the administrator to set PII_ENCRYPTION_KEY.", { code: "PII_KEY_MISSING" });
    if (error?.name === "ValidationError") {
        const detail = Object.values(error.errors || {}).map((e: any) => e.message).join(" • ");
        return fail(res, 400, detail || "Some fields are invalid.");
    }
    if (error?.name === "CastError") return fail(res, 400, `Invalid value for ${error.path}.`);
    console.error(`[HR] ${fallback}`, error);
    fail(res, 500, fallback);
}

const me = (req: Request) => (req as any).user;

/** Wrap a handler with the shared error mapping. */
const h = (fallback: string, fn: (req: Request, res: Response) => Promise<any>) => async (req: Request, res: Response) => {
    try {
        await fn(req, res);
    } catch (error) {
        handleError(res, error, fallback);
    }
};

// ─── Self ────────────────────────────────────────────────────────────

export const myAccess = h("Could not load your access.", async (req, res) => {
    res.json({ success: true, ...(await hr.getUserHrFlags(me(req))) });
});

export const getMyPrivate = h("Could not load your profile.", async (req, res) => {
    await hr.ensureOnboardingDeadline(String(me(req)._id));
    const profile = await hr.getPrivateProfile(String(me(req)._id));
    if (!profile) return fail(res, 404, "Profile not found.");
    res.json({ success: true, profile });
});

export const saveMyPrivate = h("Could not save your details.", async (req, res) => {
    const profile = await hr.savePrivateProfile(String(me(req)._id), req.body || {}, me(req), { asSelf: true });
    res.json({ success: true, profile });
});

export const submitMyOnboarding = h("Could not submit your profile.", async (req, res) => {
    const profile = await hr.submitOnboarding(String(me(req)._id), !!req.body?.consent, me(req));
    res.json({ success: true, message: "Profile submitted — welcome aboard!", profile });
});

export const deferMyOnboarding = h("Could not save for later.", async (req, res) => {
    const r = await hr.deferOnboarding(String(me(req)._id));
    res.json({ success: true, message: "Saved — you can finish later", ...r, flags: await hr.getUserHrFlags(me(req)) });
});

export const setEmployeeOnboardingDeadline = h("Could not update the deadline.", async (req, res) => {
    const d = await hr.setOnboardingDeadline(req.params.id, req.body?.deadline, me(req));
    res.json({ success: true, message: `Deadline set to ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`, deadline: d });
});

export const getSettings = h("Could not load HR settings.", async (_req, res) => {
    const { getHrSettings } = await import("../models/hrModel/hrSettings.model");
    res.json({ success: true, settings: await getHrSettings() });
});

export const updateSettings = h("Could not save HR settings.", async (req, res) => {
    const { updateHrSettings } = await import("../models/hrModel/hrSettings.model");
    res.json({ success: true, message: "HR settings saved", settings: await updateHrSettings(req.body || {}, String(me(req)._id)) });
});

export const requestMyChange = h("Could not send your request.", async (req, res) => {
    const r = await hr.requestChange(String(me(req)._id), req.body?.message, me(req));
    res.json({ success: true, message: "HR has been notified.", ...r });
});

export const getMyShift = h("Could not load your shift.", async (req, res) => {
    const { shift } = await shifts.resolveShiftFor(String(me(req)._id), new Date());
    res.json({ success: true, shift, history: await shifts.getAssignmentHistory(String(me(req)._id)) });
});

// ─── Employee private record (self or HR) ────────────────────────────

export const getEmployeePrivate = h("Could not load this profile.", async (req, res) => {
    if (!(await canViewPrivate(me(req), req.params.id))) return fail(res, 403, "Private details are visible only to the employee and HR.", { code: "HR_FORBIDDEN" });
    const profile = await hr.getPrivateProfile(req.params.id);
    if (!profile) return fail(res, 404, "Employee not found.");
    res.json({ success: true, profile, canEdit: await isHrUser(me(req)) });
});

export const updateEmployeePrivate = h("Could not save the record.", async (req, res) => {
    const profile = await hr.savePrivateProfile(req.params.id, req.body || {}, me(req), { asSelf: false });
    res.json({ success: true, message: "Saved", profile });
});

export const updateEmployeeJob = h("Could not save the job details.", async (req, res) => {
    const { changed, profile } = await hr.updateEmployeeJob(req.params.id, req.body || {}, me(req));
    res.json({ success: true, message: changed.length ? "Job details updated" : "Nothing changed", changed, profile });
});

export const revealEmployeeField = h("Could not reveal this value.", async (req, res) => {
    if (!(await canViewPrivate(me(req), req.params.id))) return fail(res, 403, "Not allowed.", { code: "HR_FORBIDDEN" });
    const value = await hr.revealField(req.params.id, String(req.body?.field || ""), me(req), {
        ip: req.ip,
        userAgent: req.headers["user-agent"],
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, value });
});

export const reopenEmployeeOnboarding = h("Could not reopen the profile.", async (req, res) => {
    const ok = await hr.reopenOnboarding(req.params.id, me(req));
    if (!ok) return fail(res, 404, "Nothing to reopen — the profile isn't submitted.");
    res.json({ success: true, message: "Reopened — the employee has been notified." });
});

export const setEmployeeExempt = h("Could not update the exemption.", async (req, res) => {
    const ok = await hr.setOnboardingExempt(req.params.id, !!req.body?.exempt);
    if (!ok) return fail(res, 404, "Employee not found.");
    res.json({ success: true, message: req.body?.exempt ? "Exempted from onboarding" : "Onboarding required again" });
});

export const getEmployeeShiftHistory = h("Could not load shift history.", async (req, res) => {
    if (!(await canViewPrivate(me(req), req.params.id))) return fail(res, 403, "Not allowed.");
    const { shift } = await shifts.resolveShiftFor(req.params.id, new Date());
    res.json({ success: true, shift, history: await shifts.getAssignmentHistory(req.params.id) });
});

// ─── HR screens ──────────────────────────────────────────────────────

export const getDirectory = h("Could not load employee records.", async (_req, res) => {
    res.json({ success: true, employees: await hr.getDirectory() });
});

export const getDashboard = h("Could not load the HR dashboard.", async (_req, res) => {
    res.json({ success: true, dashboard: await hr.getHrDashboard() });
});

export const nudge = h("Could not send reminders.", async (req, res) => {
    const r = await hr.nudgeOnboarding(req.body?.employeeIds || []);
    const extra = r.skipped ? ` · ${r.skipped} skipped (not initiated, completed or exempt)` : "";
    res.json({ success: true, message: r.notified ? `Reminder sent to ${r.notified} employee(s)${extra}` : `Nobody to remind${extra}`, ...r });
});

export const initiateOnboarding = h("Could not initiate onboarding.", async (req, res) => {
    const b = req.body || {};
    const r = await hr.initiateOnboarding(b.employeeIds || [], { deadline: b.deadline, note: b.note, sendEmail: b.sendEmail !== false }, me(req));
    const parts = [
        r.initiated && `${r.initiated} initiated`,
        r.reinvited && `${r.reinvited} re-invited`,
        r.skipped.length && `${r.skipped.length} skipped`,
    ].filter(Boolean);
    res.json({ success: true, message: parts.length ? `Onboarding: ${parts.join(" · ")}` : "Nothing to do", ...r });
});

export const withdrawOnboarding = h("Could not withdraw onboarding.", async (req, res) => {
    const r = await hr.withdrawOnboarding(req.body?.employeeIds || [], me(req));
    res.json({ success: true, message: `${r.withdrawn} withdrawn${r.skipped.length ? ` · ${r.skipped.length} skipped` : ""}`, ...r });
});

// ─── HR Access list (Super Developer) ────────────────────────────────

export const getAccessList = h("Could not load HR access.", async (_req, res) => {
    const [members, missingDefaults] = await Promise.all([hr.getAccessList(), getMissingDefaultMembers()]);
    res.json({ success: true, members, missingDefaults });
});

export const addAccess = h("Could not add HR access.", async (req, res) => {
    const r = await hr.addAccessMembers(req.body?.employeeIds || [], String(me(req)._id));
    res.json({ success: true, message: `${r.added} member(s) added`, ...r });
});

export const removeAccess = h("Could not remove HR access.", async (req, res) => {
    const ok = await hr.removeAccessMember(req.params.employeeId);
    if (!ok) return fail(res, 404, "Not on the HR access list.");
    res.json({ success: true, message: "Access removed" });
});

// ─── Shifts ──────────────────────────────────────────────────────────

export const listShifts = h("Could not load shifts.", async (_req, res) => {
    res.json({ success: true, shifts: await shifts.listShifts() });
});

export const createShift = h("Could not create the shift.", async (req, res) => {
    const shift = await shifts.createShift(req.body || {}, String(me(req)._id));
    res.status(201).json({ success: true, message: "Shift created", shift });
});

export const updateShift = h("Could not update the shift.", async (req, res) => {
    const shift = await shifts.updateShift(req.params.id, req.body || {}, String(me(req)._id));
    if (!shift) return fail(res, 404, "Shift not found.");
    res.json({ success: true, message: "Shift updated", shift });
});

export const deleteShift = h("Could not delete the shift.", async (req, res) => {
    const shift = await shifts.deleteShift(req.params.id, String(me(req)._id));
    if (!shift) return fail(res, 404, "Shift not found.");
    res.json({ success: true, message: "Shift deleted — its employees fall back to the default shift" });
});

export const makeDefaultShift = h("Could not set the default shift.", async (req, res) => {
    const shift = await shifts.setDefaultShift(req.params.id, String(me(req)._id));
    if (!shift) return fail(res, 404, "Shift not found.");
    res.json({ success: true, message: `${shift.name} is now the default shift` });
});

export const assignShift = h("Could not assign the shift.", async (req, res) => {
    const r = await shifts.assignShift(req.body || {}, String(me(req)._id));
    res.json({ success: true, message: `${r.shift} assigned to ${r.assigned} employee(s)`, ...r });
});

export const getRoster = h("Could not load the roster.", async (req, res) => {
    const { from, to, departmentId } = req.query as any;
    res.json({ success: true, ...(await shifts.getRoster(from, to, departmentId)) });
});
