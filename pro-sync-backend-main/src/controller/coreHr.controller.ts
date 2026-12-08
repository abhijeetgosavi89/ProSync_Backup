import { Request, Response } from "express";
import { HrError } from "../services/hrService";
import { canViewPrivate } from "../middleware/hrAccess";
import * as docs from "../services/coreHr/documents";
import * as org from "../services/coreHr/orgChart";
import * as letters from "../services/coreHr/letters";
import * as probation from "../services/coreHr/probation";
import * as exits from "../services/coreHr/exits";
import * as policies from "../services/coreHr/policies";

function fail(res: Response, status: number, message: string, extra: any = {}) {
    res.status(status).json({ success: false, message, ...extra });
}

const me = (req: Request) => (req as any).user;
const meta = (req: Request) => ({ ip: req.ip, userAgent: String(req.headers["user-agent"] || "") });

/** Wrap a handler with shared error mapping. */
const h = (fallback: string, fn: (req: Request, res: Response) => Promise<any>) => async (req: Request, res: Response) => {
    try {
        await fn(req, res);
    } catch (error: any) {
        if (error instanceof HrError) return fail(res, error.status, error.message, { ...(error.field ? { field: error.field } : {}), ...(error.extra || {}) });
        if (error?.name === "ValidationError") return fail(res, 400, Object.values(error.errors || {}).map((e: any) => e.message).join(" • ") || "Some fields are invalid.");
        if (error?.name === "CastError") return fail(res, 400, `Invalid value for ${error.path}.`);
        console.error(`[CoreHR] ${fallback}`, error);
        fail(res, 500, fallback);
    }
};

// ─── Documents ───────────────────────────────────────────────────────
export const listDocuments = h("Could not load documents.", async (req, res) => {
    res.json({ success: true, documents: await docs.listDocuments(req.params.id, me(req)) });
});
export const uploadDocuments = h("Could not upload.", async (req, res) => {
    const files = ((req as any).files || []) as any[];
    const saved = await docs.uploadDocuments(req.params.id, files, req.body || {}, me(req));
    res.status(201).json({ success: true, message: `${saved.length} document(s) uploaded`, documents: saved });
});
export const downloadDocument = h("Could not download.", async (req, res) => {
    const f = await docs.getDocumentFile(req.params.docId, me(req), meta(req));
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", f.mimeType);
    res.download(f.path, f.filename);
});
export const updateDocument = h("Could not update.", async (req, res) => {
    const d = await docs.updateDocumentMeta(req.params.docId, req.body || {});
    if (!d) return fail(res, 404, "Document not found.");
    res.json({ success: true, message: "Saved", document: d });
});
export const verifyDocument = h("Could not verify.", async (req, res) => {
    const d = await docs.verifyDocument(req.params.docId, me(req), req.body?.verified !== false);
    if (!d) return fail(res, 404, "Document not found.");
    res.json({ success: true, message: req.body?.verified === false ? "Marked unverified" : "Verified" });
});
export const deleteDocument = h("Could not delete.", async (req, res) => {
    await docs.deleteDocument(req.params.docId, me(req));
    res.json({ success: true, message: "Document removed" });
});
export const expiringDocuments = h("Could not load.", async (req, res) => {
    res.json({ success: true, documents: await docs.listExpiring(parseInt(String(req.query.days || 60), 10) || 60) });
});
export const documentChecklist = h("Could not load.", async (_req, res) => {
    res.json({ success: true, ...(await docs.getChecklist()) });
});

// ─── Org chart ───────────────────────────────────────────────────────
export const orgChart = h("Could not load the org chart.", async (_req, res) => {
    res.json({ success: true, people: await org.getOrgChart() });
});
export const setManager = h("Could not update the manager.", async (req, res) => {
    await org.setManager(req.params.id, req.body?.managerId || null);
    res.json({ success: true, message: "Reporting line updated" });
});
export const bulkSetManager = h("Could not update managers.", async (req, res) => {
    const r = await org.bulkSetManager(req.body?.employeeIds || [], req.body?.managerId || null);
    res.json({ success: true, message: `${r.updated} updated${r.skipped.length ? `, ${r.skipped.length} skipped` : ""}`, ...r });
});

