import { CalculationSetting, DEFAULT_CALCULATION_SETTINGS, ICalculationSetting } from "../models/calculationSettingsModel/calculationSettings.model";
import mongoose from "mongoose";

/**
 * Get all calculation settings
 */
export const getAllCalculationSettings = async (): Promise<ICalculationSetting[]> => {
    try {
        const settings = await CalculationSetting.find({ isActive: true }).sort({ category: 1, key: 1 });
        return settings;
    } catch (error) {
        console.error("Error fetching calculation settings:", error);
        throw error;
    }
};

/**
 * Get settings by category
 */
export const getSettingsByCategory = async (category: string): Promise<ICalculationSetting[]> => {
    try {
        const settings = await CalculationSetting.find({ category, isActive: true }).sort({ key: 1 });
        return settings;
    } catch (error) {
        console.error(`Error fetching settings for category ${category}:`, error);
        throw error;
    }
};

/**
 * Get a single setting by key
 */
export const getSettingByKey = async (key: string): Promise<ICalculationSetting | null> => {
    try {
        const setting = await CalculationSetting.findOne({ key, isActive: true });
        return setting;
    } catch (error) {
        console.error(`Error fetching setting ${key}:`, error);
        throw error;
    }
};

/**
 * Get all settings as a key-value map for easy lookup
 */
export const getSettingsMap = async (): Promise<Record<string, number | object>> => {
    try {
        const settings = await CalculationSetting.find({ isActive: true });
        const map: Record<string, number | object> = {};
        settings.forEach((setting) => {
            map[setting.key] = setting.value;
        });
        return map;
    } catch (error) {
        console.error("Error creating settings map:", error);
        throw error;
    }
};

/**
 * Update a calculation setting
 */
export const updateCalculationSetting = async (
    id: string,
    value: number | object,
    userId?: string
): Promise<ICalculationSetting | null> => {
    try {
        const setting = await CalculationSetting.findById(id);
        if (!setting) {
            throw new Error("Setting not found");
        }

        // Validate value against min/max if applicable
        if (typeof value === "number" && setting.minValue !== undefined && setting.maxValue !== undefined) {
            if (value < setting.minValue || value > setting.maxValue) {
                throw new Error(`Value must be between ${setting.minValue} and ${setting.maxValue}`);
            }
        }

        setting.value = value;
        if (userId) {
            setting.updatedBy = new mongoose.Types.ObjectId(userId);
        }
        setting.updatedAt = new Date();

        await setting.save();
        return setting;
    } catch (error) {
        console.error(`Error updating setting ${id}:`, error);
        throw error;
    }
};

/**
 * Update multiple settings at once
 */
export const updateMultipleSettings = async (
    updates: Array<{ id: string; value: number | object }>,
    userId?: string
): Promise<ICalculationSetting[]> => {
    try {
        const updatedSettings: ICalculationSetting[] = [];

        for (const update of updates) {
            const setting = await updateCalculationSetting(update.id, update.value, userId);
            if (setting) {
                updatedSettings.push(setting);
            }
        }

        return updatedSettings;
    } catch (error) {
        console.error("Error updating multiple settings:", error);
        throw error;
    }
};

/**
 * Reset a setting to its default value
 */
export const resetSettingToDefault = async (
    id: string,
    userId?: string
): Promise<ICalculationSetting | null> => {
    try {
        const setting = await CalculationSetting.findById(id);
        if (!setting) {
            throw new Error("Setting not found");
        }

        setting.value = setting.defaultValue;
        if (userId) {
            setting.updatedBy = new mongoose.Types.ObjectId(userId);
        }
        setting.updatedAt = new Date();

        await setting.save();
        return setting;
    } catch (error) {
        console.error(`Error resetting setting ${id}:`, error);
        throw error;
    }
};

/**
 * Reset all settings to defaults
 */
export const resetAllSettingsToDefaults = async (userId?: string): Promise<number> => {
    try {
        const settings = await CalculationSetting.find({ isActive: true });
        let count = 0;

        for (const setting of settings) {
            setting.value = setting.defaultValue;
            if (userId) {
                setting.updatedBy = new mongoose.Types.ObjectId(userId);
            }
            setting.updatedAt = new Date();
            await setting.save();
            count++;
        }

        return count;
    } catch (error) {
        console.error("Error resetting all settings:", error);
        throw error;
    }
};

/**
 * Seed default settings (run on server startup)
 */
export const seedCalculationSettings = async (): Promise<void> => {
    try {
        console.log("🔧 Checking calculation settings...");

        for (const defaultSetting of DEFAULT_CALCULATION_SETTINGS) {
            const existing = await CalculationSetting.findOne({ key: defaultSetting.key });

            if (!existing) {
                await CalculationSetting.create({
                    ...defaultSetting,
                    isActive: true,
                });
                console.log(`   ✅ Created setting: ${defaultSetting.key}`);
            }
        }

        console.log("🔧 Calculation settings check complete.");
    } catch (error) {
        console.error("Error seeding calculation settings:", error);
        // Don't throw - allow server to continue even if seeding fails
    }
};

/**
 * Get category summary (count and last updated)
 */
export const getCategorySummary = async (): Promise<Array<{ category: string; count: number; lastUpdated: Date | null }>> => {
    try {
        const categories = ["health", "quality_hub", "employee", "efficiency", "task_quality", "risk", "grades", "thresholds"];
        const summaries = [];

        for (const category of categories) {
            const settings = await CalculationSetting.find({ category, isActive: true })
                .sort({ updatedAt: -1 })
                .limit(1);

            const allInCategory = await CalculationSetting.countDocuments({ category, isActive: true });

            summaries.push({
                category,
                count: allInCategory,
                lastUpdated: settings[0]?.updatedAt || null,
            });
        }

        return summaries;
    } catch (error) {
        console.error("Error getting category summary:", error);
        throw error;
    }
};

export default {
    getAllCalculationSettings,
    getSettingsByCategory,
    getSettingByKey,
    getSettingsMap,
    updateCalculationSetting,
    updateMultipleSettings,
    resetSettingToDefault,
    resetAllSettingsToDefaults,
    seedCalculationSettings,
    getCategorySummary,
};
