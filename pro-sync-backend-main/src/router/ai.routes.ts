// AI Router - Routes for AI chat, suggestions, and TTS
import { Router } from 'express';
import AIController from '../controller/ai.controller';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';

const AIRouter = Router();

// AI Chat endpoint
AIRouter.post(
    '/ai/chat',
    authMiddleware,
    requestLoggerMiddleware,
    AIController.chat
);

// Employee suggestion endpoint
AIRouter.post(
    '/ai/suggest-employees',
    authMiddleware,
    requestLoggerMiddleware,
    AIController.suggestEmployeesForTask
);

// Workload summary endpoint
AIRouter.get(
    '/ai/workload-summary',
    authMiddleware,
    requestLoggerMiddleware,
    AIController.getWorkloadSummary
);

// TTS synthesis endpoint
AIRouter.post(
    '/ai/tts/synthesize',
    authMiddleware,
    AIController.synthesizeSpeech
);

// Get available TTS voices
AIRouter.get(
    '/ai/tts/voices',
    authMiddleware,
    AIController.getAvailableVoices
);

export default AIRouter;
