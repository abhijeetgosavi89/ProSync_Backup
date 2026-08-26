// AI Controller - Handles AI chat and suggestions
import { Request, Response } from 'express';
import { processQuery } from '../services/aiService';
import { suggestEmployees, getWorkloadSummary } from '../services/workloadService';

/**
 * Work out how to chart a dataset without asking a model.
 *
 * Rules, in order of preference:
 *   • a `date`-ish column → line chart over time
 *   • a `name`/`label` column → bar chart across categories
 *   • everything else → first string column as x, numeric columns as series
 *
 * Returns `ambiguous: true` only when the data genuinely does not resolve —
 * several datasets to choose between, or no obvious x axis. That is the only
 * case worth spending a model call on.
 */
const inferChartSpec = (
    datasets: Array<{ name: string; source: string; data: any[] }>
): { spec: any; ambiguous: boolean } => {
    // Prefer the largest dataset: it is almost always the answer body rather
    // than a lookup the model made along the way.
    let bestIndex = 0;
    datasets.forEach((d, i) => {
        if (d.data.length > datasets[bestIndex].data.length) bestIndex = i;
    });

    const rows = datasets[bestIndex].data;
    const fields = Object.keys(rows[0]);
    const numeric = fields.filter((f) => typeof rows[0][f] === 'number');
    const dateKey = fields.find((f) => /^(date|day|month|week|period)$/i.test(f));
    const labelKey = fields.find((f) => /^(name|label|status|client|title|employeeName|category)$/i.test(f));
    const firstString = fields.find((f) => typeof rows[0][f] === 'string');

    const xKey = dateKey || labelKey || firstString;

    // No x axis or no numbers to plot — let the model try.
    if (!xKey || numeric.length === 0) {
        return { spec: { datasetIndex: bestIndex }, ambiguous: true };
    }

    // Several equally-plausible datasets and no clear winner by size.
    const tied = datasets.filter((d) => d.data.length === rows.length).length > 1;

    return {
        spec: {
            datasetIndex: bestIndex,
            type: dateKey ? 'line' : rows.length > 12 ? 'horizontalBar' : 'bar',
            title: datasets[bestIndex].source,
            xKey,
            // Two series maximum: more than that is unreadable at card size.
            seriesKeys: numeric.filter((k) => k !== xKey).slice(0, 2),
        },
        ambiguous: tied && datasets.length > 1,
    };
};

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
            // `userRole`, not `_userRole`. The underscore typo meant this was always
            // undefined, so processQuery's role-based data-access checks silently
            // never ran — every topic passed the permission gate.
            const userRole = (req as any).user?.userRole;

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

    /**
     * Render a chart from a validated spec.
     * POST /ai/chart
     *
     * The DATA COMES FROM THE CALLER, not from a model. This endpoint only draws
     * what it is given — see chartRenderService for why data-bearing visuals are
     * never produced by a generative model.
     */
    async renderChart(req: Request, res: Response): Promise<void> {
        try {
            const { spec, format } = req.body || {};

            if (!spec || !Array.isArray(spec.data) || !spec.xKey || !Array.isArray(spec.series)) {
                res.status(400).json({
                    success: false,
                    message: 'A chart spec with `data`, `xKey` and `series` is required.',
                });
                return;
            }

            const { buildChartSvg, renderChartPng } = await import('../services/chartRenderService');

            if (format === 'png') {
                const png = await renderChartPng(spec);
                if (!png) {
                    // Explicit, actionable: the caller can fall back to SVG rather
                    // than being told only that "something failed".
                    res.status(503).json({
                        success: false,
                        message: 'PNG rendering is unavailable (headless browser failed to start). Request format "svg" instead.',
                    });
                    return;
                }
                res.setHeader('Content-Type', 'image/png');
                res.send(png);
                return;
            }

            res.status(200).json({ success: true, svg: buildChartSvg(spec) });
        } catch (error: any) {
            console.error('Chart render error:', error);
            res.status(500).json({ success: false, message: `Chart rendering failed: ${error.message}` });
        }
    }

    /**
     * Answer a question AND chart the result.
     * POST /ai/chart-query   { query }
     *
     * Two passes, and the split is the whole point:
     *   1. The assistant gathers data through the allowlisted tools.
     *   2. The model then chooses only WHICH captured dataset and WHICH fields
     *      to plot — it returns field names, never values.
     *
     * The chart is drawn from the rows the database returned. A generative model
     * asked to "make a chart" will happily emit plausible axes with invented
     * figures, and a wrong chart in a management deck is worse than no chart.
     */
    async chartQuery(req: Request, res: Response): Promise<void> {
        try {
            const { query, override } = req.body || {};
            if (!query || typeof query !== 'string') {
                res.status(400).json({ success: false, message: 'A question is required.' });
                return;
            }

            const userId = (req as any).user?._id;
            const userRole = (req as any).user?.userRole;

            const llmGateway = (await import('../services/llm/llmGateway')).default;
            const { QuotaError } = await import('../services/llm/llmGateway');

            let answer;
            try {
                answer = await llmGateway.completeWithTools({
                    messages: [
                        {
                            role: 'system',
                            content:
                                'You are a data analyst for ProSync. Use the tools to gather exactly the data ' +
                                'needed, then answer concisely. Prefer a tool parameter over a second lookup ' +
                                '(for example getWorkLogs accepts employeeName directly). ' +
                                'When the user wants a chart over time, use groupBy="day". ' +
                                'NEVER state a number that did not come from a tool result.',
                        },
                        { role: 'user', content: query },
                    ],
                    userId,
                    isSuper: true,
                    kind: 'chat',
                    queryText: query,
                    override: Boolean(override),
                    toolContext: { userId, userRole: userRole || 'employee' },
                    // Tighter than the chat default: a chartable question needs
                    // one or two lookups, and every extra hop is another full
                    // model round trip the user waits through.
                    maxHops: 4,
                    // The prose here is a caption, not an essay — the chart is
                    // the answer. Fewer tokens is directly less latency.
                    maxTokens: 700,
                });
            } catch (error: any) {
                if (error instanceof QuotaError || error?.name === 'QuotaError') {
                    res.status(429).json({
                        success: false,
                        message: error.message,
                        overridable: error.overridable,
                    });
                    return;
                }
                throw error;
            }

            // Only datasets that are arrays of objects can be plotted.
            const datasets = (answer.toolResults || []).filter(
                (t: any) => Array.isArray(t.data) && t.data.length > 0 && typeof t.data[0] === 'object'
            );

            if (datasets.length === 0) {
                res.status(200).json({
                    success: true,
                    answer: answer.content,
                    chart: null,
                    message: 'No chartable data was returned for that question. Try asking for a breakdown — by day, by employee, by client or by status.',
                    toolsUsed: answer.toolsUsed,
                    sources: answer.sources,
                });
                return;
            }

            // Infer the chart shape from the data itself.
            //
            // A second model call to pick columns costs another 5-40s and is
            // unnecessary in the common case: a date-like column plus one or two
            // numeric columns has exactly one sensible reading. The model is only
            // consulted when the choice is genuinely ambiguous.
            const inferred = inferChartSpec(datasets);
            let spec: any = inferred.spec;

            if (inferred.ambiguous) {
                try {
                    const catalogue = datasets.map((d: any, i: number) => ({
                        index: i,
                        tool: d.name,
                        rowCount: d.data.length,
                        fields: Object.keys(d.data[0]),
                        sampleRow: d.data[0],
                    }));

                    const { data: chosen } = await llmGateway.completeStructured<any>({
                        messages: [
                            {
                                role: 'system',
                                content:
                                    'Choose how to chart the data. Return ONLY field names from the chosen dataset — ' +
                                    'never data values. Use "line" over time, "bar" across categories, ' +
                                    '"pie" only for parts of one whole with under 8 categories.',
                            },
                            {
                                role: 'user',
                                content: `Question: ${query}\n\nDatasets:\n${JSON.stringify(catalogue)}`,
                            },
                        ],
                        responseSchema: {
                            type: 'object',
                            properties: {
                                datasetIndex: { type: 'number' },
                                type: { type: 'string', enum: ['bar', 'horizontalBar', 'line', 'pie'] },
                                title: { type: 'string' },
                                xKey: { type: 'string' },
                                seriesKeys: { type: 'array', items: { type: 'string' } },
                            },
                            required: ['datasetIndex', 'type', 'xKey', 'seriesKeys'],
                            additionalProperties: false,
                        },
                        userId,
                        isSuper: true,
                        kind: 'chat',
                        maxTokens: 200, // it returns five short fields
                        override: true, // second leg of one user request, not a new one
                    });
                    spec = chosen;
                } catch (error: any) {
                    // Falling back to the inferred spec beats failing the whole
                    // request — the reader still gets a chart of the right data.
                    console.warn('Chart spec selection failed, using inferred spec:', error?.message);
                }
            }

            const chosen = datasets[Math.min(Math.max(Number(spec?.datasetIndex) || 0, 0), datasets.length - 1)];
            const fields = Object.keys(chosen.data[0]);

            // Validate the model's field choices against the real rows. A
            // hallucinated column name would otherwise render an axis of
            // "undefined" that looks like real but empty data.
            const xKey = fields.includes(spec?.xKey) ? spec.xKey : fields[0];
            const seriesKeys = (Array.isArray(spec?.seriesKeys) ? spec.seriesKeys : [])
                .filter((k: string) => fields.includes(k) && k !== xKey)
                .filter((k: string) => typeof chosen.data[0][k] === 'number');

            const numericFallback = fields.filter(
                (f) => f !== xKey && typeof chosen.data[0][f] === 'number'
            );
            const finalSeries = (seriesKeys.length ? seriesKeys : numericFallback.slice(0, 2)).map(
                (key: string) => ({ key, label: key })
            );

            if (finalSeries.length === 0) {
                res.status(200).json({
                    success: true,
                    answer: answer.content,
                    chart: null,
                    message: 'That data has no numeric column to plot.',
                    toolsUsed: answer.toolsUsed,
                    sources: answer.sources,
                });
                return;
            }

            const { buildChartSvg } = await import('../services/chartRenderService');
            const chartSpec = {
                type: ['bar', 'horizontalBar', 'line', 'pie'].includes(spec?.type) ? spec.type : 'bar',
                title: spec?.title || 'Result',
                data: chosen.data,
                xKey,
                series: finalSeries,
            };

            res.status(200).json({
                success: true,
                answer: answer.content,
                chart: {
                    svg: buildChartSvg(chartSpec as any),
                    spec: { ...chartSpec, data: undefined },
                    rowCount: chosen.data.length,
                    source: chosen.source,
                },
                toolsUsed: answer.toolsUsed,
                sources: answer.sources,
                modelUsed: answer.model,
            });
        } catch (error: any) {
            console.error('Chart query error:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    /**
     * Generate an illustrative image.
     * POST /ai/image
     *
     * Illustration only — banners, celebration graphics, concept art. Anything
     * carrying numbers must go through /ai/chart so the figures are real.
     */
    async generateImage(req: Request, res: Response): Promise<void> {
        try {
            const { prompt } = req.body || {};
            if (!prompt || typeof prompt !== 'string') {
                res.status(400).json({ success: false, message: 'A prompt is required.' });
                return;
            }

            const llmGateway = (await import('../services/llm/llmGateway')).default;
            const settings = await llmGateway.getSettings();

            if (!settings.images?.enabled) {
                res.status(403).json({
                    success: false,
                    message: 'Image generation is disabled in AI Bot settings.',
                });
                return;
            }

            const userId = (req as any).user?._id;
            const { checkQuota, recordUsage } = await import('../services/llm/usageTracker');

            const verdict = await checkQuota({
                userId,
                kind: 'image',
                limits: settings.limits,
                isSuper: true,
                override: Boolean(req.body?.override),
            });
            if (!verdict.allowed) {
                res.status(429).json({
                    success: false,
                    message: verdict.reason,
                    overridable: verdict.overridable,
                    usage: verdict.usage,
                });
                return;
            }

            const { generateImage } = await import('../services/llm/providers/openRouterProvider');
            const image = await generateImage({
                model: settings.models.imageModel,
                // Steer away from data visuals at the prompt level too — defence in
                // depth alongside the routing rule.
                prompt: `${prompt}\n\n(Illustrative image only. Do not render charts, graphs, numbers, statistics or data tables.)`,
                timeoutMs: settings.limits.imageTimeoutMs,
            });

            await recordUsage({ userId, kind: 'image' });

            res.status(200).json({
                success: true,
                ...image,
                // Consumers must label this; an AI image must never be mistaken
                // for a screenshot or a real chart.
                aiGenerated: true,
                watermark: settings.images.watermark,
            });
        } catch (error: any) {
            console.error('Image generation error:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

export default new AIController();
