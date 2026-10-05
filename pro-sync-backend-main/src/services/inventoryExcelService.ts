import ExcelJS from "exceljs";
import AssetCategory from "../models/inventoryModel/assetCategory.model";
import Asset from "../models/inventoryModel/asset.model";
import LicenseAssignment from "../models/inventoryModel/licenseAssignment.model";
import { ensureDefaultCategories, createAsset, listAssets, InventoryError } from "./inventoryService";

/**
 * Excel import / export for the asset register.
 *
 * Template: one sheet per category, so each sheet can carry that category's
 * own spec columns (CPU/RAM for laptops, IMEI for phones) next to the common ones.
 */

const COMMON_COLUMNS: { key: string; header: string; width: number; note?: string }[] = [
    { key: "name", header: "Name *", width: 28, note: "e.g. Dell Latitude 5440" },
    { key: "assetTag", header: "Asset Tag", width: 18, note: "Leave blank to auto-generate" },
    { key: "manufacturer", header: "Manufacturer", width: 16 },
    { key: "modelNumber", header: "Model", width: 18 },
    { key: "serialNumber", header: "Serial Number", width: 20 },
    { key: "quantity", header: "Quantity", width: 10, note: "Only used for quantity-tracked categories" },
    { key: "status", header: "Status", width: 12, note: "in_stock or ordered" },
    { key: "condition", header: "Condition", width: 12, note: "new, good, fair, poor, damaged" },
    { key: "location", header: "Location", width: 16 },
    { key: "vendor", header: "Vendor", width: 18 },
    { key: "invoiceNo", header: "Invoice No", width: 14 },
    { key: "purchaseDate", header: "Purchase Date", width: 14, note: "YYYY-MM-DD" },
    { key: "cost", header: "Unit Cost", width: 12 },
    { key: "currency", header: "Currency", width: 10 },
    { key: "warrantyExpiry", header: "Warranty Expiry", width: 16, note: "YYYY-MM-DD" },
    { key: "notes", header: "Notes", width: 30 },
];

const SPEC_PREFIX = "spec:";
const CONDITIONS = ["new", "good", "fair", "poor", "damaged"];

function sheetNameFor(name: string): string {
    return name.replace(/[\\/?*[\]:]/g, "-").slice(0, 31);
}

function styleHeader(row: ExcelJS.Row) {
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
    row.alignment = { vertical: "middle" };
    row.height = 20;
}

export async function buildImportTemplate(domain?: "it" | "admin"): Promise<ExcelJS.Workbook> {
    await ensureDefaultCategories();
    const categories = await AssetCategory.find({ isDeleted: false, ...(domain ? { domain } : {}) }).sort({ kind: 1, name: 1 }).lean();

    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync Inventory";

    const intro = wb.addWorksheet("Instructions");
    intro.columns = [{ width: 110 }];
    [
        "ProSync — Asset import template",
        "",
        "• Each sheet is one asset category. Fill rows on the sheet matching the asset's category.",
        "• Columns marked * are required. Spec columns come from the category's custom fields.",
        "• Leave Asset Tag blank to auto-generate one (e.g. STP-LAP-0001).",
        "• Dates must be YYYY-MM-DD. Status can be in_stock (default) or ordered.",
        "• Quantity only matters for quantity-tracked and consumable categories (opening stock for consumables).",
        "• Upload the file in Inventory → Assets → Import. You will see a preview with row errors before anything is saved.",
        "• Do not rename the sheets — the sheet name is how the category is matched.",
    ].forEach((line, i) => {
        const r = intro.addRow([line]);
        if (i === 0) r.font = { bold: true, size: 14 };
    });

    for (const cat of categories as any[]) {
        const ws = wb.addWorksheet(sheetNameFor(cat.name));
        const specCols = (cat.customFields || []).map((cf: any) => ({
            key: `${SPEC_PREFIX}${cf.key}`,
            header: `${cf.label}${cf.required ? " *" : ""}`,
            width: 18,
            note: cf.type === "select" ? `One of: ${(cf.options || []).join(", ")}` : cf.type === "date" ? "YYYY-MM-DD" : undefined,
        }));
        const cols = [...COMMON_COLUMNS.filter((c) => cat.trackingMode !== "individual" || c.key !== "quantity"), ...specCols];
        ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
        styleHeader(ws.getRow(1));
        cols.forEach((c, idx) => {
            if (c.note) ws.getRow(1).getCell(idx + 1).note = c.note;
        });
        ws.views = [{ state: "frozen", ySplit: 1 }];
    }
    return wb;
}

