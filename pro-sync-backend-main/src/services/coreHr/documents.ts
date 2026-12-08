import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import { EmployeeDocument, DOCUMENT_CATEGORIES } from "../../models/hrModel/coreHr.models";
import Employee from "../../models/employeeModel/employee.model";
import { getHrSettings } from "../../models/hrModel/hrSettings.model";
import { HrError } from "../hrService";
import { isHrUser } from "../../middleware/hrAccess";
import { createNotification } from "../notificationService";
import { createAuditLog } from "../auditLogService";

/**
 * Document vault. Files live in uploads/vault/<employeeId>/<uuid>.<ext>, which
 * is NOT served statically — every download goes through getDocumentFile(),
 * which checks the viewer (the employee or HR) and writes an audit entry.
 */

export const VAULT_DIR = path.resolve("uploads/vault");
const SELF_CATEGORIES = ["id_proof", "address_proof", "education", "experience", "certificate", "other"];
const MAX_BYTES = 10 * 1024 * 1024;

/** Trust the bytes, not the declared type: PDF, PNG or JPEG only. */
export function sniffType(buf: Buffer): { mime: string; ext: string } | null {
    if (buf.length >= 4 && buf.slice(0, 4).toString("latin1") === "%PDF") return { mime: "application/pdf", ext: "pdf" };
    if (buf.length >= 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
    return null;
}

function writeVaultFile(employeeId: string, buf: Buffer, ext: string): string {
    const dir = path.join(VAULT_DIR, String(employeeId));
    fs.mkdirSync(dir, { recursive: true });
    const storedName = `${employeeId}/${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(VAULT_DIR, storedName), buf, { mode: 0o600 });
    return storedName;
}

const sha256 = (buf: Buffer) => crypto.createHash("sha256").update(buf).digest("hex");
const toDate = (v: any) => (v ? new Date(v) : undefined);

export async function uploadDocuments(
    employeeId: string,
    files: { buffer: Buffer; originalname: string; size: number }[],
    meta: { category?: string; title?: string; issuedOn?: string; expiresOn?: string; notes?: string; visibleToEmployee?: any },
    actor: any
) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee.");
    if (!files?.length) throw new HrError("Choose a file to upload.");
    const hr = await isHrUser(actor);
    const self = String(actor?._id) === String(employeeId);
    if (!hr && !self) throw new HrError("Not allowed.", 403);

    const category = DOCUMENT_CATEGORIES.includes(meta.category as any) ? meta.category! : "other";
    if (!hr && !SELF_CATEGORIES.includes(category)) throw new HrError("Only HR can upload this type of document.", 403);

    const saved = [];
    for (const f of files) {
        if (f.size > MAX_BYTES) throw new HrError(`${f.originalname} is larger than 10 MB.`);
        const type = sniffType(f.buffer);
        if (!type) throw new HrError(`${f.originalname} isn't a PDF, PNG or JPG file.`);
        const storedName = writeVaultFile(employeeId, f.buffer, type.ext);
        saved.push(await EmployeeDocument.create({
            employeeId,
            category,
            title: (meta.title || f.originalname.replace(/\.[^.]+$/, "")).slice(0, 200),
            originalName: f.originalname,
            storedName,
            mimeType: type.mime,
            size: f.size,
            sha256: sha256(f.buffer),
            issuedOn: toDate(meta.issuedOn),
            expiresOn: toDate(meta.expiresOn),
            notes: meta.notes,
            visibleToEmployee: hr ? meta.visibleToEmployee !== false && meta.visibleToEmployee !== "false" : true,
            uploadedBy: actor?._id,
        }));
    }
    if (self && !hr) {
        // Let HR know something needs verifying.
        const { getHrAccessDoc } = await import("../../middleware/hrAccess");
        const doc = await getHrAccessDoc();
        const name = `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim();
        await Promise.all(doc.members.map((m) => createNotification({
            userId: String(m.employeeId), type: "system",
            title: "📎 New document to verify",
            message: `${name || "An employee"} uploaded ${saved.length} document(s).`,
            metadata: { type: "hr_document_uploaded", employeeId, link: `/hr/employee/${employeeId}?tab=documents` },
        }).catch(() => undefined)));
    }
    return saved;
}

/** Used by letters: store a generated PDF in the employee's vault. */
export async function saveGeneratedDocument(employeeId: string, buf: Buffer, meta: { title: string; category: string; letterIssueId?: any }, actor: any) {
    const storedName = writeVaultFile(employeeId, buf, "pdf");
    return EmployeeDocument.create({
        employeeId,
        category: meta.category,
        title: meta.title,
        originalName: `${meta.title}.pdf`,
        storedName,
        mimeType: "application/pdf",
        size: buf.length,
        sha256: sha256(buf),
        issuedOn: new Date(),
        source: "generated",
        letterIssueId: meta.letterIssueId,
        visibleToEmployee: true,
        verified: { by: actor?._id, at: new Date() },
        uploadedBy: actor?._id,
    });
}

export async function listDocuments(employeeId: string, viewer: any) {
    const hr = await isHrUser(viewer);
    if (!hr && String(viewer?._id) !== String(employeeId)) throw new HrError("Not allowed.", 403);
    return EmployeeDocument.find({ employeeId, isDeleted: false, ...(hr ? {} : { visibleToEmployee: true }) })
        .select("-storedName -sha256 -remindedFor")
        .populate("uploadedBy", "firstName lastName")
        .populate("verified.by", "firstName lastName")
        .sort({ category: 1, createdAt: -1 })
        .lean();
}

export async function getDocumentFile(docId: string, viewer: any, meta: { ip?: string; userAgent?: string } = {}) {
    if (!mongoose.isValidObjectId(docId)) throw new HrError("Invalid document.");
    const doc: any = await EmployeeDocument.findOne({ _id: docId, isDeleted: false }).lean();
    if (!doc) throw new HrError("Document not found.", 404);
    const hr = await isHrUser(viewer);
    const self = String(viewer?._id) === String(doc.employeeId);
    if (!hr && !(self && doc.visibleToEmployee)) throw new HrError("Not allowed.", 403);

    const full = path.resolve(VAULT_DIR, doc.storedName);
    if (!full.startsWith(VAULT_DIR + path.sep)) throw new HrError("Invalid file path.", 400);
    if (!fs.existsSync(full)) throw new HrError("The file is missing on the server.", 404);

    createAuditLog({
        entityType: "employee",
        entityId: doc.employeeId,
        action: "DOCUMENT_DOWNLOAD",
        actionDescription: `Downloaded "${doc.title}" (${doc.category})`,
        userId: viewer?._id,
        userName: `${viewer?.firstName || ""} ${viewer?.lastName || ""}`.trim() || "Unknown",
        userEmail: viewer?.email || "",
        userRole: viewer?.userRole,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
    }).catch(() => undefined);

    const ext = doc.mimeType === "application/pdf" ? "pdf" : doc.mimeType === "image/png" ? "png" : "jpg";
    const safeTitle = String(doc.title || "document").replace(/[^\w.\- ]+/g, "_").slice(0, 80);
    return { path: full, filename: `${safeTitle}.${ext}`, mimeType: doc.mimeType };
}

export async function verifyDocument(docId: string, actor: any, verified = true) {
    return EmployeeDocument.findOneAndUpdate(
        { _id: docId, isDeleted: false },
        verified ? { $set: { verified: { by: actor?._id, at: new Date() } } } : { $unset: { verified: 1 } },
        { new: true }
    );
}

export async function updateDocumentMeta(docId: string, patch: any) {
    const set: any = {};
    for (const k of ["title", "notes"]) if (patch[k] !== undefined) set[k] = patch[k];
    if (patch.category && DOCUMENT_CATEGORIES.includes(patch.category)) set.category = patch.category;
    if (patch.issuedOn !== undefined) set.issuedOn = toDate(patch.issuedOn) || null;
    if (patch.expiresOn !== undefined) { set.expiresOn = toDate(patch.expiresOn) || null; set.remindedFor = []; }
    if (patch.visibleToEmployee !== undefined) set.visibleToEmployee = !!patch.visibleToEmployee;
    return EmployeeDocument.findOneAndUpdate({ _id: docId, isDeleted: false }, { $set: set }, { new: true });
}

/** HR can delete anything; an employee only their own unverified uploads. The file stays on disk for audit. */
export async function deleteDocument(docId: string, actor: any) {
    const doc: any = await EmployeeDocument.findOne({ _id: docId, isDeleted: false });
    if (!doc) throw new HrError("Document not found.", 404);
    const hr = await isHrUser(actor);
    const ownUnverified = String(doc.uploadedBy) === String(actor?._id) && !doc.verified?.at && doc.source === "upload";
    if (!hr && !ownUnverified) throw new HrError("Only HR can remove this document.", 403);
    doc.isDeleted = true;
    await doc.save();
    return doc;
}

export async function listExpiring(days = 60) {
    const until = new Date(Date.now() + days * 86400000);
    return EmployeeDocument.find({ isDeleted: false, expiresOn: { $ne: null, $lte: until } })
        .select("-storedName -sha256")
        .populate("employeeId", "firstName lastName email department color initials isDeleted")
        .sort({ expiresOn: 1 })
        .lean();
}

/** Employees × required categories: which required documents are missing. */
export async function getChecklist() {
    const { requiredDocuments = [] } = await getHrSettings();
    const [employees, docs] = await Promise.all([
        Employee.find({ isDeleted: { $ne: true } }).select("firstName lastName department designation color initials").sort({ firstName: 1 }).lean(),
        EmployeeDocument.aggregate([
            { $match: { isDeleted: false } },
            { $group: { _id: { e: "$employeeId", c: "$category" }, n: { $sum: 1 }, verified: { $max: { $cond: [{ $ifNull: ["$verified.at", false] }, 1, 0] } } } },
        ]),
    ]);
    const have = new Map<string, { n: number; verified: boolean }>();
    for (const d of docs as any[]) have.set(`${d._id.e}|${d._id.c}`, { n: d.n, verified: !!d.verified });
    return {
        required: requiredDocuments,
        rows: (employees as any[]).map((e) => {
            const cells = Object.fromEntries(requiredDocuments.map((c: string) => {
                const h = have.get(`${e._id}|${c}`);
                return [c, h ? (h.verified ? "verified" : "uploaded") : "missing"];
            }));
            return { employee: e, cells, missing: Object.values(cells).filter((v) => v === "missing").length };
        }),
    };
}

/** Cron: 30 / 7 / 0 days before expiry → employee + HR, once each. */
export async function runDocumentExpiryReminders(batchId?: string): Promise<number> {
    const docs: any[] = await EmployeeDocument.find({
        isDeleted: false,
        expiresOn: { $ne: null, $lte: new Date(Date.now() + 30 * 86400000) },
    }).populate("employeeId", "firstName lastName isDeleted").lean();
    if (!docs.length) return 0;
    const { getHrAccessDoc } = await import("../../middleware/hrAccess");
    const hrIds = (await getHrAccessDoc()).members.map((m) => String(m.employeeId));
    let sent = 0;
    for (const d of docs) {
        if (d.employeeId?.isDeleted) continue;
        const days = Math.ceil((new Date(d.expiresOn).getTime() - Date.now()) / 86400000);
        const bucket = days <= 0 ? "0d" : days <= 7 ? "7d" : "30d";
        const key = `${new Date(d.expiresOn).toISOString().slice(0, 10)}:${bucket}`;
        if ((d.remindedFor || []).includes(key)) continue;
        const who = `${d.employeeId?.firstName || ""} ${d.employeeId?.lastName || ""}`.trim();
        const msg = days <= 0 ? `"${d.title}" has expired.` : `"${d.title}" expires in ${days} day(s).`;
        const recipients = [String(d.employeeId?._id), ...hrIds];
        await Promise.all([...new Set(recipients)].map((uid) => createNotification({
            userId: uid, type: "system",
            title: `📄 Document ${days <= 0 ? "expired" : "expiring"}${uid === String(d.employeeId?._id) ? "" : `: ${who}`}`,
            message: msg,
            metadata: { type: "hr_document_expiry", documentId: d._id, link: uid === String(d.employeeId?._id) ? "/employee/profile?tab=documents" : `/hr/employee/${d.employeeId?._id}?tab=documents` },
        }).catch(() => undefined)));
        const { raiseHrAlert } = await import("../alerts/hrAlerts");
        await raiseHrAlert({
            key: `document-expiry:${d._id}:${key}`, kind: "document_expiring", batchId, employeeId: d.employeeId?._id,
            icon: "📄", tone: days <= 0 ? "attention" : days <= 7 ? "warning" : undefined,
            title: who || "Employee", text: days <= 0 ? `"${d.title}" has expired (${new Date(d.expiresOn).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })})` : `"${d.title}" expires in ${days} day(s)`,
            link: `/hr/employee/${d.employeeId?._id}?tab=documents`,
        });
        await EmployeeDocument.updateOne({ _id: d._id }, { $addToSet: { remindedFor: key } });
        sent++;
    }
    return sent;
}
