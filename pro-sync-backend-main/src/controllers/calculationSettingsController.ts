import { Request, Response, NextFunction } from "express";
import calculationSettingsService from "../services/calculationSettingsService";

/**
 * Get all calculation settings
 */
export const getAllSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const settings = await calculationSettingsService.getAllCalculationSettings();
        res.status(200).json({
            success: true,
            data: settings,
            count: settings.length,
        });
        return;
    } catch (error: any) {
        console.error("Error in getAllSettings:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching calculation settings",
            error: error.message,
        });
        return;
    }
};

/**
 * Get settings by category
 */
export const getSettingsByCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { category } = req.params;
        const settings = await calculationSettingsService.getSettingsByCategory(category);
        res.status(200).json({
            success: true,
            data: settings,
            count: settings.length,
        });
        return;
    } catch (error: any) {
        console.error("Error in getSettingsByCategory:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching category settings",
            error: error.message,
        });
        return;
    }
};

/**
 * Get settings as key-value map (for frontend use)
 */
export const getSettingsMap = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const map = await calculationSettingsService.getSettingsMap();
        res.status(200).json({
            success: true,
            data: map,
        });
        return;
    } catch (error: any) {
        console.error("Error in getSettingsMap:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching settings map",
            error: error.message,
        });
        return;
    }
};

/**
 * Get category summary
 */
export const getCategorySummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const summary = await calculationSettingsService.getCategorySummary();
        res.status(200).json({
            success: true,
            data: summary,
        });
        return;
    } catch (error: any) {
        console.error("Error in getCategorySummary:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching category summary",
            error: error.message,
        });
        return;
    }
};

/**
 * Update a single setting
 */
export const updateSetting = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const { value } = req.body;
        const userId = (req as any).user?._id?.toString();

        if (value === undefined) {
            res.status(400).json({
                success: false,
                message: "Value is required",
            });
            return;
        }

        const setting = await calculationSettingsService.updateCalculationSetting(id, value, userId);
        res.status(200).json({
            success: true,
            data: setting,
            message: "Setting updated successfully",
        });
        return;
    } catch (error: any) {
        console.error("Error in updateSetting:", error);
        res.status(500).json({
            success: false,
            message: error.message || "Error updating setting",
            error: error.message,
        });
        return;
    }
};

/**
 * Update multiple settings at once
 */
export const updateMultipleSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { updates } = req.body;
        const userId = (req as any).user?._id?.toString();

        console.log("📝 updateMultipleSettings called with:", { updates, userId });

        if (!updates || !Array.isArray(updates) || updates.length === 0) {
            console.log("❌ Validation failed: updates is invalid");
            res.status(400).json({
                success: false,
                message: "Updates array is required",
            });
            return;
        }

        console.log(`📝 Processing ${updates.length} updates...`);
        const updatedSettings = await calculationSettingsService.updateMultipleSettings(updates, userId);
        console.log(`✅ Successfully updated ${updatedSettings.length} settings`);

        res.status(200).json({
            success: true,
            data: updatedSettings,
            count: updatedSettings.length,
            message: `${updatedSettings.length} settings updated successfully`,
        });
        return;
    } catch (error: any) {
        console.error("❌ Error in updateMultipleSettings:", error);
        console.error("Error stack:", error.stack);
        res.status(500).json({
            success: false,
            message: error.message || "Error updating settings",
            error: error.message,
        });
        return;
    }
};

/**
 * Reset a single setting to default
 */
export const resetSetting = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const userId = (req as any).user?._id?.toString();

        const setting = await calculationSettingsService.resetSettingToDefault(id, userId);
        res.status(200).json({
            success: true,
            data: setting,
            message: "Setting reset to default",
        });
        return;
    } catch (error: any) {
        console.error("Error in resetSetting:", error);
        res.status(500).json({
            success: false,
            message: error.message || "Error resetting setting",
            error: error.message,
        });
        return;
    }
};

/**
 * Reset all settings to defaults
 */
export const resetAllSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const userId = (req as any).user?._id?.toString();
        const count = await calculationSettingsService.resetAllSettingsToDefaults(userId);
        res.status(200).json({
            success: true,
            count,
            message: `${count} settings reset to defaults`,
        });
        return;
    } catch (error: any) {
        console.error("Error in resetAllSettings:", error);
        res.status(500).json({
            success: false,
            message: "Error resetting all settings",
            error: error.message,
        });
        return;
    }
};

export default {
    getAllSettings,
    getSettingsByCategory,
    getSettingsMap,
    getCategorySummary,
    updateSetting,
    updateMultipleSettings,
    resetSetting,
    resetAllSettings,
};
