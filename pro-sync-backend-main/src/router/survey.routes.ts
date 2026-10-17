import { Router, Request, Response, RequestHandler, NextFunction } from "express";
import mongoose from "mongoose";
import { authMiddleware } from "../middleware/authMiddleware";
import * as svc from "../services/survey/surveyService";
import { buildSurveyWorkbook } from "../services/survey/surveyExport";
import { Survey, SurveyAssignment } from "../models/surveyModel/survey.models";
import Employee from "../models/employeeModel/employee.model";
import { createAuditLog } from "../services/auditLogService";
import * as coWork from "../services/survey/coWork";
import * as routing from "../services/survey/routing";
import { ensureHealthy } from "../services/survey/repair";
import * as admin from "../services/survey/admin";
import * as results from "../services/survey/results";
import ExcelJS from "exceljs";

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
        await ensureHealthy(); // schema check + one-time repair (cheap after the first call)
        await fn(req, res);
    } catch (err: any) {
        if (err instanceof svc.SurveyError) { res.status(err.status).json({ success: false, message: err.message, fields: err.fields }); return; }
        if (err instanceof coWork.CoWorkError || err instanceof routing.RoutingError || err instanceof admin.AdminError) { res.status(err.status).json({ success: false, message: err.message }); return; }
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
const superAdmin: RequestHandler = (req, res, next) => {
    if (svc.isSuperAdmin(me(req))) return next();
    res.status(403).json({ success: false, message: "Only a Super Admin can do this." });
};
const superDev: RequestHandler = (req, res, next) => {
    if (isSuperDev(me(req))) return next();
    res.status(403).json({ success: false, message: "Only the Super Developer can do this." });
};

// ── Everyone ──
router.get("/survey/me/access", auth, h(async (req, res) => {
    // Manager flag first and independently — a failure in the pending summary must never hide the 360° menu.
    const isManager = await svc.isSurveyManager(me(req)).catch((e) => { console.error("[Survey] isSurveyManager", e); return isSuperDev(me(req)); });
    let summary: any = { pending: 0, inProgress: 0, overdue: 0, soonestDue: null, items: [] };
    try { summary = await svc.myPendingSummary(String(me(req)._id)); }
    catch (e) { console.error("[Survey] pending summary failed", e); summary.summaryError = true; }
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
// Form routing: designation groups → which form a rater fills about a subject.
// The standard forms must exist before routing defaults can point at them.
router.get("/survey/routing", auth, manager, h(async (_req, res) => { await svc.ensureSeed(); res.json({ success: true, ...(await routing.routingForEditor()) }); }));
router.put("/survey/routing", auth, manager, h(async (req, res) => {
    await routing.saveRouting(req.body || {}, me(req));
    const u = me(req);
    createAuditLog({ entityType: "other", entityId: u?._id, entityName: "360° form routing", action: "SURVEY_TEMPLATE_SAVED" as any, actionDescription: "Updated 360° form routing (designation groups and rules)", userId: u?._id, userName: `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || "User", userEmail: u?.email || "", userRole: u?.userRole }).catch(() => undefined);
    res.json({ success: true, message: "Form routing saved", ...(await routing.routingForEditor()) });
}));
/** Preview: which form each pair would get. */
router.post("/survey/routing/resolve", auth, manager, h(async (req, res) => {
    await svc.ensureSeed();
    const pairs = (Array.isArray(req.body?.pairs) ? req.body.pairs : []).slice(0, 5000).filter((p: any) => mongoose.isValidObjectId(p?.raterId) && mongoose.isValidObjectId(p?.subjectId));
    const map = await routing.resolvePairs(pairs.map((p: any) => ({ raterId: String(p.raterId), subjectId: String(p.subjectId) })));
    res.json({ success: true, results: Object.fromEntries(map) });
}));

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

router.get("/survey/surveys", auth, manager, h(async (req, res) => { res.json({ success: true, surveys: await svc.listSurveys(req.query.status as string, me(req)), canSeeCancelled: svc.isSuperAdmin(me(req)) }); }));
// A cancelled survey is invisible (404) to everyone but Super Admins — on every /survey/surveys/:id route.
const hideCancelled: RequestHandler = async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id) || svc.isSuperAdmin(me(req))) return next();
        const s: any = await Survey.findById(req.params.id).select("status").lean();
        if (s?.status === "cancelled") { res.status(404).json({ success: false, message: "Survey not found." }); return; }
        next();
    } catch (e) { next(e); }
};
router.use("/survey/surveys/:id", auth, hideCancelled);
router.post("/survey/surveys", auth, manager, h(async (req, res) => { res.status(201).json({ success: true, message: "Draft saved", survey: await svc.createSurvey(req.body || {}, me(req)) }); }));
router.get("/survey/surveys/:id", auth, manager, h(async (req, res) => { res.json({ success: true, ...(await svc.getSurvey(req.params.id)) }); }));
router.patch("/survey/surveys/:id", auth, manager, h(async (req, res) => { res.json({ success: true, message: "Saved", survey: await svc.updateSurvey(req.params.id, req.body || {}, me(req)) }); }));
router.put("/survey/surveys/:id/pairs", auth, manager, h(async (req, res) => {
    const r = await svc.setPairs(req.params.id, req.body?.pairs || [], me(req));
    res.json({ success: true, message: `Pairs saved (+${r.added} / −${r.removed})`, ...r });
}));
router.post("/survey/surveys/:id/launch", auth, manager, h(async (req, res) => {
    const r = await svc.launch(req.params.id, me(req));
    res.json({ success: true, message: r.alreadyLive ? "This survey is already live" : `Launched to ${r.raters} rater(s)`, raters: r.raters, pairs: r.pairs, noSharedWork: r.noSharedWork, forms: (r as any).forms, alreadyLive: r.alreadyLive, survey: r.survey });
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
// ── Results (survey managers — with rater names) ──
router.get("/survey/results", auth, manager, h(async (req, res) => {
    res.json({ success: true, ...(await results.resultsOverview({ month: String(req.query.month || ""), formName: req.query.form ? String(req.query.form) : undefined })) });
}));
router.get("/survey/results/person/:id", auth, manager, h(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(String(req.query.month || "")) ? String(req.query.month) : "";
    if (!month) throw new svc.SurveyError("Choose a month.", 400);
    res.json({ success: true, ...(await results.subjectResults(req.params.id, month)) });
}));
router.get("/survey/results/pairs/:id/answers", auth, manager, h(async (req, res) => { res.json({ success: true, ...(await admin.pairAnswers(req.params.id)) }); }));
router.get("/survey/results/excel", auth, manager, h(async (req, res) => {
    const { wb, month } = await results.resultsWorkbook(String(req.query.month || ""), req.query.form ? String(req.query.form) : undefined);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="360_Results_${month}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    await wb.xlsx.write(res);
    res.end();
}));

// ── Survey admin (Super Developer only): every submission with names, reset / remove, start fresh ──
router.get("/survey/admin/submissions", auth, superDev, h(async (req, res) => {
    res.json({ success: true, ...(await admin.listSubmissions(req.query as any)) });
}));
router.get("/survey/admin/people", auth, superDev, h(async (_req, res) => { res.json({ success: true, people: await admin.adminPeople() }); }));
router.get("/survey/admin/pairs/:id/answers", auth, superDev, h(async (req, res) => { res.json({ success: true, ...(await admin.pairAnswers(req.params.id)) }); }));
router.post("/survey/admin/pairs", auth, superDev, h(async (req, res) => {
    const mode = req.body?.mode === "remove" ? "remove" : "reset";
    const r = await admin.changePairs(req.body?.ids || [], mode, me(req));
    res.json({ success: true, message: `${mode === "reset" ? "Reset" : "Removed"} ${r.pairs} pair(s) · ${r.responsesDeleted} response(s) deleted${r.oldKept ? ` · ${r.oldKept} older response(s) couldn't be singled out` : ""}`, ...r });
}));
router.post("/survey/admin/clear", auth, superDev, h(async (req, res) => {
    const b = req.body || {};
    const r: any = await admin.clearPeriod({ from: b.from, to: b.to, userId: b.userId, role: b.role, mode: ["reset", "remove", "delete-surveys"].includes(b.mode) ? b.mode : "reset", apply: !!b.apply, confirm: b.confirm }, me(req));
    res.json({ success: true, message: r.done ? "Done — the period has been cleared" : "Preview", ...r });
}));
router.post("/survey/admin/link-older", auth, superDev, h(async (req, res) => {
    const r = await admin.linkOlderSubmissions(me(req));
    res.json({ success: true, message: `Linked ${r.linked} older response(s)${r.ambiguous ? ` · ${r.ambiguous} couldn't be matched exactly` : ""}`, ...r });
}));

router.post("/survey/surveys/bulk", auth, superAdmin, h(async (req, res) => {
    const action = req.body?.action === "delete" ? "delete" : "cancel";
    const r = await svc.bulkSurveys(req.body?.ids || [], action, req.body?.confirm || "", me(req));
    res.json({ success: true, message: `${action === "delete" ? "Deleted" : "Cancelled"} ${r.done} survey(s)${r.failed.length ? ` · ${r.failed.length} failed` : ""}`, ...r });
}));
router.post("/survey/surveys/restore-recent", auth, superAdmin, h(async (req, res) => {
    const r = await svc.restoreRecent(Number(req.body?.hours) || 3, me(req));
    res.json({ success: true, message: r.restored.length ? `Restored ${r.restored.length} survey(s) cancelled in the last ${r.hours} hour(s)` : `No surveys were cancelled in the last ${r.hours} hour(s)`, ...r });
}));
router.post("/survey/surveys/:id/restore", auth, superAdmin, h(async (req, res) => {
    const s = await svc.restoreSurvey(req.params.id, me(req));
    res.json({ success: true, message: `Restored — now ${s.status}`, survey: s });
}));
router.delete("/survey/surveys/:id", auth, superAdmin, h(async (req, res) => {
    const r = await svc.deleteSurveyPermanently(req.params.id, req.body?.confirmTitle || "", me(req));
    res.json({ success: true, message: `Deleted “${r.title}” — ${r.pairs} pair(s) and ${r.responses} response(s) removed`, ...r });
}));
router.post("/survey/surveys/:id/copy", auth, manager, h(async (req, res) => { res.status(201).json({ success: true, message: "Copied as a new draft", survey: await svc.copySurvey(req.params.id, me(req)) }); }));
router.get("/survey/surveys/:id/insights", auth, manager, h(async (req, res) => { res.json({ success: true, ...(await svc.insights(req.params.id, req.query.templateId ? String(req.query.templateId) : undefined)) }); }));

router.get("/survey/surveys/:id/export", auth, manager, h(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new svc.SurveyError("Invalid survey.", 400);
    const s: any = await Survey.findById(req.params.id).lean();
    if (!s) throw new svc.SurveyError("Survey not found.", 404);
    const [responses, assignments] = await Promise.all([
        // Survey managers may export with rater names (?withNames=1).
        svc.loadResponses(s._id, undefined, { withRater: req.query.withNames === "1" }),
        SurveyAssignment.find({ surveyId: s._id }).select("raterId subjectId rater subject status lastRemindedAt templateId formName formSource context.sharedTasks context.hours context.raterHours context.subjectHours context.raterRoles context.subjectRoles context.lastWorked context.computedAt").lean(),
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
    let raterNames: Map<string, string> | undefined;
    if (req.query.withNames === "1") {
        const rids = [...new Set(responses.map((r: any) => r.raterId).filter(Boolean))];
        const rs: any[] = await Employee.find({ _id: { $in: rids } }).select("firstName lastName").lean();
        raterNames = new Map(rs.map((e) => [String(e._id), `${e.firstName || ""} ${e.lastName || ""}`.trim()]));
    }
    const common = {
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
        raterNames,
    };
    const forms = svc.surveyForms(s, responses);
    let workbook: ExcelJS.Workbook;
    if (s.formMode !== "auto" || forms.length <= 1) {
        const only = forms[0]?.templateId;
        workbook = buildSurveyWorkbook({ ...common, template: svc.formOf(s, only) || s.templateSnapshot, responses: responses.filter((r) => !only || (r.templateId || String(s.templateId)) === only) }).workbook;
    } else {
        // One set of sheets per form (F1, F2 …) + an overview; Participation / Shared Work once.
        workbook = new ExcelJS.Workbook();
        workbook.creator = "ProSync";
        workbook.created = new Date();
        const ov = workbook.addWorksheet("Forms");
        ov.columns = [{ header: "Sheets", key: "p", width: 8 }, { header: "Form", key: "f", width: 42 }, { header: "Pairs", key: "n", width: 8 }, { header: "Submitted", key: "s", width: 11 }, { header: "Responses", key: "r", width: 11 }, { header: "Picked by a manager", key: "m", width: 20 }, { header: "Closest-form guesses", key: "c", width: 20 }];
        ov.getRow(1).font = { bold: true };
        forms.forEach((f, i) => {
            const mine = (assignments as any[]).filter((a) => String(a.templateId) === f.templateId);
            ov.addRow({ p: `F${i + 1}`, f: f.name, n: mine.length, s: mine.filter((a) => a.status === "submitted").length, r: f.responses, m: mine.filter((a) => a.formSource === "manual").length, c: mine.filter((a) => a.formSource === "closest").length });
        });
        ov.addRow([]);
        ov.addRow([`${s.title} — each form has its own Summary, Per Person, Question Analysis, Responses and Comments sheets (prefixed F1, F2 …).`]).font = { italic: true, color: { argb: "FF6B7280" } };
        forms.forEach((f, i) => {
            const mine = (assignments as any[]).filter((a) => String(a.templateId) === f.templateId);
            const fc: any = { total: mine.length, submitted: 0, pending: 0, in_progress: 0, excused: 0, completion: 0 };
            for (const a of mine) fc[a.status] = (fc[a.status] || 0) + 1;
            buildSurveyWorkbook({
                ...common, counts: fc, workbook, prefix: `F${i + 1} `, surveyWide: i === forms.length - 1,
                template: svc.formOf(s, f.templateId), responses: responses.filter((r) => r.templateId === f.templateId),
            });
        });
    }
    createAuditLog({ entityType: "other", entityId: s._id, entityName: s.title, action: "SURVEY_EXPORTED" as any, actionDescription: `Exported “${s.title}” to Excel`, userId: u?._id, userName: `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || "User", userEmail: u?.email || "", userRole: u?.userRole }).catch(() => undefined);
    const safe = String(s.title).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_").slice(0, 60) || "Survey";
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="360_${safe}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    await workbook.xlsx.write(res);
    res.end();
}));

export default router;
