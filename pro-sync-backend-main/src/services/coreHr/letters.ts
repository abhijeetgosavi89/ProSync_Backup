import mongoose from "mongoose";
import moment from "moment-timezone";
import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";
import { LetterTemplate, LetterIssue, HrCounter, ExitCase } from "../../models/hrModel/coreHr.models";
import Employee from "../../models/employeeModel/employee.model";
import EmployeePrivateProfile from "../../models/hrModel/employeePrivateProfile.model";
import { getHrSettings } from "../../models/hrModel/hrSettings.model";
import { HrError } from "../hrService";
import { saveGeneratedDocument } from "./documents";
import { createNotification } from "../notificationService";
import { createAuditLog } from "../auditLogService";
import { sendMail, renderEmailShell } from "../mailer";

/**
 * HR letters: templates with {{placeholders}}, rendered with escaped values,
 * wrapped in the company letterhead, printed to PDF by the shared headless
 * browser and stored in the employee's document vault.
 */

const DOMPurify = createDOMPurify(new JSDOM("").window as unknown as Window & typeof globalThis);
const fmt = (d: any) => (d ? moment.tz(d, "Asia/Kolkata").format("D MMMM YYYY") : "");
const esc = (v: any) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

export const PLACEHOLDERS = [
    { key: "employee.fullName", label: "Full name" },
    { key: "employee.firstName", label: "First name" },
    { key: "employee.salutation", label: "Mr./Ms." },
    { key: "employee.pronoun", label: "he/she/they" },
    { key: "employee.possessive", label: "his/her/their" },
    { key: "employee.designation", label: "Designation" },
    { key: "employee.department", label: "Department" },
    { key: "employee.dateOfJoining", label: "Date of joining" },
    { key: "employee.dateOfConfirmation", label: "Date of confirmation" },
    { key: "employee.email", label: "Work email" },
    { key: "address.current", label: "Current address" },
    { key: "address.permanent", label: "Permanent address" },
    { key: "exit.resignationDate", label: "Resignation date" },
    { key: "exit.lastWorkingDay", label: "Last working day" },
    { key: "probation.endDate", label: "Probation end date" },
    { key: "probation.newEndDate", label: "Extended probation end" },
    { key: "company.name", label: "Company name" },
    { key: "company.address", label: "Company address" },
    { key: "signatory.name", label: "Signatory name" },
    { key: "signatory.designation", label: "Signatory designation" },
    { key: "letter.refNo", label: "Reference no." },
    { key: "today", label: "Today's date" },
];

