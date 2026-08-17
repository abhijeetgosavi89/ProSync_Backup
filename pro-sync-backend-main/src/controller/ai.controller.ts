// AI Controller - Handles AI chat and suggestions
import { Request, Response } from 'express';
import { processQuery } from '../services/aiService';
import { suggestEmployees, getWorkloadSummary } from '../services/workloadService';

class AIController {
    /**
     * Process natural language query
     * POST /api/ai/chat
     */
    async chat(req: Request, res: Response): Promise<void> {
        try {
            const { query } = req.body;

            if (!query || typeof query !== 'string') {
                res.status(400).json({
                    success: false,
                    message: 'Query is required'
                });
                return;
            }

            // Extract user info from authenticated request (added by middleware)
            const userId = (req as any).user?._id;
            const userRole = (req as any).user?._userRole; // Note: Middleware often attaches full user object

            const result = await processQuery(query, userId, userRole);

            res.status(200).json({
                success: true,
                ...result
            });
        } catch (error: any) {
            console.error('AI Chat error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to process query',
                error: error.message
            });
        }
    }

    /**
     * Get employee suggestions for task assignment
     * POST /api/ai/suggest-employees
     */
    async suggestEmployeesForTask(req: Request, res: Response): Promise<void> {
        try {
            const { taskType, estimatedHours, projectType, priority } = req.body;

            if (!taskType) {
                res.status(400).json({
                    success: false,
                    message: 'taskType is required (Drafter, QC, or Leader)'
                });
                return;
            }

            const suggestions = await suggestEmployees({
                taskType,
                estimatedHours: estimatedHours || 8,
                projectType,
                priority
            });

            res.status(200).json({
                success: true,
                message: 'Employee suggestions generated',
                suggestions,
                count: suggestions.length
            });
        } catch (error: any) {
            console.error('Suggest employees error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to generate suggestions',
                error: error.message
            });
        }
    }

    /**
     * Get team workload summary
     * GET /api/ai/workload-summary
     */
    async getWorkloadSummary(req: Request, res: Response): Promise<void> {
        try {
            const summary = await getWorkloadSummary();

            res.status(200).json({
                success: true,
                message: 'Workload summary retrieved',
                data: summary
            });
        } catch (error: any) {
            console.error('Workload summary error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to get workload summary',
                error: error.message
            });
        }
    }

    /**
     * Synthesize speech from text
     * POST /api/ai/tts/synthesize
     */
    async synthesizeSpeech(req: Request, res: Response): Promise<void> {
        try {
            const { text, engine, voice, speed, pitch } = req.body;

            if (!text || typeof text !== 'string') {
                res.status(400).json({
                    success: false,
                    message: 'Text is required'
                });
                return;
            }

            const ttsService = await import('../services/ttsService');
            const result = await ttsService.synthesizeSpeech(text, engine || 'browser', {
                voice,
                speed,
                pitch
            });

            if (result.success && result.audioContent) {
                // Return audio as base64 for frontend playback
                res.status(200).json({
                    success: true,
                    engine: result.engine,
                    audioBase64: result.audioContent.toString('base64'),
                    charactersUsed: result.charactersUsed
                });
            } else if (result.success && result.audioUrl) {
                // Return URL for Unreal Speech
                res.status(200).json({
                    success: true,
                    engine: result.engine,
                    audioUrl: result.audioUrl,
                    charactersUsed: result.charactersUsed
                });
            } else {
                // Fallback to browser (client handles TTS)
                res.status(200).json({
                    success: true,
                    engine: 'browser',
                    message: result.error || 'Use browser TTS',
                    fallback: true
                });
            }
        } catch (error: any) {
            console.error('TTS synthesis error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to synthesize speech',
                error: error.message
            });
        }
    }

    /**
     * Get available TTS voices
     * GET /api/ai/tts/voices
     */
    async getAvailableVoices(req: Request, res: Response): Promise<void> {
        try {
            const ttsService = await import('../services/ttsService');
            const voices = ttsService.getAvailableVoices();

            res.status(200).json({
                success: true,
                voices
            });
        } catch (error: any) {
            console.error('Get voices error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to get available voices',
                error: error.message
            });
        }
    }
}

export default new AIController();
