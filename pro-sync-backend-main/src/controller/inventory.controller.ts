import { Request, Response } from "express";
import path from "path";
import fs from "fs";
import {
    InventoryError,
    listCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    listAssets,
    getAssetById,
    createAsset,
    updateAsset,
    deleteAsset,
    addAssetAttachments,
    removeAssetAttachment,
    assignAsset,
    returnAsset,
    changeAssetStatus,
    listLicenses,
    updateLicenseSettings,
    listLicenseAssignments,
    assignLicenses,
    revokeLicense,
    getEmployeeHoldings,
    getPeopleSummary,
    reclaimForEmployee,
    getPendingQueue,
    getDashboard,
    acknowledgeAssignment,
    resendAcknowledgement,
    runInventoryReminders,
} from "../services/inventoryService";
import { buildImportTemplate, importAssetsFromBuffer, buildExportWorkbook } from "../services/inventoryExcelService";
import * as stock from "../services/consumablesService";
import { resolveDomain, DomainForbiddenError, inventoryScopeFor } from "../middleware/inventoryAccess";

/**
 * Errors are returned with a specific `message` so the frontend can show the
 * real reason. apicall.js surfaces `data.message` directly.
 */
function fail(res: Response, status: number, message: string, extra: any = {}) {
    res.status(status).json({ success: false, message, ...extra });
}

/** Map service / mongoose errors to a friendly response. */
function handleError(res: Response, error: any, fallback: string) {
    if (error instanceof InventoryError) return fail(res, error.status, error.message, error.field ? { field: error.field } : {});
    if (error instanceof DomainForbiddenError) return fail(res, 403, error.message);
    if (error?.name === "ValidationError") {
        const detail = Object.values(error.errors || {}).map((e: any) => e.message).join(" • ");
        return fail(res, 400, detail || "Some fields are invalid.");
    }
    if (error?.name === "CastError") return fail(res, 400, `Invalid value for ${error.path}.`);
    if (error?.code === 11000) {
        const field = Object.keys(error.keyPattern || {})[0];
        const label = field === "serialNumber" ? "serial number" : field === "assetTag" ? "asset tag" : field || "value";
        return fail(res, 409, `Another asset already uses this ${label}.`, { field });
    }
    console.error(`[Inventory] ${fallback}`, error);
    fail(res, 500, fallback);
}

const actorOf = (req: Request) => (req as any).user;

// ─── Dashboard / queues ──────────────────────────────────────────────

export const getDashboardController = async (req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, dashboard: await getDashboard(resolveDomain(req)) });
    } catch (error) {
        handleError(res, error, "Could not load the inventory dashboard.");
    }
};

export const getPendingController = async (req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, pending: await getPendingQueue(resolveDomain(req)) });
    } catch (error) {
        handleError(res, error, "Could not load the pending queue.");
    }
};

export const runRemindersController = async (_req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, stats: await runInventoryReminders() });
    } catch (error) {
        handleError(res, error, "Could not run inventory reminders.");
    }
};

// ─── Categories ──────────────────────────────────────────────────────

export const listCategoriesController = async (req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, categories: await listCategories(resolveDomain(req)) });
    } catch (error) {
        handleError(res, error, "Could not load categories.");
    }
};

export const createCategoryController = async (req: Request, res: Response) => {
    try {
        const category = await createCategory({ ...(req.body || {}), domain: resolveDomain(req) }, actorOf(req));
        res.status(201).json({ success: true, message: "Category created", category });
    } catch (error) {
        handleError(res, error, "Could not create the category.");
    }
};

export const updateCategoryController = async (req: Request, res: Response) => {
    try {
        const { domain: _ignored, ...body } = req.body || {}; // a category can't be moved between domains
        const category = await updateCategory(req.params.id, body, actorOf(req));
        if (!category) return fail(res, 404, "Category not found.");
        res.status(200).json({ success: true, message: "Category updated", category });
    } catch (error) {
        handleError(res, error, "Could not update the category.");
    }
};

