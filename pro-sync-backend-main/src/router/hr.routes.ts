import express, { RequestHandler } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireExactRoles } from "../middleware/requireExactRoles";
import { requireHrAccess } from "../middleware/hrAccess";
import * as c from "../controller/hr.controller";

/**
 * HR module.
 *  - /hr/me/*            any signed-in employee, scoped to themselves
 *  - /hr/employees/:id/private (GET, reveal)   the employee themselves or HR (checked in controller)
 *  - everything else     HR Access (Super Developer + HR Access list)
 *  - /hr/access          Super Developer only
 */
const router = express.Router();
const auth = authMiddleware as RequestHandler;
const hrOnly = requireHrAccess;
const superDevOnly = requireExactRoles("super developer");
const r = (fn: any) => fn as RequestHandler;

// Self-service
router.get("/hr/me/access", auth, r(c.myAccess));
router.get("/hr/me/private", auth, r(c.getMyPrivate));
router.put("/hr/me/private", auth, r(c.saveMyPrivate));
router.post("/hr/me/private/submit", auth, r(c.submitMyOnboarding));
router.post("/hr/me/private/change-request", auth, r(c.requestMyChange));
router.post("/hr/me/private/defer", auth, r(c.deferMyOnboarding));
router.get("/hr/me/shift", auth, r(c.getMyShift));

// Employee record — self or HR (enforced in the controller)
router.get("/hr/employees/:id/private", auth, r(c.getEmployeePrivate));
router.post("/hr/employees/:id/private/reveal", auth, r(c.revealEmployeeField));
router.get("/hr/employees/:id/shifts", auth, r(c.getEmployeeShiftHistory));

// HR only
router.get("/hr/dashboard", auth, hrOnly, r(c.getDashboard));
router.get("/hr/employees", auth, hrOnly, r(c.getDirectory));
router.put("/hr/employees/:id/private", auth, hrOnly, r(c.updateEmployeePrivate));
router.put("/hr/employees/:id/job", auth, hrOnly, r(c.updateEmployeeJob));
router.post("/hr/employees/:id/reopen", auth, hrOnly, r(c.reopenEmployeeOnboarding));
router.patch("/hr/employees/:id/exempt", auth, hrOnly, r(c.setEmployeeExempt));
router.patch("/hr/employees/:id/onboarding-deadline", auth, hrOnly, r(c.setEmployeeOnboardingDeadline));
router.get("/hr/settings", auth, hrOnly, r(c.getSettings));
router.put("/hr/settings", auth, hrOnly, r(c.updateSettings));
router.post("/hr/nudge", auth, hrOnly, r(c.nudge));
router.post("/hr/onboarding/initiate", auth, hrOnly, r(c.initiateOnboarding));
router.post("/hr/onboarding/withdraw", auth, hrOnly, r(c.withdrawOnboarding));

router.get("/hr/shifts", auth, hrOnly, r(c.listShifts));
router.post("/hr/shifts", auth, hrOnly, r(c.createShift));
router.post("/hr/shifts/assign", auth, hrOnly, r(c.assignShift));
router.get("/hr/shifts/roster", auth, hrOnly, r(c.getRoster));
router.put("/hr/shifts/:id", auth, hrOnly, r(c.updateShift));
router.post("/hr/shifts/:id/default", auth, hrOnly, r(c.makeDefaultShift));
router.delete("/hr/shifts/:id", auth, hrOnly, r(c.deleteShift));

// HR Access list — Super Developer only
router.get("/hr/access", auth, superDevOnly, r(c.getAccessList));
router.post("/hr/access", auth, superDevOnly, r(c.addAccess));
router.delete("/hr/access/:employeeId", auth, superDevOnly, r(c.removeAccess));

export default router;
