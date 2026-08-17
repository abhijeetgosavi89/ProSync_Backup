import { Router } from "express";
import {
  createClient,
  removeClient,
  updateClient,
  getClient,
  getAllClientsV2,
  getClientDepartmentController,
  bulkSaveClient
} from "../controller/client.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import { afterAuditMiddleware, beforeAuditMiddleware } from "../middleware/auditMiddleware";

const ClientRouter = Router();

// ✅ Client Routes
ClientRouter.post("/client", authMiddleware, requestLoggerMiddleware, createClient);
ClientRouter.delete("/client", authMiddleware, requestLoggerMiddleware, removeClient);
ClientRouter.put("/client", authMiddleware, requestLoggerMiddleware, updateClient);
ClientRouter.get("/client/:id", authMiddleware, requestLoggerMiddleware, getClient);
ClientRouter.post("/client/get-all-clients-v2", authMiddleware, requestLoggerMiddleware, getAllClientsV2);
ClientRouter.post("/client-department", authMiddleware, requestLoggerMiddleware, getClientDepartmentController);

// ✅ Additional Routes for Bulk Client Creation
// ClientRouter.post("/client/bulk", requestLoggerMiddleware, beforeAuditMiddleware('Client'), bulkSaveClient, afterAuditMiddleware);

export default ClientRouter;
