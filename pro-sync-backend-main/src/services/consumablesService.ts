import mongoose from "mongoose";
import Asset from "../models/inventoryModel/asset.model";
import AssetCategory from "../models/inventoryModel/assetCategory.model";
import StockMovement, { MovementType } from "../models/inventoryModel/stockMovement.model";
import ItemRequest from "../models/inventoryModel/itemRequest.model";
import AssetEvent from "../models/inventoryModel/assetEvent.model";
import Employee from "../models/employeeModel/employee.model";
import { createNotification } from "./notificationService";
import { InventoryError, getInventoryManagers, categoryIdsForDomain, Domain } from "./inventoryService";
import { getInventoryAccessDoc, clearInventoryAccessCache } from "../middleware/inventoryAccess";

/**
 * Consumables (stock that gets used up) and employee item requests.
 *
 * On-hand quantity lives on the Asset (quantity) so lists stay fast; every
 * change goes through moveStock(), which updates it atomically and writes a
 * StockMovement row — the ledger is the audit trail.
 */

type Actor = { _id?: string; firstName?: string; lastName?: string } | undefined;
const EMP = "firstName lastName email department designation";
const fullName = (e: any) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || e?.email || "Someone";

async function loadConsumable(assetId: string) {
    if (!mongoose.isValidObjectId(assetId)) throw new InventoryError("Invalid item id.");
    const asset: any = await Asset.findOne({ _id: assetId, isDeleted: false }).populate("categoryId", "name trackingMode unit domain");
    if (!asset) throw new InventoryError("Item not found.", 404);
    if (asset.categoryId?.trackingMode !== "consumable") throw new InventoryError("Stock movements apply to consumable items only.");
    return asset;
}

/**
 * Change on-hand stock by `delta` and record it. Issues can never take stock
 * below zero — the conditional update fails instead, so concurrent issues are safe.
 */
async function moveStock(
    assetId: string,
    type: MovementType,
    delta: number,
    extra: { unitCost?: number; employeeId?: any; department?: string; requestId?: any; reference?: string; notes?: string },
    actor: Actor
) {
    const asset = await loadConsumable(assetId);
    if (!Number.isFinite(delta) || delta === 0) throw new InventoryError("Quantity must be a non-zero number.", 400, "qty");

    const filter: any = { _id: asset._id, isDeleted: false };
    if (delta < 0) filter.quantity = { $gte: -delta };
    const set: any = { updatedBy: actor?._id };
    if (type === "receive" && extra.unitCost != null) set["purchase.cost"] = extra.unitCost;

    const updated: any = await Asset.findOneAndUpdate(filter, { $inc: { quantity: delta }, $set: set }, { new: true });
    if (!updated) throw new InventoryError(`Only ${asset.quantity} ${asset.categoryId?.unit || "pcs"} in stock.`, 409, "qty");

    // Restocked above the reorder level → allow the next low-stock alert.
    if (delta > 0 && updated.lowStockAlertedAt && (updated.reorderLevel || 0) < updated.quantity) {
        await Asset.updateOne({ _id: updated._id }, { $unset: { lowStockAlertedAt: 1 } });
    }

    const movement = await StockMovement.create({
        assetId: updated._id,
        type,
        qty: delta,
        balanceAfter: updated.quantity,
        unitCost: extra.unitCost ?? updated.purchase?.cost,
        employeeId: extra.employeeId,
        department: extra.department,
        requestId: extra.requestId,
        reference: extra.reference,
        notes: extra.notes,
        by: actor?._id,
    });
    await AssetEvent.create({
        assetId: updated._id,
        employeeId: extra.employeeId,
        type: "updated",
        message: `${type === "issue" ? "Issued" : type === "receive" ? "Received" : type === "return" ? "Returned" : type === "write_off" ? "Wrote off" : "Adjusted"} ${Math.abs(delta)} ${asset.categoryId?.unit || "pcs"} of ${updated.name} → ${updated.quantity} left`,
        by: actor?._id,
    }).catch(() => undefined);

    return { asset: updated, movement };
}

