// AI Bot Settings Routes
import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import { requireSuperRole } from '../middleware/requireSuperRole';
import requestLoggerMiddleware from '../middleware/requestLogger';
import * as aiBotSettingsController from '../controller/aiBotSettings.controller';

const router = Router();

// All routes require authentication AND Super role.
//
// These endpoints configure the assistant — model selection, spend limits, the
// data-access matrix — so they are strictly more sensitive than using it.
//
// NOTE: router/index.ts dual-mounts this router at BOTH /api/ai-bot and /ai-bot
// (the Next.js proxy strips the /api prefix). Because the guard is applied here
// rather than at the mount points, both paths are covered; guarding only one
// mount would leave the other as an open bypass.
router.use(requestLoggerMiddleware);
router.use(authMiddleware);
router.use(requireSuperRole);

// ============ Main Settings ============
router.get('/settings', aiBotSettingsController.getSettings);
router.put('/settings', aiBotSettingsController.updateSettings);
router.post('/toggle', aiBotSettingsController.toggleBot);
router.put('/voice', aiBotSettingsController.updateVoice);

// ============ FAQ / Knowledge Base ============
router.get('/faq/search', aiBotSettingsController.searchFAQ);
router.post('/faq', aiBotSettingsController.addFAQ);
router.put('/faq/:id', aiBotSettingsController.updateFAQ);
router.delete('/faq/:id', aiBotSettingsController.deleteFAQ);

// ============ Help Desk Categories ============
router.post('/helpdesk/category', aiBotSettingsController.addCategory);
router.put('/helpdesk/category/:name', aiBotSettingsController.updateCategory);

// ============ Models, Limits & Usage ============
// Catalogue is fetched live from OpenRouter (cached 1h) so the dropdown reflects
// what actually exists today — free model slugs churn constantly.
router.get('/models/available', aiBotSettingsController.listAvailableModels);
router.get('/usage', aiBotSettingsController.getUsage);

// ============ Data Access Matrix ============
router.put('/data-access', aiBotSettingsController.updateDataAccess);
router.get('/data-access/check', aiBotSettingsController.checkAccess);

export default router;
