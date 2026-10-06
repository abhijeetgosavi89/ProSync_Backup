import { Router, Request, Response, RequestHandler, NextFunction } from "express";
import mongoose from "mongoose";
import { authMiddleware } from "../middleware/authMiddleware";
import * as svc from "../services/survey/surveyService";
import { buildSurveyWorkbook } from "../services/survey/surveyExport";
import { Survey, SurveyAssignment } from "../models/surveyModel/survey.models";
import Employee from "../models/employeeModel/employee.model";
import { createAuditLog } from "../services/auditLogService";
import * as coWork from "../services/survey/coWork";

/**
 * 360° Survey.
 *   /survey/me/access          everyone — am I a survey manager? + pending count
 *   /survey/my/*               everyone — my assignments, fill, save, submit, my results
 *   /survey/access*            Super Developer — who may manage surveys
 *   /survey/templates*, /survey/surveys*   survey managers
 */
const router = Router();
const auth = authMiddleware as RequestHandler;
const me = (req: Request) => (req as any).user;
const isSuperDev = (u: any) => String(u?.userRole || "").toLowerCase() === "super developer";

const h = (fn: (req: Request, res: Response) => Promise<any>): RequestHandler => async (req, res) => {
    try {
        await fn(req, res);
    } catch (err: any) {
        if (err instanceof svc.SurveyError) { res.status(err.status).json({ success: false, message: err.message, fields: err.fields }); return; }
        if (err instanceof coWork.CoWorkError) { res.status(err.status).json({ success: false, message: err.message }); return; }
        if (err?.name === "ValidationError") { res.status(400).json({ success: false, message: Object.values(err.errors || {}).map((e: any) => e.message).join(" • ") }); return; }
        console.error("[Survey]", err);
        res.status(500).json({ success: false, message: "Something went wrong with the survey." });
    }
};

const manager: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
        if (await svc.isSurveyManager(me(req))) return next();
        res.status(403).json({ success: false, message: "You don't have access to 360° Survey management." });
    } catch (e) { next(e); }
};
const superDev: RequestHandler = (req, res, next) => {
    if (isSuperDev(me(req))) return next();
    res.status(403).json({ success: false, message: "Only the Super Developer can manage survey access." });
};

// ── Everyone ──
router.get("/survey/me/access", auth, h(async (req, res) => {
    const [isManager, summary] = await Promise.all([svc.isSurveyManager(me(req)), svc.myPendingSummary(String(me(req)._id))]);
    res.json({ success: true, isManager, isSuperDeveloper: isSuperDev(me(req)), ...summary });
}));
router.get("/survey/my", auth, h(async (req, res) => { res.json({ success: true, assignments: await svc.myAssignments(String(me(req)._id)) }); }));
router.get("/survey/my/results", auth, h(async (req, res) => { res.json({ success: true, results: await svc.myResults(String(me(req)._id)) }); }));
router.get("/survey/my/:assignmentId", auth, h(async (req, res) => { res.json({ success: true, ...(await svc.getMyAssignment(req.params.assignmentId, me(req))) }); }));
router.put("/survey/my/:assignmentId/draft", auth, h(async (req, res) => { res.json({ success: true, ...(await svc.saveDraft(req.params.assignmentId, me(req), req.body?.answers || {})) }); }));
router.post("/survey/my/:assignmentId/submit", auth, h(async (req, res) => { res.json({ success: true, message: "Thank you — your feedback was submitted anonymously.", ...(await svc.submit(req.params.assignmentId, me(req), req.body?.answers || {})) }); }));

// ── Access (Super Developer) ──
router.get("/survey/access", auth, superDev, h(async (_req, res) => { res.json({ success: true, members: await svc.listAccess() }); }));
router.post("/survey/access", auth, superDev, h(async (req, res) => {
    const n = await svc.addAccess(req.body?.employeeIds || [], me(req));
    res.json({ success: true, message: n ? `Added ${n} member(s)` : "Nobody new to add" });
}));
router.delete("/survey/access/:employeeId", auth, superDev, h(async (req, res) => { await svc.removeAccess(req.params.employeeId, me(req)); res.json({ success: true, message: "Access removed" }); }));

