import { NextResponse } from "next/server";

// Available Gemini models to try (in order of preference) - matching user's available models
const MODELS_TO_TRY = [
    "gemini-2.0-flash",          // Fast and capable
    "gemini-2.5-flash",          // Latest flash
    "gemini-flash-latest",       // Alias for latest
    "gemini-2.0-flash-lite",     // Lighter version
    "gemini-pro-latest",         // Pro alias
];

export async function POST(request) {
    try {
        const { prompt, context, type = "insights" } = await request.json();

        const apiKey = process.env.GEMINI_API_KEY;

        if (!apiKey) {
            console.error("GEMINI_API_KEY not found in environment");
            return NextResponse.json(
                { error: "Gemini API key not configured", success: false },
                { status: 500 }
            );
        }

        // Build the prompt based on type
        let systemPrompt = "";

        if (type === "insights") {
            systemPrompt = `You are a Quality Analytics AI Assistant for PROSync, a project management system.
Analyze the provided quality data and provide actionable insights.

Guidelines:
- Be concise and actionable
- Use bullet points for clarity
- Highlight critical issues first
- Provide specific recommendations
- Use emojis sparingly for visual appeal
- Format response in markdown

Data Context:
${JSON.stringify(context, null, 2)}

User Query: ${prompt}

Provide insights and recommendations:`;
        } else if (type === "report_summary") {
            systemPrompt = `You are a Quality Report Generator for PROSync.
Create a professional executive summary based on the provided data.

Data:
${JSON.stringify(context, null, 2)}

Generate a concise executive summary (max 200 words) with:
1. Key performance highlights
2. Areas of concern
3. Top recommendations

Use professional language and markdown formatting.`;
        } else if (type === "employee_analysis") {
            systemPrompt = `You are an HR Analytics AI for PROSync.
Analyze employee performance data and provide insights.

Employee Data:
${JSON.stringify(context, null, 2)}

Query: ${prompt}

Provide:
1. Performance assessment
2. Strengths identified
3. Areas for improvement
4. Recommendations for the manager

Be constructive and supportive in tone.`;
        } else if (type === "error_analysis") {
            systemPrompt = `You are a Quality Control AI for PROSync.
Analyze error patterns and provide root cause analysis.

Error Data:
${JSON.stringify(context, null, 2)}

Provide:
1. Error pattern analysis
2. Likely root causes
3. Prevention strategies
4. Process improvements

Be specific and actionable.`;
        } else {
            systemPrompt = `You are an AI assistant for PROSync project management.

Context: ${JSON.stringify(context, null, 2)}

Question: ${prompt}

Provide a helpful response.`;
        }

        // Try models in order until one works
        let lastError = null;

        for (const modelName of MODELS_TO_TRY) {
            try {
                console.log(`Trying Gemini model: ${modelName}`);

                const response = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                            contents: [{
                                parts: [{
                                    text: systemPrompt
                                }]
                            }],
                            generationConfig: {
                                temperature: 0.7,
                                maxOutputTokens: 1024,
                            }
                        })
                    }
                );

                if (response.ok) {
                    const data = await response.json();
                    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

                    if (text) {
                        console.log(`Success with model: ${modelName}`);
                        return NextResponse.json({
                            success: true,
                            response: text,
                            type,
                            model: modelName,
                        });
                    }
                } else {
                    const errorData = await response.json();
                    console.log(`Model ${modelName} failed:`, errorData.error?.message || response.status);
                    lastError = errorData.error?.message || `HTTP ${response.status}`;
                }
            } catch (modelError) {
                console.log(`Model ${modelName} error:`, modelError.message);
                lastError = modelError.message;
            }
        }

        // All models failed - return the last error
        console.error("All Gemini models failed. Last error:", lastError);
        return NextResponse.json(
            {
                error: "All Gemini models unavailable",
                details: lastError,
                success: false,
                suggestion: "Please verify your GEMINI_API_KEY is valid from https://makersuite.google.com/app/apikey"
            },
            { status: 500 }
        );

    } catch (error) {
        console.error("Gemini AI Error:", error.message, error.stack);
        return NextResponse.json(
            {
                error: "Failed to generate AI response",
                details: error.message,
                success: false
            },
            { status: 500 }
        );
    }
}

// Endpoint to list available models (for debugging)
export async function GET(request) {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        return NextResponse.json({
            error: "GEMINI_API_KEY not configured",
            setup: "Add GEMINI_API_KEY to your .env file from https://makersuite.google.com/app/apikey"
        }, { status: 500 });
    }

    try {
        // List available models
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
        );

        if (response.ok) {
            const data = await response.json();
            const generativeModels = data.models?.filter(m =>
                m.supportedGenerationMethods?.includes("generateContent")
            ) || [];

            return NextResponse.json({
                message: "Gemini AI API is ready",
                apiKeyValid: true,
                availableModels: generativeModels.map(m => ({
                    name: m.name,
                    displayName: m.displayName,
                })),
                modelsToTry: MODELS_TO_TRY,
            });
        } else {
            const errorData = await response.json();
            return NextResponse.json({
                error: "Failed to list models",
                details: errorData.error?.message,
                apiKeyValid: false,
                suggestion: "Your API key may be invalid. Get a new one from https://makersuite.google.com/app/apikey"
            }, { status: 500 });
        }
    } catch (error) {
        return NextResponse.json({
            error: "Failed to connect to Gemini API",
            details: error.message
        }, { status: 500 });
    }
}