export const deleteCategoryController = async (req: Request, res: Response) => {
    try {
        const category = await deleteCategory(req.params.id, actorOf(req));
        if (!category) return fail(res, 404, "Category not found.");
        res.status(200).json({ success: true, message: "Category deleted" });
    } catch (error) {
        handleError(res, error, "Could not delete the category.");
    }
};

// ─── Assets ──────────────────────────────────────────────────────────

export const listAssetsController = async (req: Request, res: Response) => {
    try {
        const { status, categoryId, assignee, location, search, warranty, kind, ids, page, limit, sort, tracking, lowStock } = req.query as any;
        const result = await listAssets({
            status, categoryId, assignee, location, search, warranty, kind, ids, sort, tracking, lowStock,
            domain: resolveDomain(req),
            page: page ? parseInt(page, 10) : undefined,
            limit: limit ? parseInt(limit, 10) : undefined,
        });
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        handleError(res, error, "Could not load assets.");
    }
};

export const getAssetController = async (req: Request, res: Response) => {
    try {
        const result = await getAssetById(req.params.id);
        if (!result) return fail(res, 404, "Asset not found. It may have been deleted.");
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        handleError(res, error, "Could not load this asset.");
    }
};

export const createAssetController = async (req: Request, res: Response) => {
    try {
        const asset = await createAsset(req.body || {}, actorOf(req));
        res.status(201).json({ success: true, message: "Asset added", asset });
    } catch (error) {
        handleError(res, error, "Could not add the asset.");
    }
};

export const updateAssetController = async (req: Request, res: Response) => {
    try {
        const asset = await updateAsset(req.params.id, req.body || {}, actorOf(req));
        if (!asset) return fail(res, 404, "Asset not found.");
        res.status(200).json({ success: true, message: "Asset updated", asset });
    } catch (error) {
        handleError(res, error, "Could not update the asset.");
    }
};

export const deleteAssetController = async (req: Request, res: Response) => {
    try {
        const asset = await deleteAsset(req.params.id, actorOf(req));
        if (!asset) return fail(res, 404, "Asset not found.");
        res.status(200).json({ success: true, message: "Asset deleted" });
    } catch (error) {
        handleError(res, error, "Could not delete the asset.");
    }
};

export const assignAssetController = async (req: Request, res: Response) => {
    try {
        const result = await assignAsset(req.params.id, req.body || {}, actorOf(req));
        res.status(200).json({ success: true, message: "Asset assigned", ...result });
    } catch (error) {
        handleError(res, error, "Could not assign the asset.");
    }
};

export const returnAssetController = async (req: Request, res: Response) => {
    try {
        const result = await returnAsset(req.params.id, req.body || {}, actorOf(req));
        res.status(200).json({ success: true, message: "Asset returned", ...result });
    } catch (error) {
        handleError(res, error, "Could not return the asset.");
    }
};

export const changeAssetStatusController = async (req: Request, res: Response) => {
    try {
        const asset = await changeAssetStatus(req.params.id, req.body || {}, actorOf(req));
        res.status(200).json({ success: true, message: "Status updated", asset });
    } catch (error) {
        handleError(res, error, "Could not change the status.");
    }
};

export const uploadAttachmentsController = async (req: Request, res: Response) => {
    try {
        const files = ((req as any).files || []) as Express.Multer.File[];
        if (!files.length) return fail(res, 400, "Choose at least one file.");
        const asset = await addAssetAttachments(req.params.id, files, actorOf(req));
        if (!asset) return fail(res, 404, "Asset not found.");
        res.status(200).json({ success: true, message: "Files attached", attachments: asset.attachments });
    } catch (error) {
        handleError(res, error, "Could not upload the files.");
    }
};

/** Attachments (invoices, photos) are private — streamed only to users with inventory scope. */
export const downloadAttachmentController = async (req: Request, res: Response) => {
    try {
        const result = await getAssetById(req.params.id);
        if (!result) return fail(res, 404, "Asset not found.");
        const att: any = (result.asset.attachments || []).find((a: any) => String(a._id) === req.params.attachmentId);
        if (!att) return fail(res, 404, "Attachment not found.");
        const file = path.resolve("uploads/inventory", path.basename(String(att.url)));
        if (!fs.existsSync(file)) return fail(res, 404, "The file is missing on the server.");
        res.setHeader("Cache-Control", "no-store");
        res.download(file, att.name);
    } catch (error) {
        handleError(res, error, "Could not download the attachment.");
    }
};

