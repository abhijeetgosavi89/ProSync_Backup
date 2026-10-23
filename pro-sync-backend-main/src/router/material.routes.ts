import { Router, Request, Response, RequestHandler } from "express";
import multer from "multer";
import moment from "moment-timezone";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import { MaterialError, verifyFile } from "../services/material/logic";
import * as lib from "../services/material/library";
import { loadUsage } from "../services/material/usageReport";
import { buildUsageWorkbook } from "../services/material/usageExport";
import { createAuditLog } from "../services/auditLogService";

/**
 * Material Library.
 *  Everyone signed in: browse / search / view / @material suggestions.
 *  Super Admin + Super Developer: manage categories, items, files and tags.
 *  Files are served through short-lived signed links so <img> and the PDF viewer can load them.
 */
const router = Router();
const auth = authMiddleware as RequestHandler;
const manage = authorizeRoles("Super", "Super Developer") as RequestHandler;
const reports = authorizeRoles("admin", "Admin", "reports.view") as RequestHandler;
const me = (req: Request) => (req as any).user;
const isManager = (u: any) => ["Super", "Super Developer"].includes(u?.userRole);
const h = (fn: (req: Request, res: Response) => Promise<any>): RequestHandler => async (req, res) => {
    try { await fn(req, res); }
    catch (err: any) {
        if (err instanceof MaterialError || err?.status) { res.status(err.status || 400).json({ success: false, message: err.message, field: err.field, fields: err.fields }); return; }
        console.error("[Materials]", err);
        res.status(500).json({ success: false, message: "Something went wrong in the Material Library." });
    }
};

// One file (+ optional browser-made thumbnail) per request, so the UI can show progress per file.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024, files: 2 } });
const withUpload: RequestHandler = (req, res, next) =>
    upload.fields([{ name: "file", maxCount: 1 }, { name: "thumb", maxCount: 1 }])(req, res, (err: any) => {
        if (err) { res.status(400).json({ success: false, message: err.code === "LIMIT_FILE_SIZE" ? "Files can be up to 50 MB (images 15 MB)." : err.message || "Upload failed" }); return; }
        next();
    });