// ── Templates (forms) ──
router.get("/survey/templates", auth, manager, h(async (req, res) => { res.json({ success: true, templates: await svc.listTemplates(req.query.archived === "1") }); }));
router.get("/survey/templates/:id", auth, manager, h(async (req, res) => { res.json({ success: true, ...(await svc.getTemplate(req.params.id)) }); }));
router.post("/survey/templates", auth, manager, h(async (req, res) => { res.status(201).json({ success: true, message: "Form created", template: await svc.saveTemplate(null, req.body || {}, me(req)) }); }));
router.put("/survey/templates/:id", auth, manager, h(async (req, res) => {
    const t: any = await svc.saveTemplate(req.params.id, req.body || {}, me(req));
    res.json({ success: true, message: String(t._id) === req.params.id ? "Form saved" : `Saved as version ${t.version} — live surveys keep the questions they were sent with`, template: t });
}));
router.post("/survey/templates/:id/duplicate", auth, manager, h(async (req, res) => { res.status(201).json({ success: true, message: "Copy created", template: await svc.duplicateTemplate(req.params.id, me(req)) }); }));
router.post("/survey/templates/:id/status", auth, manager, h(async (req, res) => {
    res.json({ success: true, template: await svc.setTemplateStatus(req.params.id, req.body?.status === "archived" ? "archived" : "active") });
}));

// ── Surveys ──
// Who worked with whom in a rating period (live tasks; every shared task counted).
router.get("/survey/co-work/matrix", auth, manager, h(async (req, res) => {
    const period = coWork.parsePeriod(req.query.from, req.query.to);
    res.json({ success: true, from: period.from, to: period.to, label: coWork.periodLabel(period.from, period.to), matrix: await coWork.matrix(period) });
}));
router.get("/survey/co-work/tasks", auth, manager, h(async (req, res) => {
    const period = coWork.parsePeriod(req.query.from, req.query.to);
    const p = await coWork.pairTasks(period, String(req.query.raterId || ""), String(req.query.subjectId || ""));
    res.json({ success: true, from: period.from, to: period.to, label: coWork.periodLabel(period.from, period.to), summary: p ? { ...p, tasks: undefined } : null, tasks: p?.tasks || [] });
}));

router.get("/survey/surveys", auth, manager, h(async (req, res) => { res.json({ success: true, surveys: await svc.listSurveys(req.query.status as string) }); }));
router.post("/survey/surveys", auth, manager, h(async (req, res) => { res.status(201).json({ success: true, message: "Draft saved", survey: await svc.createSurvey(req.body || {}, me(req)) }); }));
router.get("/survey/surveys/:id", auth, manager, h(async (req, res) => { res.json({ success: true, ...(await svc.getSurvey(req.params.id)) }); }));
router.patch("/survey/surveys/:id", auth, manager, h(async (req, res) => { res.json({ success: true, message: "Saved", survey: await svc.updateSurvey(req.params.id, req.body || {}, me(req)) }); }));
router.put("/survey/surveys/:id/pairs", auth, manager, h(async (req, res) => {
    const r = await svc.setPairs(req.params.id, req.body?.pairs || [], me(req));
    res.json({ success: true, message: `Pairs saved (+${r.added} / −${r.removed})`, ...r });
}));
router.post("/survey/surveys/:id/launch", auth, manager, h(async (req, res) => {
    const r = await svc.launch(req.params.id, me(req));
    res.json({ success: true, message: `Launched to ${r.raters} rater(s)`, raters: r.raters, pairs: r.pairs, noSharedWork: r.noSharedWork, survey: r.survey });
}));
router.post("/survey/surveys/:id/remind", auth, manager, h(async (req, res) => {
    const r: any = await svc.remind(req.params.id, me(req), req.body?.assignmentIds);
    res.json({ success: true, message: r.message || `Reminded ${r.reminded} rater(s)`, ...r });
}));
// Frozen shared-work context for one pair (status + work only, never answers).
router.get("/survey/assignments/:id/context", auth, manager, h(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new svc.SurveyError("Invalid id.", 400);
    const a: any = await SurveyAssignment.findById(req.params.id).select("surveyId rater subject context").lean();
    if (!a) throw new svc.SurveyError("Not found.", 404);
    const s: any = await Survey.findById(a.surveyId).select("ratingPeriod").lean();
    res.json({ success: true, rater: a.rater, subject: a.subject, period: svc.periodOut(s), context: a.context?.computedAt ? a.context : null });
}));
router.post("/survey/assignments/:id/excuse", auth, manager, h(async (req, res) => { res.json({ success: true, assignment: await svc.excuse(req.params.id, req.body?.excused !== false, me(req)) }); }));
router.post("/survey/surveys/:id/status", auth, manager, h(async (req, res) => {
    const s = await svc.setStatus(req.params.id, req.body?.status, me(req));
    res.json({ success: true, message: `Survey ${s.status === "live" ? "reopened" : s.status}`, survey: s });
}));
router.post("/survey/surveys/:id/release", auth, manager, h(async (req, res) => {
    const s = await svc.releaseResults(req.params.id, req.body?.release !== false, me(req));
    res.json({ success: true, message: s.resultsReleased ? "Results released to the people rated" : "Results hidden again", survey: s });
}));
router.post("/survey/surveys/:id/copy", auth, manager, h(async (req, res) => { res.status(201).json({ success: true, message: "Copied as a new draft", survey: await svc.copySurvey(req.params.id, me(req)) }); }));
router.get("/survey/surveys/:id/insights", auth, manager, h(async (req, res) => { res.json({ success: true, ...(await svc.insights(req.params.id)) }); }));

