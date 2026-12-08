import { Router, Request, Response, RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import { estimateVsActualReport, slaReport } from "../services/reports/qbReports";

/**
 * QuickBase reports (Reports page): Estimate vs Actual and Client SLA (Thermal). Read-only.
 * Mounted under /report, so the report scope (IT work excluded unless includeIT=1) applies.
 */
const router = Router();
const auth = authMiddleware as RequestHandler;
const canSee = authorizeRoles("Super", "Super Developer", "Admin", "admin") as RequestHandler;

router.get("/report/qb/estimate-vs-actual", auth, canSee, async (req: Request, res: Response) => {
    try {
        res.json(await estimateVsActualReport(req.query));
    } catch (e: any) {
        console.error("[qb-report] estimate vs actual:", e?.message || e);
        res.status(500).json({ message: "The Estimate vs Actual report could not be built" });
    }
});

router.get("/report/qb/sla", auth, canSee, async (req: Request, res: Response) => {
    try {
        res.json(await slaReport(req.query));
    } catch (e: any) {
        console.error("[qb-report] sla:", e?.message || e);
        res.status(500).json({ message: "The Client SLA report could not be built" });
    }
});

export default router;
