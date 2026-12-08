import express from "express";
import { teamController } from "../controller/teamController";
import { authorizeRoles, authMiddleware } from "../middleware/authMiddleware";
import { RequestHandler } from "express";
import { requireRestrictedAdmin } from "../utils/restrictedAdmins";

const router = express.Router();

router.route("/teams").get(authMiddleware as RequestHandler, teamController.getAllTeams as RequestHandler);
router.route("/teams").post(authMiddleware as RequestHandler, authorizeRoles("admin", "super-admin", "Super Developer", "super developer") as RequestHandler, teamController.createTeam as RequestHandler);
router.route("/teams/:id").get(authMiddleware as RequestHandler, teamController.getTeamById as RequestHandler);
router.route("/teams/:id").put(authMiddleware as RequestHandler, authorizeRoles("admin", "super-admin", "Super Developer", "super developer") as RequestHandler, teamController.updateTeam as RequestHandler);
router.route("/teams/:id/status").patch(authMiddleware as RequestHandler, requireRestrictedAdmin as RequestHandler, teamController.setStatus as RequestHandler);
router.route("/teams/:id").delete(authMiddleware as RequestHandler, requireRestrictedAdmin as RequestHandler, teamController.deleteTeam as RequestHandler);

export default router;