// ─── Letters ─────────────────────────────────────────────────────────
export const letterTemplates = h("Could not load templates.", async (_req, res) => {
    res.json({ success: true, templates: await letters.listTemplates(), placeholders: letters.PLACEHOLDERS });
});
export const createLetterTemplate = h("Could not save the template.", async (req, res) => {
    res.status(201).json({ success: true, message: "Template created", template: await letters.saveTemplate(null, req.body || {}, me(req)) });
});
export const updateLetterTemplate = h("Could not save the template.", async (req, res) => {
    res.json({ success: true, message: "Template saved", template: await letters.saveTemplate(req.params.id, req.body || {}, me(req)) });
});
export const deleteLetterTemplate = h("Could not delete the template.", async (req, res) => {
    await letters.deleteTemplate(req.params.id);
    res.json({ success: true, message: "Template deleted" });
});
export const previewLetter = h("Could not render the preview.", async (req, res) => {
    res.json({ success: true, html: await letters.previewLetter(req.body || {}) });
});
export const issueLetter = h("Could not issue the letter.", async (req, res) => {
    const r = await letters.issueLetter(req.body || {}, me(req));
    res.status(201).json({ success: true, message: `Issued ${r.refNo}`, refNo: r.refNo, documentId: r.documentId, issueId: r.issue._id });
});
export const letterIssues = h("Could not load letters.", async (req, res) => {
    res.json({ success: true, issues: await letters.listIssues({ status: req.query.status as string, employeeId: req.query.employeeId as string }) });
});
export const decideLetterRequest = h("Could not update the request.", async (req, res) => {
    const r = await letters.decideRequest(req.params.id, req.body?.approve !== false, req.body?.note, me(req), !!req.body?.email);
    res.json({ success: true, message: req.body?.approve === false ? "Request declined" : `Issued ${r.refNo}` });
});
export const myRequestableLetters = h("Could not load.", async (_req, res) => {
    res.json({ success: true, templates: await letters.listRequestable() });
});
export const myLetterRequests = h("Could not load.", async (req, res) => {
    res.json({ success: true, requests: await letters.myLetterRequests(String(me(req)._id)) });
});
export const requestLetter = h("Could not send the request.", async (req, res) => {
    await letters.requestLetter(String(me(req)._id), req.body?.templateId, req.body?.note);
    res.status(201).json({ success: true, message: "Request sent to HR" });
});

// ─── Probation ───────────────────────────────────────────────────────
export const probationBoard = h("Could not load probation.", async (_req, res) => {
    res.json({ success: true, ...(await probation.getBoard()) });
});
export const startProbationReview = h("Could not start the review.", async (req, res) => {
    const r = await probation.startReview(req.params.employeeId);
    res.status(201).json({ success: true, message: "Review opened", review: r });
});
export const getProbationReview = h("Could not load the review.", async (req, res) => {
    res.json({ success: true, ...(await probation.getReview(req.params.id, me(req))) });
});
export const submitProbationReview = h("Could not submit the review.", async (req, res) => {
    const r = await probation.submitManagerReview(req.params.id, req.body || {}, me(req));
    res.json({ success: true, message: "Review submitted to HR", review: r });
});
export const decideProbation = h("Could not record the decision.", async (req, res) => {
    const r = await probation.decide(req.params.id, req.body || {}, me(req));
    res.json({ success: true, message: "Decision recorded", ...r });
});
export const quickProbationDecision = h("Could not record the decision.", async (req, res) => {
    const r = await probation.quickDecide(req.params.employeeId, req.body || {}, me(req));
    res.json({ success: true, message: "Decision recorded", ...r });
});

// ─── Teams (HR alerts & celebrations) ────────────────────────────────
export const teamsStatus = h("Could not load the Teams status.", async (_req, res) => {
    const { teamsStatus: status } = await import("../services/alerts/hrAlerts");
    res.json({ success: true, ...(await status()) });
});
export const teamsTest = h("Could not send the test message.", async (req, res) => {
    const { sendTestMessage } = await import("../services/alerts/hrAlerts");
    const r = await sendTestMessage(me(req));
    if (!r.ok) return fail(res, 502, `Teams did not accept the message: ${r.error || "unknown error"}`);
    res.json({ success: true, message: "Test message sent to Teams" });
});
export const hrAlertLog = h("Could not load alerts.", async (req, res) => {
    const { recentAlerts } = await import("../services/alerts/hrAlerts");
    res.json({ success: true, alerts: await recentAlerts(Number(req.query.limit) || 50) });
});
export const employeeProbation = h("Could not load probation.", async (req, res) => {
    if (!(await canViewPrivate(me(req), req.params.id))) return fail(res, 403, "Not allowed.");
    res.json({ success: true, ...(await probation.getForEmployee(req.params.id)) });
});
export const myProbationReviews = h("Could not load.", async (req, res) => {
    res.json({ success: true, reviews: await probation.myPendingReviews(String(me(req)._id)) });
});

