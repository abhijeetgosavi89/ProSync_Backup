import mongoose from "mongoose";
import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";
import { Policy, PolicyAck } from "../../models/hrModel/coreHr.models";
import Employee from "../../models/employeeModel/employee.model";
import { HrError } from "../hrService";
import { createNotification } from "../notificationService";
import { createAuditLog } from "../auditLogService";
import { sendMail, renderEmailShell } from "../mailer";

/**
 * Policies with versioned acknowledgement. Publishing snapshots the recipient
 * list; each new version of a policy needs a fresh acknowledgement.
 */

const DOMPurify = createDOMPurify(new JSDOM("").window as unknown as Window & typeof globalThis);
const sanitize = (html: string) => DOMPurify.sanitize(html || "", {
    ALLOWED_TAGS: ["p", "br", "b", "strong", "i", "em", "u", "h1", "h2", "h3", "h4", "ul", "ol", "li", "table", "thead", "tbody", "tr", "td", "th", "span", "div", "hr", "blockquote", "a"],
    ALLOWED_ATTR: ["style", "href", "target", "colspan", "rowspan"],
});
const DAY = 86400000;

async function resolveRecipients(audience: any): Promise<string[]> {
    const q: any = { isDeleted: { $ne: true } };
    const values = (audience?.values || []).filter(Boolean);
    switch (audience?.type) {
        case "departments": q.department = { $in: values }; break;
        case "roles": q.userRole = { $in: values }; break;
        case "employees": q._id = { $in: values.filter((v: string) => mongoose.isValidObjectId(v)) }; break;
    }
    return ((await Employee.find(q).select("_id").lean()) as any[]).map((e) => String(e._id));
}

function pick(data: any) {
    const out: any = {};
    for (const k of ["title", "category", "summary", "requireAck", "ackDueDays"]) if (data[k] !== undefined) out[k] = data[k];
    if (data.contentHtml !== undefined) out.contentHtml = sanitize(data.contentHtml);
    if (data.effectiveFrom !== undefined) out.effectiveFrom = data.effectiveFrom ? new Date(data.effectiveFrom) : null;
    if (data.audience) out.audience = { type: data.audience.type || "all", values: data.audience.values || [] };
    if (data.documentId !== undefined) out.documentId = data.documentId || null;
    return out;
}

export async function listPolicies() {
    const policies: any[] = await Policy.find({ status: { $ne: "archived" } }).populate("publishedBy", "firstName lastName").sort({ status: 1, updatedAt: -1 }).lean();
    const counts = await PolicyAck.aggregate([
        { $match: { policyId: { $in: policies.map((p) => p._id) } } },
        { $group: { _id: { p: "$policyId", v: "$version" }, n: { $sum: 1 } } },
    ]);
    const byKey = new Map(counts.map((c: any) => [`${c._id.p}|${c._id.v}`, c.n]));
    return policies.map((p) => {
        const acks = byKey.get(`${p._id}|${p.version}`) || 0;
        const total = (p.recipientIds || []).length;
        const { recipientIds, ...rest } = p;
        return { ...rest, recipients: total, acknowledged: acks, compliance: total ? Math.round((acks / total) * 100) : null };
    });
}

export async function getPolicy(id: string) {
    const p: any = await Policy.findById(id).populate("publishedBy", "firstName lastName").lean();
    if (!p) throw new HrError("Policy not found.", 404);
    const history = await Policy.find({ seriesId: p.seriesId }).select("version status publishedAt").sort({ version: -1 }).lean();
    return { policy: p, history };
}

export async function createPolicy(data: any, actor: any) {
    const payload = pick(data);
    if (!payload.title?.trim()) throw new HrError("Title is required.", 400, "title");
    return Policy.create({ ...payload, seriesId: new mongoose.Types.ObjectId(), version: 1, status: "draft", createdBy: actor?._id });
}

export async function updatePolicy(id: string, data: any) {
    const p: any = await Policy.findById(id);
    if (!p) throw new HrError("Policy not found.", 404);
    if (p.status !== "draft") throw new HrError("Published policies can't be edited — create a new version instead.", 409);
    Object.assign(p, pick(data));
    await p.save();
    return p;
}

/** New draft version of a published policy (same series, version + 1). */
export async function newVersion(id: string, actor: any) {
    const p: any = await Policy.findById(id).lean();
    if (!p) throw new HrError("Policy not found.", 404);
    const latest: any = await Policy.findOne({ seriesId: p.seriesId }).sort({ version: -1 }).lean();
    if (latest.status === "draft") return latest;
    const { _id, createdAt, updatedAt, publishedAt, publishedBy, recipientIds, remindedFor, status, ...rest } = latest;
    return Policy.create({ ...rest, version: latest.version + 1, status: "draft", createdBy: actor?._id });
}