export async function receiveStock(assetId: string, input: { qty: number; unitCost?: number; reference?: string; notes?: string }, actor: Actor) {
    const qty = Math.abs(Number(input.qty));
    if (!qty) throw new InventoryError("Enter how many were received.", 400, "qty");
    return moveStock(assetId, "receive", qty, { unitCost: input.unitCost != null && input.unitCost !== ("" as any) ? Number(input.unitCost) : undefined, reference: input.reference, notes: input.notes }, actor);
}

export async function issueStock(assetId: string, input: { qty: number; employeeId?: string; department?: string; requestId?: string; notes?: string }, actor: Actor) {
    const qty = Math.abs(Number(input.qty));
    if (!qty) throw new InventoryError("Enter how many to issue.", 400, "qty");
    let department = input.department;
    let employee: any = null;
    if (input.employeeId) {
        if (!mongoose.isValidObjectId(input.employeeId)) throw new InventoryError("Invalid employee.", 400, "employeeId");
        employee = await Employee.findOne({ _id: input.employeeId, isDeleted: { $ne: true } }).select(EMP).lean();
        if (!employee) throw new InventoryError("Employee not found.", 400, "employeeId");
        department = department || employee.department;
    }
    if (!employee && !department) throw new InventoryError("Issue to an employee or a department.", 400, "employeeId");
    const res = await moveStock(assetId, "issue", -qty, { employeeId: employee?._id, department, requestId: input.requestId, notes: input.notes }, actor);
    if (employee) {
        createNotification({
            userId: String(employee._id), type: "inventory",
            title: `📦 Issued: ${res.asset.name}`,
            message: `${qty} × ${res.asset.name} has been issued to you.`,
            metadata: { type: "inventory_issue", assetId: res.asset._id, link: "/employee/my-assets" },
        }).catch(() => undefined);
    }
    return res;
}

export async function adjustStock(assetId: string, input: { qty: number; type?: "adjust" | "write_off" | "return"; notes?: string; employeeId?: string }, actor: Actor) {
    const type = input.type === "write_off" || input.type === "return" ? input.type : "adjust";
    let delta = Number(input.qty);
    if (type === "write_off") delta = -Math.abs(delta);
    if (type === "return") delta = Math.abs(delta);
    if (type !== "return" && !input.notes?.trim()) throw new InventoryError("Add a reason for the adjustment.", 400, "notes");
    return moveStock(assetId, type, delta, { notes: input.notes, employeeId: input.employeeId }, actor);
}

export async function getLedger(assetId: string, limit = 200) {
    const asset = await loadConsumable(assetId);
    const movements = await StockMovement.find({ assetId: asset._id })
        .populate("employeeId", EMP)
        .populate("by", "firstName lastName")
        .sort({ createdAt: -1 })
        .limit(Math.min(500, limit))
        .lean();
    return { asset, movements };
}