function cellText(v: any): string {
    if (v === null || v === undefined) return "";
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === "object") {
        if ("text" in v) return String(v.text ?? "").trim();
        if ("result" in v) return cellText(v.result);
        if ("richText" in v) return (v.richText || []).map((r: any) => r.text).join("").trim();
    }
    return String(v).trim();
}

function parseDate(v: any): Date | undefined | "invalid" {
    if (v === null || v === undefined || v === "") return undefined;
    if (v instanceof Date) return v;
    const s = cellText(v);
    if (!s) return undefined;
    const d = new Date(s);
    return isNaN(d.getTime()) ? "invalid" : d;
}

export interface ImportRowResult {
    sheet: string;
    row: number;
    name?: string;
    ok: boolean;
    errors: string[];
    assetTag?: string;
}

/**
 * Parse (and optionally commit) an uploaded workbook.
 * With dryRun every row is validated but nothing is written.
 */
export async function importAssetsFromBuffer(buffer: Buffer, actor: any, dryRun: boolean, domain?: "it" | "admin") {
    await ensureDefaultCategories();
    const wb = new ExcelJS.Workbook();
    try {
        await wb.xlsx.load(buffer as any);
    } catch {
        throw new InventoryError("Could not read the file. Upload the .xlsx template.", 400);
    }

    const categories = await AssetCategory.find({ isDeleted: false, ...(domain ? { domain } : {}) }).lean();
    const catBySheet = new Map((categories as any[]).map((c) => [sheetNameFor(c.name).toLowerCase(), c]));

    const results: ImportRowResult[] = [];
    const seenSerials = new Set<string>();
    const seenTags = new Set<string>();

    for (const ws of wb.worksheets) {
        if (ws.name.toLowerCase() === "instructions") continue;
        const cat: any = catBySheet.get(ws.name.toLowerCase());
        if (!cat) {
            if (ws.actualRowCount > 1) {
                results.push({ sheet: ws.name, row: 1, ok: false, errors: [`No category named "${ws.name}". Rename the sheet or create the category first.`] });
            }
            continue;
        }

        // Map header text → column key, tolerant of the "*" markers.
        const headerRow = ws.getRow(1);
        const colKey = new Map<number, string>();
        headerRow.eachCell((cell, col) => {
            const h = cellText(cell.value).replace(/\*/g, "").trim().toLowerCase();
            const common = COMMON_COLUMNS.find((c) => c.header.replace(/\*/g, "").trim().toLowerCase() === h);
            if (common) return void colKey.set(col, common.key);
            const spec = (cat.customFields || []).find((cf: any) => cf.label.toLowerCase() === h);
            if (spec) colKey.set(col, `${SPEC_PREFIX}${spec.key}`);
        });

        for (let r = 2; r <= ws.rowCount; r++) {
            const row = ws.getRow(r);
            const raw: Record<string, any> = {};
            let hasValue = false;
            colKey.forEach((key, col) => {
                const v = row.getCell(col).value;
                raw[key] = v;
                if (cellText(v)) hasValue = true;
            });
            if (!hasValue) continue;

            const errors: string[] = [];
            const name = cellText(raw.name);
            if (!name) errors.push("Name is required");

            const specs: Record<string, any> = {};
            for (const cf of cat.customFields || []) {
                const v = raw[`${SPEC_PREFIX}${cf.key}`];
                let text = cellText(v);
                if (!text) {
                    if (cf.required) errors.push(`${cf.label} is required`);
                    continue;
                }
                if (cf.type === "number" && isNaN(Number(text))) errors.push(`${cf.label} must be a number`);
                if (cf.type === "date") {
                    const d = parseDate(v);
                    if (d === "invalid") errors.push(`${cf.label} must be a date (YYYY-MM-DD)`);
                    else if (d) text = d.toISOString().slice(0, 10);
                }
                if (cf.type === "select" && cf.options?.length) {
                    const match = cf.options.find((o: string) => o.toLowerCase() === text.toLowerCase());
                    if (!match) errors.push(`${cf.label} must be one of: ${cf.options.join(", ")}`);
                    else text = match;
                }
                specs[cf.key] = cf.type === "number" ? Number(text) : text;
            }

            const status = (cellText(raw.status) || "in_stock").toLowerCase().replace(/\s+/g, "_");
            if (!["in_stock", "ordered"].includes(status)) errors.push("Status must be in_stock or ordered");
            const condition = (cellText(raw.condition) || "new").toLowerCase();
            if (!CONDITIONS.includes(condition)) errors.push(`Condition must be one of: ${CONDITIONS.join(", ")}`);

            const purchaseDate = parseDate(raw.purchaseDate);
            if (purchaseDate === "invalid") errors.push("Purchase Date must be YYYY-MM-DD");
            const warrantyExpiry = parseDate(raw.warrantyExpiry);
            if (warrantyExpiry === "invalid") errors.push("Warranty Expiry must be YYYY-MM-DD");

            const costText = cellText(raw.cost);
            const cost = costText ? Number(costText.replace(/[,₹$]/g, "")) : undefined;
            if (cost !== undefined && (isNaN(cost) || cost < 0)) errors.push("Unit Cost must be a positive number");

            const qtyText = cellText(raw.quantity);
            const quantity = qtyText ? parseInt(qtyText, 10) : 1;
            if (cat.trackingMode !== "individual" && (isNaN(quantity) || quantity < 0)) errors.push("Quantity must be zero or more");

            const serialNumber = cellText(raw.serialNumber);
            if (serialNumber) {
                if (seenSerials.has(serialNumber.toLowerCase())) errors.push("Duplicate serial number in this file");
                seenSerials.add(serialNumber.toLowerCase());
            }
            const assetTag = cellText(raw.assetTag).toUpperCase();
            if (assetTag) {
                if (seenTags.has(assetTag)) errors.push("Duplicate asset tag in this file");
                seenTags.add(assetTag);
            }

            if (!errors.length && (serialNumber || assetTag)) {
                const clash = await Asset.findOne({
                    isDeleted: false,
                    $or: [
                        ...(serialNumber ? [{ serialNumber }] : []),
                        ...(assetTag ? [{ assetTag }] : []),
                    ],
                }).select("assetTag serialNumber");
                if (clash) errors.push(`Already in inventory as ${clash.assetTag}`);
            }

            const result: ImportRowResult = { sheet: ws.name, row: r, name, ok: errors.length === 0, errors };

            if (!errors.length && !dryRun) {
                try {
                    const created = await createAsset(
                        {
                            categoryId: cat._id,
                            name,
                            assetTag: assetTag || undefined,
                            manufacturer: cellText(raw.manufacturer) || undefined,
                            modelNumber: cellText(raw.modelNumber) || undefined,
                            serialNumber: serialNumber || undefined,
                            quantity,
                            status,
                            condition,
                            location: cellText(raw.location) || undefined,
                            purchase: {
                                vendor: cellText(raw.vendor) || undefined,
                                invoiceNo: cellText(raw.invoiceNo) || undefined,
                                date: purchaseDate || undefined,
                                cost,
                                currency: (cellText(raw.currency) || "INR").toUpperCase(),
                            },
                            warrantyExpiry: warrantyExpiry || undefined,
                            notes: cellText(raw.notes) || undefined,
                            specs,
                        },
                        actor,
                        { source: "import" }
                    );
                    result.assetTag = created.assetTag;
                } catch (err: any) {
                    result.ok = false;
                    result.errors.push(err?.code === 11000 ? "Asset tag or serial number already exists" : err?.message || "Could not save");
                }
            }
            results.push(result);
        }
    }

    const ok = results.filter((r) => r.ok).length;
    return { dryRun, total: results.length, ok, failed: results.length - ok, rows: results };
}

