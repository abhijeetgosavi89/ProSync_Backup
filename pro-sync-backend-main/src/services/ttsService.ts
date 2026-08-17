// TTS Service - Text-to-Speech with multiple engine support
// Supports: Browser (frontend), Google Cloud, Unreal Speech

import { TextToSpeechClient } from '@google-cloud/text-to-speech';

// Google Cloud TTS Client (initialized only if credentials exist)
let googleTTSClient: TextToSpeechClient | null = null;
let useApiKeyMode = false;  // If true, use REST API with API key instead of SDK

interface TTSOptions {
    voice?: string;
    speed?: number;  // 0.5 to 2.0
    pitch?: number;  // -20 to 20
}

interface TTSResult {
    audioContent: Buffer | null;
    audioUrl?: string;
    engine: 'google-cloud' | 'unreal-speech' | 'browser';
    success: boolean;
    error?: string;
    charactersUsed?: number;
}

/**
 * Initialize Google Cloud TTS
 * Supports 3 methods:
 * 1. GOOGLE_CLOUD_API_KEY - Simple API key (easiest!)
 * 2. GOOGLE_CLOUD_CREDENTIALS_JSON - Service account JSON string
 * 3. GOOGLE_APPLICATION_CREDENTIALS - Path to service account file
 */
export function initGoogleTTS(): boolean {
    try {
        // Method 1: API Key (simplest - no service account needed!)
        const apiKey = process.env.GOOGLE_CLOUD_API_KEY;
        if (apiKey) {
            useApiKeyMode = true;
            console.log('✅ Google Cloud TTS initialized with API Key');
            return true;
        }

        // Method 2: JSON credentials string
        const credentialsJson = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
        if (credentialsJson) {
            googleTTSClient = new TextToSpeechClient({
                credentials: JSON.parse(credentialsJson)
            });
            console.log('✅ Google Cloud TTS initialized from JSON credentials');
            return true;
        }

        // Method 3: File path to credentials
        const credentialsFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
        if (credentialsFile) {
            googleTTSClient = new TextToSpeechClient();
            console.log('✅ Google Cloud TTS initialized from file credentials');
            return true;
        }

        console.log('⚠️ Google Cloud TTS not configured. Add GOOGLE_CLOUD_API_KEY to .env');
        return false;
    } catch (error: any) {
        console.error('❌ Failed to initialize Google Cloud TTS:', error.message);
        return false;
    }
}

/**
 * Synthesize using REST API with API key (simpler than SDK)
 */
