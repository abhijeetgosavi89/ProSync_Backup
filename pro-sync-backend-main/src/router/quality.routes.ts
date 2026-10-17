import { Router, Request, Response, RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import { employeeStats, employeeReport, parseRange } from "../services/quality/employeeQuality";
import { buildEmployeeQualityWorkbook } from "../services/quality/employeeQualityExport";
import { createAuditLog } from "../services/auditLogService";

/**
 * Quality Hub → Employees (stats, report JSON for the PDF, Excel).
 * Same access as the Quality Hub page; Admins only see their assigned clients' tasks.
 */
const router = Router();
const auth = authMiddleware as RequestHandler;
const quality = authorizeRoles("admin", "Admin", "quality.view") as RequestHandler;
const me = (req: Request) => (req as any).user;
const h = (fn: (req: Request, res: Response) => Promise<any>): RequestHandler => async (req, res) => {
    try { await fn(req, res); }
    catch (err: any) {
        if (err?.status) { res.status(err.status).json({ success: false, message: err.message }); return; }
        console.error("[Quality]", err);
        res.status(500).json({ success: false, message: "Couldn't build the quality report." });
    }
};

router.get("/quality/employees", auth, quality, h(async (req, res) => {
    const range = parseRange(req.query.from, req.query.to);
    res.json({ success: true, ...(await employeeStats(range, me(req))) });
}));

router.post("/quality/employees/report", auth, quality, h(async (req, res) => {
    const b = req.body || {};
    const range = parseRange(b.from, b.to);
    res.json({ success: true, ...(await employeeReport(range, b.employeeIds || [], { previous: b.compare?.previous !== false, details: b.details !== false }, me(req))) });
}));

router.post("/quality/employees/report/excel", auth, quality, h(async (req, res) => {
    const b = req.body || {};
    const range = parseRange(b.from, b.to);
    const report = await employeeReport(range, b.employeeIds || [], { previous: !!b.compare?.previous, details: b.details !== false }, me(req));
    const u = me(req);
    const wb = buildEmployeeQualityWorkbook(report, { generatedBy: `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email, compareTeam: b.compare?.team !== false, comparePrevious: !!b.compare?.previous });
    createAuditLog({
        entityType: "other", entityId: u?._id, entityName: "Quality report", action: "UPDATE" as any,
        actionDescription: `Exported employee quality Excel (${report.employees.length} employee(s), ${String(b.from)} → ${String(b.to)})`,
        userId: u?._id, userName: `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || "User", userEmail: u?.email || "", userRole: u?.userRole,
    }).catch(() => undefined);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="Employee_Quality_${String(b.from)}_${String(b.to)}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    await wb.xlsx.write(res);
    res.end();
}));

export default router;
