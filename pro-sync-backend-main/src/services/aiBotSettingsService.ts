// AI Bot Settings Service
// Handles all configuration and management for the PROSync Companion

import AIBotSettings, { IAIBotSettings } from '../models/aiBotSettingsModel/aiBotSettings.model';
import mongoose from 'mongoose';

/**
 * Get AI Bot settings (singleton - creates default if not exists)
 */
export const getAIBotSettings = async (): Promise<IAIBotSettings> => {
    try {
        let settings = await AIBotSettings.findOne();
        if (!settings) {
            settings = await AIBotSettings.create({});
            console.log('📦 Created default AI Bot settings');
        }
        return settings;
    } catch (error) {
        console.error('Error fetching AI Bot settings:', error);
        throw error;
    }
};

/**
 * Update AI Bot settings
 */
export const updateAIBotSettings = async (
    updates: Partial<IAIBotSettings>,
    userId?: mongoose.Types.ObjectId
): Promise<IAIBotSettings | null> => {
    try {
        const settings = await AIBotSettings.findOneAndUpdate(
            {},
            {
                ...updates,
                updatedAt: new Date(),
                updatedBy: userId
            },
            { new: true, upsert: true }
        );
        return settings;
    } catch (error) {
        console.error('Error updating AI Bot settings:', error);
        throw error;
    }
};

/**
 * Toggle AI Bot enabled/disabled
 */
export const toggleAIBot = async (isEnabled: boolean): Promise<IAIBotSettings | null> => {
    return updateAIBotSettings({ isEnabled });
};

/**
 * Update voice engine settings
 */
export const updateVoiceSettings = async (
    voiceEngine: 'browser' | 'google-cloud' | 'unreal-speech' | 'gemini-live',
    options?: {
        defaultVoice?: string;
        enabledForRoles?: string[];
        enabledForUsers?: mongoose.Types.ObjectId[];
        fallbackToText?: boolean;
        personalityLevel?: number;
    }
): Promise<IAIBotSettings | null> => {
    const voice = {
        voiceEngine,
        ...(options || {})
    };
    return updateAIBotSettings({ voice } as any);
};

// ============ FAQ / Knowledge Base Management ============

/**
 * Add FAQ entry to knowledge base
 */
export const addFAQEntry = async (
    question: string,
    answer: string,
    category: string = 'General',
    keywords: string[] = []
): Promise<IAIBotSettings | null> => {
    try {
        const settings = await AIBotSettings.findOne();
        if (!settings) return null;

        settings.faq.push({
            _id: new mongoose.Types.ObjectId(),
            question,
            answer,
            category,
            keywords,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date()
        } as any);

        await settings.save();
        return settings;
    } catch (error) {
        console.error('Error adding FAQ entry:', error);
        throw error;
    }
};

/**
 * Update FAQ entry
 */
export const updateFAQEntry = async (
    faqId: string,
    updates: { question?: string; answer?: string; category?: string; keywords?: string[]; isActive?: boolean }
): Promise<IAIBotSettings | null> => {
    try {
        const settings = await AIBotSettings.findOne();
        if (!settings) return null;

        const faqIndex = settings.faq.findIndex((f: any) => f._id.toString() === faqId);
        if (faqIndex === -1) return null;

        Object.assign(settings.faq[faqIndex], { ...updates, updatedAt: new Date() });
        await settings.save();
        return settings;
    } catch (error) {
        console.error('Error updating FAQ entry:', error);
        throw error;
    }
};

/**
 * Delete FAQ entry
 */
export const deleteFAQEntry = async (faqId: string): Promise<IAIBotSettings | null> => {
    try {
        const settings = await AIBotSettings.findOneAndUpdate(
            {},
            { $pull: { faq: { _id: new mongoose.Types.ObjectId(faqId) } } },
            { new: true }
        );
        return settings;
    } catch (error) {
        console.error('Error deleting FAQ entry:', error);
        throw error;
    }
};

/**
 * Search FAQ for relevant answers
 */
export const searchFAQ = async (query: string): Promise<any[]> => {
    try {
        const settings = await AIBotSettings.findOne();
        if (!settings || !settings.faq) return [];

        const queryLower = query.toLowerCase();
        const matches = settings.faq.filter((faq: any) => {
            if (!faq.isActive) return false;

            // Check question match
            if (faq.question.toLowerCase().includes(queryLower)) return true;

            // Check keyword match
            if (faq.keywords.some((k: string) => queryLower.includes(k.toLowerCase()))) return true;

            return false;
        });

        return matches;
    } catch (error) {
        console.error('Error searching FAQ:', error);
        return [];
    }
};

// ============ Help Desk Category Management ============

/**
 * Add Help Desk category
 */
