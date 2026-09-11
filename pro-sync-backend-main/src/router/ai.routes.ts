// AI Router - Routes for AI chat, suggestions, and TTS
import { Router } from 'express';
import AIController from '../controller/ai.controller';
import { authMiddleware } from '../middleware/authMiddleware';
import { requireSuperRole } from '../middleware/requireSuperRole';
import requestLoggerMiddleware from '../middleware/requestLogger';

const AIRouter = Router();

/**
 * Every AI route is Super / Super Developer only.
 *
 * Previously these carried `authMiddleware` alone, so ANY authenticated user —
 * employee, coordinator, admin — could call the assistant directly and, through
 * it, reach cross-entity data. Applying the guard at router level rather than
 * per-route means a future route added below cannot forget it.
 *
 * `authMiddleware` must run first: it is what populates `req.user.userRole`.
 */
AIRouter.use('/ai', authMiddleware, requireSuperRole);

// AI Chat endpoint
AIRouter.post(
    '/ai/chat',
    requestLoggerMiddleware,
    AIController.chat
);

// Employee suggestion endpoint
AIRouter.post(
    '/ai/suggest-employees',
    requestLoggerMiddleware,
    AIController.suggestEmployeesForTask
);

// Workload summary endpoint
AIRouter.get(
    '/ai/workload-summary',
    requestLoggerMiddleware,
    AIController.getWorkloadSummary
);

// Chart rendering — caller supplies real data; nothing here is model-generated.
AIRouter.post(
    '/ai/chart',
    requestLoggerMiddleware,
    AIController.renderChart
);

// Ask a question and get an answer plus a chart drawn from the returned rows.
AIRouter.post(
    '/ai/chart-query',
    requestLoggerMiddleware,
    AIController.chartQuery
);

// Illustrative image generation (never data visuals — those go to /ai/chart)
AIRouter.post(
    '/ai/image',
    requestLoggerMiddleware,
    AIController.generateImage
);

// TTS synthesis endpoint
AIRouter.post(
    '/ai/tts/synthesize',
    AIController.synthesizeSpeech
);

// Get available TTS voices
AIRouter.get(
    '/ai/tts/voices',
    AIController.getAvailableVoices
);

export default AIRouter;