const P = (s: string) => `<p>${s}</p>`;
export const DEFAULT_TEMPLATES = [
    {
        key: "experience", name: "Experience letter", type: "experience", documentCategory: "experience_letter",
        bodyHtml: [
            `<h2 style="text-align:center">TO WHOMSOEVER IT MAY CONCERN</h2>`,
            P(`This is to certify that <b>{{employee.salutation}} {{employee.fullName}}</b> was employed with <b>{{company.name}}</b> as <b>{{employee.designation}}</b> in the {{employee.department}} department from <b>{{employee.dateOfJoining}}</b> to <b>{{exit.lastWorkingDay}}</b>.`),
            P(`During {{employee.possessive}} tenure, {{employee.pronoun}} was found to be sincere, hardworking and dedicated. We wish {{employee.firstName}} every success in future endeavours.`),
        ].join(""),
    },
    {
        key: "relieving", name: "Relieving letter", type: "relieving", documentCategory: "relieving_letter",
        bodyHtml: [
            P(`Dear {{employee.fullName}},`),
            P(`This refers to your resignation dated <b>{{exit.resignationDate}}</b>. We confirm that you have been relieved from your duties as <b>{{employee.designation}}</b> at the close of business hours on <b>{{exit.lastWorkingDay}}</b>.`),
            P(`We confirm that you have handed over all company property and that your full and final settlement has been processed. We thank you for your contributions and wish you the very best.`),
        ].join(""),
    },
    {
        key: "address_proof", name: "Address proof letter", type: "address_proof", documentCategory: "address_proof", selfServiceRequestable: true,
        bodyHtml: [
            `<h2 style="text-align:center">TO WHOMSOEVER IT MAY CONCERN</h2>`,
            P(`This is to certify that <b>{{employee.salutation}} {{employee.fullName}}</b> is employed with <b>{{company.name}}</b> as <b>{{employee.designation}}</b> since <b>{{employee.dateOfJoining}}</b>.`),
            P(`As per our records, {{employee.possessive}} residential address is:<br/><b>{{address.current}}</b>`),
            P(`This letter is issued at the request of the employee for address verification purposes.`),
        ].join(""),
    },
    {
        key: "confirmation", name: "Confirmation letter", type: "confirmation", documentCategory: "confirmation_letter",
        bodyHtml: [
            P(`Dear {{employee.fullName}},`),
            P(`We are pleased to inform you that, on successful completion of your probation period, your services as <b>{{employee.designation}}</b> are confirmed with effect from <b>{{employee.dateOfConfirmation}}</b>.`),
            P(`All other terms and conditions of your employment remain unchanged. Congratulations, and we look forward to your continued contribution.`),
        ].join(""),
    },
    {
        key: "probation_extension", name: "Probation extension letter", type: "probation_extension", documentCategory: "other",
        bodyHtml: [
            P(`Dear {{employee.fullName}},`),
            P(`Following the review of your performance, your probation period, which was due to end on <b>{{probation.endDate}}</b>, has been extended until <b>{{probation.newEndDate}}</b>.`),
            P(`Your manager will work with you on the areas discussed during the review. We are confident you will use this period to demonstrate your full potential.`),
        ].join(""),
    },
];

let seeding: Promise<void> | null = null;
export function ensureTemplates(): Promise<void> {
    if (!seeding) {
        seeding = (async () => {
            for (const t of DEFAULT_TEMPLATES) {
                const exists = await LetterTemplate.exists({ key: t.key });
                if (!exists) await LetterTemplate.create({ ...t, isSystem: true });
            }
        })().catch((err) => { seeding = null; throw err; });
    }
    return seeding;
}

const sanitize = (html: string) =>
    DOMPurify.sanitize(html || "", {
        ALLOWED_TAGS: ["p", "br", "b", "strong", "i", "em", "u", "h1", "h2", "h3", "h4", "ul", "ol", "li", "table", "thead", "tbody", "tr", "td", "th", "span", "div", "hr", "blockquote"],
        ALLOWED_ATTR: ["style", "colspan", "rowspan", "align"],
    });

const addressLine = (a: any) => (a ? [a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ") : "");

/** Everything a template can reference for one employee. */
export async function buildContext(employeeId: string, extra: Record<string, any> = {}) {
    if (!mongoose.isValidObjectId(employeeId)) throw new HrError("Invalid employee.");
    const [emp, priv, exit, settings] = await Promise.all([
        Employee.findById(employeeId).select("firstName middleName lastName gender designation department dateOfJoining dateOfConfirmation probationEndDate email").lean() as any,
        EmployeePrivateProfile.findOne({ employeeId }).select("addresses").lean() as any,
        ExitCase.findOne({ employeeId, status: { $ne: "cancelled" } }).sort({ createdAt: -1 }).lean() as any,
        getHrSettings(),
    ]);
    if (!emp) throw new HrError("Employee not found.", 404);
    const g = String(emp.gender || "").toLowerCase();
    const company = settings.company || {};
    return {
        employee: {
            fullName: [emp.firstName, emp.middleName, emp.lastName].filter(Boolean).join(" "),
            firstName: emp.firstName,
            salutation: g === "male" ? "Mr." : g === "female" ? "Ms." : "",
            pronoun: g === "male" ? "he" : g === "female" ? "she" : "they",
            possessive: g === "male" ? "his" : g === "female" ? "her" : "their",
            designation: emp.designation,
            department: emp.department,
            dateOfJoining: fmt(emp.dateOfJoining),
            dateOfConfirmation: fmt(extra.dateOfConfirmation || emp.dateOfConfirmation),
            email: emp.email,
        },
        address: {
            current: addressLine(priv?.addresses?.current),
            permanent: priv?.addresses?.sameAsCurrent ? addressLine(priv?.addresses?.current) : addressLine(priv?.addresses?.permanent),
        },
        exit: { resignationDate: fmt(exit?.resignationDate), lastWorkingDay: fmt(exit?.lastWorkingDay) },
        probation: { endDate: fmt(extra.probationEndDate || emp.probationEndDate), newEndDate: fmt(extra.newProbationEndDate) },
        company: { name: company.name || "", address: company.address || "" },
        signatory: { name: company.signatoryName || "", designation: company.signatoryDesignation || "" },
        letter: { refNo: extra.refNo || "PREVIEW" },
        today: fmt(new Date()),
        __company: company,
    } as any;
}

/** Replace {{a.b}} with HTML-escaped values; unknown placeholders render empty. */
export function renderBody(bodyHtml: string, ctx: any): string {
    return sanitize(bodyHtml).replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, key: string) => {
        const val = key.split(".").reduce((o: any, k: string) => (o == null ? undefined : o[k]), ctx);
        return esc(val ?? "");
    });
}

