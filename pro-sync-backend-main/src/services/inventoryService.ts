import mongoose from "mongoose";
import AssetCategory, { IAssetCategory } from "../models/inventoryModel/assetCategory.model";
import Asset, { IAsset, AssetStatus, ASSET_STATUSES } from "../models/inventoryModel/asset.model";
import AssetAssignment from "../models/inventoryModel/assetAssignment.model";
import LicenseAssignment from "../models/inventoryModel/licenseAssignment.model";
import AssetEvent, { AssetEventType } from "../models/inventoryModel/assetEvent.model";
import InventoryCounter from "../models/inventoryModel/inventoryCounter.model";
import StockMovement from "../models/inventoryModel/stockMovement.model";
import { getInventoryAccessDoc } from "../middleware/inventoryAccess";
import Subscription from "../models/subscriptionModel/subscription.model";
import Employee from "../models/employeeModel/employee.model";
import { createNotification } from "./notificationService";
import { createAuditLog } from "./auditLogService";
import { sendMail, renderEmailShell } from "./mailer";

/**
 * Inventory — hardware assets and software license seats, linked to employees.
 *
 * Software licenses are not a separate catalogue: a license is a Subscription
 * with `trackLicenses: true`. Seats purchased = subscription.seats.total, and
 * seats.used is derived from live LicenseAssignments (see recomputeSeatsUsed).
 *
 * Concurrency: the codebase does not run Mongo transactions, so checkouts are
 * guarded by conditional single-document updates (the asset must still be
 * available at write time) — two people clicking "Assign" at once cannot both win.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const EMPLOYEE_FIELDS = "firstName lastName email department designation isDeleted";
const CATEGORY_FIELDS = "name color icon kind domain unit tagPrefix trackingMode usefulLifeMonths customFields";

export type Domain = "it" | "admin";
const TAG_ORG_PREFIX = (process.env.INVENTORY_TAG_PREFIX || "STP").toUpperCase();

/** Statuses that take an asset out of the usable pool for good. */
const END_OF_LIFE: AssetStatus[] = ["lost", "retired", "disposed"];

export class InventoryError extends Error {
    status: number;
    field?: string;
    constructor(message: string, status = 400, field?: string) {
        super(message);
        this.status = status;
        this.field = field;
    }
}

type Actor = { _id?: string; email?: string; firstName?: string; lastName?: string; userRole?: string } | undefined;

// ─── Helpers ─────────────────────────────────────────────────────────

function startOfDay(d: Date): Date {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

function daysBetween(from: Date, to: Date): number {
    return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_PER_DAY);
}

