import express, { RequestHandler } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireExactRoles } from "../middleware/requireExactRoles";
import { requireInventoryAccess, assetInScope, categoryInScope, itScopeOnly, categoryOfBodyInScope } from "../middleware/inventoryAccess";
import * as c from "../controller/inventory.controller";

const router = express.Router();

/**
 * Inventory management: Super Developer (IT + Admin) and delegated Admin
 * inventory managers (Admin only). `authorizeRoles` always lets "Super"
 * through, so it is deliberately not used here.
 * The /inventory/my/* routes are open to any signed-in employee: what has been
 * issued to them, acknowledgements, and item requests.
 */
const auth = authMiddleware as RequestHandler;
const superDevOnly = requireExactRoles("super developer");

// ─── Uploads ─────────────────────────────────────────────────────────

const UPLOAD_DIR = "uploads/inventory";
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const attachmentUpload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
        filename: (_req, file, cb) => {
            const ext = path.extname(file.originalname).toLowerCase();
            cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
        },
    }),
    limits: { fileSize: 10 * 1024 * 1024, files: 5 },
    fileFilter: (_req, file, cb) => {
        const allowed = [
            "application/pdf",
            "image/jpeg", "image/png", "image/webp", "image/gif",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ];
        if (allowed.includes(file.mimetype)) cb(null, true);
        else cb(new Error("Only PDF, image, Excel or Word files are allowed"));
    },
});

const importUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
        if (file.originalname.toLowerCase().endsWith(".xlsx")) cb(null, true);
        else cb(new Error("Upload an .xlsx file"));
    },
});

/** Turn multer errors into the usual { success:false, message } shape. */
const withUpload = (mw: RequestHandler): RequestHandler => (req, res, next) =>
    mw(req, res, (err: any) => {
        if (err) {
            res.status(400).json({ success: false, message: err.message || "Upload failed" });
            return;
        }
        next();
    });

// ─── Employee self-service (any authenticated user) ──────────────────
// Registered before the management gate so /inventory/my/* is not blocked by it.

router.get("/inventory/my", auth, c.getMyAssetsController as RequestHandler);
router.post("/inventory/my/acknowledge/:assignmentId", auth, c.acknowledgeMyAssetController as RequestHandler);
router.get("/inventory/my/access", auth, c.myInventoryAccessController as RequestHandler);
router.get("/inventory/my/catalog", auth, c.requestCatalogController as RequestHandler);
router.get("/inventory/my/requests", auth, c.myRequestsController as RequestHandler);
router.post("/inventory/my/requests", auth, c.createMyRequestController as RequestHandler);
router.post("/inventory/my/requests/:id/cancel", auth, c.cancelMyRequestController as RequestHandler);

// ─── Management ──────────────────────────────────────────────────────
// Super Developer: IT + Admin. Admin inventory managers: Admin only.
// List routes are scoped with ?domain=; by-id routes check the item's own domain.

const admin = express.Router();
admin.use(auth, requireInventoryAccess);
const asset = assetInScope("id");

admin.get("/dashboard", c.getDashboardController as RequestHandler);
admin.get("/pending", c.getPendingController as RequestHandler);
admin.post("/run-reminders", itScopeOnly, c.runRemindersController as RequestHandler);

admin.get("/categories", c.listCategoriesController as RequestHandler);
admin.post("/categories", c.createCategoryController as RequestHandler);
admin.put("/categories/:id", categoryInScope, c.updateCategoryController as RequestHandler);
admin.delete("/categories/:id", categoryInScope, c.deleteCategoryController as RequestHandler);

// Static paths before /assets/:id so they are not captured as an id.
admin.get("/assets/template", c.downloadTemplateController as RequestHandler);
admin.get("/assets/export", c.exportAssetsController as RequestHandler);
admin.post("/assets/import", withUpload(importUpload.single("file")), c.importAssetsController as RequestHandler);

admin.get("/assets", c.listAssetsController as RequestHandler);
admin.post("/assets", categoryOfBodyInScope, c.createAssetController as RequestHandler);
admin.get("/assets/:id", asset, c.getAssetController as RequestHandler);
admin.put("/assets/:id", asset, categoryOfBodyInScope, c.updateAssetController as RequestHandler);
admin.delete("/assets/:id", asset, c.deleteAssetController as RequestHandler);
admin.post("/assets/:id/assign", asset, c.assignAssetController as RequestHandler);
admin.post("/assets/:id/return", asset, c.returnAssetController as RequestHandler);
admin.post("/assets/:id/status", asset, c.changeAssetStatusController as RequestHandler);
admin.post("/assets/:id/attachments", asset, withUpload(attachmentUpload.array("files", 5)), c.uploadAttachmentsController as RequestHandler);
admin.get("/assets/:id/attachments/:attachmentId/download", asset, c.downloadAttachmentController as RequestHandler);
admin.delete("/assets/:id/attachments/:attachmentId", asset, c.removeAttachmentController as RequestHandler);

// Consumable stock
admin.get("/consumption", c.consumptionController as RequestHandler);
admin.get("/stock/:id/ledger", asset, c.stockLedgerController as RequestHandler);
admin.post("/stock/:id/receive", asset, c.receiveStockController as RequestHandler);
admin.post("/stock/:id/issue", asset, c.issueStockController as RequestHandler);
admin.post("/stock/:id/adjust", asset, c.adjustStockController as RequestHandler);

// Item requests
admin.get("/requests", c.listRequestsController as RequestHandler);
admin.post("/requests/:id/approve", c.approveRequestController as RequestHandler);
admin.post("/requests/:id/reject", c.rejectRequestController as RequestHandler);
admin.post("/requests/:id/fulfil", c.fulfilRequestController as RequestHandler);

// Software licenses — Super Developer only
admin.get("/licenses", itScopeOnly, c.listLicensesController as RequestHandler);
admin.patch("/licenses/:subscriptionId", itScopeOnly, c.updateLicenseSettingsController as RequestHandler);
admin.get("/licenses/:subscriptionId/assignments", itScopeOnly, c.listLicenseAssignmentsController as RequestHandler);
admin.post("/licenses/:subscriptionId/assignments", itScopeOnly, c.assignLicensesController as RequestHandler);
admin.delete("/licenses/assignments/:assignmentId", itScopeOnly, c.revokeLicenseController as RequestHandler);

admin.get("/people", c.getPeopleController as RequestHandler);
admin.get("/employees/:employeeId", c.getEmployeeHoldingsController as RequestHandler);
admin.post("/employees/:employeeId/reclaim", c.reclaimEmployeeController as RequestHandler);
admin.post("/assignments/:assignmentId/remind", c.resendAcknowledgementController as RequestHandler);

// Who manages the Admin inventory — Super Developer only
admin.get("/access/admin-managers", superDevOnly, c.listAdminManagersController as RequestHandler);
admin.post("/access/admin-managers", superDevOnly, c.addAdminManagersController as RequestHandler);
admin.delete("/access/admin-managers/:employeeId", superDevOnly, c.removeAdminManagerController as RequestHandler);

router.use("/inventory", admin);

export default router;
