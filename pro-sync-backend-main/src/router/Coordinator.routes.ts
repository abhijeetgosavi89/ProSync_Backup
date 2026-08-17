import { Router } from "express";
import {
  addCoordinator,
  editCoordinator,
  deleteCoordinator,
  fetchCoordinators,
  getCoordinators,
  bulkSaveCoordinator,
  getCoordinatorStats,
} from "../controller/coordinator.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import { afterAuditMiddleware, beforeAuditMiddleware } from "../middleware/auditMiddleware";

const CoordinatorRouter = Router();

CoordinatorRouter.post("/coordinator/",authMiddleware, requestLoggerMiddleware, addCoordinator);
CoordinatorRouter.put("/coordinator/:id",authMiddleware, requestLoggerMiddleware, editCoordinator);
CoordinatorRouter.delete("/coordinator/:id",authMiddleware, requestLoggerMiddleware, deleteCoordinator);
CoordinatorRouter.get("/coordinator/",authMiddleware, requestLoggerMiddleware, fetchCoordinators);
CoordinatorRouter.post("/coordinator/list",authMiddleware, requestLoggerMiddleware, getCoordinators);

// ONLY FOR BULK UPLOAD 
// ✅ Bulk Operations Routes
CoordinatorRouter.post("/coordinator/bulk", requestLoggerMiddleware, beforeAuditMiddleware('Coordinator'), bulkSaveCoordinator, afterAuditMiddleware);

// ✅ Optional Statistics Route
CoordinatorRouter.get("/coordinator/stats", authMiddleware, requestLoggerMiddleware, getCoordinatorStats);


export default CoordinatorRouter;