export const addHelpDeskCategory = async (
    name: string,
    description: string,
    priority: 'low' | 'medium' | 'high' = 'medium',
    assigneeId?: mongoose.Types.ObjectId,
    assigneeName?: string
): Promise<IAIBotSettings | null> => {
    try {
        const settings = await AIBotSettings.findOne();
        if (!settings) return null;

        settings.helpDesk.categories.push({
            name,
            description,
            priority,
            assigneeId,
            assigneeName,
            isActive: true
        } as any);

        await settings.save();
        return settings;
    } catch (error) {
        console.error('Error adding Help Desk category:', error);
        throw error;
    }
};

/**
 * Update Help Desk category
 */
export const updateHelpDeskCategory = async (
    categoryName: string,
    updates: Partial<{
        name: string;
        description: string;
        priority: 'low' | 'medium' | 'high';
        assigneeId: mongoose.Types.ObjectId;
        assigneeName: string;
        autoReplyTemplate: string;
        isActive: boolean;
    }>
): Promise<IAIBotSettings | null> => {
    try {
        const settings = await AIBotSettings.findOne();
        if (!settings) return null;

        const catIndex = settings.helpDesk.categories.findIndex(c => c.name === categoryName);
        if (catIndex === -1) return null;

        Object.assign(settings.helpDesk.categories[catIndex], updates);
        await settings.save();
        return settings;
    } catch (error) {
        console.error('Error updating Help Desk category:', error);
        throw error;
    }
};

// ============ Data Access Matrix Management ============

/**
 * Update data access rule
 */
export const updateDataAccessRule = async (
    topic: string,
    permissions: { employee?: boolean; admin?: boolean; superAdmin?: boolean; scope?: 'own' | 'team' | 'all' }
): Promise<IAIBotSettings | null> => {
    try {
        const settings = await AIBotSettings.findOne();
        if (!settings) return null;

        const ruleIndex = settings.dataAccessMatrix.findIndex(r => r.topic === topic);
        if (ruleIndex === -1) {
            // Add new rule
            settings.dataAccessMatrix.push({
                topic,
                employee: permissions.employee || false,
                admin: permissions.admin || false,
                superAdmin: permissions.superAdmin || true,
                scope: permissions.scope
            } as any);
        } else {
            // Update existing rule
            Object.assign(settings.dataAccessMatrix[ruleIndex], permissions);
        }

        await settings.save();
        return settings;
    } catch (error) {
        console.error('Error updating data access rule:', error);
        throw error;
    }
};

export type DataAccessTier = 'employee' | 'admin' | 'superAdmin';

/**
 * Map an application role onto a data-access tier.
 *
 * The matrix stores three columns (employee / admin / superAdmin) but the app
 * has six roles. Callers used to pass the raw role through `as any`, so
 * `rule["super developer"]` evaluated to undefined and a Super Developer was
 * denied every gated topic — the strictest possible answer, silently.
 */
export const toDataAccessTier = (userRole?: string): DataAccessTier => {
    const role = String(userRole || '').toLowerCase().trim();
    if (role === 'super' || role === 'super developer' || role === 'super-admin') {
        return 'superAdmin';
    }
    if (role === 'admin' || role === 'coordinator') return 'admin';
    return 'employee';
};

/**
 * Check if user has access to a specific topic.
 *
 * Accepts a raw application role and normalises it. Unknown roles fall to the
 * `employee` tier — least privilege, and never an accidental grant.
 */
export const checkDataAccess = async (
    topic: string,
    userRole: string
): Promise<{ hasAccess: boolean; scope?: 'own' | 'team' | 'all' }> => {
    try {
        const settings = await AIBotSettings.findOne();
        if (!settings) return { hasAccess: false };

        const rule = settings.dataAccessMatrix.find(r => r.topic === topic);

        // No rule for this topic means it was never configured. Denying is the
        // safe default, but say so distinctly from an explicit deny so an admin
        // can tell "not configured" from "switched off".
        if (!rule) {
            console.warn(`[aiBotSettings] No data-access rule configured for topic "${topic}" — denying.`);
            return { hasAccess: false };
        }

        return { hasAccess: rule[toDataAccessTier(userRole)] || false, scope: rule.scope };
    } catch (error) {
        console.error('Error checking data access:', error);
        return { hasAccess: false };
    }
};

export default {
    getAIBotSettings,
    updateAIBotSettings,
    toggleAIBot,
    updateVoiceSettings,
    addFAQEntry,
    updateFAQEntry,
    deleteFAQEntry,
    searchFAQ,
    addHelpDeskCategory,
    updateHelpDeskCategory,
    updateDataAccessRule,
    checkDataAccess
};