export async function publishPolicy(id: string, actor: any) {
    const p: any = await Policy.findById(id);
    if (!p) throw new HrError("Policy not found.", 404);
    if (p.status !== "draft") throw new HrError("Only drafts can be published.", 409);
    if (!p.contentHtml?.trim() && !p.documentId) throw new HrError("Add the policy text or attach a PDF before publishing.", 400);
    const recipients = await resolveRecipients(p.audience);
    if (!recipients.length) throw new HrError("No employees match the chosen audience.", 400);

    await Policy.updateMany({ seriesId: p.seriesId, status: "published" }, { $set: { status: "archived" } });
    p.status = "published";
    p.publishedAt = new Date();
    p.publishedBy = actor?._id;
    p.recipientIds = recipients;
    await p.save();

    createAuditLog({
        entityType: "other", entityId: p._id, entityName: p.title, action: "POLICY_PUBLISHED",
        actionDescription: `Published "${p.title}" v${p.version} to ${recipients.length} employee(s)`,
        userId: actor?._id, userName: `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() || "HR", userEmail: actor?.email || "", userRole: actor?.userRole,
    }).catch(() => undefined);

    const title = p.requireAck ? `📜 Please read & acknowledge: ${p.title}` : `📜 New policy: ${p.title}`;
    await Promise.all(recipients.map((uid) => createNotification({
        userId: uid, type: "system", title, message: p.summary || `Version ${p.version} is now in effect.`,
        metadata: { type: "hr_policy", policyId: p._id, link: `/policies?open=${p._id}` },
    }).catch(() => undefined)));

    const emails = ((await Employee.find({ _id: { $in: recipients } }).select("email").lean()) as any[]).map((e) => e.email).filter(Boolean);
    if (emails.length) {
        sendMail({
            to: emails,
            subject: title.replace(/^\S+\s/, ""),
            html: renderEmailShell({ title: p.title, bodyHtml: `<p>${p.summary || "A company policy has been published."}</p><p>Please open ProSync → <b>Policies</b> to read it${p.requireAck ? " and acknowledge it" : ""}.</p>` }),
        }).catch(() => undefined);
    }
    return p;
}

export async function archivePolicy(id: string) {
    return Policy.findByIdAndUpdate(id, { $set: { status: "archived" } }, { new: true });
}

// ─── Employee side ───────────────────────────────────────────────────

export async function myPolicies(employeeId: string) {
    const policies: any[] = await Policy.find({ status: "published", recipientIds: employeeId })
        .select("-recipientIds -remindedFor")
        .sort({ publishedAt: -1 })
        .lean();
    const acks: any[] = await PolicyAck.find({ employeeId, policyId: { $in: policies.map((p) => p._id) } }).lean();
    const ackBy = new Map(acks.map((a) => [`${a.policyId}|${a.version}`, a.acknowledgedAt]));
    return policies.map((p) => {
        const acknowledgedAt = ackBy.get(`${p._id}|${p.version}`) || null;
        const due = p.publishedAt ? new Date(new Date(p.publishedAt).getTime() + (p.ackDueDays || 7) * DAY) : null;
        return { ...p, acknowledgedAt, dueAt: p.requireAck ? due : null, overdue: p.requireAck && !acknowledgedAt && !!due && due < new Date() };
    });
}

export async function pendingCount(employeeId: string) {
    const list = await myPolicies(employeeId);
    return list.filter((p) => p.requireAck && !p.acknowledgedAt).length;
}

export async function acknowledge(policyId: string, employeeId: string, meta: { ip?: string; userAgent?: string }) {
    const p: any = await Policy.findOne({ _id: policyId, status: "published", recipientIds: employeeId }).select("version").lean();
    if (!p) throw new HrError("This policy isn't assigned to you.", 404);
    try {
        await PolicyAck.create({ policyId, version: p.version, employeeId, ip: meta.ip, userAgent: meta.userAgent });
    } catch (err: any) {
        if (err?.code !== 11000) throw err; // already acknowledged — fine
    }
    return { acknowledged: true };
}

// ─── Compliance ──────────────────────────────────────────────────────

export async function compliance(id: string) {
    const p: any = await Policy.findById(id).lean();
    if (!p) throw new HrError("Policy not found.", 404);
    const [people, acks] = await Promise.all([
        Employee.find({ _id: { $in: p.recipientIds || [] } }).select("firstName lastName email department designation color initials isDeleted").lean(),
        PolicyAck.find({ policyId: id, version: p.version }).lean(),
    ]);
    const ackBy = new Map((acks as any[]).map((a) => [String(a.employeeId), a.acknowledgedAt]));
    return {
        policy: { _id: p._id, title: p.title, version: p.version, publishedAt: p.publishedAt, ackDueDays: p.ackDueDays },
        rows: (people as any[]).map((e) => ({ employee: e, acknowledgedAt: ackBy.get(String(e._id)) || null })).sort((a, b) => Number(!!a.acknowledgedAt) - Number(!!b.acknowledgedAt)),
    };
}

export async function remindPending(id: string) {
    const c = await compliance(id);
    const pending = c.rows.filter((r) => !r.acknowledgedAt && !r.employee.isDeleted);
    await Promise.all(pending.map((r) => createNotification({
        userId: String(r.employee._id), type: "system",
        title: `⏰ Reminder: acknowledge "${c.policy.title}"`, message: "Please read and acknowledge this policy.",
        metadata: { type: "hr_policy", policyId: c.policy._id, link: `/policies?open=${c.policy._id}` },
    }).catch(() => undefined)));
    return { reminded: pending.length };
}

/** Cron: once the ack due date passes, remind weekly. */
export async function runPolicyReminders(batchId?: string): Promise<number> {
    const policies: any[] = await Policy.find({ status: "published", requireAck: true }).select("title publishedAt ackDueDays remindedFor").lean();
    let sent = 0;
    for (const p of policies) {
        const due = new Date(new Date(p.publishedAt).getTime() + (p.ackDueDays || 7) * DAY);
        if (due > new Date()) continue;
        const week = Math.floor((Date.now() - due.getTime()) / (7 * DAY));
        const key = `w${week}`;
        if ((p.remindedFor || []).includes(key)) continue;
        const r = await remindPending(String(p._id));
        if (r.reminded) {
            const { raiseHrAlert } = await import("../alerts/hrAlerts");
            await raiseHrAlert({
                key: `policy:${p._id}:${key}`, kind: "policy_pending", batchId,
                icon: "📜", title: p.title, text: `${r.reminded} employee(s) still haven't acknowledged it — reminded again`, link: `/hr/policies`,
            });
        }
        await Policy.updateOne({ _id: p._id }, { $addToSet: { remindedFor: key } });
        sent += r.reminded;
    }
    return sent;
}
