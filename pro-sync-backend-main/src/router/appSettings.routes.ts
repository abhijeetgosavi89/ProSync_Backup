import express, { Request, Response } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
    getAppSettings,
    updateAppSettings,
    updateAppearanceSettings,
    setBackgroundImage,
    removeBackgroundImage,
    resetToDefaults
} from '../services/appSettingsService';

const router = express.Router();

/**
 * 🎨 App Settings Routes
 * 
 * GET  /app-settings              - Get current settings
 * PUT  /app-settings              - Update all settings (admin)
 * PUT  /app-settings/appearance   - Update appearance only (admin)
 * POST /app-settings/background   - Upload background image (admin)
 * DELETE /app-settings/background - Remove background image (admin)
 * POST /app-settings/reset        - Reset to defaults (admin)
 */

// Get current app settings (public - needed for initial load)
router.get(
    '/app-settings',
    requestLoggerMiddleware,
    async (req: Request, res: Response): Promise<void> => {
        try {
            const settings = await getAppSettings();
            res.status(200).json({
                message: 'Settings retrieved successfully',
                settings
            });
        } catch (error: any) {
            console.error('Error getting app settings:', error);
            res.status(500).json({
                message: 'Failed to get app settings',
                error: error.message
            });
        }
    }
);

// Update all settings (admin only)
router.put(
    '/app-settings',
    requestLoggerMiddleware,
    authMiddleware,
    async (req: Request, res: Response): Promise<void> => {
        try {
            const user = (req as any).user;
            
            // Check if user is admin
            const userRole = user?.userRole?.toLowerCase();
            if (!['super', 'admin', 'super developer'].includes(userRole)) {
                res.status(403).json({
                    message: 'Only administrators can update app settings'
                });
                return;
            }
            
            const settings = await updateAppSettings(req.body, user._id);
            res.status(200).json({
                message: 'Settings updated successfully',
                settings
            });
        } catch (error: any) {
            console.error('Error updating app settings:', error);
            res.status(500).json({
                message: 'Failed to update app settings',
                error: error.message
            });
        }
    }
);

// Update appearance settings only (admin only)
router.put(
    '/app-settings/appearance',
    requestLoggerMiddleware,
    authMiddleware,
    async (req: Request, res: Response): Promise<void> => {
        try {
            const user = (req as any).user;
            
            // Check if user is admin
            const userRole = user?.userRole?.toLowerCase();
            if (!['super', 'admin', 'super developer'].includes(userRole)) {
                res.status(403).json({
                    message: 'Only administrators can update appearance settings'
                });
                return;
            }
            
            const settings = await updateAppearanceSettings(req.body, user._id);
            res.status(200).json({
                message: 'Appearance settings updated successfully',
                settings
            });
        } catch (error: any) {
            console.error('Error updating appearance settings:', error);
            res.status(500).json({
                message: 'Failed to update appearance settings',
                error: error.message
            });
        }
    }
);

// Upload background image (admin only)
router.post(
    '/app-settings/background',
    requestLoggerMiddleware,
    authMiddleware,
    async (req: Request, res: Response): Promise<void> => {
        try {
            const user = (req as any).user;
            
            // Check if user is admin
            const userRole = user?.userRole?.toLowerCase();
            if (!['super', 'admin', 'super developer'].includes(userRole)) {
                res.status(403).json({
                    message: 'Only administrators can set background image'
                });
                return;
            }
            
            const { imageBase64 } = req.body;
            
            if (!imageBase64) {
                res.status(400).json({
                    message: 'Image data is required'
                });
                return;
            }
            
            // Validate base64 image (basic check)
            if (!imageBase64.startsWith('data:image/')) {
                res.status(400).json({
                    message: 'Invalid image format. Must be a base64 encoded image.'
                });
                return;
            }
            
            const settings = await setBackgroundImage(imageBase64, user._id);
            res.status(200).json({
                message: 'Background image set successfully',
                settings
            });
        } catch (error: any) {
            console.error('Error setting background image:', error);
            res.status(500).json({
                message: 'Failed to set background image',
                error: error.message
            });
        }
    }
);

// Remove background image (admin only)
router.delete(
    '/app-settings/background',
    requestLoggerMiddleware,
    authMiddleware,
    async (req: Request, res: Response): Promise<void> => {
        try {
            const user = (req as any).user;
            
            // Check if user is admin
            const userRole = user?.userRole?.toLowerCase();
            if (!['super', 'admin', 'super developer'].includes(userRole)) {
                res.status(403).json({
                    message: 'Only administrators can remove background image'
                });
                return;
            }
            
            const settings = await removeBackgroundImage(user._id);
            res.status(200).json({
                message: 'Background image removed successfully',
                settings
            });
        } catch (error: any) {
            console.error('Error removing background image:', error);
            res.status(500).json({
                message: 'Failed to remove background image',
                error: error.message
            });
        }
    }
);

// Reset to default settings (admin only)
router.post(
    '/app-settings/reset',
    requestLoggerMiddleware,
    authMiddleware,
    async (req: Request, res: Response): Promise<void> => {
        try {
            const user = (req as any).user;
            
            // Check if user is admin
            const userRole = user?.userRole?.toLowerCase();
            if (!['super', 'admin', 'super developer'].includes(userRole)) {
                res.status(403).json({
                    message: 'Only administrators can reset settings'
                });
                return;
            }
            
            const settings = await resetToDefaults(user._id);
            res.status(200).json({
                message: 'Settings reset to defaults successfully',
                settings
            });
        } catch (error: any) {
            console.error('Error resetting settings:', error);
            res.status(500).json({
                message: 'Failed to reset settings',
                error: error.message
            });
        }
    }
);

export default router;
