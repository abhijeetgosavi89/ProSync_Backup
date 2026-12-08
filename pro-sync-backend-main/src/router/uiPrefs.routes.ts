import { Router, Request, Response, RequestHandler } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import Employee from "../models/employeeModel/employee.model";

/**
 * Per-user UI preferences (e.g. Task Schedule Gantt columns, order, widths, filters).
 * Each user can only read / write their own preferences.
 */
const router = Router();
const auth = authMiddleware as RequestHandler;

export const UI_PREF_KEYS = new Set(["taskGantt", "taskView", "reports", "forum"]);
export const UI_PREF_MAX_BYTES = 20 * 1024;

/** Returns an error message, or null when the value may be stored. */
export const validateUiPref = (key: string, value: any): string | null => {
    if (!UI_PREF_KEYS.has(key)) return "Unknown preference key";
    if (value === null) return null; // null = reset to defaults
    if (typeof value !== "object" || Array.isArray(value)) return "Preference must be an object";
    let size = 0;
    try { size = Buffer.byteLength(JSON.stringify(value), "utf8"); } catch { return "Preference is not serialisable"; }
    if (size > UI_PREF_MAX_BYTES) return "Preference is too large";
    // No Mongo operators / dotted keys anywhere in the stored object.
    const bad = (o: any): boolean => o && typeof o === "object" && Object.keys(o).some((k) => k.startsWith("$") || k.includes(".") || bad(o[k]));
    if (bad(value)) return "Invalid preference keys";
    return null;
};

const me = (req: Request) => (req as any).user;

router.get("/me/ui-prefs/:key", auth, async (req: Request, res: Response) => {
    try {
        const key = String(req.params.key);
        if (!UI_PREF_KEYS.has(key)) { res.status(400).json({ message: "Unknown preference key" }); return; }
        const doc: any = await Employee.findById(me(req)?._id).select("uiPrefs").lean();
        res.json({ key, value: doc?.uiPrefs?.[key] ?? null });
    } catch (e) {
        res.status(500).json({ message: "Could not load preferences" });
    }
});

router.put("/me/ui-prefs/:key", auth, async (req: Request, res: Response) => {
    try {
        const key = String(req.params.key);
        const value = req.body?.value ?? null;
        const err = validateUiPref(key, value);
        if (err) { res.status(400).json({ message: err }); return; }
        const update = value === null ? { $unset: { [`uiPrefs.${key}`]: 1 } } : { $set: { [`uiPrefs.${key}`]: value } };
        await Employee.updateOne({ _id: me(req)?._id }, update, { strict: false });
        res.json({ key, saved: true });
    } catch (e) {
        res.status(500).json({ message: "Could not save preferences" });
    }
});

export default router;
