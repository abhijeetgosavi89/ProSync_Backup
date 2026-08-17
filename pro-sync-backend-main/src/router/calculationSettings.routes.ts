import express from "express";
import {
    getAllSettings,
    getSettingsMap,
    getCategorySummary,
    getSettingsByCategory,
    updateMultipleSettings,
    updateSetting,
    resetSetting,
    resetAllSettings,
} from "../controllers/calculationSettingsController";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";

const router = express.Router();

router.get("/", authMiddleware, authorizeRoles("super", "Super Developer", "Super", "admin"), getAllSettings);

// GET settings as key-value map (for frontend calculations)
router.get("/map", authMiddleware, authorizeRoles("super", "Super Developer", "Super", "admin"), getSettingsMap);

// GET category summary
router.get("/summary", authMiddleware, authorizeRoles("super", "Super Developer", "Super", "admin"), getCategorySummary);

// GET settings by category
router.get("/category/:category", authMiddleware, authorizeRoles("super", "Super Developer", "Super", "admin"), getSettingsByCategory);

// PUT update multiple settings (batch update)
router.put("/batch", authMiddleware, authorizeRoles("super", "Super Developer", "Super"), updateMultipleSettings);

// PUT update a single setting
router.put("/:id", authMiddleware, authorizeRoles("super", "Super Developer", "Super"), updateSetting);

// POST reset a single setting to default
router.post("/reset/:id", authMiddleware, authorizeRoles("super", "Super Developer", "Super"), resetSetting);

// POST reset all settings to defaults
router.post("/reset-all", authMiddleware, authorizeRoles("super", "Super Developer", "Super"), resetAllSettings);

export default router;