/** Full printable document: letterhead, reference, body, signature block. */
export function wrapLetter(bodyHtml: string, ctx: any): string {
    const c = ctx.__company || {};
    const logo = c.logoUrl && /^https?:\/\//.test(c.logoUrl) ? `<img src="${esc(c.logoUrl)}" style="height:48px" />` : "";
    const sig = c.signatureUrl && /^https?:\/\//.test(c.signatureUrl) ? `<img src="${esc(c.signatureUrl)}" style="height:48px;margin-bottom:4px" /><br/>` : "";
    return `<!doctype html><html><head><meta charset="utf-8"/><style>
        body{font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;font-size:13.5px;line-height:1.65}
        .head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #1e40af;padding-bottom:10px;margin-bottom:22px}
        .co{font-size:20px;font-weight:700;color:#1e40af}.addr{font-size:11px;color:#64748b;white-space:pre-line;text-align:right}
        .meta{display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:18px}
        h2{font-size:15px;letter-spacing:.5px;margin:0 0 16px}p{margin:0 0 12px}
        .sign{margin-top:44px}.foot{position:fixed;bottom:0;left:0;right:0;font-size:10px;color:#94a3b8;text-align:center}
    </style></head><body>
        <div class="head"><div>${logo}<div class="co">${esc(c.name || "")}</div></div><div class="addr">${esc(c.address || "")}${c.phone ? `\n${esc(c.phone)}` : ""}${c.email ? ` · ${esc(c.email)}` : ""}</div></div>
        <div class="meta"><span>Ref: ${esc(ctx.letter?.refNo || "")}</span><span>Date: ${esc(ctx.today)}</span></div>
        ${bodyHtml}
        <div class="sign">For <b>${esc(c.name || "")}</b><br/><br/>${sig}<b>${esc(c.signatoryName || "")}</b><br/>${esc(c.signatoryDesignation || "")}</div>
        <div class="foot">${esc(c.website || "")}</div>
    </body></html>`;
}

