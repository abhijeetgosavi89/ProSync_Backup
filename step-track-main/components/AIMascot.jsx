"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import {
    MessageSquare, X, Send, Mic, MicOff, Volume2, VolumeX,
    Sparkles, Clock, GripVertical, Minimize2, Maximize2, Bot, Phone, PhoneOff
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";

// Local Storage Key
const POSITION_KEY = "probot_position";

const ANIMATION_STATES = {
    idle: "idle",
    listening: "listening",
    thinking: "thinking",
    speaking: "speaking",
    calling: "calling"
};

export default function AIMascot() {
    const user = useSelector((state) => state.user.user);

    // UI State
    const [isOpen, setIsOpen] = useState(false);
    const [isMinimized, setIsMinimized] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);

    // Chat State
    const [messages, setMessages] = useState([]);
    const [inputValue, setInputValue] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [animationState, setAnimationState] = useState(ANIMATION_STATES.idle);

    // Settings State
    const [settings, setSettings] = useState(null);
    const [isVoiceEnabled, setIsVoiceEnabled] = useState(false);

    // Voice Conversation State
    const [isVoiceMode, setIsVoiceMode] = useState(false); // Continuous voice mode
    const [isListening, setIsListening] = useState(false);
    const recognitionRef = useRef(null);
    const scrollRef = useRef(null);
    const synthRef = useRef(null);

    // Load saved position
    useEffect(() => {
        if (typeof window !== "undefined") {
            const saved = localStorage.getItem(POSITION_KEY);
            if (saved) {
                try {
                    setPosition(JSON.parse(saved));
                } catch (e) {
                    console.warn("Could not parse saved position");
                }
            } else {
                setPosition({
                    x: window.innerWidth - 100,
                    y: window.innerHeight - 120
                });
            }
        }
    }, []);

    // Save position on change
    useEffect(() => {
        if (position.x !== 0 || position.y !== 0) {
            localStorage.setItem(POSITION_KEY, JSON.stringify(position));
        }
    }, [position]);

    // Fetch AI Bot settings
    useEffect(() => {
        if (user?.token) {
            fetchSettings();
            addBotMessage(getMorningGreeting(), "greeting");
        }
    }, [user?.token]);

    // Auto-scroll
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (recognitionRef.current) {
                recognitionRef.current.stop();
            }
            if (synthRef.current) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);

    const fetchSettings = async () => {
        try {
            const response = await GetCall("ai-bot/settings", null, user?.token);
            console.log("Mascot settings response:", response);
            if (response?.data?.success && response?.data?.data) {
                setSettings(response.data.data);
            } else if (response?.data?.isEnabled !== undefined) {
                setSettings(response.data);
            } else if (response?.success && response?.data) {
                // Fallback
                setSettings(response.data);
            }
            // If settings fail to load, mascot still works (defaults to enabled)
        } catch (error) {
            console.warn("Could not fetch AI Bot settings, using defaults:", error.message);
            // Don't block mascot, just use defaults
        }
    };

    const getMorningGreeting = () => {
        const name = user?.name?.split(" ")[0] || "there";
        const hour = new Date().getHours();
        const timeGreet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
        return `${timeGreet}, ${name}! I'm PROSync Assistant. How can I help you today?`;
    };

    const addBotMessage = (text, type = "response") => {
        setMessages(prev => [...prev, {
            id: Date.now(),
            text,
            sender: "bot",
            type,
            timestamp: new Date()
        }]);
    };

    const addUserMessage = (text) => {
        setMessages(prev => [...prev, {
            id: Date.now(),
            text,
            sender: "user",
            timestamp: new Date()
        }]);
    };

    // Main send message handler
    const handleSendMessage = async (messageText) => {
        const query = messageText || inputValue.trim();
        if (!query || isLoading) return;

        setInputValue("");
        addUserMessage(query);
        setAnimationState(ANIMATION_STATES.thinking);
        setIsLoading(true);

        // Create a timeout promise (15 seconds max)
        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Request timed out")), 15000)
        );

        let shouldContinueVoice = isVoiceMode;

        try {
            const response = await Promise.race([
                PostCall("api/ai/chat", { query }, user?.token),
                timeoutPromise
            ]);

            console.log("AI Chat response:", response);
            const apiData = response?.data;

            if (apiData?.success || apiData?.data?.answer || apiData?.answer) {
                const answer = apiData.data?.answer || apiData.answer || "I processed your request.";
                setAnimationState(ANIMATION_STATES.speaking);
                addBotMessage(answer);

                // Use Browser TTS
                if (isVoiceEnabled || isVoiceMode) {
                    await speakText(answer);
                }
            } else {
                console.error("Invalid response format:", response);
                throw new Error("Invalid response");
            }
        } catch (error) {
            console.error("AI query error:", error);
            const errorMsg = error.message === "Request timed out"
                ? "Request timed out. Please try again."
                : "Sorry, I couldn't process that. Try asking about leaves, tasks, or deadlines.";
            addBotMessage(errorMsg);

            // Speak error in voice mode
            if (isVoiceMode) {
                await speakText(errorMsg);
            }
        } finally {
            setIsLoading(false);
            setAnimationState(ANIMATION_STATES.idle);

            // Continue listening in voice mode
            if (shouldContinueVoice && isVoiceMode) {
                // Add visual cue that bot is ready to listen again
                setTimeout(() => {
                    if (isVoiceMode && !isLoading) {
                        addBotMessage("🎤 Listening...", "system");
                        startListening();
                    }
                }, 1000);
            }
        }
    };

    // Text-to-Speech - supports browser, Google Cloud, and Unreal Speech
    const speakText = async (text) => {
        // Get voice engine from settings (default: browser)
        const voiceEngine = settings?.voice?.voiceEngine || 'browser';
        const selectedVoice = settings?.voice?.defaultVoice;

        // If Google Cloud or Unreal Speech, try backend TTS API first
        if (voiceEngine === 'google-cloud' || voiceEngine === 'unreal-speech' || voiceEngine === 'gemini-live') {
            try {
                const response = await PostCall("api/ai/tts/synthesize", {
                    text,
                    engine: voiceEngine === 'gemini-live' ? 'google-cloud' : voiceEngine,
                    voice: selectedVoice
                }, user?.token);

                console.log("TTS response:", response);
                const apiData = response?.data;

                // Handle audio from backend
                if (apiData?.success) {
                    if (apiData.audioBase64) {
                        // Play base64 audio (Google Cloud)
                        const audio = new Audio(`data:audio/mp3;base64,${apiData.audioBase64}`);
                        return new Promise((resolve) => {
                            audio.onended = () => {
                                setAnimationState(ANIMATION_STATES.idle);
                                resolve();
                            };
                            audio.onerror = () => {
                                console.warn("Audio playback failed, falling back to browser TTS");
                                speakWithBrowser(text).then(resolve);
                            };
                            audio.play().catch(() => speakWithBrowser(text).then(resolve));
                        });
                    } else if (apiData.audioUrl) {
                        // Play audio URL (Unreal Speech)
                        const audio = new Audio(apiData.audioUrl);
                        return new Promise((resolve) => {
                            audio.onended = () => {
                                setAnimationState(ANIMATION_STATES.idle);
                                resolve();
                            };
                            audio.onerror = () => speakWithBrowser(text).then(resolve);
                            audio.play().catch(() => speakWithBrowser(text).then(resolve));
                        });
                    } else if (apiData.fallback) {
                        // Backend says use browser
                        return speakWithBrowser(text);
                    }
                }
            } catch (error) {
                console.warn("Backend TTS failed, using browser:", error.message);
            }
        }

        // Default: Use browser TTS
        return speakWithBrowser(text);
    };

    // Browser-based TTS (fallback)
    const speakWithBrowser = (text) => {
        return new Promise((resolve) => {
            if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                const utterance = new SpeechSynthesisUtterance(text);
                utterance.rate = 0.95;
                utterance.pitch = 1.0;
                utterance.onend = () => {
                    setAnimationState(ANIMATION_STATES.idle);
                    resolve();
                };
                utterance.onerror = () => resolve();
                synthRef.current = utterance;
                window.speechSynthesis.speak(utterance);
            } else {
                resolve();
            }
        });
    };

    // Start listening for voice input
    const startListening = () => {
        if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
            toast.error("Voice not supported in this browser. Use Chrome or Edge.");
            return;
        }

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.continuous = false;
        recognitionRef.current.interimResults = false;
        recognitionRef.current.lang = 'en-US';

        recognitionRef.current.onstart = () => {
            setIsListening(true);
            setAnimationState(ANIMATION_STATES.listening);
        };

        recognitionRef.current.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            setIsListening(false);

            // Auto-send the message
            if (transcript.trim()) {
                handleSendMessage(transcript.trim());
            }
        };

        recognitionRef.current.onerror = (event) => {
            console.error("Speech error:", event.error);
            setIsListening(false);

            // Restart in voice mode if not a fatal error
            if (isVoiceMode && event.error !== 'not-allowed') {
                setTimeout(() => startListening(), 1000);
            } else {
                setAnimationState(ANIMATION_STATES.idle);
            }
        };

        recognitionRef.current.onend = () => {
            setIsListening(false);
        };

        try {
            recognitionRef.current.start();
        } catch (e) {
            console.error("Recognition start error:", e);
        }
    };

    // Stop listening
    const stopListening = () => {
        if (recognitionRef.current) {
            recognitionRef.current.stop();
        }
        setIsListening(false);
        setAnimationState(ANIMATION_STATES.idle);
    };

    // Toggle voice conversation mode (hands-free)
    const toggleVoiceMode = () => {
        if (isVoiceMode) {
            // End voice call
            setIsVoiceMode(false);
            stopListening();
            window.speechSynthesis.cancel();
            toast.info("Voice conversation ended");
        } else {
            // Start voice call
            setIsVoiceMode(true);
            setIsVoiceEnabled(true);
            setIsOpen(true);
            toast.success("Voice mode activated! Speak naturally.");
            addBotMessage("Voice mode activated. I'm listening...");
            startListening();
        }
    };

    // Single mic button toggle (for one-shot voice input)
    const toggleSingleVoiceInput = () => {
        if (isListening) {
            stopListening();
        } else {
            startListening();
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    };

    const handleDragEnd = (event, info) => {
        setIsDragging(false);
        setPosition({
            x: info.point.x - 40,
            y: info.point.y - 40
        });
    };

    // Get animation color based on state
    const getStateColor = () => {
        switch (animationState) {
            case ANIMATION_STATES.listening: return "ring-4 ring-green-400 ring-opacity-75 animate-pulse";
            case ANIMATION_STATES.thinking: return "ring-4 ring-yellow-400 ring-opacity-75 animate-pulse";
            case ANIMATION_STATES.speaking: return "ring-4 ring-blue-400 ring-opacity-75";
            case ANIMATION_STATES.calling: return "ring-4 ring-purple-400 ring-opacity-75 animate-pulse";
            default: return "";
        }
    };

    // Don't render if bot is disabled
    if (settings && !settings.isEnabled) return null;

    return (
        <div className="fixed inset-0 pointer-events-none z-[9999]">
            {/* Draggable Mascot Button */}
            <motion.div
                drag
                dragMomentum={false}
                dragElastic={0.1}
                onDragStart={() => setIsDragging(true)}
                onDragEnd={handleDragEnd}
                initial={false}
                animate={{
                    x: position.x,
                    y: position.y,
                    scale: isDragging ? 1.1 : 1
                }}
                className="absolute pointer-events-auto"
                style={{ touchAction: "none" }}
            >
                <motion.button
                    onClick={() => !isDragging && setIsOpen(!isOpen)}
                    className={`
                        relative w-20 h-20 rounded-2xl 
                        bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600
                        shadow-2xl shadow-violet-500/40
                        flex items-center justify-center
                        transition-all duration-300
                        hover:shadow-violet-500/60
                        ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}
                        ${getStateColor()}
                        ${isVoiceMode ? 'ring-4 ring-green-500 ring-opacity-100' : ''}
                    `}
                    whileHover={{ scale: isDragging ? 1.1 : 1.05 }}
                    whileTap={{ scale: 0.95 }}
                >
                    {/* Animated Bot Icon */}
                    <div className="relative">
                        <Bot
                            size={40}
                            className={`text-white ${animationState === ANIMATION_STATES.thinking ? 'animate-spin' : ''}`}
                        />
                        {/* Eyes that blink */}
                        {animationState === ANIMATION_STATES.listening && (
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="flex gap-3">
                                    <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                                    <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Status Indicator */}
                    <span className={`
                        absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white
                        ${isVoiceMode ? 'bg-green-500 animate-pulse' :
                            animationState === ANIMATION_STATES.listening ? 'bg-green-500 animate-pulse' :
                                animationState === ANIMATION_STATES.thinking ? 'bg-yellow-500 animate-pulse' :
                                    animationState === ANIMATION_STATES.speaking ? 'bg-blue-500 animate-pulse' :
                                        'bg-gray-400'}
                    `} />

                    {/* Drag Handle */}
                    <div className="absolute -top-1 -left-1 p-1 rounded-full bg-white/20 backdrop-blur-sm">
                        <GripVertical size={10} className="text-white/70" />
                    </div>

                    {/* Unread Badge */}
                    {messages.filter(m => m.sender === "bot" && !m.read).length > 0 && !isOpen && (
                        <span className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 rounded-full text-white text-xs flex items-center justify-center font-bold shadow-lg">
                            !
                        </span>
                    )}
                </motion.button>
            </motion.div>

            {/* Chat Window */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        className="fixed bottom-28 right-6 z-50 pointer-events-auto"
                        initial={{ opacity: 0, y: 30, scale: 0.9 }}
                        animate={{
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            height: isMinimized ? "auto" : "500px"
                        }}
                        exit={{ opacity: 0, y: 30, scale: 0.9 }}
                        transition={{ type: "spring", damping: 25, stiffness: 300 }}
                    >
                        <div className={`
                            w-[380px] rounded-2xl overflow-hidden
                            bg-slate-900/95 backdrop-blur-xl
                            border border-white/10
                            shadow-2xl shadow-violet-500/20
                            flex flex-col
                            ${isMinimized ? 'h-auto' : 'h-[500px]'}
                        `}>
                            {/* Header */}
                            <div className={`p-4 flex items-center justify-between backdrop-blur-sm ${isVoiceMode ? 'bg-gradient-to-r from-green-600/90 to-emerald-600/90' : 'bg-gradient-to-r from-violet-600/90 to-purple-600/90'}`}>
                                <div className="flex items-center gap-3">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center backdrop-blur-sm ${isVoiceMode ? 'bg-green-500/30' : 'bg-white/20'}`}>
                                        {isVoiceMode ? <Phone className="text-white" size={22} /> : <Bot className="text-white" size={22} />}
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-white text-sm">
                                            {isVoiceMode ? "Voice Conversation" : "PROSync Assistant"}
                                        </h3>
                                        <p className="text-[10px] text-white/70 flex items-center gap-1">
                                            {animationState === ANIMATION_STATES.thinking ? (
                                                <><Clock size={10} className="animate-spin" /> Thinking...</>
                                            ) : animationState === ANIMATION_STATES.listening ? (
                                                <><Mic size={10} className="animate-pulse" /> Listening...</>
                                            ) : animationState === ANIMATION_STATES.speaking ? (
                                                <><Volume2 size={10} /> Speaking...</>
                                            ) : isVoiceMode ? (
                                                <><Sparkles size={10} /> Say something...</>
                                            ) : (
                                                <><Sparkles size={10} /> Ready to help</>
                                            )}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1">
                                    {/* Voice Call Toggle */}
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className={`h-8 w-8 ${isVoiceMode ? 'text-white bg-red-500/50 hover:bg-red-500/70' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
                                        onClick={toggleVoiceMode}
                                        title={isVoiceMode ? "End Voice Call" : "Start Voice Call"}
                                    >
                                        {isVoiceMode ? <PhoneOff size={16} /> : <Phone size={16} />}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10"
                                        onClick={() => setIsVoiceEnabled(!isVoiceEnabled)}
                                        title={isVoiceEnabled ? "Disable Voice Output" : "Enable Voice Output"}
                                    >
                                        {isVoiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10"
                                        onClick={() => setIsMinimized(!isMinimized)}
                                    >
                                        {isMinimized ? <Maximize2 size={16} /> : <Minimize2 size={16} />}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10"
                                        onClick={() => { setIsOpen(false); if (isVoiceMode) toggleVoiceMode(); }}
                                    >
                                        <X size={16} />
                                    </Button>
                                </div>
                            </div>

                            {/* Messages */}
                            {!isMinimized && (
                                <>
                                    <ScrollArea className="flex-1 p-4" ref={scrollRef}>
                                        <div className="space-y-4">
                                            {messages.length === 0 && (
                                                <div className="text-center py-12">
                                                    <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-violet-500/20 to-purple-500/20 flex items-center justify-center">
                                                        <Sparkles className="text-violet-400" size={32} />
                                                    </div>
                                                    <p className="text-white/80 font-medium">Hi! I'm your AI assistant.</p>
                                                    <p className="text-white/50 text-sm mt-1">Ask me anything or start a voice call!</p>
                                                    <div className="flex flex-wrap gap-2 mt-4 justify-center">
                                                        {["How many tasks today?", "Show my pending work", "Help me with something"].map((q) => (
                                                            <button
                                                                key={q}
                                                                onClick={() => handleSendMessage(q)}
                                                                className="text-xs px-3 py-1.5 rounded-full bg-violet-500/20 text-violet-300 hover:bg-violet-500/30 transition-colors"
                                                            >
                                                                {q}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                            {messages.map((msg) => (
                                                <motion.div
                                                    key={msg.id}
                                                    initial={{ opacity: 0, y: 10 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                                                >
                                                    <div className={`
                                                        max-w-[85%] rounded-2xl px-4 py-2.5
                                                        ${msg.sender === "user"
                                                            ? "bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-br-sm"
                                                            : "bg-white/10 text-white/90 rounded-bl-sm backdrop-blur-sm"
                                                        }
                                                    `}>
                                                        <p className="text-sm leading-relaxed">{msg.text}</p>
                                                        <p className={`text-[10px] mt-1 ${msg.sender === "user" ? "text-white/50" : "text-white/40"}`}>
                                                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                        </p>
                                                    </div>
                                                </motion.div>
                                            ))}
                                            {isLoading && (
                                                <div className="flex justify-start">
                                                    <div className="bg-white/10 rounded-2xl rounded-bl-sm px-4 py-3 backdrop-blur-sm">
                                                        <div className="flex gap-1.5">
                                                            <span className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                                                            <span className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                                                            <span className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </ScrollArea>

                                    {/* Input - Different for Voice Mode */}
                                    <div className="p-4 border-t border-white/10 bg-black/20">
                                        {isVoiceMode ? (
                                            <div className="flex flex-col items-center gap-3">
                                                <div className={`w-16 h-16 rounded-full flex items-center justify-center ${isListening ? 'bg-green-500 animate-pulse' : 'bg-white/10'}`}>
                                                    <Mic size={32} className={isListening ? 'text-white' : 'text-white/50'} />
                                                </div>
                                                <p className="text-white/50 text-xs">
                                                    {isListening ? "Listening... speak now" : "Processing..."}
                                                </p>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={toggleVoiceMode}
                                                    className="text-red-400 border-red-400/50 hover:bg-red-500/20"
                                                >
                                                    <PhoneOff size={14} className="mr-2" /> End Call
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="flex gap-2">
                                                <Button
                                                    variant={isListening ? "destructive" : "outline"}
                                                    size="icon"
                                                    onClick={toggleSingleVoiceInput}
                                                    className={`
                                                        h-10 w-10 shrink-0 rounded-xl
                                                        ${isListening
                                                            ? "bg-red-500 hover:bg-red-600 border-0 animate-pulse"
                                                            : "bg-white/5 border-white/10 hover:bg-white/10 text-white/70 hover:text-white"
                                                        }
                                                    `}
                                                >
                                                    {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                                                </Button>
                                                <Input
                                                    value={inputValue}
                                                    onChange={(e) => setInputValue(e.target.value)}
                                                    onKeyPress={handleKeyPress}
                                                    placeholder="Type or click mic..."
                                                    className="flex-1 h-10 rounded-xl bg-white/5 border-white/10 text-white placeholder:text-white/40 focus-visible:ring-violet-500"
                                                    disabled={isLoading || isListening}
                                                />
                                                <Button
                                                    onClick={() => handleSendMessage()}
                                                    disabled={!inputValue.trim() || isLoading}
                                                    className="h-10 w-10 shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500"
                                                >
                                                    <Send size={18} />
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