export async function buildExportWorkbook(filters: any): Promise<ExcelJS.Workbook> {
    // listAssets caps a page at 500 — keep paging so large registers export fully.
    let all: any[] = [];
    for (let page = 1; page <= 100; page++) {
        const { items } = await listAssets({ ...filters, page, limit: 500 });
        all = all.concat(items);
        if (items.length < 500) break;
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync Inventory";

    const ws = wb.addWorksheet("Assets");
    ws.columns = [
        { header: "Asset Tag", key: "tag", width: 18 },
        { header: "Name", key: "name", width: 28 },
        { header: "Category", key: "category", width: 18 },
        { header: "Status", key: "status", width: 14 },
        { header: "Condition", key: "condition", width: 11 },
        { header: "Manufacturer", key: "manufacturer", width: 16 },
        { header: "Model", key: "model", width: 18 },
        { header: "Serial Number", key: "serial", width: 20 },
        { header: "Quantity", key: "qty", width: 9 },
        { header: "Assigned Qty", key: "assignedQty", width: 12 },
        { header: "Assigned To", key: "assignee", width: 22 },
        { header: "Assignee Email", key: "assigneeEmail", width: 26 },
        { header: "Location", key: "location", width: 16 },
        { header: "Vendor", key: "vendor", width: 18 },
        { header: "Invoice No", key: "invoice", width: 14 },
        { header: "Purchase Date", key: "purchaseDate", width: 14 },
        { header: "Unit Cost", key: "cost", width: 12 },
        { header: "Current Value", key: "value", width: 13 },
        { header: "Currency", key: "currency", width: 9 },
        { header: "Warranty Expiry", key: "warranty", width: 15 },
        { header: "Specs", key: "specs", width: 50 },
        { header: "Notes", key: "notes", width: 30 },
    ];
    styleHeader(ws.getRow(1));
    ws.views = [{ state: "frozen", ySplit: 1 }];

    for (const a of all as any[]) {
        const specs = a.specs ? Object.entries(a.specs).map(([k, v]) => `${k}: ${v}`).join("; ") : "";
        ws.addRow({
            tag: a.assetTag,
            name: a.name,
            category: a.categoryId?.name,
            status: a.status,
            condition: a.condition,
            manufacturer: a.manufacturer,
            model: a.modelNumber,
            serial: a.serialNumber,
            qty: a.quantity,
            assignedQty: a.assignedQuantity,
            assignee: a.currentAssignee ? `${a.currentAssignee.firstName || ""} ${a.currentAssignee.lastName || ""}`.trim() : "",
            assigneeEmail: a.currentAssignee?.email || "",
            location: a.location,
            vendor: a.purchase?.vendor,
            invoice: a.purchase?.invoiceNo,
            purchaseDate: a.purchase?.date ? new Date(a.purchase.date) : null,
            cost: a.purchase?.cost,
            value: a.currentValue,
            currency: a.purchase?.currency,
            warranty: a.warrantyExpiry ? new Date(a.warrantyExpiry) : null,
            specs,
            notes: a.notes,
        });
    }
    ws.autoFilter = { from: "A1", to: "V1" };

    const ls = wb.addWorksheet("License Seats");
    ls.columns = [
        { header: "Subscription", key: "sub", width: 26 },
        { header: "Vendor", key: "vendor", width: 18 },
        { header: "Employee", key: "emp", width: 24 },
        { header: "Email", key: "email", width: 28 },
        { header: "Account", key: "account", width: 28 },
        { header: "Status", key: "status", width: 14 },
        { header: "Assigned On", key: "assignedAt", width: 14 },
    ];
    styleHeader(ls.getRow(1));
    const seats = await LicenseAssignment.find({ status: { $in: ["active", "pending_revoke"] } })
        .populate("subscriptionId", "name vendor")
        .populate("employeeId", "firstName lastName email")
        .lean();
    for (const s of seats as any[]) {
        ls.addRow({
            sub: s.subscriptionId?.name,
            vendor: s.subscriptionId?.vendor,
            emp: s.employeeId ? `${s.employeeId.firstName || ""} ${s.employeeId.lastName || ""}`.trim() : "",
            email: s.employeeId?.email,
            account: s.accountEmail,
            status: s.status,
            assignedAt: s.assignedAt ? new Date(s.assignedAt) : null,
        });
    }

    return wb;
}