export const removeAttachmentController = async (req: Request, res: Response) => {
    try {
        const asset = await removeAssetAttachment(req.params.id, req.params.attachmentId);
        if (!asset) return fail(res, 404, "Asset not found.");
        res.status(200).json({ success: true, message: "Attachment removed", attachments: asset.attachments });
    } catch (error) {
        handleError(res, error, "Could not remove the attachment.");
    }
};

// ─── Import / export ─────────────────────────────────────────────────

async function sendWorkbook(res: Response, wb: any, filename: string) {
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    await wb.xlsx.write(res);
    res.end();
}

export const downloadTemplateController = async (req: Request, res: Response) => {
    try {
        const domain = resolveDomain(req);
        await sendWorkbook(res, await buildImportTemplate(domain), `ProSync_${domain === "admin" ? "Admin" : "IT"}_Import_Template.xlsx`);
    } catch (error) {
        handleError(res, error, "Could not build the import template.");
    }
};

export const importAssetsController = async (req: Request, res: Response) => {
    try {
        const file = (req as any).file as Express.Multer.File | undefined;
        if (!file?.buffer) return fail(res, 400, "Upload the filled .xlsx template.");
        const dryRun = String(req.query.dryRun ?? "true") !== "false";
        const result = await importAssetsFromBuffer(file.buffer, actorOf(req), dryRun, resolveDomain(req));
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        handleError(res, error, "Could not import the file.");
    }
};

export const exportAssetsController = async (req: Request, res: Response) => {
    try {
        const stamp = new Date().toISOString().slice(0, 10);
        const domain = resolveDomain(req);
        await sendWorkbook(res, await buildExportWorkbook({ ...(req.query || {}), domain }), `ProSync_${domain === "admin" ? "Admin" : "IT"}_Inventory_${stamp}.xlsx`);
    } catch (error) {
        handleError(res, error, "Could not export the inventory.");
    }
};

// ─── Licenses ────────────────────────────────────────────────────────

export const listLicensesController = async (_req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, ...(await listLicenses()) });
    } catch (error) {
        handleError(res, error, "Could not load licenses.");
    }
};

export const updateLicenseSettingsController = async (req: Request, res: Response) => {
    try {
        const sub = await updateLicenseSettings(req.params.subscriptionId, req.body || {}, actorOf(req));
        if (!sub) return fail(res, 404, "Subscription not found.");
        res.status(200).json({ success: true, message: "License settings saved", subscription: sub });
    } catch (error) {
        handleError(res, error, "Could not save license settings.");
    }
};

export const listLicenseAssignmentsController = async (req: Request, res: Response) => {
    try {
        const assignments = await listLicenseAssignments(req.params.subscriptionId, req.query.includeRevoked === "true");
        res.status(200).json({ success: true, assignments });
    } catch (error) {
        handleError(res, error, "Could not load license seats.");
    }
};

export const assignLicensesController = async (req: Request, res: Response) => {
    try {
        const result = await assignLicenses(req.params.subscriptionId, req.body || {}, actorOf(req));
        res.status(200).json({
            success: true,
            message: result.skipped
                ? `${result.created} seat(s) assigned, ${result.skipped} already had one`
                : `${result.created} seat(s) assigned`,
            ...result,
        });
    } catch (error) {
        handleError(res, error, "Could not assign license seats.");
    }
};

export const revokeLicenseController = async (req: Request, res: Response) => {
    try {
        const la = await revokeLicense(req.params.assignmentId, actorOf(req));
        if (!la) return fail(res, 404, "Seat not found or already revoked.");
        res.status(200).json({ success: true, message: "Seat revoked" });
    } catch (error) {
        handleError(res, error, "Could not revoke the seat.");
    }
};

