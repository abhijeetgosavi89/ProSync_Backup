import { Router } from "express";
import {
  addUser,
  registerUser,
  updateUser,
  deleteUser,
  getUser,
  getAllUsersV2,
  saveUserPushTokenController,
  removeUserPushTokenController,
  bulkSaveUser,
  getEmployeeLogSheetController,
  getUserStatsController,
  updateUserThemePreference,
  getRecommendedColors
} from "../controller/user.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import { afterAuditMiddleware, beforeAuditMiddleware } from "../middleware/auditMiddleware";

const UserRouter = Router();

// Employee Stats (Availability)
// MUST stay above the `/user/:id/:viewId?` wildcard below, which would otherwise
// swallow this path as id="stats", viewId="availability".
UserRouter.get("/user/stats/availability", authMiddleware, requestLoggerMiddleware, getUserStatsController);

// ✅ User Routes
UserRouter.post("/user", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), addUser, afterAuditMiddleware);
UserRouter.post("/user/register", requestLoggerMiddleware, beforeAuditMiddleware('User'), registerUser, afterAuditMiddleware);
UserRouter.put("/user", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), updateUser, afterAuditMiddleware);
UserRouter.delete("/user", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), deleteUser, afterAuditMiddleware);
UserRouter.get("/user/colors/recommended", authMiddleware, requestLoggerMiddleware, getRecommendedColors);
UserRouter.get("/user/:id/:viewId?", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), getUser, afterAuditMiddleware);
UserRouter.post("/user/get-all-user-v2", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), getAllUsersV2, afterAuditMiddleware);
UserRouter.post("/push/token/user-push", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), saveUserPushTokenController, afterAuditMiddleware);
UserRouter.post("/push/token/remove-token", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), removeUserPushTokenController, afterAuditMiddleware);
UserRouter.put("/user/theme-preference", authMiddleware, requestLoggerMiddleware, updateUserThemePreference);

// BULK ADD
UserRouter.post("/user/bulk", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), bulkSaveUser, afterAuditMiddleware);
// UserRouter.post("/user/bulk/file", authMiddleware, requestLoggerMiddleware, bulkSaveUserFromFile);
// UserRouter.get("/user/bulk/status/:operationId", authMiddleware, requestLoggerMiddleware, getBulkOperationStatus);

// Log Sheet
UserRouter.post("/user/log-sheet", authMiddleware, requestLoggerMiddleware, beforeAuditMiddleware('User'), getEmployeeLogSheetController, afterAuditMiddleware);

// (The availability route is registered once, near the top of this file, before
// the /user/:id wildcard. A second identical registration used to sit here and
// was unreachable dead config.)

export default UserRouter;
