import { Router, Request, Response, RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import * as svc from "../services/taskReview/taskReviewService";
import { getTemplate } from "../services/taskReview/template";
import { exportReviewForms } from "../services/taskReview/reviewExport";
import { rolesOrHr } from "../middleware/hrAccess";

/**
 * Task Review Form (2nd QC – Rework Cause Verification).
 * The mandatory completion path is PUT /task with `reviewForm` in the body
 * (see editTask). These routes read forms, allow override edits, toggle the
 * per-client switch, report on rework causes and export them to Excel.
 */
const router = Router();
const auth = authMiddleware as RequestHandler;
const me = (req: Request) => (req as any).user;

const h = (fn: (req: Request, res: Response) => Promise<any>): RequestHandler => async (req, res) => {
    try {
        await fn(req, res);
    } catch (err: any) {
        if (err instanceof svc.ReviewError) {
            res.status(err.status).json({ success: false, message: err.message, errorType: err.code, fields: err.fields });
            return;
        }
        console.error("[TaskReview]", err);
        res.status(500).json({ success: false, message: "Something went wrong with the review form." });
    }
};

router.get("/task-review/template", auth, h(async (_req, res) => { res.json({ success: true, template: getTemplate() }); }));

router.get("/task/:id/review-form", auth, h(async (req, res) => {
    res.json({ success: true, ...(await svc.getForTask(req.params.id, me(req))) });
}));

router.put("/task/:id/review-form/:formId", auth, h(async (req, res) => {
    const form = await svc.overrideEdit(req.params.formId, me(req), req.body?.form || {}, req.body?.reason || "");
    res.json({ success: true, message: "Review form updated — the change is recorded in its history", form });
}));

router.patch("/client/:id/task-review-form", auth, authorizeRoles("admin", "Super", "Super Developer") as RequestHandler, h(async (req, res) => {
    // `mode` is mandatory | optional | off; the old boolean `enabled` is still accepted.
    const mode = req.body?.mode ?? (req.body?.enabled === true ? "mandatory" : req.body?.enabled === false ? "optional" : undefined);
    const client = await svc.setClientReviewForm(req.params.id, mode, me(req));
    const label = { mandatory: "mandatory", optional: "optional", off: "off" }[client.taskReviewFormMode as string];
    res.json({ success: true, message: `Task Review Form is ${label} for ${client.name}`, client });
}));

/** Filters from the query string: from/to (YYYY-MM-DD, IST days), clientIds / reviewerIds (comma-separated). */
function filterFrom(req: Request) {
    const list = (v: unknown) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
    const from = String(req.query.from || "").slice(0, 10);
    const to = String(req.query.to || "").slice(0, 10);
    const valid = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    if (!valid(from) || !valid(to)) throw new svc.ReviewError("TASK_REVIEW_INVALID", "Choose a date range (from and to).", 400);
    if (to < from) throw new svc.ReviewError("TASK_REVIEW_INVALID", "The end date is before the start date.", 400);
    if ((new Date(to).getTime() - new Date(from).getTime()) / 864e5 > 366) throw new svc.ReviewError("TASK_REVIEW_INVALID", "Pick a range of at most one year.", 400);
    return { from, to, clientIds: list(req.query.clientIds), reviewerIds: list(req.query.reviewerIds) };
}

const reportRoles = rolesOrHr("admin", "Super", "Super Developer");

router.get("/task-review/report", auth, reportRoles, h(async (req, res) => {
    res.json({ success: true, ...(await svc.reworkReport(filterFrom(req))) });
}));

router.get("/task-review/export", auth, reportRoles, h(async (req, res) => {
    const filter = filterFrom(req);
    const u = me(req);
    const { workbook } = await exportReviewForms(filter, {
        from: filter.from,
        to: filter.to,
        filters: [filter.clientIds.length ? `${filter.clientIds.length} client(s)` : "", filter.reviewerIds.length ? `${filter.reviewerIds.length} reviewer(s)` : ""].filter(Boolean).join(", ") || undefined,
        generatedBy: `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email,
    });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="QC_Review_Forms_${filter.from}_${filter.to}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    await workbook.xlsx.write(res);
    res.end();
}));

export default router;
