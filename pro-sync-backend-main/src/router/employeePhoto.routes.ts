import { Router, Request, Response } from "express";
import mongoose from "mongoose";
import { authMiddleware } from "../middleware/authMiddleware";
import { canViewPrivate } from "../middleware/hrAccess";
import EmployeePhoto from "../models/employeePhotoModel/employeePhoto.model";
import { PhotoError, decodeImage, keyMatches, removePhoto, savePhoto } from "../services/employeePhoto";

/**
 * Profile photos
 *   GET    /employee-photo/:id?k=…        image (URL from employee.profileImage; cached for a year)
 *   PUT    /employee-photo/:id            { image: dataURL }  — the employee, HR Access or Super roles
 *   DELETE /employee-photo/:id
 */
const router = Router();

const ADMIN_ROLES = new Set(["super", "super developer", "admin"]);
async function canEditPhoto(user: any, targetId: string) {
    if (!user) return false;
    if (ADMIN_ROLES.has(String(user.userRole || "").toLowerCase())) return true;
    return canViewPrivate(user, targetId);
}

router.get("/employee-photo/:id", async (req: Request, res: Response) => {
    const { id } = req.params;
    const k = String(req.query.k || "");
    if (!mongoose.isValidObjectId(id) || !k) { res.status(404).end(); return; }
    try {
        const photo: any = await EmployeePhoto.findOne({ employeeId: id }).lean();
        if (!photo || !keyMatches(photo.key, k)) { res.status(404).end(); return; }
        const etag = `"${photo.key}"`;
        res.setHeader("ETag", etag);
        res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        if (req.headers["if-none-match"] === etag) { res.status(304).end(); return; }
        res.type(photo.mime).send(Buffer.from(photo.data.buffer || photo.data));
    } catch {
        res.status(500).end();
    }
});

router.put("/employee-photo/:id", authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user;
    try {
        if (!(await canEditPhoto(user, req.params.id))) throw new PhotoError("You can only change your own photo.", 403);
        const { buf, mime } = decodeImage(req.body?.image);
        const url = await savePhoto(req.params.id, buf, mime, user?._id, "upload");
        res.json({ success: true, profileImage: url });
    } catch (e: any) {
        res.status(e instanceof PhotoError ? e.status : 500).json({ success: false, message: e instanceof PhotoError ? e.message : "Could not save the photo." });
    }
});

router.delete("/employee-photo/:id", authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user;
    try {
        if (!(await canEditPhoto(user, req.params.id))) throw new PhotoError("You can only remove your own photo.", 403);
        await removePhoto(req.params.id);
        res.json({ success: true });
    } catch (e: any) {
        res.status(e instanceof PhotoError ? e.status : 500).json({ success: false, message: e instanceof PhotoError ? e.message : "Could not remove the photo." });
    }
});

export default router;