router.get("/survey/surveys/:id/export", auth, manager, h(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new svc.SurveyError("Invalid survey.", 400);
    const s: any = await Survey.findById(req.params.id).lean();
    if (!s) throw new svc.SurveyError("Survey not found.", 404);
    const [responses, assignments] = await Promise.all([
        svc.loadResponses(s._id),
        SurveyAssignment.find({ surveyId: s._id }).select("raterId subjectId rater subject status lastRemindedAt context.sharedTasks context.hours context.raterHours context.subjectHours context.raterRoles context.subjectRoles context.lastWorked context.computedAt").lean(),
    ]);
    const subjectIds = [...new Set([...responses.map((r) => r.subjectId), ...(assignments as any[]).map((a) => String(a.subjectId))])];
    const emps: any[] = await Employee.find({ _id: { $in: subjectIds } }).select("firstName lastName designation department").lean();
    const subjects = new Map(emps.map((e) => [String(e._id), { name: `${e.firstName || ""} ${e.lastName || ""}`.trim(), designation: e.designation, department: e.department }]));
    const byRater = new Map<string, any>();
    for (const a of assignments as any[]) {
        const k = String(a.raterId);
        const x = byRater.get(k) || { rater: a.rater?.name || "—", designation: a.rater?.designation || "", invited: 0, submitted: 0, pending: 0, excused: 0, lastRemindedAt: null, sharedTasks: 0, noSharedWork: 0 };
        x.invited++;
        x.sharedTasks += a.context?.sharedTasks || 0;
        if (a.context?.computedAt && !a.context.sharedTasks) x.noSharedWork++;
        if (a.status === "submitted") x.submitted++; else if (a.status === "excused") x.excused++; else x.pending++;
        if (a.lastRemindedAt && (!x.lastRemindedAt || a.lastRemindedAt > x.lastRemindedAt)) x.lastRemindedAt = a.lastRemindedAt;
        byRater.set(k, x);
    }
    const c = { total: assignments.length, submitted: 0, pending: 0, in_progress: 0, excused: 0, completion: 0 } as any;
    for (const a of assignments as any[]) c[a.status] = (c[a.status] || 0) + 1;
    const u = me(req);
    const { workbook } = buildSurveyWorkbook({
        survey: s, template: s.templateSnapshot, responses, subjects,
        participation: [...byRater.values()], counts: c,
        ratingPeriod: svc.periodOut(s),
        sharedWork: (assignments as any[]).filter((a) => a.context?.computedAt).map((a) => ({
            rater: a.rater?.name || "—", raterDesignation: a.rater?.designation || "", subject: a.subject?.name || "—", subjectDesignation: a.subject?.designation || "",
            status: a.status, sharedTasks: a.context.sharedTasks || 0, raterHours: a.context.raterHours || 0, subjectHours: a.context.subjectHours || 0,
            raterRoles: (a.context.raterRoles || []).join(", "), subjectRoles: (a.context.subjectRoles || []).join(", "), lastWorked: a.context.lastWorked || null,
        })),
        generatedBy: `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email,
        includeLowSample: req.query.includeLowSample !== "0",
    });
    createAuditLog({ entityType: "other", entityId: s._id, entityName: s.title, action: "SURVEY_EXPORTED" as any, actionDescription: `Exported “${s.title}” to Excel`, userId: u?._id, userName: `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || "User", userEmail: u?.email || "", userRole: u?.userRole }).catch(() => undefined);
    const safe = String(s.title).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_").slice(0, 60) || "Survey";
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="360_${safe}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    await workbook.xlsx.write(res);
    res.end();
}));

export default router;
