import express, { RequestHandler } from "express";
import multer from "multer";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireHrAccess } from "../middleware/hrAccess";
import * as c from "../controller/coreHr.controller";

/**
 * Core HR: document vault, org chart, letters, probation, exits, policies.
 * Access: HR routes need HR Access (or Super Developer). Self-service routes
 * (/hr/me/*, /policies/*) are open to any signed-in employee and scoped to
 * them. Per-record checks (own documents, reviewing manager) live in services.
 */
const router = express.Router();
const auth = authMiddleware as RequestHandler;
const hr = requireHrAccess;
const r = (fn: any) => fn as RequestHandler;

// Vault uploads are held in memory, sniffed, then written to the private vault folder.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 5 } });
const withUpload: RequestHandler = (req, res, next) =>
    upload.array("files", 5)(req, res, (err: any) => {
        if (err) {
            res.status(400).json({ success: false, message: err.code === "LIMIT_FILE_SIZE" ? "Each file must be 10 MB or smaller." : err.message || "Upload failed" });
            return;
        }
        next();
    });

// Documents
router.get("/hr/documents/expiring", auth, hr, r(c.expiringDocuments));
router.get("/hr/documents/checklist", auth, hr, r(c.documentChecklist));
router.get("/hr/documents/:docId/download", auth, r(c.downloadDocument));
router.patch("/hr/documents/:docId", auth, hr, r(c.updateDocument));
router.post("/hr/documents/:docId/verify", auth, hr, r(c.verifyDocument));
router.delete("/hr/documents/:docId", auth, r(c.deleteDocument));
router.get("/hr/employees/:id/documents", auth, r(c.listDocuments));
router.post("/hr/employees/:id/documents", auth, withUpload, r(c.uploadDocuments));

// Org chart
router.get("/hr/org-chart", auth, r(c.orgChart));
router.put("/hr/employees/:id/manager", auth, hr, r(c.setManager));
router.post("/hr/managers/bulk", auth, hr, r(c.bulkSetManager));

// Letters
router.get("/hr/letters/templates", auth, hr, r(c.letterTemplates));
router.post("/hr/letters/templates", auth, hr, r(c.createLetterTemplate));
router.put("/hr/letters/templates/:id", auth, hr, r(c.updateLetterTemplate));
router.delete("/hr/letters/templates/:id", auth, hr, r(c.deleteLetterTemplate));
router.post("/hr/letters/preview", auth, hr, r(c.previewLetter));
router.post("/hr/letters/issue", auth, hr, r(c.issueLetter));
router.get("/hr/letters/issues", auth, hr, r(c.letterIssues));
router.post("/hr/letters/requests/:id/decide", auth, hr, r(c.decideLetterRequest));
router.get("/hr/me/letters/requestable", auth, r(c.myRequestableLetters));
router.get("/hr/me/letters/requests", auth, r(c.myLetterRequests));
router.post("/hr/me/letters/requests", auth, r(c.requestLetter));

// Probation
router.get("/hr/probation", auth, hr, r(c.probationBoard));
router.post("/hr/probation/start/:employeeId", auth, hr, r(c.startProbationReview));
router.post("/hr/probation/quick/:employeeId", auth, hr, r(c.quickProbationDecision)); // HR decides without a manager review / sets an older record's status
router.get("/hr/teams/status", auth, hr, r(c.teamsStatus));
router.post("/hr/teams/test", auth, hr, r(c.teamsTest));
router.get("/hr/alerts", auth, hr, r(c.hrAlertLog));
router.get("/hr/me/probation-reviews", auth, r(c.myProbationReviews));
router.get("/hr/probation/:id", auth, r(c.getProbationReview));            // reviewer or HR (checked in service)
router.put("/hr/probation/:id/manager", auth, r(c.submitProbationReview)); // reviewer or HR
router.post("/hr/probation/:id/decide", auth, hr, r(c.decideProbation));
router.get("/hr/employees/:id/probation", auth, r(c.employeeProbation));

// Exits
router.get("/hr/me/exit", auth, r(c.myExit));
router.post("/hr/me/exit/interview", auth, r(c.submitExitInterview));
router.get("/hr/exits", auth, hr, r(c.listExits));
router.post("/hr/exits", auth, hr, r(c.startExit));
router.get("/hr/exits/:id", auth, hr, r(c.getExit));
router.patch("/hr/exits/:id", auth, hr, r(c.updateExit));
router.patch("/hr/exits/:id/tasks/:key", auth, hr, r(c.updateExitTask));
router.post("/hr/exits/:id/reclaim", auth, hr, r(c.exitReclaim));
router.post("/hr/exits/:id/biometric", auth, hr, r(c.exitRemoveBiometric));
router.post("/hr/exits/:id/complete", auth, hr, r(c.completeExit));
router.post("/hr/exits/:id/cancel", auth, hr, r(c.cancelExit));

// Policies — HR management
router.get("/hr/policies", auth, hr, r(c.listPolicies));
router.post("/hr/policies", auth, hr, r(c.createPolicy));
router.get("/hr/policies/:id", auth, hr, r(c.getPolicy));
router.put("/hr/policies/:id", auth, hr, r(c.updatePolicy));
router.post("/hr/policies/:id/publish", auth, hr, r(c.publishPolicy));
router.post("/hr/policies/:id/new-version", auth, hr, r(c.newPolicyVersion));
router.post("/hr/policies/:id/archive", auth, hr, r(c.archivePolicy));
router.get("/hr/policies/:id/compliance", auth, hr, r(c.policyCompliance));
router.post("/hr/policies/:id/remind", auth, hr, r(c.remindPolicy));
// Policies — employee
router.get("/policies/my", auth, r(c.myPolicies));
router.get("/policies/my/pending-count", auth, r(c.myPendingPolicies));
router.post("/policies/:id/ack", auth, r(c.acknowledgePolicy));

export default router;