async function nextRefNo(): Promise<string> {
    const { letterRefPrefix = "STP/HR" } = await getHrSettings();
    const year = moment.tz("Asia/Kolkata").year();
    const c: any = await HrCounter.findOneAndUpdate({ _id: `letter-${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
    return `${letterRefPrefix}/${year}/${String(c.seq).padStart(4, "0")}`;
}

// ─── Templates CRUD ──────────────────────────────────────────────────

export async function listTemplates() {
    await ensureTemplates();
    return LetterTemplate.find({ isDeleted: false }).sort({ isSystem: -1, name: 1 }).lean();
}

export async function saveTemplate(id: string | null, data: any, actor: any) {
    const payload: any = {
        name: String(data.name || "").trim(),
        subject: data.subject,
        bodyHtml: sanitize(data.bodyHtml || ""),
        documentCategory: data.documentCategory || "other",
        selfServiceRequestable: !!data.selfServiceRequestable,
        updatedBy: actor?._id,
    };
    if (!payload.name) throw new HrError("Template name is required.", 400, "name");
    if (!payload.bodyHtml.trim()) throw new HrError("Letter body is required.", 400, "bodyHtml");
    if (id) {
        const t = await LetterTemplate.findOneAndUpdate({ _id: id, isDeleted: false }, { $set: payload }, { new: true });
        if (!t) throw new HrError("Template not found.", 404);
        return t;
    }
    const key = `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40)}_${Date.now().toString(36)}`;
    return LetterTemplate.create({ ...payload, key, type: "custom" });
}

export async function deleteTemplate(id: string) {
    const t: any = await LetterTemplate.findOne({ _id: id, isDeleted: false });
    if (!t) throw new HrError("Template not found.", 404);
    if (t.isSystem) throw new HrError("Built-in templates can be edited but not deleted.");
    t.isDeleted = true;
    await t.save();
}

// ─── Preview / issue ─────────────────────────────────────────────────

export async function previewLetter(input: { templateId?: string; bodyHtml?: string; employeeId: string; extra?: any }) {
    let body = input.bodyHtml;
    if (!body) {
        const t: any = await LetterTemplate.findOne({ _id: input.templateId, isDeleted: false }).lean();
        if (!t) throw new HrError("Template not found.", 404);
        body = t.bodyHtml;
    }
    const ctx = await buildContext(input.employeeId, input.extra || {});
    return wrapLetter(renderBody(body!, ctx), ctx);
}

export async function issueLetter(
    input: { templateId?: string; templateKey?: string; employeeId: string; extra?: any; email?: boolean; requestIssueId?: string },
    actor: any
) {
    await ensureTemplates();
    const t: any = await LetterTemplate.findOne({
        isDeleted: false,
        ...(input.templateId ? { _id: input.templateId } : { key: input.templateKey }),
    }).lean();
    if (!t) throw new HrError("Template not found.", 404);

    const refNo = await nextRefNo();
    const ctx = await buildContext(input.employeeId, { ...(input.extra || {}), refNo });
    const html = wrapLetter(renderBody(t.bodyHtml, ctx), ctx);

    const { renderHtmlPdf } = await import("../chartRenderService");
    const pdf = await renderHtmlPdf(html);
    if (!pdf) throw new HrError("PDF generation isn't available on this server (headless browser failed to start).", 503);

    const issue: any = input.requestIssueId
        ? await LetterIssue.findById(input.requestIssueId)
        : new LetterIssue({ templateId: t._id, employeeId: input.employeeId });
    Object.assign(issue, { refNo, templateId: t._id, renderedHtml: html, status: "issued", issuedBy: actor?._id, issuedAt: new Date() });
    await issue.save();

    const doc: any = await saveGeneratedDocument(input.employeeId, pdf, { title: `${t.name} — ${refNo}`, category: t.documentCategory || "other", letterIssueId: issue._id }, actor);
    issue.documentId = doc._id;

    createAuditLog({
        entityType: "employee", entityId: input.employeeId, action: "LETTER_ISSUED",
        actionDescription: `Issued ${t.name} (${refNo})`,
        userId: actor?._id, userName: `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "HR", userEmail: actor?.email || "", userRole: actor?.userRole,
    }).catch(() => undefined);
    createNotification({
        userId: String(input.employeeId), type: "system",
        title: `📄 ${t.name} issued`, message: `Your ${t.name.toLowerCase()} (${refNo}) is in your Documents.`,
        metadata: { type: "hr_letter_issued", documentId: doc._id, link: "/employee/profile?tab=documents" },
    }).catch(() => undefined);

    if (input.email) {
        const emp: any = await Employee.findById(input.employeeId).select("email firstName").lean();
        if (emp?.email) {
            const r = await sendMail({
                to: [emp.email],
                subject: `${t.name} — ${ctx.__company?.name || "HR"}`,
                html: renderEmailShell({ title: t.name, bodyHtml: `<p>Hi ${esc(emp.firstName)},</p><p>Please find your ${esc(t.name.toLowerCase())} attached (ref. ${esc(refNo)}).</p>` }),
                attachments: [{ filename: `${t.name.replace(/[^\w ]+/g, "")} ${refNo.replace(/\//g, "-")}.pdf`, content: pdf, contentType: "application/pdf" }],
            });
            if (r.success) issue.emailedAt = new Date();
        }
    }
    await issue.save();
    return { issue, documentId: doc._id, refNo };
}

