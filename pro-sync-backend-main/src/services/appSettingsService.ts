import AppSettings, { IAppSettings } from '../models/appSettingsModel/appSettings.model';
import { getOrSetCache, delCache } from '../models/cacheModel/cache.model';

const APP_SETTINGS_CACHE_KEY = 'static:app_settings';
const APP_SETTINGS_TTL = 5 * 60; // 5 minutes — settings may be updated more frequently

/**
 * 🎨 App Settings Service
 * 
 * Manages global application settings
 */

/**
 * Get current app settings
 */
export const getAppSettings = async () => {
    try {
        return await getOrSetCache(
            APP_SETTINGS_CACHE_KEY,
            async () => {
                let settings = await AppSettings.findOne();
                if (!settings) {
                    settings = await AppSettings.create({});
                }
                return settings;
            },
            APP_SETTINGS_TTL
        );
    } catch (error) {
        console.error('Error getting app settings:', error);
        throw error;
    }
};

/**
 * Helper function to safely convert Mongoose subdocument to plain object
 */
const toPlainObject = <T>(obj: T): Record<string, any> => {
    if (!obj) return {};
    try {
        return JSON.parse(JSON.stringify(obj));
    } catch {
        return {};
    }
};

/**
 * Update app settings
 */
export const updateAppSettings = async (updates: Partial<IAppSettings>, userId?: string) => {
    try {
        let settings = await AppSettings.findOne();

        if (!settings) {
            settings = new AppSettings(updates);
        } else {
            // Deep merge for nested objects - convert to plain objects first
            if (updates.appearance) {
                const existingAppearance = toPlainObject(settings.appearance);
                settings.appearance = { ...existingAppearance, ...updates.appearance } as any;
            }
            if (updates.branding) {
                const existingBranding = toPlainObject(settings.branding);
                settings.branding = { ...existingBranding, ...updates.branding } as any;
            }
            if (updates.features) {
                const existingFeatures = toPlainObject(settings.features);
                settings.features = { ...existingFeatures, ...updates.features } as any;
            }

        }

        if (userId) {
            settings.updatedBy = userId as any;
        }

        settings.updatedAt = new Date();
        await settings.save();
        await delCache(APP_SETTINGS_CACHE_KEY); // Invalidate cache on update

        return settings;
    } catch (error) {
        console.error('Error updating app settings:', error);
        throw error;
    }
};

/**
 * Update only appearance settings
 */
export const updateAppearanceSettings = async (
    appearance: Partial<IAppSettings['appearance']>,
    userId?: string
) => {
    try {
        let settings = await AppSettings.findOne();

        if (!settings) {
            settings = new AppSettings({ appearance });
        } else {
            // Convert Mongoose subdocument to plain object before spreading
            const existingAppearance = toPlainObject(settings.appearance);
            settings.appearance = { ...existingAppearance, ...appearance } as any;
        }

        if (userId) {
            settings.updatedBy = userId as any;
        }

        settings.updatedAt = new Date();
        await settings.save();
        await delCache(APP_SETTINGS_CACHE_KEY); // Invalidate cache on update

        return settings;
    } catch (error) {
        console.error('Error updating appearance settings:', error);
        throw error;
    }
};

/**
 * Upload and set background image
 */
export const setBackgroundImage = async (imageBase64: string, userId?: string) => {
    try {
        const settings = await updateAppearanceSettings(
            {
                backgroundImage: imageBase64,
                defaultBackgroundType: 'image'
            },
            userId
        );

        return settings;
    } catch (error) {
        console.error('Error setting background image:', error);
        throw error;
    }
};

/**
 * Remove background image
 */
export const removeBackgroundImage = async (userId?: string) => {
    try {
        const settings = await updateAppearanceSettings(
            {
                backgroundImage: null,
                defaultBackgroundType: 'gradient'
            },
            userId
        );

        return settings;
    } catch (error) {
        console.error('Error removing background image:', error);
        throw error;
    }
};

/**
 * Reset to default settings
 */
export const resetToDefaults = async (userId?: string) => {
    try {
        await AppSettings.deleteOne({});
        const settings = await AppSettings.create({
            updatedBy: userId
        });
        await delCache(APP_SETTINGS_CACHE_KEY); // Invalidate cache on reset

        return settings;
    } catch (error) {
        console.error('Error resetting settings:', error);
        throw error;
    }
};

