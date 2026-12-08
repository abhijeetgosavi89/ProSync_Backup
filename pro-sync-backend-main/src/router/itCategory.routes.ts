import { Router, Request, Response, RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import { DEFAULT_IT_CATEGORIES, ItCategory } from "../models/itCategory.model";

/**
 *   GET /it-categories          active categories (defaults until a list is saved)   — any signed-in user
 *   GET /it-categories?all=1    including inactive ones                              — Super
 *   PUT /it-categories          save the whole list { categories: [...] }            — Super
 */
const router = Router();
const auth = authMiddleware as RequestHandler;
const isSuper = authorizeRoles("Super", "Super Developer") as RequestHandler;

const clean = (s: unknown, max = 80) => String(s ?? "").trim().slice(0, max);

router.get("/it-categories", auth, async (req: Request, res: Response) => {
    try {
        const all = req.query.all === "1" && ["Super", "Super Developer"].includes((req as any).user?.userRole);
        const list: any[] = await ItCategory.find(all ? {} : { isActive: { $ne: false } }).sort({ order: 1, name: 1 }).lean();
        if (!list.length && !(await ItCategory.estimatedDocumentCount())) {
            res.json({ categories: DEFAULT_IT_CATEGORIES.map((c) => ({ ...c, isActive: true })), defaults: true });
            return;
        }
        res.json({ categories: list, defaults: false });
    } catch (e) {
        console.error("[it-categories]", e);
        res.status(500).json({ message: "IT categories could not be loaded" });
    }
});

router.put("/it-categories", auth, isSuper, async (req: Request, res: Response) => {
    try {
        const input = Array.isArray(req.body?.categories) ? req.body.categories : null;
        if (!input || !input.length || input.length > 60) {
            res.status(400).json({ message: "Send 1–60 categories" });
            return;
        }
        const seen = new Set<string>();
        const rows = input.map((c: any, i: number) => ({
            name: clean(c?.name),
            color: /^#[0-9a-f]{6}$/i.test(String(c?.color || "")) ? String(c.color) : "#2563EB",
            icon: clean(c?.icon, 40),
            order: i + 1,
            subCategories: [...new Set((Array.isArray(c?.subCategories) ? c.subCategories : []).map((x: any) => clean(x)).filter(Boolean))].slice(0, 50),
            isActive: c?.isActive !== false,
        }));
        for (const r of rows) {
            if (!r.name) {
                res.status(400).json({ message: "Every category needs a name" });
                return;
            }
            const k = r.name.toLowerCase();
            if (seen.has(k)) {
                res.status(400).json({ message: `"${r.name}" is listed twice` });
                return;
            }
            seen.add(k);
        }
        const by = String((req as any).user?.email || (req as any).user?._id || "");
        // Upsert by name; categories left out are switched off (never deleted — old tasks still use their names).
        await ItCategory.bulkWrite(rows.map((r: any) => ({ updateOne: { filter: { name: r.name }, update: { $set: { ...r, updatedBy: by, updatedAt: new Date() } }, upsert: true } })));
        await ItCategory.updateMany({ name: { $nin: rows.map((r: any) => r.name) } }, { $set: { isActive: false, updatedBy: by, updatedAt: new Date() } });
        res.json({ categories: await ItCategory.find({}).sort({ order: 1 }).lean() });
    } catch (e) {
        console.error("[it-categories]", e);
        res.status(500).json({ message: "IT categories could not be saved" });
    }
});

export default router;
