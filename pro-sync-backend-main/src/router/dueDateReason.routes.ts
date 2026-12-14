import { Router, Request, Response, RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import { DEFAULT_DUE_DATE_REASONS, DueDateReason } from "../models/dueDateReason.model";

/**
 *   GET /due-date-reasons          active reasons (defaults until a list is saved)  — any signed-in user
 *   GET /due-date-reasons?all=1    including switched-off ones                       — Super
 *   PUT /due-date-reasons          save the whole list { reasons: [{ name, isActive }] } — Super
 */
const router = Router();
const auth = authMiddleware as RequestHandler;
const isSuper = authorizeRoles("Super", "Super Developer") as RequestHandler;
const clean = (s: unknown, max = 120) => String(s ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const defaults = () => DEFAULT_DUE_DATE_REASONS.map((name, i) => ({ name, order: i + 1, isActive: true }));

router.get("/due-date-reasons", auth, async (req: Request, res: Response) => {
    try {
        const all = req.query.all === "1" && ["Super", "Super Developer"].includes((req as any).user?.userRole);
        const list: any[] = await DueDateReason.find(all ? {} : { isActive: { $ne: false } }).sort({ order: 1, name: 1 }).lean();
        if (!list.length && !(await DueDateReason.estimatedDocumentCount())) {
            res.json({ reasons: defaults(), defaults: true });
            return;
        }
        res.json({ reasons: list, defaults: false });
    } catch (e) {
        console.error("[due-date-reasons]", e);
        res.status(500).json({ message: "Due date reasons could not be loaded" });
    }
});

router.put("/due-date-reasons", auth, isSuper, async (req: Request, res: Response) => {
    try {
        const input = Array.isArray(req.body?.reasons) ? req.body.reasons : null;
        if (!input || !input.length || input.length > 100) {
            res.status(400).json({ message: "Send 1–100 reasons" });
            return;
        }
        const rows = input.map((r: any, i: number) => ({ name: clean(typeof r === "string" ? r : r?.name), order: i + 1, isActive: typeof r === "string" ? true : r?.isActive !== false }));
        const seen = new Set<string>();
        for (const r of rows) {
            if (!r.name) { res.status(400).json({ message: "Every reason needs a name" }); return; }
            const k = r.name.toLowerCase();
            if (seen.has(k)) { res.status(400).json({ message: `"${r.name}" is listed twice` }); return; }
            seen.add(k);
        }
        if (!rows.some((r: any) => r.isActive)) { res.status(400).json({ message: "Keep at least one reason active" }); return; }
        const by = String((req as any).user?.email || (req as any).user?._id || "");
        await DueDateReason.bulkWrite(rows.map((r: any) => ({ updateOne: { filter: { name: r.name }, update: { $set: { ...r, updatedBy: by, updatedAt: new Date() } }, upsert: true } })));
        // Reasons left out of the list are switched off, never deleted.
        await DueDateReason.updateMany({ name: { $nin: rows.map((r: any) => r.name) } }, { $set: { isActive: false, updatedBy: by, updatedAt: new Date() } });
        res.json({ reasons: await DueDateReason.find({}).sort({ order: 1 }).lean() });
    } catch (e) {
        console.error("[due-date-reasons]", e);
        res.status(500).json({ message: "Due date reasons could not be saved" });
    }
});

export default router;