// ─── People ──────────────────────────────────────────────────────────

export const getPeopleController = async (req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, people: await getPeopleSummary(resolveDomain(req)) });
    } catch (error) {
        handleError(res, error, "Could not load people.");
    }
};

export const getEmployeeHoldingsController = async (req: Request, res: Response) => {
    try {
        const result = await getEmployeeHoldings(req.params.employeeId, { includeHistory: true, domain: resolveDomain(req) });
        if (!result) return fail(res, 404, "Employee not found.");
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        handleError(res, error, "Could not load this employee's items.");
    }
};

export const reclaimEmployeeController = async (req: Request, res: Response) => {
    try {
        const result = await reclaimForEmployee(req.params.employeeId, actorOf(req), req.body?.reason || "manual reclaim");
        res.status(200).json({
            success: true,
            message: `${result.assets} asset(s) and ${result.licenses} seat(s) flagged for return`,
            ...result,
        });
    } catch (error) {
        handleError(res, error, "Could not start the reclaim.");
    }
};

export const resendAcknowledgementController = async (req: Request, res: Response) => {
    try {
        const a = await resendAcknowledgement(req.params.assignmentId);
        if (!a) return fail(res, 404, "Nothing to remind — already acknowledged or returned.");
        res.status(200).json({ success: true, message: "Reminder sent" });
    } catch (error) {
        handleError(res, error, "Could not send the reminder.");
    }
};

// ─── Employee self-service ───────────────────────────────────────────

export const getMyAssetsController = async (req: Request, res: Response) => {
    try {
        const userId = actorOf(req)?._id;
        const result = await getEmployeeHoldings(String(userId));
        if (!result) return fail(res, 404, "Your profile could not be found.");
        res.status(200).json({ success: true, assets: result.assets, licenses: result.licenses, consumables: result.consumables });
    } catch (error) {
        handleError(res, error, "Could not load your assets.");
    }
};

export const acknowledgeMyAssetController = async (req: Request, res: Response) => {
    try {
        const a = await acknowledgeAssignment(req.params.assignmentId, String(actorOf(req)?._id));
        if (!a) return fail(res, 404, "Nothing to confirm — it may already be acknowledged.");
        res.status(200).json({ success: true, message: "Thanks — receipt confirmed" });
    } catch (error) {
        handleError(res, error, "Could not confirm receipt.");
    }
};

// ─── Access / self-service extras ────────────────────────────────────

const scopeOf = (req: Request) => ((req as any).inventoryScope || []) as ("it" | "admin")[];

export const myInventoryAccessController = async (req: Request, res: Response) => {
    try {
        const scope = await inventoryScopeFor(actorOf(req));
        res.status(200).json({ success: true, scope, isInventoryAdmin: scope.includes("admin") && !scope.includes("it"), canManage: scope.length > 0 });
    } catch (error) {
        handleError(res, error, "Could not load inventory access.");
    }
};

export const requestCatalogController = async (_req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, items: await stock.getRequestCatalog() });
    } catch (error) {
        handleError(res, error, "Could not load the catalogue.");
    }
};

export const myRequestsController = async (req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, requests: await stock.listMyRequests(String(actorOf(req)?._id)) });
    } catch (error) {
        handleError(res, error, "Could not load your requests.");
    }
};

export const createMyRequestController = async (req: Request, res: Response) => {
    try {
        const request = await stock.createRequest(String(actorOf(req)?._id), req.body || {});
        res.status(201).json({ success: true, message: "Request sent", request });
    } catch (error) {
        handleError(res, error, "Could not send your request.");
    }
};

export const cancelMyRequestController = async (req: Request, res: Response) => {
    try {
        const r = await stock.cancelMyRequest(String(actorOf(req)?._id), req.params.id);
        if (!r) return fail(res, 404, "Only pending requests can be cancelled.");
        res.status(200).json({ success: true, message: "Request cancelled" });
    } catch (error) {
        handleError(res, error, "Could not cancel.");
    }
};