// ─── Exits ───────────────────────────────────────────────────────────
export const listExits = h("Could not load exits.", async (req, res) => {
    res.json({ success: true, exits: await exits.listExits(String(req.query.status || "in_progress")) });
});
export const startExit = h("Could not start the exit.", async (req, res) => {
    const e = await exits.startExit(req.body?.employeeId, req.body || {}, me(req));
    res.status(201).json({ success: true, message: "Exit started", exit: e });
});
export const getExit = h("Could not load the exit.", async (req, res) => {
    res.json({ success: true, ...(await exits.getExit(req.params.id)) });
});
export const updateExit = h("Could not save.", async (req, res) => {
    res.json({ success: true, message: "Saved", exit: await exits.updateExit(req.params.id, req.body || {}) });
});
export const updateExitTask = h("Could not update the task.", async (req, res) => {
    res.json({ success: true, exit: await exits.updateTask(req.params.id, req.params.key, req.body || {}, me(req)) });
});
export const exitReclaim = h("Could not start the reclaim.", async (req, res) => {
    const r = await exits.startReclaim(req.params.id, me(req));
    res.json({ success: true, message: `${r.assets} asset(s) and ${r.licenses} seat(s) flagged for return`, ...r });
});
export const exitRemoveBiometric = h("Could not remove biometric access.", async (req, res) => {
    await exits.removeBiometric(req.params.id);
    res.json({ success: true, message: "Biometric ID removed" });
});
export const completeExit = h("Could not complete the exit.", async (req, res) => {
    await exits.completeExit(req.params.id, me(req), !!req.body?.force);
    res.json({ success: true, message: "Exit completed — the account has been deactivated" });
});
export const cancelExit = h("Could not cancel the exit.", async (req, res) => {
    await exits.cancelExit(req.params.id);
    res.json({ success: true, message: "Exit cancelled" });
});
export const myExit = h("Could not load.", async (req, res) => {
    res.json({ success: true, exit: await exits.myExit(String(me(req)._id)) });
});
export const submitExitInterview = h("Could not submit.", async (req, res) => {
    await exits.submitInterview(String(me(req)._id), req.body || {});
    res.json({ success: true, message: "Thank you — your feedback was sent to HR" });
});

// ─── Policies ────────────────────────────────────────────────────────
export const listPolicies = h("Could not load policies.", async (_req, res) => {
    res.json({ success: true, policies: await policies.listPolicies() });
});
export const getPolicy = h("Could not load the policy.", async (req, res) => {
    res.json({ success: true, ...(await policies.getPolicy(req.params.id)) });
});
export const createPolicy = h("Could not create the policy.", async (req, res) => {
    res.status(201).json({ success: true, message: "Draft created", policy: await policies.createPolicy(req.body || {}, me(req)) });
});
export const updatePolicy = h("Could not save the policy.", async (req, res) => {
    res.json({ success: true, message: "Draft saved", policy: await policies.updatePolicy(req.params.id, req.body || {}) });
});
export const publishPolicy = h("Could not publish.", async (req, res) => {
    const p = await policies.publishPolicy(req.params.id, me(req));
    res.json({ success: true, message: `Published to ${(p.recipientIds || []).length} employee(s)`, policy: p });
});
export const newPolicyVersion = h("Could not create a new version.", async (req, res) => {
    res.status(201).json({ success: true, message: "New draft version created", policy: await policies.newVersion(req.params.id, me(req)) });
});
export const archivePolicy = h("Could not archive.", async (req, res) => {
    await policies.archivePolicy(req.params.id);
    res.json({ success: true, message: "Policy archived" });
});
export const policyCompliance = h("Could not load compliance.", async (req, res) => {
    res.json({ success: true, ...(await policies.compliance(req.params.id)) });
});
export const remindPolicy = h("Could not send reminders.", async (req, res) => {
    const r = await policies.remindPending(req.params.id);
    res.json({ success: true, message: `Reminded ${r.reminded} employee(s)`, ...r });
});
export const myPolicies = h("Could not load policies.", async (req, res) => {
    res.json({ success: true, policies: await policies.myPolicies(String(me(req)._id)) });
});
export const myPendingPolicies = h("Could not load.", async (req, res) => {
    res.json({ success: true, pending: await policies.pendingCount(String(me(req)._id)) });
});
export const acknowledgePolicy = h("Could not record your acknowledgement.", async (req, res) => {
    await policies.acknowledge(req.params.id, String(me(req)._id), meta(req));
    res.json({ success: true, message: "Thank you — acknowledged" });
});

