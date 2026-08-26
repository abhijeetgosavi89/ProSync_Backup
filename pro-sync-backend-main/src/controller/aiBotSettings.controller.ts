// AI Bot Settings Controller
import { Request, Response } from 'express';
import aiBotSettingsService from '../services/aiBotSettingsService';
import mongoose from 'mongoose';
import {
    validateModelForRole,
    listModelsForRole,
    ModelRole,
} from '../services/llm/modelRegistry';
import { invalidateSettingsCache, getSettings as getGatewaySettings } from '../services/llm/llmGateway';
import { getUsageSummary } from '../services/llm/usageTracker';

/**
 * Get AI Bot settings
 */
export const getSettings = async (req: Request, res: Response): Promise<void> => {
    try {
        const settings = await aiBotSettingsService.getAIBotSettings();
        res.status(200).json({ success: true, data: settings });
    } catch (error: any) {
        console.error('Error getting AI Bot settings:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Update AI Bot settings
 */
export const updateSettings = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user?._id;

        // Validate model slugs BEFORE persisting.
        //
        // Free OpenRouter models are withdrawn and repriced without notice, and
        // capability varies wildly — glm-5.2 has no tool calling or structured
        // output, so selecting it for the assistant would break chart and filter
        // generation at runtime with a confusing parse error. Catching it here
        // means the admin sees "this model can't do X" while they're choosing.
        const models = req.body?.models;
        if (models) {
            const checks: Array<[string | undefined, ModelRole, string]> = [
                [models.primaryModel, 'primary', 'Primary model'],
                [models.fallbackModel, 'fallback', 'Fallback model'],
                [models.narrativeModel, 'narrative', 'Narrative model'],
                [models.imageModel, 'image', 'Image model'],
            ];
            if (models.enablePaidFallback) {
                checks.push([models.paidFallbackModel, 'paidFallback', 'Paid fallback model']);
            }

            for (const [slug, role, label] of checks) {
                if (!slug) continue;
                const result = await validateModelForRole(slug, role);
                if (!result.ok) {
                    res.status(400).json({
                        success: false,
                        message: `${label}: ${result.reason}`,
                        field: `models.${role}Model`,
                    });
                    return;
                }
            }
        }

        const settings = await aiBotSettingsService.updateAIBotSettings(req.body, userId);
        // The gateway caches settings for 60s; drop it so a save takes effect now.
        invalidateSettingsCache();
        res.status(200).json({ success: true, data: settings });
    } catch (error: any) {
        console.error('Error updating AI Bot settings:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Models available for a given slot, for the settings dropdowns.
 * Free models first, then cheapest.
 */
export const listAvailableModels = async (req: Request, res: Response): Promise<void> => {
    try {
        const role = (req.query.role as ModelRole) || 'primary';
        const valid: ModelRole[] = ['primary', 'fallback', 'paidFallback', 'narrative', 'image'];
        if (!valid.includes(role)) {
            res.status(400).json({
                success: false,
                message: `Unknown model role "${role}". Expected one of: ${valid.join(', ')}.`,
            });
            return;
        }
        const models = await listModelsForRole(role);
        res.status(200).json({ success: true, data: models });
    } catch (error: any) {
        console.error('Error listing available models:', error);
        res.status(500).json({
            success: false,
            message: `Could not reach the OpenRouter model catalogue: ${error.message}`,
        });
    }
};

/** Today's AI usage against the configured budget — powers the dashboard card. */
export const getUsage = async (_req: Request, res: Response): Promise<void> => {
    try {
        const settings = await getGatewaySettings();
        const summary = await getUsageSummary(settings.limits);
        res.status(200).json({ success: true, data: summary });
    } catch (error: any) {
        console.error('Error fetching AI usage:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Toggle AI Bot on/off
 */
export const toggleBot = async (req: Request, res: Response): Promise<void> => {
    try {
        const { isEnabled } = req.body;
        const settings = await aiBotSettingsService.toggleAIBot(isEnabled);
        res.status(200).json({ success: true, data: settings });
    } catch (error: any) {
        console.error('Error toggling AI Bot:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Update voice settings
 */
export const updateVoice = async (req: Request, res: Response): Promise<void> => {
    try {
        const { voiceEngine, ...options } = req.body;
        const settings = await aiBotSettingsService.updateVoiceSettings(voiceEngine, options);
        res.status(200).json({ success: true, data: settings });
    } catch (error: any) {
        console.error('Error updating voice settings:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ============ FAQ Endpoints ============

export const addFAQ = async (req: Request, res: Response): Promise<void> => {
    try {
        const { question, answer, category, keywords } = req.body;
        if (!question || !answer) {
            res.status(400).json({ success: false, message: 'Question and answer are required' });
            return;
        }
        const settings = await aiBotSettingsService.addFAQEntry(question, answer, category, keywords);
        res.status(201).json({ success: true, data: settings?.faq });
    } catch (error: any) {
        console.error('Error adding FAQ:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

export const updateFAQ = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const settings = await aiBotSettingsService.updateFAQEntry(id, req.body);
        if (!settings) {
            res.status(404).json({ success: false, message: 'FAQ entry not found' });
            return;
        }
        res.status(200).json({ success: true, data: settings.faq });
    } catch (error: any) {
        console.error('Error updating FAQ:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

export const deleteFAQ = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const settings = await aiBotSettingsService.deleteFAQEntry(id);
        res.status(200).json({ success: true, data: settings?.faq });
    } catch (error: any) {
        console.error('Error deleting FAQ:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

export const searchFAQ = async (req: Request, res: Response): Promise<void> => {
    try {
        const { query } = req.query;
        if (!query || typeof query !== 'string') {
            res.status(400).json({ success: false, message: 'Query is required' });
            return;
        }
        const matches = await aiBotSettingsService.searchFAQ(query);
        res.status(200).json({ success: true, data: matches });
    } catch (error: any) {
        console.error('Error searching FAQ:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ============ Help Desk Category Endpoints ============

export const addCategory = async (req: Request, res: Response): Promise<void> => {
    try {
        const { name, description, priority, assigneeId, assigneeName } = req.body;
        if (!name) {
            res.status(400).json({ success: false, message: 'Category name is required' });
            return;
        }
        const settings = await aiBotSettingsService.addHelpDeskCategory(
            name, description, priority, assigneeId, assigneeName
        );
        res.status(201).json({ success: true, data: settings?.helpDesk.categories });
    } catch (error: any) {
        console.error('Error adding category:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

export const updateCategory = async (req: Request, res: Response): Promise<void> => {
    try {
        const { name } = req.params;
        const settings = await aiBotSettingsService.updateHelpDeskCategory(name, req.body);
        if (!settings) {
            res.status(404).json({ success: false, message: 'Category not found' });
            return;
        }
        res.status(200).json({ success: true, data: settings.helpDesk.categories });
    } catch (error: any) {
        console.error('Error updating category:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ============ Data Access Matrix Endpoints ============

export const updateDataAccess = async (req: Request, res: Response): Promise<void> => {
    try {
        const { topic, ...permissions } = req.body;
        if (!topic) {
            res.status(400).json({ success: false, message: 'Topic is required' });
            return;
        }
        const settings = await aiBotSettingsService.updateDataAccessRule(topic, permissions);
        res.status(200).json({ success: true, data: settings?.dataAccessMatrix });
    } catch (error: any) {
        console.error('Error updating data access:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

export const checkAccess = async (req: Request, res: Response): Promise<void> => {
    try {
        const { topic, role } = req.query;
        if (!topic || !role) {
            res.status(400).json({ success: false, message: 'Topic and role are required' });
            return;
        }
        // Raw application role — `checkDataAccess` normalises it onto the
        // matrix's three tiers.
        const access = await aiBotSettingsService.checkDataAccess(topic as string, role as string);
        res.status(200).json({ success: true, data: access });
    } catch (error: any) {
        console.error('Error checking access:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};