/** Issued units and value by month and by department (last N months). */
export async function getConsumption(domain: Domain | undefined, months = 6) {
    const since = new Date();
    since.setMonth(since.getMonth() - (Math.min(24, Math.max(1, months)) - 1), 1);
    since.setHours(0, 0, 0, 0);
    const cats = await categoryIdsForDomain(domain);
    const assetIds = cats ? await Asset.find({ categoryId: { $in: cats } }).distinct("_id") : null;
    const match: any = { type: "issue", createdAt: { $gte: since }, ...(assetIds ? { assetId: { $in: assetIds } } : {}) };
    const units = { $abs: "$qty" };
    const value = { $multiply: [{ $abs: "$qty" }, { $ifNull: ["$unitCost", 0] }] };

    const [byMonth, byDepartment, topItems, topPeople] = await Promise.all([
        StockMovement.aggregate([
            { $match: match },
            { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "Asia/Kolkata" } }, units: { $sum: units }, value: { $sum: value } } },
            { $sort: { _id: 1 } },
        ]),
        StockMovement.aggregate([
            { $match: match },
            { $group: { _id: { $ifNull: ["$department", "Unassigned"] }, units: { $sum: units }, value: { $sum: value } } },
            { $sort: { value: -1, units: -1 } },
        ]),
        StockMovement.aggregate([
            { $match: match },
            { $group: { _id: "$assetId", units: { $sum: units }, value: { $sum: value } } },
            { $sort: { units: -1 } },
            { $limit: 8 },
            { $lookup: { from: Asset.collection.collectionName, localField: "_id", foreignField: "_id", as: "asset" } },
            { $project: { units: 1, value: 1, name: { $arrayElemAt: ["$asset.name", 0] } } },
        ]),
        StockMovement.aggregate([
            { $match: { ...match, employeeId: { $ne: null } } },
            { $group: { _id: "$employeeId", units: { $sum: units }, value: { $sum: value } } },
            { $sort: { value: -1, units: -1 } },
            { $limit: 8 },
            { $lookup: { from: Employee.collection.collectionName, localField: "_id", foreignField: "_id", as: "e" } },
            { $project: { units: 1, value: 1, firstName: { $arrayElemAt: ["$e.firstName", 0] }, lastName: { $arrayElemAt: ["$e.lastName", 0] } } },
        ]),
    ]);
    return {
        byMonth: byMonth.map((m: any) => ({ month: m._id, units: m.units, value: Math.round(m.value) })),
        byDepartment: byDepartment.map((d: any) => ({ department: d._id, units: d.units, value: Math.round(d.value) })),
        topItems: topItems.map((t: any) => ({ _id: t._id, name: t.name, units: t.units, value: Math.round(t.value) })),
        topPeople: topPeople.map((t: any) => ({ _id: t._id, name: `${t.firstName || ""} ${t.lastName || ""}`.trim(), units: t.units, value: Math.round(t.value) })),
    };
}

// ─── Requests ────────────────────────────────────────────────────────

/** What employees can pick from: consumables in both domains, with availability. */
export async function getRequestCatalog() {
    const cats = await AssetCategory.find({ isDeleted: false, trackingMode: "consumable" }).select("name domain unit icon color").lean();
    const items = await Asset.find({ isDeleted: false, categoryId: { $in: cats.map((c: any) => c._id) } })
        .select("name categoryId quantity")
        .sort({ name: 1 })
        .lean();
    const byId = new Map(cats.map((c: any) => [String(c._id), c]));
    return items.map((i: any) => {
        const c: any = byId.get(String(i.categoryId));
        return { _id: i._id, name: i.name, category: c?.name, domain: c?.domain, unit: c?.unit || "pcs", icon: c?.icon, color: c?.color, available: i.quantity > 0 };
    });
}

export async function createRequest(requesterId: string, input: any) {
    let domain: Domain = input.domain === "it" ? "it" : "admin";
    let itemName = String(input.itemName || "").trim();
    let assetId: any;
    if (input.assetId && mongoose.isValidObjectId(input.assetId)) {
        const asset: any = await Asset.findOne({ _id: input.assetId, isDeleted: false }).populate("categoryId", "domain trackingMode").lean();
        if (!asset) throw new InventoryError("That item is no longer available.", 400, "assetId");
        assetId = asset._id;
        itemName = asset.name;
        domain = asset.categoryId?.domain || domain;
    }
    if (!itemName) throw new InventoryError("Tell us what you need.", 400, "itemName");
    const req = await ItemRequest.create({
        requesterId,
        domain,
        assetId,
        itemName,
        quantity: Math.max(1, parseInt(input.quantity, 10) || 1),
        reason: input.reason,
        neededBy: input.neededBy || undefined,
        urgency: ["low", "normal", "high"].includes(input.urgency) ? input.urgency : "normal",
    });

    const requester: any = await Employee.findById(requesterId).select(EMP).lean();
    const managers = await getInventoryManagers(domain);
    await Promise.all(
        managers.map((m: any) =>
            createNotification({
                userId: String(m._id), type: "inventory",
                title: `🛒 New request from ${fullName(requester)}`,
                message: `${req.quantity} × ${req.itemName}${req.urgency === "high" ? " (urgent)" : ""}`,
                metadata: { type: "inventory_request", requestId: req._id, link: `/super-admin/inventory/requests?domain=${domain}` },
            }).catch(() => undefined)
        )
    );
    return req;
}