async function synthesizeWithApiKey(text: string, options: TTSOptions = {}): Promise<TTSResult> {
    const apiKey = process.env.GOOGLE_CLOUD_API_KEY;
    if (!apiKey) {
        return { audioContent: null, engine: 'google-cloud', success: false, error: 'API key not found' };
    }

    try {
        const response = await fetch(
            `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    input: { text },
                    voice: {
                        languageCode: 'en-US',
                        name: options.voice || 'en-US-Neural2-F'
                    },
                    audioConfig: {
                        audioEncoding: 'MP3',
                        speakingRate: options.speed || 1.0,
                        pitch: options.pitch || 0
                    }
                })
            }
        );

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error?.message || `HTTP ${response.status}`);
        }

        const data = await response.json();
        const audioBuffer = Buffer.from(data.audioContent, 'base64');

        return {
            audioContent: audioBuffer,
            engine: 'google-cloud',
            success: true,
            charactersUsed: text.length
        };
    } catch (error: any) {
        console.error('Google Cloud TTS API error:', error.message);
        return { audioContent: null, engine: 'google-cloud', success: false, error: error.message };
    }
}

/**
 * Convert text to speech using Google Cloud TTS
 * FREE TIER: 4M standard chars/month, 1M WaveNet chars/month
 */
export async function synthesizeWithGoogleCloud(
    text: string,
    options: TTSOptions = {}
): Promise<TTSResult> {
    // Use API key method if configured (simpler!)
    if (useApiKeyMode) {
        return synthesizeWithApiKey(text, options);
    }

    // Use SDK method with service account
    if (!googleTTSClient) {
        return {
            audioContent: null,
            engine: 'google-cloud',
            success: false,
            error: 'Google Cloud TTS not initialized. Add GOOGLE_CLOUD_API_KEY to .env'
        };
    }

    try {
        const request = {
            input: { text },
            voice: {
                languageCode: 'en-US',
                name: options.voice || 'en-US-Neural2-F', // Neural2 voices are natural
                ssmlGender: 'FEMALE' as const
            },
            audioConfig: {
                audioEncoding: 'MP3' as const,
                speakingRate: options.speed || 1.0,
                pitch: options.pitch || 0
            }
        };

        const [response] = await googleTTSClient.synthesizeSpeech(request);

        return {
            audioContent: response.audioContent as Buffer,
            engine: 'google-cloud',
            success: true,
            charactersUsed: text.length
        };
    } catch (error: any) {
        console.error('Google Cloud TTS error:', error.message);
        return {
            audioContent: null,
            engine: 'google-cloud',
            success: false,
            error: error.message
        };
    }
}

/**
 * Convert text to speech using Unreal Speech API
 * FREE TIER: 250,000 chars/month
 * Docs: https://docs.unrealspeech.com
 */
export async function synthesizeWithUnrealSpeech(
    text: string,
    options: TTSOptions = {}
): Promise<TTSResult> {
    const apiKey = process.env.UNREAL_SPEECH_API_KEY;

    if (!apiKey) {
        return {
            audioContent: null,
            engine: 'unreal-speech',
            success: false,
            error: 'UNREAL_SPEECH_API_KEY not found in environment'
        };
    }

    try {
        // Available voices: Scarlett, Liv, Dan, Will, Amy
        const voice = options.voice || 'Scarlett';

        const response = await fetch('https://api.v7.unrealspeech.com/speech', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                Text: text,
                VoiceId: voice,
                Bitrate: '192k',
                Speed: options.speed || 0,  // -1.0 to 1.0
                Pitch: options.pitch || 1.0,
                TimestampType: 'word'
            })
        });

        if (!response.ok) {
            throw new Error(`Unreal Speech API error: ${response.status}`);
        }

        const data = await response.json();

        return {
            audioContent: null,
            audioUrl: data.OutputUri,  // Returns URL instead of buffer
            engine: 'unreal-speech',
            success: true,
            charactersUsed: text.length
        };
    } catch (error: any) {
        console.error('Unreal Speech error:', error.message);
        return {
            audioContent: null,
            engine: 'unreal-speech',
            success: false,
            error: error.message
        };
    }
}

/**
 * Get available voices for each engine
 */
export function getAvailableVoices() {
    return {
        browser: [
            { id: 'default', name: 'System Default', lang: 'en' }
        ],
        'google-cloud': [
            { id: 'en-US-Neural2-F', name: 'Neural2 Female (Recommended)', lang: 'en-US' },
            { id: 'en-US-Neural2-D', name: 'Neural2 Male', lang: 'en-US' },
            { id: 'en-US-Wavenet-F', name: 'WaveNet Female (Premium)', lang: 'en-US' },
            { id: 'en-US-Wavenet-D', name: 'WaveNet Male (Premium)', lang: 'en-US' },
            { id: 'en-GB-Neural2-B', name: 'British Male', lang: 'en-GB' },
            { id: 'en-GB-Neural2-A', name: 'British Female', lang: 'en-GB' },
            { id: 'en-AU-Neural2-A', name: 'Australian Female', lang: 'en-AU' }
        ],
        'unreal-speech': [
            { id: 'Scarlett', name: 'Scarlett (Female)', lang: 'en-US' },
            { id: 'Liv', name: 'Liv (Female)', lang: 'en-US' },
            { id: 'Amy', name: 'Amy (Female)', lang: 'en-US' },
            { id: 'Dan', name: 'Dan (Male)', lang: 'en-US' },
            { id: 'Will', name: 'Will (Male)', lang: 'en-US' }
        ]
    };
}

/**
 * Main TTS function - tries primary engine, falls back to alternatives
 */
export async function synthesizeSpeech(
    text: string,
    engine: 'browser' | 'google-cloud' | 'unreal-speech' = 'browser',
    options: TTSOptions = {}
): Promise<TTSResult> {
    // Browser TTS is handled on frontend, just return success
    if (engine === 'browser') {
        return {
            audioContent: null,
            engine: 'browser',
            success: true,
            charactersUsed: text.length
        };
    }

    // Try Google Cloud TTS
    if (engine === 'google-cloud') {
        const result = await synthesizeWithGoogleCloud(text, options);
        if (result.success) return result;

        // Fallback to Unreal Speech
        console.log('Falling back to Unreal Speech...');
        return synthesizeWithUnrealSpeech(text, options);
    }

    // Try Unreal Speech
    if (engine === 'unreal-speech') {
        const result = await synthesizeWithUnrealSpeech(text, options);
        if (result.success) return result;

        // Fallback to browser
        return {
            audioContent: null,
            engine: 'browser',
            success: true,
            error: 'Falling back to browser TTS',
            charactersUsed: text.length
        };
    }

    return {
        audioContent: null,
        engine: 'browser',
        success: false,
        error: 'Unknown engine specified'
    };
}

export default {
    initGoogleTTS,
    synthesizeSpeech,
    synthesizeWithGoogleCloud,
    synthesizeWithUnrealSpeech,
    getAvailableVoices
};