// ── Files (signed link, no login header needed) ──────────────────────────
router.get("/materials/files/:itemId/:fileId", h(async (req, res) => {
    const thumb = req.query.thumb === "1";
    if (!verifyFile(req.params.itemId, req.params.fileId, thumb, req.query.exp, req.query.sig)) { res.status(403).json({ success: false, message: "This link has expired — reload the page." }); return; }
    const f = await lib.filePath(req.params.itemId, req.params.fileId, thumb);
    if (!f) { res.status(404).json({ success: false, message: "File not found." }); return; }
    const safe = f.name.replace(/[^\w.\- ()]+/g, "_");
    res.setHeader("Content-Type", f.mime);
    res.setHeader("Content-Disposition", `${req.query.download === "1" ? "attachment" : "inline"}; filename="${safe}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=3000");
    // Lets PDF.js read range info cross-origin and stream large PDFs instead of downloading them whole.
    res.setHeader("Access-Control-Expose-Headers", "Accept-Ranges, Content-Range, Content-Length, Content-Encoding");
    // sendFile handles Range requests, so large PDFs load page by page.
    res.sendFile(f.abs, { acceptRanges: true, headers: { "Content-Type": f.mime } });
}));

// ── Catalog (everyone signed in) ─────────────────────────────────────────
router.get("/materials", auth, h(async (req, res) => {
    lib.refreshUsageIfStale().catch(() => undefined);
    const includeDrafts = isManager(me(req)) && req.query.drafts === "1";
    res.json({ success: true, ...(await lib.search(lib.readParams(req.query), { includeDrafts })) });
}));
router.get("/materials/categories", auth, h(async (req, res) => {
    res.json({ success: true, ...(await lib.categoryTree(isManager(me(req)) && req.query.archived === "1")) });
}));
router.get("/materials/categories/:id/fields", auth, h(async (req, res) => {
    const { fields, inherited, chain } = await lib.fieldsForCategory(req.params.id);
    res.json({ success: true, fields, inherited, chain: chain.map((c: any) => ({ _id: c._id, name: c.name })) });
}));
router.get("/materials/suggest", auth, h(async (req, res) => { res.json({ success: true, ...(await lib.suggest(String(req.query.q || ""))) }); }));
router.post("/materials/resolve", auth, h(async (req, res) => { res.json({ success: true, items: await lib.resolveTags(req.body?.tags || []) }); }));
router.get("/materials/tags", auth, h(async (_req, res) => { res.json({ success: true, tags: await lib.tagList() }); }));

// ── Usage report ─────────────────────────────────────────────────────────
router.get("/materials/reports/usage", auth, reports, h(async (req, res) => {
    res.json({ success: true, ...(await loadUsage(req.query, me(req))) });
}));
router.post("/materials/reports/usage/excel", auth, reports, h(async (req, res) => {
    const b = req.body || {};
    const r = await loadUsage(b, me(req), { taskList: true });
    const u = me(req);
    const who = `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email;
    const filters = [b.client && `Client: ${[].concat(b.client).join(", ")}`, b.categoryName && `Category: ${b.categoryName}`, b.tag && `Tag: ${b.tag}`, (b.libraryOnly === "1" || b.libraryOnly === true) && "Library items only"].filter(Boolean).join(" · ");
    const wb = buildUsageWorkbook(r, { generatedBy: who, filters });
    createAuditLog({
        entityType: "other", entityId: u?._id, entityName: "Material usage report", action: "UPDATE" as any,
        actionDescription: `Exported material usage Excel (${String(b.from)} → ${String(b.to)})`,
        userId: u?._id, userName: who || "User", userEmail: u?.email || "", userRole: u?.userRole,
    }).catch(() => undefined);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="Material_Usage_${moment(r.range.from).format("YYYY-MM-DD")}_${moment(r.range.to).format("YYYY-MM-DD")}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    await wb.xlsx.write(res);
    res.end();
}));

// ── Manage (Super Admin + Super Developer) ───────────────────────────────
router.post("/materials/categories", auth, manage, h(async (req, res) => { res.status(201).json({ success: true, category: await lib.saveCategory(null, req.body, me(req)) }); }));
router.post("/materials/categories/reorder", auth, manage, h(async (req, res) => { res.json({ success: true, ...(await lib.reorderCategories(req.body?.order || [], me(req))) }); }));
router.put("/materials/categories/:id", auth, manage, h(async (req, res) => { res.json({ success: true, category: await lib.saveCategory(req.params.id, req.body, me(req)) }); }));
router.post("/materials/categories/:id/archive", auth, manage, h(async (req, res) => { res.json({ success: true, category: await lib.archiveCategory(req.params.id, req.body?.archived !== false, me(req)) }); }));

router.get("/materials/admin/code-available", auth, manage, h(async (req, res) => { res.json({ success: true, ...(await lib.codeAvailable(String(req.query.code || ""), String(req.query.except || ""))) }); }));
router.post("/materials/items", auth, manage, h(async (req, res) => { res.status(201).json({ success: true, item: lib.withLinks((await lib.saveItem(null, req.body, me(req))).toObject()) }); }));
router.post("/materials/items/bulk", auth, manage, h(async (req, res) => { res.json({ success: true, ...(await lib.bulkItems(req.body?.ids || [], req.body || {}, me(req))) }); }));
router.put("/materials/items/:id", auth, manage, h(async (req, res) => { res.json({ success: true, item: lib.withLinks((await lib.saveItem(req.params.id, req.body, me(req))).toObject()) }); }));
router.post("/materials/items/:id/status", auth, manage, h(async (req, res) => { res.json({ success: true, item: await lib.setItemStatus(req.params.id, String(req.body?.status || ""), me(req)) }); }));
router.post("/materials/items/:id/files", auth, manage, withUpload, h(async (req, res) => {
    const files = (req as any).files || {};
    res.status(201).json({ success: true, item: await lib.addFile(req.params.id, files.file?.[0], files.thumb?.[0], req.body, me(req)) });
}));
router.patch("/materials/items/:id/files/:fileId", auth, manage, h(async (req, res) => { res.json({ success: true, item: await lib.updateFile(req.params.id, req.params.fileId, req.body || {}, me(req)) }); }));
router.delete("/materials/items/:id/files/:fileId", auth, manage, h(async (req, res) => { res.json({ success: true, item: await lib.deleteFile(req.params.id, req.params.fileId, me(req)) }); }));

router.get("/materials/admin/untracked", auth, manage, h(async (_req, res) => { res.json({ success: true, tags: await lib.untrackedTags() }); }));
router.post("/materials/admin/import-tags", auth, manage, h(async (req, res) => { res.json({ success: true, ...(await lib.importTags(req.body?.all ? "all" : req.body?.tags || [], me(req))) }); }));
router.post("/materials/admin/rename-tag", auth, manage, h(async (req, res) => { res.json({ success: true, ...(await lib.renameTag(req.body?.from, req.body?.to, me(req))) }); }));
router.post("/materials/:code/aliases", auth, manage, h(async (req, res) => { res.json({ success: true, ...(await lib.addAlias(req.params.code, req.body?.alias, me(req))) }); }));

// ── Item (keep last: :code matches anything) ─────────────────────────────
router.get("/materials/:code/usage", auth, h(async (req, res) => { res.json({ success: true, ...(await lib.itemUsage(req.params.code, me(req))) }); }));
router.get("/materials/:code", auth, h(async (req, res) => {
    res.json({ success: true, ...(await lib.itemDetail(req.params.code, { countView: req.query.view === "1", includeDrafts: isManager(me(req)) })) });
}));

export default router;
