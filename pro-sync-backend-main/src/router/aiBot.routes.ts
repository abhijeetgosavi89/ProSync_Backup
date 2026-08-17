// AI Bot Settings Routes
import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import * as aiBotSettingsController from '../controller/aiBotSettings.controller';

const router = Router();

// All routes require authentication
router.use(requestLoggerMiddleware);
router.use(authMiddleware);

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

// ============ Data Access Matrix ============
router.put('/data-access', aiBotSettingsController.updateDataAccess);
router.get('/data-access/check', aiBotSettingsController.checkAccess);

export default router;
