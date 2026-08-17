import express from "express";
import * as workTypeController from "../controller/workType.controller";
import { authMiddleware } from "../middleware/authMiddleware"; // Assuming you have auth middleware

const router = express.Router();

router.use((req, res, next) => {
    console.log(`📡 [WorkType API] ${req.method} ${req.originalUrl} | Target: ${req.url}`);
    next();
});

router.get("/work-types", workTypeController.getWorkTypes);
router.post("/work-types", authMiddleware, workTypeController.createWorkType);
router.put("/work-types/:id", authMiddleware, workTypeController.updateWorkType);
router.delete("/work-types/:id", authMiddleware, workTypeController.deleteWorkType);

export default router;