// ─── Self-service requests ───────────────────────────────────────────

export async function listRequestable() {
    await ensureTemplates();
    return LetterTemplate.find({ isDeleted: false, selfServiceRequestable: true }).select("name type key").lean();
}

export async function requestLetter(employeeId: string, templateId: string, note: string | undefined) {
    const t: any = await LetterTemplate.findOne({ _id: templateId, isDeleted: false, selfServiceRequestable: true }).lean();
    if (!t) throw new HrError("This letter can't be requested.", 400);
    const open = await LetterIssue.exists({ employeeId, templateId, status: "requested" });
    if (open) throw new HrError("You already have a pending request for this letter.", 409);
    const issue = await LetterIssue.create({
        refNo: `REQ-${Date.now().toString(36).toUpperCase()}`,
        templateId, employeeId, status: "requested", requestedBy: employeeId, requestNote: note,
    });
    const { getHrAccessDoc } = await import("../../middleware/hrAccess");
    const emp: any = await Employee.findById(employeeId).select("firstName lastName").lean();
    const hr = await getHrAccessDoc();
    await Promise.all(hr.members.map((m) => createNotification({
        userId: String(m.employeeId), type: "system",
        title: `📝 Letter request: ${t.name}`,
        message: `${emp?.firstName || ""} ${emp?.lastName || ""} requested a ${t.name.toLowerCase()}.`,
        metadata: { type: "hr_letter_request", issueId: issue._id, link: "/hr/letters?tab=requests" },
    }).catch(() => undefined)));
    return issue;
}

export async function listIssues(filter: { status?: string; employeeId?: string }) {
    const q: any = {};
    if (filter.status && filter.status !== "all") q.status = filter.status;
    if (filter.employeeId && mongoose.isValidObjectId(filter.employeeId)) q.employeeId = filter.employeeId;
    return LetterIssue.find(q)
        .select("-renderedHtml")
        .populate("templateId", "name type")
        .populate("employeeId", "firstName lastName designation department color initials")
        .populate("issuedBy", "firstName lastName")
        .sort({ createdAt: -1 })
        .limit(300)
        .lean();
}

export async function decideRequest(issueId: string, approve: boolean, note: string | undefined, actor: any, email = false) {
    const issue: any = await LetterIssue.findOne({ _id: issueId, status: "requested" });
    if (!issue) throw new HrError("Request not found or already handled.", 404);
    if (!approve) {
        issue.status = "rejected";
        issue.decisionNote = note;
        issue.issuedBy = actor?._id;
        await issue.save();
        createNotification({
            userId: String(issue.employeeId), type: "system", title: "Letter request declined",
            message: note || "Please contact HR for details.", metadata: { type: "hr_letter_request" },
        }).catch(() => undefined);
        return issue;
    }
    return (await issueLetter({ templateId: String(issue.templateId), employeeId: String(issue.employeeId), requestIssueId: String(issue._id), email }, actor)).issue;
}

export async function myLetterRequests(employeeId: string) {
    return LetterIssue.find({ employeeId, requestedBy: employeeId }).select("-renderedHtml").populate("templateId", "name").sort({ createdAt: -1 }).limit(30).lean();
}