function formatDate(d: Date): string {
    return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fullName(e: any): string {
    if (!e) return "Unknown";
    return `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email || "Unknown";
}

function assertId(id: string, what = "record"): void {
    if (!mongoose.isValidObjectId(id)) throw new InventoryError(`Invalid ${what} id.`, 400);
}

/** Straight-line depreciation to zero over the category's useful life. */
export function depreciatedValue(cost: number | undefined, purchaseDate: Date | undefined, lifeMonths: number | undefined, now = new Date()): number {
    const c = cost || 0;
    if (!c) return 0;
    if (!purchaseDate || !lifeMonths) return c;
    const months = (now.getTime() - new Date(purchaseDate).getTime()) / (MS_PER_DAY * 30.4375);
    return Math.max(0, Math.round(c * (1 - Math.max(0, months) / lifeMonths)));
}

async function logEvent(params: {
    type: AssetEventType;
    message: string;
    assetId?: any;
    subscriptionId?: any;
    employeeId?: any;
    from?: string;
    to?: string;
    by?: string;
    meta?: Record<string, any>;
}): Promise<void> {
    try {
        await AssetEvent.create(params);
    } catch (err) {
        // History must never break the operation it describes.
        console.error("❌ [Inventory] Failed to write asset event:", err);
    }
}

function audit(actor: Actor, entityId: any, entityName: string, action: "CREATE" | "UPDATE" | "DELETE" | "STATUS_CHANGE" | "ASSIGNMENT", description: string) {
    createAuditLog({
        entityType: "inventory",
        entityId,
        entityName,
        action,
        actionDescription: description,
        userId: actor?._id,
        userName: actor ? `${actor.firstName || ""} ${actor.lastName || ""}`.trim() || "System" : "System",
        userEmail: actor?.email || "system",
        userRole: actor?.userRole,
    }).catch(() => undefined);
}

/** Category ids belonging to a domain (deleted ones too, so history stays visible). */
export async function categoryIdsForDomain(domain?: Domain): Promise<mongoose.Types.ObjectId[] | null> {
    if (!domain) return null;
    return (await AssetCategory.find({ domain }).distinct("_id")) as any;
}

async function assetIdsForDomain(domain?: Domain): Promise<mongoose.Types.ObjectId[] | null> {
    const cats = await categoryIdsForDomain(domain);
    if (!cats) return null;
    return (await Asset.find({ categoryId: { $in: cats } }).distinct("_id")) as any;
}

async function nextAssetTag(prefix: string): Promise<string> {
    const key = (prefix || "AST").toUpperCase();
    const counter: any = await InventoryCounter.findOneAndUpdate(
        { _id: key },
        { $inc: { seq: 1 } },
        { upsert: true, new: true }
    );
    return `${TAG_ORG_PREFIX}-${key}-${String(counter.seq).padStart(4, "0")}`;
}

/** Super Developers own the inventory, so they receive its alerts. */
export async function getInventoryManagers(domain?: Domain): Promise<any[]> {
    const doc = domain === "it" ? null : await getInventoryAccessDoc().catch(() => null);
    const adminIds = (doc?.adminManagers || []).map((m) => m.employeeId);
    return Employee.find({
        isDeleted: { $ne: true },
        $or: [{ userRole: { $regex: /^super developer$/i } }, ...(adminIds.length ? [{ _id: { $in: adminIds } }] : [])],
    })
        .select("_id email firstName lastName")
        .lean();
}

async function notifyManagers(title: string, message: string, metadata: Record<string, any> = {}, emailHtml?: string) {
    try {
        const managers = await getInventoryManagers();
        await Promise.all(
            managers.map((m: any) =>
                createNotification({ userId: String(m._id), type: "inventory", title, message, metadata }).catch((e) =>
                    console.error("❌ [Inventory] notification failed:", e?.message || e)
                )
            )
        );
        const emails = managers.map((m: any) => m.email).filter(Boolean);
        if (emailHtml && emails.length) {
            await sendMail({ to: emails, subject: title, html: emailHtml });
        }
    } catch (err) {
        console.error("❌ [Inventory] notifyManagers failed:", err);
    }
}

async function notifyEmployee(employeeId: any, title: string, message: string, metadata: Record<string, any> = {}) {
    try {
        await createNotification({ userId: String(employeeId), type: "inventory", title, message, metadata });
    } catch (err: any) {
        console.error("❌ [Inventory] employee notification failed:", err?.message || err);
    }
}

// ─── Categories ──────────────────────────────────────────────────────

const f = (key: string, label: string, type: "text" | "number" | "date" | "select" = "text", options?: string[]) =>
    ({ key, label, type, options });
const YES_NO = ["Yes", "No"];
const CONNECTION = ["Wired", "Wireless", "Bluetooth"];
const RAM = ["4 GB", "8 GB", "16 GB", "32 GB", "64 GB", "128 GB"];
const PC_OS = ["Windows 11 Pro", "Windows 11 Home", "Windows 10 Pro", "macOS", "Ubuntu / Linux", "Other"];

export const DEFAULT_CATEGORIES: Partial<IAssetCategory>[] = [
    { name: "Laptop", kind: "computer", icon: "laptop", color: "#3b82f6", tagPrefix: "LAP", trackingMode: "individual", usefulLifeMonths: 36,
      customFields: [f("processor", "Processor"), f("ram", "RAM", "select", RAM), f("storage", "Storage"), f("os", "Operating System", "select", PC_OS), f("screenSize", "Screen Size"), f("charger", "Charger Included", "select", YES_NO)] as any },
    { name: "Desktop", kind: "computer", icon: "monitor-smartphone", color: "#6366f1", tagPrefix: "DSK", trackingMode: "individual", usefulLifeMonths: 48,
      customFields: [f("processor", "Processor"), f("ram", "RAM", "select", RAM), f("storage", "Storage"), f("os", "Operating System", "select", PC_OS), f("gpu", "Graphics Card")] as any },
    { name: "Monitor", kind: "peripheral", icon: "monitor", color: "#0ea5e9", tagPrefix: "MON", trackingMode: "individual", usefulLifeMonths: 60,
      customFields: [f("screenSize", "Screen Size"), f("resolution", "Resolution", "select", ["HD 720p", "FHD 1080p", "QHD 1440p", "4K UHD", "Other"]), f("ports", "Ports")] as any },
    { name: "Docking Station", kind: "peripheral", icon: "usb", color: "#14b8a6", tagPrefix: "DOC", trackingMode: "individual", usefulLifeMonths: 48,
      customFields: [f("ports", "Ports")] as any },
    { name: "Keyboard", kind: "peripheral", icon: "keyboard", color: "#8b5cf6", tagPrefix: "KBD", trackingMode: "quantity", minStock: 2, usefulLifeMonths: 36,
      customFields: [f("connection", "Connection", "select", CONNECTION)] as any },
    { name: "Mouse", kind: "peripheral", icon: "mouse", color: "#a855f7", tagPrefix: "MOU", trackingMode: "quantity", minStock: 2, usefulLifeMonths: 36,
      customFields: [f("connection", "Connection", "select", CONNECTION)] as any },
    { name: "Headset", kind: "peripheral", icon: "headphones", color: "#ec4899", tagPrefix: "HDS", trackingMode: "quantity", minStock: 1, usefulLifeMonths: 24,
      customFields: [f("connection", "Connection", "select", ["Wired 3.5mm", "USB", "Bluetooth"])] as any },
    { name: "Cables & Adapters", kind: "peripheral", icon: "cable", color: "#64748b", tagPrefix: "CBL", trackingMode: "quantity", minStock: 5, usefulLifeMonths: 24,
      customFields: [f("type", "Type")] as any },
    { name: "Mobile Phone", kind: "mobile", icon: "smartphone", color: "#f97316", tagPrefix: "MOB", trackingMode: "individual", usefulLifeMonths: 24,
      customFields: [f("imei", "IMEI"), f("imei2", "IMEI 2"), f("phoneNumber", "Phone Number / SIM"), f("storage", "Storage"), f("os", "OS", "select", ["Android", "iOS"])] as any },
    { name: "Tablet", kind: "mobile", icon: "tablet", color: "#f59e0b", tagPrefix: "TAB", trackingMode: "individual", usefulLifeMonths: 36,
      customFields: [f("imei", "IMEI"), f("storage", "Storage"), f("os", "OS", "select", ["Android", "iPadOS", "Windows"])] as any },
    { name: "Router / Switch", kind: "network", icon: "router", color: "#10b981", tagPrefix: "NET", trackingMode: "individual", usefulLifeMonths: 60,
      customFields: [f("ipAddress", "IP Address"), f("macAddress", "MAC Address"), f("ports", "Ports")] as any },
    { name: "Server / NAS", kind: "network", icon: "server", color: "#059669", tagPrefix: "SRV", trackingMode: "individual", usefulLifeMonths: 60,
      customFields: [f("ipAddress", "IP Address"), f("processor", "Processor"), f("ram", "RAM"), f("storage", "Storage Capacity"), f("raid", "RAID Level")] as any },
    { name: "Printer / Scanner", kind: "peripheral", icon: "printer", color: "#78716c", tagPrefix: "PRN", trackingMode: "individual", usefulLifeMonths: 60,
      customFields: [f("printerType", "Type", "select", ["Laser", "Inkjet", "Multifunction", "Scanner"]), f("ipAddress", "IP Address")] as any },
    { name: "Biometric Device", kind: "network", icon: "fingerprint", color: "#dc2626", tagPrefix: "BIO", trackingMode: "individual", usefulLifeMonths: 60,
      customFields: [f("ipAddress", "IP Address"), f("installedAt", "Installed At")] as any },
    { name: "UPS", kind: "other", icon: "battery-charging", color: "#ca8a04", tagPrefix: "UPS", trackingMode: "individual", usefulLifeMonths: 48,
      customFields: [f("capacity", "Capacity (VA)"), f("batteryReplacedOn", "Battery Replaced On", "date")] as any },
    { name: "Other", kind: "other", icon: "package", color: "#94a3b8", tagPrefix: "OTH", trackingMode: "individual", usefulLifeMonths: 36, customFields: [] },
];

/** Office / admin inventory defaults — furniture, appliances, access and consumables. */
export const ADMIN_DEFAULT_CATEGORIES: Partial<IAssetCategory>[] = [
    { name: "Office Chair", kind: "other", icon: "armchair", color: "#8b5cf6", tagPrefix: "CHR", trackingMode: "individual", usefulLifeMonths: 60,
      customFields: [f("chairType", "Type", "select", ["Ergonomic", "Executive", "Visitor", "Stool"])] as any },
    { name: "Desk / Workstation", kind: "other", icon: "table", color: "#a16207", tagPrefix: "DSKW", trackingMode: "individual", usefulLifeMonths: 96,
      customFields: [f("size", "Size"), f("seatNo", "Seat / bay no.")] as any },
    { name: "Cabinet / Locker", kind: "other", icon: "archive", color: "#78716c", tagPrefix: "LCK", trackingMode: "individual", usefulLifeMonths: 120,
      customFields: [f("keyNo", "Key number")] as any },
    { name: "Air Conditioner", kind: "other", icon: "air-vent", color: "#0ea5e9", tagPrefix: "AC", trackingMode: "individual", usefulLifeMonths: 96,
      customFields: [f("tonnage", "Tonnage"), f("lastService", "Last serviced", "date"), f("amcVendor", "AMC vendor")] as any },
    { name: "Kitchen Appliance", kind: "other", icon: "microwave", color: "#f97316", tagPrefix: "KIT", trackingMode: "individual", usefulLifeMonths: 60,
      customFields: [f("applianceType", "Type", "select", ["Refrigerator", "Microwave", "Water purifier", "Coffee machine", "Kettle", "Other"])] as any },
    { name: "Access / ID Card", kind: "other", icon: "id-card", color: "#10b981", tagPrefix: "IDC", trackingMode: "individual", usefulLifeMonths: 0,
      customFields: [f("cardNo", "Card number"), f("accessLevel", "Access level", "select", ["Office", "Office + server room", "All areas"])] as any },
    { name: "Keys", kind: "other", icon: "key", color: "#ca8a04", tagPrefix: "KEY", trackingMode: "individual", usefulLifeMonths: 0,
      customFields: [f("opens", "Opens")] as any },
    { name: "Stationery", kind: "other", icon: "pencil", color: "#6366f1", tagPrefix: "STN", trackingMode: "consumable", unit: "pcs", usefulLifeMonths: 0, customFields: [] },
    { name: "Printing Supplies", kind: "other", icon: "printer", color: "#475569", tagPrefix: "PRT", trackingMode: "consumable", unit: "pcs", usefulLifeMonths: 0,
      customFields: [f("compatibleWith", "Compatible printer")] as any },
    { name: "Pantry", kind: "other", icon: "coffee", color: "#b45309", tagPrefix: "PAN", trackingMode: "consumable", unit: "packs", usefulLifeMonths: 0, customFields: [] },
    { name: "Cleaning Supplies", kind: "other", icon: "spray-can", color: "#14b8a6", tagPrefix: "CLN", trackingMode: "consumable", unit: "pcs", usefulLifeMonths: 0, customFields: [] },
    { name: "First Aid", kind: "other", icon: "heart-pulse", color: "#ef4444", tagPrefix: "AID", trackingMode: "consumable", unit: "pcs", usefulLifeMonths: 0,
      customFields: [f("expiry", "Expiry date", "date")] as any },
];

let seeding: Promise<void> | null = null;

/**
 * Seed defaults once per domain — only when that domain has never had a
 * category — and tag pre-domain categories as IT.
 */
export function ensureDefaultCategories(): Promise<void> {
    if (!seeding) {
        seeding = (async () => {
            await AssetCategory.updateMany({ domain: { $exists: false } }, { $set: { domain: "it" } });
            if (!(await AssetCategory.exists({ domain: "it" }))) {
                await AssetCategory.insertMany(DEFAULT_CATEGORIES.map((c) => ({ ...c, domain: "it", isSystem: true })));
                console.log(`📦 [Inventory] Seeded ${DEFAULT_CATEGORIES.length} default IT categories`);
            }
            if (!(await AssetCategory.exists({ domain: "admin" }))) {
                await AssetCategory.insertMany(ADMIN_DEFAULT_CATEGORIES.map((c) => ({ ...c, domain: "admin", isSystem: true })));
                console.log(`📦 [Inventory] Seeded ${ADMIN_DEFAULT_CATEGORIES.length} default admin categories`);
            }
        })().catch((err) => {
            seeding = null; // let the next request retry
            throw err;
        });
    }
    return seeding;
}

export async function listCategories(domain?: Domain) {
    await ensureDefaultCategories();
    const [categories, counts] = await Promise.all([
        AssetCategory.find({ isDeleted: false, ...(domain ? { domain } : {}) }).sort({ kind: 1, name: 1 }).lean(),
        Asset.aggregate([
            { $match: { isDeleted: false } },
            { $group: { _id: "$categoryId", assets: { $sum: 1 }, units: { $sum: "$quantity" } } },
        ]),
    ]);
    const byId = new Map(counts.map((c: any) => [String(c._id), c]));
    return categories.map((c: any) => ({
        ...c,
        assetCount: byId.get(String(c._id))?.assets || 0,
        unitCount: byId.get(String(c._id))?.units || 0,
    }));
}

function sanitizeCategoryInput(data: any) {
    const out: any = {};
    for (const k of ["name", "kind", "domain", "unit", "icon", "color", "tagPrefix", "trackingMode", "minStock", "usefulLifeMonths"]) {
        if (data[k] !== undefined) out[k] = data[k];
    }
    if (Array.isArray(data.customFields)) {
        const seen = new Set<string>();
        out.customFields = data.customFields
            .filter((cf: any) => cf?.label?.trim())
            .map((cf: any) => {
                let key = String(cf.key || cf.label).trim().replace(/[^a-zA-Z0-9]+(.)?/g, (_m: string, c: string) => (c ? c.toUpperCase() : ""));
                key = key.charAt(0).toLowerCase() + key.slice(1);
                return {
                    key,
                    label: String(cf.label).trim(),
                    type: ["text", "number", "date", "select"].includes(cf.type) ? cf.type : "text",
                    options: cf.type === "select" ? (cf.options || []).map((o: string) => String(o).trim()).filter(Boolean) : [],
                    required: !!cf.required,
                };
            })
            .filter((cf: any) => (seen.has(cf.key) ? false : (seen.add(cf.key), true)));
    }
    return out;
}

export async function createCategory(data: any, actor: Actor) {
    const payload = sanitizeCategoryInput(data);
    if (!payload.name?.trim()) throw new InventoryError("Category name is required.", 400, "name");
    if (!payload.tagPrefix?.trim()) throw new InventoryError("Tag prefix is required.", 400, "tagPrefix");
    const dup = await AssetCategory.exists({ isDeleted: false, name: { $regex: `^${escapeRegex(payload.name.trim())}$`, $options: "i" } });
    if (dup) throw new InventoryError(`A category named "${payload.name}" already exists.`, 409, "name");

    const category = await AssetCategory.create({ ...payload, createdBy: actor?._id });
    audit(actor, category._id, category.name, "CREATE", `Created asset category ${category.name}`);
    return category;
}

export async function updateCategory(id: string, data: any, actor: Actor) {
    assertId(id, "category");
    const category = await AssetCategory.findOne({ _id: id, isDeleted: false });
    if (!category) return null;
    const payload = sanitizeCategoryInput(data);

    if (payload.name && payload.name.trim().toLowerCase() !== category.name.toLowerCase()) {
        const dup = await AssetCategory.exists({ _id: { $ne: id }, isDeleted: false, name: { $regex: `^${escapeRegex(payload.name.trim())}$`, $options: "i" } });
        if (dup) throw new InventoryError(`A category named "${payload.name}" already exists.`, 409, "name");
    }
    // Switching tracking mode would corrupt existing stock counts.
    if (payload.trackingMode && payload.trackingMode !== category.trackingMode) {
        const inUse = await Asset.exists({ categoryId: id, isDeleted: false });
        if (inUse) throw new InventoryError("Tracking mode cannot change while the category has assets.", 400, "trackingMode");
    }

    Object.assign(category, payload, { updatedBy: actor?._id });
    await category.save();
    audit(actor, category._id, category.name, "UPDATE", `Updated asset category ${category.name}`);
    return category;
}

export async function deleteCategory(id: string, actor: Actor) {
    assertId(id, "category");
    const inUse = await Asset.countDocuments({ categoryId: id, isDeleted: false });
    if (inUse) throw new InventoryError(`This category still has ${inUse} asset(s). Move or delete them first.`, 400);
    const category = await AssetCategory.findOneAndUpdate(
        { _id: id, isDeleted: false },
        { isDeleted: true, updatedBy: actor?._id },
        { new: true }
    );
    if (category) audit(actor, category._id, category.name, "DELETE", `Deleted asset category ${category.name}`);
    return category;
}

// ─── Assets ──────────────────────────────────────────────────────────

const ASSET_EDITABLE = [
    "name", "manufacturer", "modelNumber", "serialNumber", "specs", "condition", "location",
    "purchase", "warrantyExpiry", "notes", "expectedReturnDate",
    "reorderLevel", "reorderQty", "supplier", "leadTimeDays",
];

function pickAssetInput(data: any, fields: string[]) {
    const out: any = {};
    for (const k of fields) if (data[k] !== undefined) out[k] = data[k];
    if (out.serialNumber !== undefined) out.serialNumber = String(out.serialNumber || "").trim() || undefined;
    for (const d of ["warrantyExpiry", "expectedReturnDate"]) if (out[d] === "") out[d] = undefined;
    if (out.purchase?.date === "") out.purchase.date = undefined;
    return out;
}

export async function listAssets(filters: {
    status?: string; categoryId?: string; assignee?: string; location?: string;
    search?: string; warranty?: string; kind?: string; ids?: string; page?: number; limit?: number; sort?: string;
    domain?: Domain; tracking?: string; lowStock?: string;
} = {}) {
    const query: any = { isDeleted: false };

    // Domain (IT / Admin) and tracking mode ("consumable" vs everything else) narrow the categories.
    if (filters.domain || filters.tracking) {
        const catQuery: any = {};
        if (filters.domain) catQuery.domain = filters.domain;
        if (filters.tracking === "consumable") catQuery.trackingMode = "consumable";
        else if (filters.tracking === "asset") catQuery.trackingMode = { $ne: "consumable" };
        const cats = await AssetCategory.find(catQuery).distinct("_id");
        query.$and = [...(query.$and || []), { categoryId: { $in: cats } }];
    }
    if (filters.lowStock === "true") {
        query.$and = [...(query.$and || []), { reorderLevel: { $gt: 0 } }, { $expr: { $lte: ["$quantity", "$reorderLevel"] } }];
    }

    if (filters.ids) {
        query._id = { $in: filters.ids.split(",").filter((i) => mongoose.isValidObjectId(i)) };
    }

    if (filters.status && filters.status !== "all") {
        const statuses = filters.status.split(",").filter((s) => (ASSET_STATUSES as readonly string[]).includes(s));
        if (statuses.length) query.status = { $in: statuses };
    }
    if (filters.categoryId && mongoose.isValidObjectId(filters.categoryId)) query.categoryId = filters.categoryId;
    if (filters.kind) {
        const ids = await AssetCategory.find({ kind: filters.kind }).distinct("_id");
        query.categoryId = { $in: ids };
    }
    if (filters.assignee === "none") query.currentAssignee = { $exists: false };
    else if (filters.assignee && mongoose.isValidObjectId(filters.assignee)) {
        // Include quantity-tracked stock lines the employee holds units of.
        const held = await AssetAssignment.find({ employeeId: filters.assignee, status: { $in: ["active", "pending_return"] } }).distinct("assetId");
        query.$and = [...(query.$and || []), { _id: { $in: held } }];
    }
    if (filters.location) query.location = { $regex: escapeRegex(filters.location), $options: "i" };
    if (filters.warranty === "expiring") {
        const today = startOfDay(new Date());
        query.warrantyExpiry = { $gte: today, $lte: new Date(today.getTime() + 90 * MS_PER_DAY) };
    } else if (filters.warranty === "expired") {
        query.warrantyExpiry = { $lt: startOfDay(new Date()) };
    }
    if (filters.search) {
        const rx = { $regex: escapeRegex(filters.search.trim()), $options: "i" };
        query.$or = [{ name: rx }, { assetTag: rx }, { serialNumber: rx }, { manufacturer: rx }, { modelNumber: rx }, { location: rx }];
    }

    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(500, Math.max(1, filters.limit || 50));
    const sortMap: Record<string, any> = {
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        tag: { assetTag: 1 },
        name: { name: 1 },
        warranty: { warrantyExpiry: 1 },
        cost: { "purchase.cost": -1 },
    };
    const sort = sortMap[filters.sort || "newest"] || sortMap.newest;

    const [items, total] = await Promise.all([
        Asset.find(query)
            .populate("categoryId", CATEGORY_FIELDS)
            .populate("currentAssignee", EMPLOYEE_FIELDS)
            .sort(sort)
            .skip((page - 1) * limit)
            .limit(limit),
        Asset.countDocuments(query),
    ]);

    const now = new Date();
    const enriched = items.map((a: any) => {
        const obj = a.toJSON({ flattenMaps: true });
        obj.currentValue = depreciatedValue(
            (a.purchase?.cost || 0) * (a.quantity || 1),
            a.purchase?.date,
            a.categoryId?.usefulLifeMonths,
            now
        );
        return obj;
    });

    return { items: enriched, total, page, totalPages: Math.ceil(total / limit) || 1 };
}

export async function getAssetById(id: string) {
    assertId(id, "asset");
    const asset: any = await Asset.findOne({ _id: id, isDeleted: false })
        .populate("categoryId", CATEGORY_FIELDS)
        .populate("currentAssignee", EMPLOYEE_FIELDS);
    if (!asset) return null;

    const [assignments, events, licenses] = await Promise.all([
        AssetAssignment.find({ assetId: id })
            .populate("employeeId", EMPLOYEE_FIELDS)
            .populate("assignedBy", "firstName lastName")
            .populate("returnedBy", "firstName lastName")
            .sort({ assignedAt: -1 })
            .limit(100)
            .lean(),
        AssetEvent.find({ assetId: id }).populate("by", "firstName lastName").sort({ createdAt: -1 }).limit(100).lean(),
        LicenseAssignment.find({ assetId: id, status: { $ne: "revoked" } }).populate("subscriptionId", "name vendor").lean(),
    ]);

    const obj = asset.toJSON({ flattenMaps: true });
    obj.currentValue = depreciatedValue((asset.purchase?.cost || 0) * (asset.quantity || 1), asset.purchase?.date, asset.categoryId?.usefulLifeMonths);
    return { asset: obj, assignments, events, licenses };
}

async function resolveCategory(categoryId: any): Promise<IAssetCategory> {
    if (!categoryId || !mongoose.isValidObjectId(categoryId)) throw new InventoryError("Category is required.", 400, "categoryId");
    const cat = await AssetCategory.findOne({ _id: categoryId, isDeleted: false });
    if (!cat) throw new InventoryError("Selected category no longer exists.", 400, "categoryId");
    return cat;
}

function validateRequiredSpecs(cat: IAssetCategory, specs: any) {
    for (const cf of cat.customFields || []) {
        if (cf.required && (specs?.[cf.key] === undefined || specs?.[cf.key] === null || specs?.[cf.key] === "")) {
            throw new InventoryError(`${cf.label} is required for ${cat.name}.`, 400, `specs.${cf.key}`);
        }
    }
}

export async function createAsset(data: any, actor: Actor, opts: { source?: "manual" | "import" } = {}) {
    const cat = await resolveCategory(data.categoryId);
    if (!data.name?.trim()) throw new InventoryError("Asset name is required.", 400, "name");
    validateRequiredSpecs(cat, data.specs);

    const payload: any = pickAssetInput(data, ASSET_EDITABLE);
    payload.categoryId = cat._id;
    payload.status = data.status === "ordered" ? "ordered" : "in_stock";
    payload.quantity = cat.trackingMode === "individual" ? 1 : Math.max(0, parseInt(data.quantity, 10) || (cat.trackingMode === "consumable" ? 0 : 1));
    payload.assignedQuantity = 0;
    payload.assetTag = data.assetTag?.trim() ? String(data.assetTag).trim().toUpperCase() : await nextAssetTag(cat.tagPrefix);
    payload.createdBy = actor?._id;

    const asset = await Asset.create(payload);
    if (cat.trackingMode === "consumable" && asset.quantity > 0) {
        await StockMovement.create({
            assetId: asset._id, type: "receive", qty: asset.quantity, balanceAfter: asset.quantity,
            unitCost: asset.purchase?.cost, reference: asset.purchase?.invoiceNo || "Opening stock", by: actor?._id,
        });
    }
    await logEvent({
        assetId: asset._id,
        type: opts.source === "import" ? "imported" : "created",
        message: `${asset.assetTag} added to inventory (${payload.status === "ordered" ? "ordered" : "in stock"})`,
        by: actor?._id,
    });
    audit(actor, asset._id, asset.assetTag, "CREATE", `Added asset ${asset.assetTag} — ${asset.name}`);
    return asset;
}

export async function updateAsset(id: string, data: any, actor: Actor) {
    assertId(id, "asset");
    const asset = await Asset.findOne({ _id: id, isDeleted: false });
    if (!asset) return null;

    const payload = pickAssetInput(data, ASSET_EDITABLE);
    const cat = await resolveCategory(data.categoryId || asset.categoryId);
    if (data.categoryId && String(data.categoryId) !== String(asset.categoryId)) {
        const oldCat = await AssetCategory.findById(asset.categoryId);
        if (oldCat && oldCat.trackingMode !== cat.trackingMode) {
            throw new InventoryError("Cannot move an asset between individually and quantity-tracked categories.", 400, "categoryId");
        }
        payload.categoryId = cat._id;
    }
    if (payload.specs) validateRequiredSpecs(cat, payload.specs);

    if (cat.trackingMode === "consumable" && data.quantity !== undefined && Number(data.quantity) !== asset.quantity) {
        throw new InventoryError("Change consumable stock with Receive / Issue / Adjust so the ledger stays correct.", 400, "quantity");
    }
    if (cat.trackingMode === "quantity" && data.quantity !== undefined) {
        const q = parseInt(data.quantity, 10);
        if (isNaN(q) || q < 0) throw new InventoryError("Quantity must be zero or more.", 400, "quantity");
        if (q < asset.assignedQuantity) {
            throw new InventoryError(`Quantity cannot be lower than the ${asset.assignedQuantity} unit(s) currently assigned.`, 400, "quantity");
        }
        payload.quantity = q;
    }

    const changed = Object.keys(payload).filter((k) => JSON.stringify((asset as any)[k]) !== JSON.stringify(payload[k]));
    Object.assign(asset, payload, { updatedBy: actor?._id });
    await asset.save();

    if (changed.length) {
        await logEvent({ assetId: asset._id, type: "updated", message: `Updated ${changed.join(", ")}`, by: actor?._id });
        audit(actor, asset._id, asset.assetTag, "UPDATE", `Updated ${asset.assetTag}: ${changed.join(", ")}`);
    }
    return asset;
}

export async function deleteAsset(id: string, actor: Actor) {
    assertId(id, "asset");
    const asset = await Asset.findOne({ _id: id, isDeleted: false });
    if (!asset) return null;
    if (asset.assignedQuantity > 0) throw new InventoryError("Return this asset before deleting it.", 400);

    asset.isDeleted = true;
    asset.updatedBy = actor?._id as any;
    await asset.save();
    await logEvent({ assetId: asset._id, type: "deleted", message: `${asset.assetTag} deleted`, by: actor?._id });
    audit(actor, asset._id, asset.assetTag, "DELETE", `Deleted asset ${asset.assetTag}`);
    return asset;
}

export async function addAssetAttachments(id: string, files: Express.Multer.File[], actor: Actor) {
    assertId(id, "asset");
    const attachments = files.map((file) => ({
        name: file.originalname,
        url: `/uploads/inventory/${file.filename}`,
        mimeType: file.mimetype,
        size: file.size,
        uploadedAt: new Date(),
    }));
    const asset = await Asset.findOneAndUpdate(
        { _id: id, isDeleted: false },
        { $push: { attachments: { $each: attachments } } },
        { new: true }
    );
    if (asset) {
        await logEvent({ assetId: asset._id, type: "attachment_added", message: `Attached ${attachments.map((a) => a.name).join(", ")}`, by: actor?._id });
    }
    return asset;
}

export async function removeAssetAttachment(id: string, attachmentId: string) {
    assertId(id, "asset");
    return Asset.findOneAndUpdate(
        { _id: id, isDeleted: false },
        { $pull: { attachments: { _id: attachmentId } } },
        { new: true }
    );
}

// ─── Checkout / check-in ─────────────────────────────────────────────

export async function assignAsset(
    id: string,
    input: { employeeId: string; quantity?: number; expectedReturnDate?: string; conditionOut?: string; notes?: string },
    actor: Actor
) {
    assertId(id, "asset");
    if (!input.employeeId || !mongoose.isValidObjectId(input.employeeId)) throw new InventoryError("Select an employee.", 400, "employeeId");

    const employee: any = await Employee.findOne({ _id: input.employeeId, isDeleted: { $ne: true } }).select(EMPLOYEE_FIELDS).lean();
    if (!employee) throw new InventoryError("Employee not found or no longer active.", 400, "employeeId");

    const asset = await Asset.findOne({ _id: id, isDeleted: false }).populate("categoryId", "trackingMode name");
    if (!asset) throw new InventoryError("Asset not found.", 404);
    const tracking = (asset.categoryId as any)?.trackingMode || "individual";
    if (tracking === "consumable") throw new InventoryError("Consumables are issued, not assigned — use Issue stock.", 400);
    const expectedReturnDate = input.expectedReturnDate ? new Date(input.expectedReturnDate) : undefined;
    const now = new Date();

    let qty = 1;
    let updated: IAsset | null;

    if (tracking === "individual") {
        // Only an in-stock asset can be checked out — blocks double-booking.
        updated = await Asset.findOneAndUpdate(
            { _id: id, isDeleted: false, status: "in_stock" },
            {
                $set: {
                    status: "assigned",
                    currentAssignee: employee._id,
                    assignedAt: now,
                    expectedReturnDate,
                    assignedQuantity: 1,
                    ...(input.conditionOut ? { condition: input.conditionOut } : {}),
                    updatedBy: actor?._id,
                },
            },
            { new: true }
        );
        if (!updated) {
            throw new InventoryError(
                asset.status === "assigned" || asset.status === "pending_return"
                    ? "This asset is already assigned. Return it first."
                    : `Only in-stock assets can be assigned (current status: ${asset.status.replace("_", " ")}).`,
                409
            );
        }
    } else {
        qty = Math.max(1, parseInt(String(input.quantity ?? 1), 10) || 1);
        updated = await Asset.findOneAndUpdate(
            {
                _id: id,
                isDeleted: false,
                status: { $in: ["in_stock", "assigned"] },
                $expr: { $gte: [{ $subtract: ["$quantity", "$assignedQuantity"] }, qty] },
            },
            { $inc: { assignedQuantity: qty }, $set: { updatedBy: actor?._id } },
            { new: true }
        );
        if (!updated) {
            throw new InventoryError(`Only ${Math.max(0, asset.quantity - asset.assignedQuantity)} unit(s) available.`, 409, "quantity");
        }
        const fully = updated.assignedQuantity >= updated.quantity;
        if (fully !== (updated.status === "assigned")) {
            updated.status = fully ? "assigned" : "in_stock";
            await updated.save();
        }
    }

    let assignment;
    try {
        assignment = await AssetAssignment.create({
            assetId: updated._id,
            employeeId: employee._id,
            quantity: qty,
            assignedAt: now,
            assignedBy: actor?._id,
            expectedReturnDate,
            conditionOut: input.conditionOut || updated.condition,
            notes: input.notes,
        });
    } catch (err) {
        // Undo the checkout so the asset is not stranded as "assigned" with no holder.
        if (tracking === "individual") {
            await Asset.updateOne({ _id: id }, { $set: { status: "in_stock", assignedQuantity: 0 }, $unset: { currentAssignee: 1, assignedAt: 1, expectedReturnDate: 1 } });
        } else {
            await Asset.updateOne({ _id: id }, { $inc: { assignedQuantity: -qty } });
        }
        throw err;
    }

    const who = fullName(employee);
    await logEvent({
        assetId: updated._id,
        employeeId: employee._id,
        type: "assigned",
        message: `${qty > 1 ? `${qty} × ` : ""}${updated.assetTag} assigned to ${who}`,
        to: who,
        by: actor?._id,
    });
    audit(actor, updated._id, updated.assetTag, "ASSIGNMENT", `Assigned ${updated.assetTag} to ${who}`);
    notifyEmployee(employee._id, `📦 New asset assigned: ${updated.name}`,
        `${updated.name} (${updated.assetTag}) has been issued to you. Please confirm you received it under My Assets.`,
        { assetId: updated._id, assignmentId: assignment._id, type: "inventory_assigned", link: "/employee/my-assets" });

    return { asset: updated, assignment };
}

/**
 * Check an assignment back in. For individual assets `assignmentId` may be
 * omitted — the asset's single open assignment is used.
 */
export async function returnAsset(
    id: string,
    input: { assignmentId?: string; conditionIn?: string; nextStatus?: AssetStatus; notes?: string },
    actor: Actor
) {
    assertId(id, "asset");
    const asset = await Asset.findOne({ _id: id, isDeleted: false }).populate("categoryId", "trackingMode");
    if (!asset) throw new InventoryError("Asset not found.", 404);
    const tracking = (asset.categoryId as any)?.trackingMode || "individual";

    const nextStatus: AssetStatus = (["in_stock", "in_repair", "lost", "retired", "disposed"] as AssetStatus[]).includes(input.nextStatus as AssetStatus)
        ? (input.nextStatus as AssetStatus)
        : "in_stock";

    const filter: any = { assetId: asset._id, status: { $in: ["active", "pending_return"] } };
    if (input.assignmentId) {
        assertId(input.assignmentId, "assignment");
        filter._id = input.assignmentId;
    } else if (tracking === "quantity") {
        throw new InventoryError("Choose which holder is returning units.", 400, "assignmentId");
    }

    const lostOnReturn = nextStatus === "lost";
    const assignment = await AssetAssignment.findOneAndUpdate(
        filter,
        {
            $set: {
                status: lostOnReturn ? "lost" : "returned",
                returnedAt: new Date(),
                returnedBy: actor?._id,
                conditionIn: input.conditionIn,
                ...(input.notes ? { notes: input.notes } : {}),
            },
        },
        { new: true }
    ).populate("employeeId", EMPLOYEE_FIELDS);
    if (!assignment) throw new InventoryError("No open assignment found for this asset.", 409);

    if (tracking === "individual") {
        asset.status = nextStatus;
        asset.assignedQuantity = 0;
        asset.currentAssignee = undefined;
        asset.assignedAt = undefined;
        asset.expectedReturnDate = undefined;
    } else {
        asset.assignedQuantity = Math.max(0, asset.assignedQuantity - assignment.quantity);
        // Units that come back broken or not at all leave the pool.
        if (END_OF_LIFE.includes(nextStatus)) asset.quantity = Math.max(asset.assignedQuantity, asset.quantity - assignment.quantity);
        if (asset.status === "assigned" && asset.assignedQuantity < asset.quantity) asset.status = "in_stock";
    }
    if (input.conditionIn) asset.condition = input.conditionIn as any;
    asset.updatedBy = actor?._id as any;
    await asset.save();

    const who = fullName(assignment.employeeId);
    await logEvent({
        assetId: asset._id,
        employeeId: (assignment.employeeId as any)?._id,
        type: "returned",
        message: `${assignment.quantity > 1 ? `${assignment.quantity} × ` : ""}${asset.assetTag} returned by ${who} → ${nextStatus.replace("_", " ")}`,
        from: who,
        to: nextStatus,
        by: actor?._id,
    });
    audit(actor, asset._id, asset.assetTag, "ASSIGNMENT", `${asset.assetTag} returned by ${who}`);
    return { asset, assignment };
}

export async function changeAssetStatus(id: string, input: { status: AssetStatus; notes?: string }, actor: Actor) {
    assertId(id, "asset");
    const target = input.status;
    if (!["ordered", "in_stock", "in_repair", "lost", "retired", "disposed"].includes(target)) {
        throw new InventoryError("Use Assign / Return to move an asset in or out of use.", 400, "status");
    }
    const asset = await Asset.findOne({ _id: id, isDeleted: false });
    if (!asset) throw new InventoryError("Asset not found.", 404);
    if (asset.assignedQuantity > 0 && target !== "in_stock") {
        throw new InventoryError("This asset is with an employee. Return it before changing its status.", 409);
    }
    if (asset.status === target) return asset;

    const from = asset.status;
    asset.status = target;
    asset.updatedBy = actor?._id as any;
    await asset.save();

    await logEvent({
        assetId: asset._id,
        type: "status_changed",
        message: `Status changed: ${from.replace("_", " ")} → ${target.replace("_", " ")}${input.notes ? ` — ${input.notes}` : ""}`,
        from,
        to: target,
        by: actor?._id,
    });
    audit(actor, asset._id, asset.assetTag, "STATUS_CHANGE", `${asset.assetTag}: ${from} → ${target}`);
    return asset;
}

// ─── Licenses (Subscriptions with seat tracking) ─────────────────────

/** seats.used on a tracked subscription always equals its live seat count. */
export async function recomputeSeatsUsed(subscriptionId: any): Promise<number> {
    const used = await LicenseAssignment.countDocuments({ subscriptionId, status: { $in: ["active", "pending_revoke"] } });
    await Subscription.updateOne({ _id: subscriptionId, trackLicenses: true }, { $set: { "seats.used": used } });
    return used;
}

export async function listLicenses() {
    const [subs, counts] = await Promise.all([
        Subscription.find({ isDeleted: false })
            .select("name vendor category cost renewalDate autoRenew status seats trackLicenses licenseType ownerId cancellationNoticeDays")
            .populate("ownerId", "firstName lastName email")
            .sort({ name: 1 }),
        LicenseAssignment.aggregate([
            { $match: { status: { $in: ["active", "pending_revoke"] } } },
            {
                $group: {
                    _id: "$subscriptionId",
                    assigned: { $sum: 1 },
                    pendingRevoke: { $sum: { $cond: [{ $eq: ["$status", "pending_revoke"] }, 1, 0] } },
                },
            },
        ]),
    ]);
    const byId = new Map(counts.map((c: any) => [String(c._id), c]));

    const items = subs.map((s: any) => {
        const obj = s.toJSON();
        const c = byId.get(String(s._id));
        const total = s.seats?.total ?? null;
        const assigned = s.trackLicenses ? c?.assigned || 0 : s.seats?.used ?? 0;
        obj.seatSummary = {
            total,
            assigned,
            pendingRevoke: c?.pendingRevoke || 0,
            available: total == null ? null : Math.max(0, total - assigned),
            overAllocated: total == null ? 0 : Math.max(0, assigned - total),
            utilization: total ? Math.round((assigned / total) * 100) : null,
        };
        return obj;
    });

    return {
        tracked: items.filter((i: any) => i.trackLicenses),
        untracked: items.filter((i: any) => !i.trackLicenses),
    };
}

export async function updateLicenseSettings(
    subscriptionId: string,
    input: { trackLicenses?: boolean; licenseType?: string; seatsTotal?: number | null },
    actor: Actor
) {
    assertId(subscriptionId, "subscription");
    const sub = await Subscription.findOne({ _id: subscriptionId, isDeleted: false });
    if (!sub) return null;

    if (input.trackLicenses !== undefined) sub.trackLicenses = !!input.trackLicenses;
    if (input.licenseType) sub.licenseType = input.licenseType as any;
    if (input.seatsTotal !== undefined) {
        const total = input.seatsTotal === null ? undefined : Number(input.seatsTotal);
        if (total !== undefined && (isNaN(total) || total < 0)) throw new InventoryError("Seat count must be zero or more.", 400, "seatsTotal");
        sub.seats = { ...(sub.seats || {}), total } as any;
    }
    sub.updatedBy = actor?._id as any;
    await sub.save();
    if (sub.trackLicenses) await recomputeSeatsUsed(sub._id);

    await logEvent({
        subscriptionId: sub._id,
        type: "updated",
        message: `License settings updated for ${sub.name} (tracking ${sub.trackLicenses ? "on" : "off"}, ${sub.seats?.total ?? "∞"} seats)`,
        by: actor?._id,
    });
    return Subscription.findById(sub._id);
}

export async function listLicenseAssignments(subscriptionId: string, includeRevoked = false) {
    assertId(subscriptionId, "subscription");
    const filter: any = { subscriptionId };
    if (!includeRevoked) filter.status = { $in: ["active", "pending_revoke"] };
    return LicenseAssignment.find(filter)
        .populate("employeeId", EMPLOYEE_FIELDS)
        .populate("assetId", "assetTag name")
        .populate("assignedBy", "firstName lastName")
        .sort({ status: 1, assignedAt: -1 })
        .lean();
}

export async function assignLicenses(
    subscriptionId: string,
    input: { employeeIds: string[]; accountEmail?: string; licenseKey?: string; assetId?: string; notes?: string; allowOverAllocation?: boolean },
    actor: Actor
) {
    assertId(subscriptionId, "subscription");
    const sub = await Subscription.findOne({ _id: subscriptionId, isDeleted: false });
    if (!sub) throw new InventoryError("Subscription not found.", 404);
    if (!sub.trackLicenses) throw new InventoryError("Turn on license tracking for this subscription first.", 400);

    const ids = [...new Set((input.employeeIds || []).filter((i) => mongoose.isValidObjectId(i)))];
    if (!ids.length) throw new InventoryError("Select at least one employee.", 400, "employeeIds");

    const [employees, existing] = await Promise.all([
        Employee.find({ _id: { $in: ids }, isDeleted: { $ne: true } }).select(EMPLOYEE_FIELDS).lean(),
        LicenseAssignment.find({ subscriptionId, employeeId: { $in: ids }, status: { $in: ["active", "pending_revoke"] } }).distinct("employeeId"),
    ]);
    const already = new Set(existing.map(String));
    const toAssign = (employees as any[]).filter((e) => !already.has(String(e._id)));

    const used = await LicenseAssignment.countDocuments({ subscriptionId, status: { $in: ["active", "pending_revoke"] } });
    const total = sub.seats?.total;
    if (total != null && used + toAssign.length > total && !input.allowOverAllocation) {
        const free = Math.max(0, total - used);
        throw new InventoryError(
            `Only ${free} seat(s) left of ${total}. You selected ${toAssign.length}. Buy more seats or free some up first.`,
            400,
            "employeeIds"
        );
    }

    const created: any[] = [];
    for (const emp of toAssign) {
        try {
            const la = await LicenseAssignment.create({
                subscriptionId,
                employeeId: emp._id,
                assetId: input.assetId && mongoose.isValidObjectId(input.assetId) ? input.assetId : undefined,
                // A specific login/key only makes sense for a single-person assignment.
                accountEmail: (toAssign.length === 1 && input.accountEmail) || emp.email,
                licenseKey: (toAssign.length === 1 && input.licenseKey) || undefined,
                assignedBy: actor?._id,
                notes: input.notes,
            });
            created.push(la);
            await logEvent({
                subscriptionId: sub._id,
                employeeId: emp._id,
                type: "license_assigned",
                message: `${sub.name} seat assigned to ${fullName(emp)}`,
                by: actor?._id,
            });
            notifyEmployee(emp._id, `🔑 License assigned: ${sub.name}`, `A ${sub.name} license has been assigned to you.`,
                { subscriptionId: sub._id, type: "inventory_license", link: "/employee/my-assets" });
        } catch (err: any) {
            if (err?.code !== 11000) throw err; // a parallel request already gave them a seat
        }
    }

    const seatsUsed = await recomputeSeatsUsed(sub._id);
    audit(actor, sub._id, sub.name, "ASSIGNMENT", `Assigned ${created.length} ${sub.name} seat(s)`);
    return { created: created.length, skipped: ids.length - created.length, seatsUsed, seatsTotal: total ?? null };
}

export async function revokeLicense(assignmentId: string, actor: Actor) {
    assertId(assignmentId, "license assignment");
    const la = await LicenseAssignment.findOneAndUpdate(
        { _id: assignmentId, status: { $in: ["active", "pending_revoke"] } },
        { $set: { status: "revoked", revokedAt: new Date(), revokedBy: actor?._id } },
        { new: true }
    )
        .populate("employeeId", EMPLOYEE_FIELDS)
        .populate("subscriptionId", "name");
    if (!la) return null;

    const subId = (la.subscriptionId as any)?._id || la.subscriptionId;
    await recomputeSeatsUsed(subId);
    await logEvent({
        subscriptionId: subId,
        employeeId: (la.employeeId as any)?._id,
        type: "license_revoked",
        message: `${(la.subscriptionId as any)?.name || "License"} seat revoked from ${fullName(la.employeeId)}`,
        by: actor?._id,
    });
    audit(actor, subId, (la.subscriptionId as any)?.name || "License", "ASSIGNMENT", `Revoked seat from ${fullName(la.employeeId)}`);
    return la;
}

// ─── People / holdings ───────────────────────────────────────────────

export async function getEmployeeHoldings(employeeId: string, opts: { includeHistory?: boolean; domain?: Domain } = {}) {
    assertId(employeeId, "employee");
    const employee = await Employee.findById(employeeId).select(EMPLOYEE_FIELDS).lean();
    if (!employee) return null;
    const domainAssets = await assetIdsForDomain(opts.domain);
    const inDomain = domainAssets ? { assetId: { $in: domainAssets } } : {};
    const since = new Date(Date.now() - 90 * MS_PER_DAY);

    const [assets, licenses, history, consumables] = await Promise.all([
        AssetAssignment.find({ employeeId, status: { $in: ["active", "pending_return"] }, ...inDomain })
            .populate({ path: "assetId", select: "assetTag name manufacturer modelNumber serialNumber status condition categoryId specs warrantyExpiry", populate: { path: "categoryId", select: "name color icon trackingMode" } })
            .sort({ assignedAt: -1 })
            .lean(),
        opts.domain === "admin"
            ? Promise.resolve([])
            : LicenseAssignment.find({ employeeId, status: { $in: ["active", "pending_revoke"] } })
                .populate("subscriptionId", "name vendor category renewalDate licenseType")
                .sort({ assignedAt: -1 })
                .lean(),
        opts.includeHistory
            ? AssetAssignment.find({ employeeId, status: { $in: ["returned", "lost"] }, ...inDomain })
                .populate("assetId", "assetTag name")
                .sort({ returnedAt: -1 })
                .limit(50)
                .lean()
            : Promise.resolve([]),
        StockMovement.find({ employeeId, type: "issue", createdAt: { $gte: since }, ...inDomain })
            .populate("assetId", "name assetTag")
            .sort({ createdAt: -1 })
            .limit(100)
            .lean(),
    ]);

    return { employee, assets, licenses, history, consumables };
}

/** Everyone currently holding something, plus every active employee (with zero counts). */
export async function getPeopleSummary(domain?: Domain) {
    const domainAssets = await assetIdsForDomain(domain);
    const [assetAgg, licenseAgg, employees] = await Promise.all([
        AssetAssignment.aggregate([
            { $match: { status: { $in: ["active", "pending_return"] }, ...(domainAssets ? { assetId: { $in: domainAssets } } : {}) } },
            {
                $group: {
                    _id: "$employeeId",
                    assets: { $sum: "$quantity" },
                    pendingReturn: { $sum: { $cond: [{ $eq: ["$status", "pending_return"] }, "$quantity", 0] } },
                    pendingAck: { $sum: { $cond: [{ $eq: ["$acknowledgement.status", "pending"] }, 1, 0] } },
                },
            },
        ]),
        LicenseAssignment.aggregate([
            { $match: { status: domain === "admin" ? "__none__" : { $in: ["active", "pending_revoke"] } } },
            {
                $group: {
                    _id: "$employeeId",
                    licenses: { $sum: 1 },
                    pendingRevoke: { $sum: { $cond: [{ $eq: ["$status", "pending_revoke"] }, 1, 0] } },
                },
            },
        ]),
        Employee.find({ isDeleted: { $ne: true } }).select(EMPLOYEE_FIELDS).lean(),
    ]);

    const map = new Map<string, any>();
    for (const e of employees as any[]) {
        map.set(String(e._id), { employee: e, assets: 0, licenses: 0, pendingReturn: 0, pendingAck: 0, pendingRevoke: 0 });
    }
    const holderIds = [...assetAgg, ...licenseAgg].map((r: any) => String(r._id)).filter((id) => !map.has(id));
    if (holderIds.length) {
        // Offboarded employees who still hold kit must stay visible.
        const leavers = await Employee.find({ _id: { $in: holderIds } }).select(EMPLOYEE_FIELDS).lean();
        for (const e of leavers as any[]) {
            map.set(String(e._id), { employee: e, assets: 0, licenses: 0, pendingReturn: 0, pendingAck: 0, pendingRevoke: 0 });
        }
    }
    for (const r of assetAgg as any[]) {
        const row = map.get(String(r._id));
        if (row) Object.assign(row, { assets: r.assets, pendingReturn: r.pendingReturn, pendingAck: r.pendingAck });
    }
    for (const r of licenseAgg as any[]) {
        const row = map.get(String(r._id));
        if (row) Object.assign(row, { licenses: r.licenses, pendingRevoke: r.pendingRevoke });
    }

    return [...map.values()].sort(
        (a, b) =>
            b.pendingReturn + b.pendingRevoke - (a.pendingReturn + a.pendingRevoke) ||
            b.assets + b.licenses - (a.assets + a.licenses) ||
            fullName(a.employee).localeCompare(fullName(b.employee))
    );
}

/**
 * Flag everything an employee holds for return / revocation.
 * Called automatically when an employee is removed (offboarding).
 */
export async function reclaimForEmployee(employeeId: string, actor?: Actor, reason = "offboarding") {
    if (!mongoose.isValidObjectId(employeeId)) return { assets: 0, licenses: 0 };

    const active = await AssetAssignment.find({ employeeId, status: "active" }).populate("assetId", "assetTag name categoryId");
    if (active.length) {
        await AssetAssignment.updateMany(
            { _id: { $in: active.map((a) => a._id) } },
            { $set: { status: "pending_return", pendingReason: reason } }
        );
        // Individually tracked assets show the pending state on the asset itself.
        await Asset.updateMany(
            { _id: { $in: active.map((a: any) => a.assetId?._id).filter(Boolean) }, status: "assigned", currentAssignee: employeeId },
            { $set: { status: "pending_return" } }
        );
    }

    const licenses = await LicenseAssignment.find({ employeeId, status: "active" }).populate("subscriptionId", "name");
    if (licenses.length) {
        await LicenseAssignment.updateMany(
            { _id: { $in: licenses.map((l) => l._id) } },
            { $set: { status: "pending_revoke", pendingReason: reason } }
        );
    }

    if (!active.length && !licenses.length) return { assets: 0, licenses: 0 };

    const employee: any = await Employee.findById(employeeId).select(EMPLOYEE_FIELDS).lean();
    const who = fullName(employee);
    for (const a of active as any[]) {
        await logEvent({
            assetId: a.assetId?._id,
            employeeId,
            type: "reclaim_flagged",
            message: `${a.assetId?.assetTag || "Asset"} flagged for return from ${who} (${reason})`,
            by: actor?._id,
        });
    }
    for (const l of licenses as any[]) {
        await logEvent({
            subscriptionId: l.subscriptionId?._id,
            employeeId,
            type: "reclaim_flagged",
            message: `${l.subscriptionId?.name || "License"} seat flagged for revocation from ${who} (${reason})`,
            by: actor?._id,
        });
    }

    const lines = [
        ...active.map((a: any) => `• ${a.assetId?.assetTag} — ${a.assetId?.name}${a.quantity > 1 ? ` × ${a.quantity}` : ""}`),
        ...licenses.map((l: any) => `• License: ${l.subscriptionId?.name}`),
    ];
    await notifyManagers(
        `📦 Reclaim needed: ${who}`,
        `${who} (${reason}) still holds ${active.length} asset(s) and ${licenses.length} license seat(s). Open Inventory → Pending to collect them.`,
        { employeeId, type: "inventory_reclaim", link: "/super-admin/inventory?tab=pending" },
        renderEmailShell({
            title: `Reclaim needed: ${who}`,
            accent: "#f59e0b",
            bodyHtml: `<p>${who} has been marked for <b>${reason}</b> and still holds:</p><p style="white-space:pre-line">${lines.join("\n")}</p><p>Collect the items and revoke the seats from <b>Inventory → Pending</b>.</p>`,
        })
    );

    return { assets: active.length, licenses: licenses.length };
}

// ─── Pending queue ───────────────────────────────────────────────────

export async function getPendingQueue(domain?: Domain) {
    const today = startOfDay(new Date());
    const domainAssets = await assetIdsForDomain(domain);
    const inDomain = domainAssets ? { assetId: { $in: domainAssets } } : {};
    const domainCats = await categoryIdsForDomain(domain);
    const withLicenses = domain !== "admin";
    const [pendingReturns, overdue, pendingAck, ordered, pendingRevokes, licenses] = await Promise.all([
        AssetAssignment.find({ status: "pending_return", ...inDomain })
            .populate("employeeId", EMPLOYEE_FIELDS)
            .populate("assetId", "assetTag name status categoryId")
            .sort({ updatedAt: -1 })
            .lean(),
        AssetAssignment.find({ status: "active", expectedReturnDate: { $lt: today }, ...inDomain })
            .populate("employeeId", EMPLOYEE_FIELDS)
            .populate("assetId", "assetTag name status categoryId")
            .sort({ expectedReturnDate: 1 })
            .lean(),
        AssetAssignment.find({ status: "active", "acknowledgement.status": "pending", ...inDomain })
            .populate("employeeId", EMPLOYEE_FIELDS)
            .populate("assetId", "assetTag name status categoryId")
            .sort({ assignedAt: 1 })
            .lean(),
        Asset.find({ isDeleted: false, status: "ordered", ...(domainCats ? { categoryId: { $in: domainCats } } : {}) }).populate("categoryId", "name color").sort({ createdAt: 1 }).lean(),
        LicenseAssignment.find({ status: withLicenses ? "pending_revoke" : "__none__" })
            .populate("employeeId", EMPLOYEE_FIELDS)
            .populate("subscriptionId", "name vendor")
            .sort({ updatedAt: -1 })
            .lean(),
        withLicenses ? listLicenses() : Promise.resolve({ tracked: [], untracked: [] } as any),
    ]);

    const shortfalls = licenses.tracked
        .filter((l: any) => l.seatSummary.overAllocated > 0)
        .map((l: any) => ({ _id: l._id, name: l.name, vendor: l.vendor, ...l.seatSummary }));

    return { pendingReturns, overdue, pendingAck, ordered, pendingRevokes, shortfalls };
}

// ─── Dashboard ───────────────────────────────────────────────────────

export async function getDashboard(domain?: Domain) {
    await ensureDefaultCategories();
    const now = new Date();
    const today = startOfDay(now);
    const in90 = new Date(today.getTime() + 90 * MS_PER_DAY);
    const domainCats = await categoryIdsForDomain(domain);
    const catFilter = domainCats ? { categoryId: { $in: domainCats } } : {};
    const withLicenses = domain !== "admin";
    const domainAssetIds = domainCats ? await Asset.find(catFilter).distinct("_id") : null;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [categories, assets, pending, licenses, recent, renewals, issuedThisMonth] = await Promise.all([
        AssetCategory.find({ isDeleted: false, ...(domain ? { domain } : {}) }).lean(),
        Asset.find({ isDeleted: false, ...catFilter })
            .select("categoryId status quantity assignedQuantity purchase warrantyExpiry assetTag name reorderLevel")
            .lean(),
        getPendingQueue(domain),
        withLicenses ? listLicenses() : Promise.resolve({ tracked: [], untracked: [] } as any),
        AssetEvent.find(domainAssetIds ? { assetId: { $in: domainAssetIds } } : {})
            .populate("by", "firstName lastName")
            .populate("assetId", "assetTag name")
            .populate("subscriptionId", "name")
            .sort({ createdAt: -1 })
            .limit(12)
            .lean(),
        withLicenses
            ? Subscription.find({ isDeleted: false, status: "active", renewalDate: { $gte: today, $lte: in90 } })
                .select("name vendor renewalDate cost autoRenew trackLicenses seats")
                .sort({ renewalDate: 1 })
                .limit(10)
                .lean()
            : Promise.resolve([]),
        StockMovement.aggregate([
            { $match: { type: "issue", createdAt: { $gte: monthStart }, ...(domainAssetIds ? { assetId: { $in: domainAssetIds } } : {}) } },
            { $group: { _id: null, units: { $sum: { $abs: "$qty" } }, value: { $sum: { $multiply: [{ $abs: "$qty" }, { $ifNull: ["$unitCost", 0] }] } } } },
        ]),
    ]);

    const catById = new Map((categories as any[]).map((c) => [String(c._id), c]));
    const byCategory = new Map<string, any>();
    const totals = { assets: 0, units: 0, inStock: 0, inUse: 0, ordered: 0, inRepair: 0, pendingReturnUnits: 0, retired: 0, lost: 0, purchaseValue: 0, currentValue: 0 };
    const statusCounts: Record<string, number> = Object.fromEntries(ASSET_STATUSES.map((s) => [s, 0]));
    const warranty = { expired: 0, in30: 0, in60: 0, in90: 0, items: [] as any[] };

    for (const a of assets as any[]) {
        const cat = catById.get(String(a.categoryId));
        const key = String(a.categoryId);
        if (!byCategory.has(key)) {
            byCategory.set(key, {
                categoryId: key, name: cat?.name || "Uncategorised", color: cat?.color, icon: cat?.icon, kind: cat?.kind,
                trackingMode: cat?.trackingMode, minStock: cat?.minStock || 0,
                inStock: 0, inUse: 0, ordered: 0, inRepair: 0, pendingReturn: 0, retired: 0, total: 0,
            });
        }
        const row = byCategory.get(key);
        const qty = a.quantity || 0;
        const assigned = a.assignedQuantity || 0;

        totals.assets++;
        totals.units += qty;
        statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
        row.total += qty;

        switch (a.status) {
            case "ordered": row.ordered += qty; totals.ordered += qty; break;
            case "in_repair": row.inRepair += qty; totals.inRepair += qty; break;
            case "lost": totals.lost += qty; row.retired += qty; break;
            case "retired":
            case "disposed": totals.retired += qty; row.retired += qty; break;
            default:
                row.inUse += assigned; totals.inUse += assigned;
                row.inStock += Math.max(0, qty - assigned); totals.inStock += Math.max(0, qty - assigned);
                if (a.status === "pending_return") { row.pendingReturn += assigned; totals.pendingReturnUnits += assigned; }
        }

        if (!END_OF_LIFE.includes(a.status)) {
            const cost = (a.purchase?.cost || 0) * (qty || 1);
            totals.purchaseValue += cost;
            totals.currentValue += depreciatedValue(cost, a.purchase?.date, cat?.usefulLifeMonths, now);

            if (a.warrantyExpiry) {
                const d = daysBetween(today, a.warrantyExpiry);
                if (d < 0) warranty.expired++;
                else if (d <= 30) warranty.in30++;
                else if (d <= 60) warranty.in60++;
                else if (d <= 90) warranty.in90++;
                if (d >= 0 && d <= 90) warranty.items.push({ _id: a._id, assetTag: a.assetTag, name: a.name, warrantyExpiry: a.warrantyExpiry, daysLeft: d });
            }
        }
    }
    warranty.items.sort((x, y) => x.daysLeft - y.daysLeft);
    warranty.items = warranty.items.slice(0, 10);

    // Categories with no assets still appear so low stock of zero is visible.
    for (const c of categories as any[]) {
        if (!byCategory.has(String(c._id))) {
            byCategory.set(String(c._id), {
                categoryId: String(c._id), name: c.name, color: c.color, icon: c.icon, kind: c.kind, trackingMode: c.trackingMode,
                minStock: c.minStock || 0, inStock: 0, inUse: 0, ordered: 0, inRepair: 0, pendingReturn: 0, retired: 0, total: 0,
            });
        }
    }
    const categoryRows = [...byCategory.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    const lowStock = categoryRows.filter((r) => r.minStock > 0 && r.inStock < r.minStock);
    // Individual consumable lines at or below their own reorder level.
    const consumableCats = new Set((categories as any[]).filter((c) => c.trackingMode === "consumable").map((c) => String(c._id)));
    const lowStockItems = (assets as any[])
        .filter((a) => consumableCats.has(String(a.categoryId)) && (a.reorderLevel || 0) > 0 && a.quantity <= a.reorderLevel)
        .map((a) => ({ _id: a._id, name: a.name, assetTag: a.assetTag, quantity: a.quantity, reorderLevel: a.reorderLevel, unit: (categories as any[]).find((c) => String(c._id) === String(a.categoryId))?.unit || "pcs" }))
        .sort((x, y) => x.quantity / (x.reorderLevel || 1) - y.quantity / (y.reorderLevel || 1));
    const consumables = {
        items: (assets as any[]).filter((a) => consumableCats.has(String(a.categoryId))).length,
        lowStock: lowStockItems.length,
        issuedThisMonth: issuedThisMonth[0]?.units || 0,
        issuedValueThisMonth: Math.round(issuedThisMonth[0]?.value || 0),
    };

    const tracked = licenses.tracked;
    const licenseTotals = tracked.reduce(
        (acc: any, l: any) => {
            acc.purchased += l.seatSummary.total || 0;
            acc.assigned += l.seatSummary.assigned;
            acc.available += l.seatSummary.available || 0;
            acc.overAllocated += l.seatSummary.overAllocated;
            acc.pendingRevoke += l.seatSummary.pendingRevoke;
            return acc;
        },
        { subscriptions: tracked.length, untracked: licenses.untracked.length, purchased: 0, assigned: 0, available: 0, overAllocated: 0, pendingRevoke: 0 }
    );
    licenseTotals.utilization = licenseTotals.purchased ? Math.round((licenseTotals.assigned / licenseTotals.purchased) * 100) : null;

    const pendingSummary = {
        ordered: totals.ordered,
        pendingReturn: pending.pendingReturns.reduce((s: number, a: any) => s + (a.quantity || 1), 0) + pending.overdue.length,
        pendingAck: pending.pendingAck.length,
        pendingRevoke: pending.pendingRevokes.length,
        seatShortfall: licenseTotals.overAllocated,
    };
    const pendingTotal = Object.values(pendingSummary).reduce((s, n) => s + n, 0);

    return {
        totals: { ...totals, pending: pendingTotal },
        pending: pendingSummary,
        statusCounts,
        categories: categoryRows,
        lowStock,
        lowStockItems: lowStockItems.slice(0, 15),
        consumables,
        domain: domain || null,
        warranty,
        licenses: {
            totals: licenseTotals,
            items: tracked
                .map((l: any) => ({ _id: l._id, name: l.name, vendor: l.vendor, renewalDate: l.renewalDate, licenseType: l.licenseType, ...l.seatSummary }))
                .sort((a: any, b: any) => (b.utilization ?? -1) - (a.utilization ?? -1)),
        },
        renewals: (renewals as any[]).map((r) => ({ ...r, daysUntilRenewal: daysBetween(today, r.renewalDate) })),
        recent,
    };
}

// ─── Employee self-service ───────────────────────────────────────────

export async function acknowledgeAssignment(assignmentId: string, employeeId: string) {
    assertId(assignmentId, "assignment");
    const a = await AssetAssignment.findOneAndUpdate(
        { _id: assignmentId, employeeId, status: { $in: ["active", "pending_return"] }, "acknowledgement.status": "pending" },
        { $set: { "acknowledgement.status": "acknowledged", "acknowledgement.at": new Date() } },
        { new: true }
    ).populate("assetId", "assetTag name");
    if (!a) return null;
    await logEvent({
        assetId: (a.assetId as any)?._id,
        employeeId,
        type: "acknowledged",
        message: `${(a.assetId as any)?.assetTag || "Asset"} receipt confirmed by employee`,
        by: employeeId,
    });
    return a;
}

/** Nudge the employee again about an unacknowledged handover. */
export async function resendAcknowledgement(assignmentId: string) {
    assertId(assignmentId, "assignment");
    const a: any = await AssetAssignment.findOne({ _id: assignmentId, status: "active", "acknowledgement.status": "pending" }).populate("assetId", "assetTag name");
    if (!a) return null;
    await notifyEmployee(a.employeeId, `📦 Please confirm: ${a.assetId?.name}`,
        `Please confirm you received ${a.assetId?.name} (${a.assetId?.assetTag}) under My Assets.`,
        { assignmentId: a._id, type: "inventory_ack", link: "/employee/my-assets" });
    a.acknowledgement.remindedAt = new Date();
    await a.save();
    return a;
}

// ─── Daily reminders (cron) ──────────────────────────────────────────

/**
 * Daily inventory housekeeping + digest to Super Developers.
 *
 * Idempotent — each alert leaves a marker so a rerun sends nothing new:
 *  - warranty: asset.warrantyAlertSentFor = the expiry date alerted for
 *  - overdue returns: the assignment flips to pending_return (state change)
 *  - acknowledgements: assignment.acknowledgement.remindedAt throttles to every 3 days
 * The digest is only sent when at least one of the above is new today.
 */
export async function runInventoryReminders(): Promise<{ warranty: number; overdue: number; ackReminders: number; digestSent: boolean }> {
    const today = startOfDay(new Date());
    const in30 = new Date(today.getTime() + 30 * MS_PER_DAY);
    const threeDaysAgo = new Date(today.getTime() - 3 * MS_PER_DAY);

    // 1. Warranties expiring within 30 days, not yet alerted for this expiry.
    const expiring = await Asset.find({
        isDeleted: false,
        status: { $nin: END_OF_LIFE },
        warrantyExpiry: { $gte: today, $lte: in30 },
    }).select("assetTag name warrantyExpiry warrantyAlertSentFor");
    const newWarranty = expiring.filter(
        (a) => !a.warrantyAlertSentFor || startOfDay(a.warrantyAlertSentFor).getTime() !== startOfDay(a.warrantyExpiry!).getTime()
    );

    // 2. Loans past their expected return date → pending_return.
    const overdue = await AssetAssignment.find({ status: "active", expectedReturnDate: { $lt: today } })
        .populate("assetId", "assetTag name")
        .populate("employeeId", EMPLOYEE_FIELDS);

    // 3. Handovers not acknowledged for 3+ days.
    const staleAck = await AssetAssignment.find({
        status: "active",
        "acknowledgement.status": "pending",
        assignedAt: { $lte: threeDaysAgo },
        $or: [{ "acknowledgement.remindedAt": { $exists: false } }, { "acknowledgement.remindedAt": { $lte: threeDaysAgo } }],
    }).populate("assetId", "assetTag name");

    for (const a of overdue as any[]) {
        a.status = "pending_return";
        a.pendingReason = "overdue";
        await a.save();
        await Asset.updateOne({ _id: a.assetId?._id, status: "assigned", currentAssignee: a.employeeId?._id }, { $set: { status: "pending_return" } });
        await logEvent({ assetId: a.assetId?._id, employeeId: a.employeeId?._id, type: "reclaim_flagged", message: `${a.assetId?.assetTag} overdue — was due ${formatDate(a.expectedReturnDate)}` });
        await notifyEmployee(a.employeeId?._id, `⏰ Return overdue: ${a.assetId?.name}`,
            `${a.assetId?.name} (${a.assetId?.assetTag}) was due back on ${formatDate(a.expectedReturnDate)}. Please return it to IT.`,
            { assignmentId: a._id, type: "inventory_overdue", link: "/employee/my-assets" });
    }

    for (const a of staleAck as any[]) {
        await notifyEmployee(a.employeeId, `📦 Please confirm: ${a.assetId?.name}`,
            `Please confirm you received ${a.assetId?.name} (${a.assetId?.assetTag}) under My Assets.`,
            { assignmentId: a._id, type: "inventory_ack", link: "/employee/my-assets" });
        a.acknowledgement.remindedAt = new Date();
        await a.save();
    }

    let digestSent = false;
    if (newWarranty.length || overdue.length) {
        const [dash] = await Promise.all([getDashboard()]);
        const li = (s: string) => `<li style="margin:4px 0">${s}</li>`;
        const sections: string[] = [];
        if (newWarranty.length) {
            sections.push(`<h3 style="margin:16px 0 6px">Warranty expiring within 30 days</h3><ul>${newWarranty
                .map((a) => li(`<b>${a.assetTag}</b> — ${a.name} · expires ${formatDate(a.warrantyExpiry!)}`)).join("")}</ul>`);
        }
        if (overdue.length) {
            sections.push(`<h3 style="margin:16px 0 6px">Overdue returns</h3><ul>${(overdue as any[])
                .map((a) => li(`<b>${a.assetId?.assetTag}</b> — ${a.assetId?.name} · ${fullName(a.employeeId)} · due ${formatDate(a.expectedReturnDate)}`)).join("")}</ul>`);
        }
        if (dash.lowStock.length) {
            sections.push(`<h3 style="margin:16px 0 6px">Low stock</h3><ul>${dash.lowStock
                .map((c: any) => li(`${c.name}: ${c.inStock} in stock (minimum ${c.minStock})`)).join("")}</ul>`);
        }
        const over = dash.licenses.items.filter((l: any) => l.overAllocated > 0);
        if (over.length) {
            sections.push(`<h3 style="margin:16px 0 6px">Over-allocated licenses</h3><ul>${over
                .map((l: any) => li(`${l.name}: ${l.assigned} assigned / ${l.total} purchased`)).join("")}</ul>`);
        }

        await notifyManagers(
            "📦 Inventory daily digest",
            `${newWarranty.length} warranty expiring, ${overdue.length} overdue return(s), ${dash.lowStock.length} low-stock categor(ies).`,
            { type: "inventory_digest", link: "/super-admin/inventory" },
            renderEmailShell({ title: "Inventory daily digest", accent: "#6366f1", bodyHtml: sections.join("") })
        );
        digestSent = true;

        // Lock warranty alerts only once the digest went out.
        await Promise.all(newWarranty.map((a) => Asset.updateOne({ _id: a._id }, { $set: { warrantyAlertSentFor: a.warrantyExpiry } })));
    }

    return { warranty: newWarranty.length, overdue: overdue.length, ackReminders: staleAck.length, digestSent };
}
