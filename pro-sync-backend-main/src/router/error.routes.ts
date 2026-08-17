import { Router } from "express";
import {
  createError,
  updateError,
  deleteError,
  getError,
  getAllErrorsV2,
  getErrorsByCategoryController,
  getErrorStatistics,
  bulkCreateErrorsController
} from "../controller/error.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import { afterAuditMiddleware, beforeAuditMiddleware } from "../middleware/auditMiddleware";

const ErrorRouter = Router();

// ✅ Error Routes
ErrorRouter.post("/error", authMiddleware, requestLoggerMiddleware, createError);
ErrorRouter.put("/error", authMiddleware, requestLoggerMiddleware, updateError);
ErrorRouter.delete("/error", authMiddleware, requestLoggerMiddleware, deleteError);
ErrorRouter.get("/error/:id/:viewId?", authMiddleware, requestLoggerMiddleware, getError);
ErrorRouter.post("/error/get-all-errors-v2", authMiddleware, requestLoggerMiddleware, getAllErrorsV2);

// ✅ Get all errors grouped by category (for task schedule error selection)
ErrorRouter.get("/error/by-category", authMiddleware, requestLoggerMiddleware, getErrorsByCategoryController);

// ✅ Additional Routes (Optional)
// ErrorRouter.post("/error/bulk", requestLoggerMiddleware, beforeAuditMiddleware('Error'), bulkCreateErrorsController, afterAuditMiddleware);

// ErrorRouter.post("/error/bulk", authMiddleware, requestLoggerMiddleware, bulkAddErrors);
// ErrorRouter.get("/error/statistics", authMiddleware, requestLoggerMiddleware, getErrorStatistics);

export default ErrorRouter;