export async function listMyRequests(requesterId: string) {
    return ItemRequest.find({ requesterId }).populate("decidedBy", "firstName lastName").sort({ createdAt: -1 }).limit(50).lean();
}

export async function cancelMyRequest(requesterId: string, id: string) {
    return ItemRequest.findOneAndUpdate({ _id: id, requesterId, status: "pending" }, { $set: { status: "cancelled" } }, { new: true });
}

export async function listRequests(scope: Domain[], filters: { status?: string; domain?: Domain }) {
    const q: any = { domain: filters.domain ? filters.domain : { $in: scope } };
    if (filters.domain && !scope.includes(filters.domain)) throw new InventoryError("Not allowed.", 403);
    if (filters.status && filters.status !== "all") q.status = { $in: filters.status.split(",") };
    const [items, counts] = await Promise.all([
        ItemRequest.find(q)
            .populate("requesterId", EMP)
            .populate("decidedBy", "firstName lastName")
            .populate({ path: "assetId", select: "name quantity categoryId", populate: { path: "categoryId", select: "unit" } })
            .sort({ status: 1, urgency: -1, createdAt: 1 })
            .limit(300)
            .lean(),
        ItemRequest.aggregate([{ $match: { domain: q.domain } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);
    return { items, counts: Object.fromEntries(counts.map((c: any) => [c._id, c.n])) };
}

async function loadRequestInScope(id: string, scope: Domain[]) {
    if (!mongoose.isValidObjectId(id)) throw new InventoryError("Invalid request id.");
    const req: any = await ItemRequest.findById(id);
    if (!req) throw new InventoryError("Request not found.", 404);
    if (!scope.includes(req.domain)) throw new InventoryError("Not allowed.", 403);
    return req;
}

export async function decideRequest(id: string, scope: Domain[], approve: boolean, note: string | undefined, actor: Actor) {
    const req = await loadRequestInScope(id, scope);
    if (req.status !== "pending") throw new InventoryError(`This request is already ${req.status}.`, 409);
    req.status = approve ? "approved" : "rejected";
    req.decidedBy = actor?._id;
    req.decidedAt = new Date();
    req.decisionNote = note;
    await req.save();
    createNotification({
        userId: String(req.requesterId), type: "inventory",
        title: approve ? `✅ Request approved: ${req.itemName}` : `❌ Request declined: ${req.itemName}`,
        message: note || (approve ? "We'll hand it over soon." : "Contact the admin team for details."),
        metadata: { type: "inventory_request", requestId: req._id, link: "/employee/my-assets" },
    }).catch(() => undefined);
    return req;
}

/** Fulfil: for catalogue consumables this issues the stock to the requester. */
export async function fulfilRequest(id: string, scope: Domain[], input: { quantity?: number; notes?: string }, actor: Actor) {
    const req = await loadRequestInScope(id, scope);
    if (!["pending", "approved"].includes(req.status)) throw new InventoryError(`This request is already ${req.status}.`, 409);
    if (req.assetId) {
        await issueStock(String(req.assetId), {
            qty: Number(input.quantity) || req.quantity,
            employeeId: String(req.requesterId),
            requestId: String(req._id),
            notes: input.notes || `Request ${String(req._id).slice(-6)}`,
        }, actor);
    }
    req.status = "fulfilled";
    req.fulfilledBy = actor?._id;
    req.fulfilledAt = new Date();
    if (!req.decidedAt) { req.decidedBy = actor?._id; req.decidedAt = new Date(); }
    await req.save();
    if (!req.assetId) {
        createNotification({
            userId: String(req.requesterId), type: "inventory",
            title: `📦 Ready: ${req.itemName}`, message: input.notes || "Your request has been fulfilled.",
            metadata: { type: "inventory_request", requestId: req._id, link: "/employee/my-assets" },
        }).catch(() => undefined);
    }
    return req;
}

// ─── Admin inventory managers (Super Developer manages) ─────────────

export async function listAdminManagers() {
    const doc = await getInventoryAccessDoc();
    await doc.populate([
        { path: "adminManagers.employeeId", select: "firstName lastName email designation color isDeleted" },
        { path: "adminManagers.addedBy", select: "firstName lastName" },
    ]);
    return doc.adminManagers;
}

export async function addAdminManagers(ids: string[], actorId?: string) {
    const valid = await Employee.find({ _id: { $in: (ids || []).filter((i) => mongoose.isValidObjectId(i)) }, isDeleted: { $ne: true } }).select("_id").lean();
    const doc = await getInventoryAccessDoc();
    const have = new Set(doc.adminManagers.map((m) => String(m.employeeId)));
    let added = 0;
    for (const e of valid as any[]) {
        if (have.has(String(e._id))) continue;
        doc.adminManagers.push({ employeeId: e._id, addedBy: actorId as any, addedAt: new Date() } as any);
        added++;
    }
    await doc.save();
    clearInventoryAccessCache();
    return { added };
}

export async function removeAdminManager(employeeId: string) {
    const doc = await getInventoryAccessDoc();
    const before = doc.adminManagers.length;
    doc.adminManagers = doc.adminManagers.filter((m) => String(m.employeeId) !== String(employeeId)) as any;
    await doc.save();
    clearInventoryAccessCache();
    return before !== doc.adminManagers.length;
}

// ─── Low-stock alerts (cron) ─────────────────────────────────────────

/** One notification per item each time it drops to its reorder level (idempotent via lowStockAlertedAt). */
export async function runLowStockAlerts(): Promise<number> {
    const cats = await AssetCategory.find({ trackingMode: "consumable" }).select("_id domain unit").lean();
    if (!cats.length) return 0;
    const catById = new Map(cats.map((c: any) => [String(c._id), c]));
    const low = await Asset.find({
        isDeleted: false,
        categoryId: { $in: cats.map((c: any) => c._id) },
        reorderLevel: { $gt: 0 },
        lowStockAlertedAt: { $exists: false },
        $expr: { $lte: ["$quantity", "$reorderLevel"] },
    }).select("name quantity reorderLevel reorderQty supplier categoryId").lean();
    if (!low.length) return 0;

    for (const domain of ["it", "admin"] as Domain[]) {
        const items = (low as any[]).filter((a) => (catById.get(String(a.categoryId)) as any)?.domain === domain);
        if (!items.length) continue;
        const managers = await getInventoryManagers(domain);
        const lines = items.map((a) => `${a.name}: ${a.quantity} left (reorder at ${a.reorderLevel}${a.reorderQty ? `, order ${a.reorderQty}` : ""}${a.supplier ? ` from ${a.supplier}` : ""})`);
        await Promise.all(managers.map((m: any) => createNotification({
            userId: String(m._id), type: "inventory",
            title: `📉 Low stock: ${items.length} item(s)`,
            message: lines.slice(0, 5).join(" • ") + (lines.length > 5 ? ` • +${lines.length - 5} more` : ""),
            metadata: { type: "inventory_low_stock", link: `/super-admin/inventory/consumables?domain=${domain}&lowStock=true` },
        }).catch(() => undefined)));
    }
    await Asset.updateMany({ _id: { $in: low.map((a: any) => a._id) } }, { $set: { lowStockAlertedAt: new Date() } });
    return low.length;
}