// ─── Stock (consumables) ─────────────────────────────────────────────

export const receiveStockController = async (req: Request, res: Response) => {
    try {
        const r = await stock.receiveStock(req.params.id, req.body || {}, actorOf(req));
        res.status(200).json({ success: true, message: `Received — ${r.asset.quantity} in stock`, asset: r.asset, movement: r.movement });
    } catch (error) {
        handleError(res, error, "Could not receive stock.");
    }
};

export const issueStockController = async (req: Request, res: Response) => {
    try {
        const r = await stock.issueStock(req.params.id, req.body || {}, actorOf(req));
        res.status(200).json({ success: true, message: `Issued — ${r.asset.quantity} left`, asset: r.asset, movement: r.movement });
    } catch (error) {
        handleError(res, error, "Could not issue stock.");
    }
};

export const adjustStockController = async (req: Request, res: Response) => {
    try {
        const r = await stock.adjustStock(req.params.id, req.body || {}, actorOf(req));
        res.status(200).json({ success: true, message: `Updated — ${r.asset.quantity} in stock`, asset: r.asset, movement: r.movement });
    } catch (error) {
        handleError(res, error, "Could not adjust stock.");
    }
};

export const stockLedgerController = async (req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, ...(await stock.getLedger(req.params.id)) });
    } catch (error) {
        handleError(res, error, "Could not load the stock ledger.");
    }
};

export const consumptionController = async (req: Request, res: Response) => {
    try {
        const months = parseInt(String(req.query.months || 6), 10) || 6;
        res.status(200).json({ success: true, consumption: await stock.getConsumption(resolveDomain(req), months) });
    } catch (error) {
        handleError(res, error, "Could not load consumption.");
    }
};

// ─── Requests (managers) ─────────────────────────────────────────────

export const listRequestsController = async (req: Request, res: Response) => {
    try {
        const result = await stock.listRequests(scopeOf(req), { status: req.query.status as string, domain: resolveDomain(req) });
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        handleError(res, error, "Could not load requests.");
    }
};

export const approveRequestController = async (req: Request, res: Response) => {
    try {
        await stock.decideRequest(req.params.id, scopeOf(req), true, req.body?.note, actorOf(req));
        res.status(200).json({ success: true, message: "Approved — the employee was notified" });
    } catch (error) {
        handleError(res, error, "Could not approve.");
    }
};

export const rejectRequestController = async (req: Request, res: Response) => {
    try {
        await stock.decideRequest(req.params.id, scopeOf(req), false, req.body?.note, actorOf(req));
        res.status(200).json({ success: true, message: "Declined — the employee was notified" });
    } catch (error) {
        handleError(res, error, "Could not decline.");
    }
};

export const fulfilRequestController = async (req: Request, res: Response) => {
    try {
        await stock.fulfilRequest(req.params.id, scopeOf(req), req.body || {}, actorOf(req));
        res.status(200).json({ success: true, message: "Fulfilled" });
    } catch (error) {
        handleError(res, error, "Could not fulfil.");
    }
};

// ─── Admin inventory managers (Super Developer) ─────────────────────

export const listAdminManagersController = async (_req: Request, res: Response) => {
    try {
        res.status(200).json({ success: true, members: await stock.listAdminManagers() });
    } catch (error) {
        handleError(res, error, "Could not load managers.");
    }
};

export const addAdminManagersController = async (req: Request, res: Response) => {
    try {
        const r = await stock.addAdminManagers(req.body?.employeeIds || [], String(actorOf(req)?._id));
        res.status(200).json({ success: true, message: `${r.added} manager(s) added`, ...r });
    } catch (error) {
        handleError(res, error, "Could not add managers.");
    }
};

export const removeAdminManagerController = async (req: Request, res: Response) => {
    try {
        const ok = await stock.removeAdminManager(req.params.employeeId);
        if (!ok) return fail(res, 404, "Not an admin inventory manager.");
        res.status(200).json({ success: true, message: "Removed" });
    } catch (error) {
        handleError(res, error, "Could not remove.");
    }
};
