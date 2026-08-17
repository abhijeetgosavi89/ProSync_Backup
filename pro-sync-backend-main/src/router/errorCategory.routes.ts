import { Router } from "express";
import {
    createCategory,
    updateCategory,
    deleteCategory,
    getCategories,
    getCategoryById,
    seedCategories,
} from "../controller/errorCategory.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";

const ErrorCategoryRouter = Router();

// ✅ Error Category Routes
ErrorCategoryRouter.get("/error-category", authMiddleware, requestLoggerMiddleware, getCategories);
ErrorCategoryRouter.get("/error-category/:id", authMiddleware, requestLoggerMiddleware, getCategoryById);
ErrorCategoryRouter.post("/error-category", authMiddleware, requestLoggerMiddleware, createCategory);
ErrorCategoryRouter.put("/error-category/:id", authMiddleware, requestLoggerMiddleware, updateCategory);
ErrorCategoryRouter.delete("/error-category/:id", authMiddleware, requestLoggerMiddleware, deleteCategory);

// ✅ Seed Default Categories (Admin only)
ErrorCategoryRouter.post("/error-category/seed", authMiddleware, requestLoggerMiddleware, seedCategories);

export default ErrorCategoryRouter;
