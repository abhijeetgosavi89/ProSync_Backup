"use client";

import { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import {
    Bot, Mic, MessageSquare, HelpCircle, Shield, Settings2, Volume2,
    Plus, Trash2, Edit2, Save, RefreshCw, Play, Eye, EyeOff,
    Sparkles, Brain, Clock, AlertTriangle, Cpu
} from "lucide-react";
import isAuth from "@/components/hooksandhoc/IsAuth";
import AiModelSettings from "./components/AiModelSettings";

function AIBotSettingsPage() {
    const user = useSelector((state) => state.user.user);
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // FAQ Dialog State
    const [faqDialogOpen, setFaqDialogOpen] = useState(false);
    const [editingFaq, setEditingFaq] = useState(null);
    const [faqForm, setFaqForm] = useState({ question: "", answer: "", category: "General", keywords: "" });

    // Category Dialog State
    const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
    const [categoryForm, setCategoryForm] = useState({ name: "", description: "", priority: "medium" });

    useEffect(() => {
        if (user?.token) {
            fetchSettings();
        }
    }, [user?.token]);

    const fetchSettings = async () => {
        try {
            setLoading(true);
            const response = await GetCall("ai-bot/settings", null, user?.token);
            console.log("AI Bot Settings API Response:", response);

            // Handle different response formats
            // Axios returns data in response.data
            const apiData = response?.data;

            if (apiData?.success && apiData?.data) {
                setSettings(apiData.data);
            } else if (apiData?.data?.success && apiData?.data?.data) {
                // Nested response format
                setSettings(apiData.data.data);
            } else if (apiData?.isEnabled !== undefined) {
                // Direct settings object
                setSettings(apiData);
            } else if (response?.success && response?.data) {
                // Fallback for different interceptors
                setSettings(response.data);
            } else {
                console.error("Unexpected response format:", response);
                toast.error("Unexpected response format from server");
            }
        } catch (error) {
            console.error("Error fetching AI Bot settings:", error);
            toast.error(`Failed to load AI Bot settings: ${error.message || 'Unknown error'}`);
        } finally {
            setLoading(false);
        }
    };

    const saveSettings = async () => {
        if (!settings) {
            toast.error("Settings not loaded yet. Please wait.");
            return;
        }
        console.log("=== Saving AI Bot Settings ===");
        console.log("Voice Engine:", settings?.voice?.voiceEngine);
        console.log("Full Settings:", settings);

        try {
            setSaving(true);
            const response = await PutCall("ai-bot/settings", settings, user?.token);
            console.log("Save Response:", response);

            // Axios response structure
            const apiData = response?.data;

            if (apiData?.success) {
                const voiceEngine = settings?.voice?.voiceEngine || 'browser';
                const engineNames = {
                    'browser': 'Browser Hybrid',
                    'google-cloud': 'Google Cloud TTS',
                    'unreal-speech': 'Unreal Speech',
                    'gemini-live': 'Gemini Live API'
                };
                const msg = `✅ Settings saved! Voice: ${engineNames[voiceEngine] || voiceEngine}`;
                console.log("Toast message:", msg);
                toast.success(msg);
                setSettings(apiData.data);
            } else {
                console.error("Save failed:", response);
                toast.error(apiData?.message || "Failed to save settings");
            }
        } catch (error) {
            console.error("Error saving settings:", error);
            toast.error("Failed to save settings: " + (error.message || 'Unknown error'));
        } finally {
            setSaving(false);
        }
    };

    const toggleBot = async (enabled) => {
        try {
            const response = await PostCall("ai-bot/toggle", { isEnabled: enabled }, user?.token);
            const apiData = response?.data;
            if (apiData?.success) {
                setSettings(prev => ({ ...prev, isEnabled: enabled }));
                toast.success(enabled ? "AI Bot enabled" : "AI Bot disabled");
            }
        } catch (error) {
            toast.error("Failed to toggle AI Bot");
        }
    };



    const testVoice = async (engine) => {
        try {
            const text = "Hello! This is a test of the voice system.";
            toast.info(`Testing ${engine} voice...`);

            const response = await PostCall("api/ai/tts/synthesize", {
                text,
                engine,
                speed: 1.0,
                pitch: 0
            }, user?.token);

            const apiData = response?.data;

            if (apiData?.success) {
                if (apiData.audioBase64) {
                    const audio = new Audio(`data:audio/mp3;base64,${apiData.audioBase64}`);
                    audio.play();
                } else if (apiData.audioUrl) {
                    const audio = new Audio(apiData.audioUrl);
                    audio.play();
                } else if (apiData.fallback) {
                    // Browser TTS fallback
                    const utterance = new SpeechSynthesisUtterance(text);
                    window.speechSynthesis.speak(utterance);
                }
                toast.success("Playing test audio...");
            } else {
                toast.error("Failed to generate test audio");
            }
        } catch (error) {
            console.error("Test voice error:", error);
            toast.error("Failed to test voice");
        }
    };

    const updateVoiceEngine = (engine) => {
        setSettings(prev => {
            if (!prev) return prev;
            return {
                ...prev,
                voice: { ...(prev.voice || {}), voiceEngine: engine }
            };
        });
    };

    // FAQ Management
    const saveFaq = async () => {
        try {
            const keywords = faqForm.keywords.split(",").map(k => k.trim()).filter(k => k);
            if (editingFaq) {
                await PutCall(`ai-bot/faq/${editingFaq._id}`, { ...faqForm, keywords }, user?.token);
            } else {
                await PostCall("ai-bot/faq", { ...faqForm, keywords }, user?.token);
            }
            // Response handling logic is loose here because PostCall rejection handles errors
            // But we assume success if no error was thrown
            toast.success(editingFaq ? "FAQ updated" : "FAQ added");
            setFaqDialogOpen(false);
            setEditingFaq(null);
            setFaqForm({ question: "", answer: "", category: "General", keywords: "" });
            fetchSettings();
        } catch (error) {
            toast.error("Failed to save FAQ");
        }
    };

    const deleteFaq = async (id) => {
        try {
            await DeleteCall(`ai-bot/faq/${id}`, null, user?.token);
            toast.success("FAQ deleted");
            fetchSettings();
        } catch (error) {
            toast.error("Failed to delete FAQ");
        }
    };

    // Category Management
    const saveCategory = async () => {
        try {
            await PostCall("ai-bot/helpdesk/category", categoryForm, user?.token);
            toast.success("Category added");
            setCategoryDialogOpen(false);
            setCategoryForm({ name: "", description: "", priority: "medium" });
            fetchSettings();
        } catch (error) {
            toast.error("Failed to add category");
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[70vh]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (!settings) {
        return (
            <div className="flex flex-col items-center justify-center h-[70vh] gap-4">
                <AlertTriangle size={48} className="text-yellow-500" />
                <p className="text-muted-foreground">Failed to load AI Bot settings</p>
                <Button onClick={fetchSettings}>
                    <RefreshCw className="mr-2" size={16} /> Retry
                </Button>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white">
                        <Bot size={28} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold">PROSync Companion</h1>
                        <p className="text-muted-foreground">Configure your AI assistant</p>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <Label>AI Bot</Label>
                        <Switch
                            checked={settings?.isEnabled}
                            onCheckedChange={toggleBot}
                        />
                    </div>
                    <Button onClick={saveSettings} disabled={saving}>
                        {saving ? <RefreshCw className="animate-spin mr-2" size={16} /> : <Save className="mr-2" size={16} />}
                        Save Changes
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="general" className="w-full">
                <TabsList className="grid w-full grid-cols-6 lg:w-[720px]">
                    <TabsTrigger value="general" className="flex items-center gap-2">
                        <Settings2 size={16} /> General
                    </TabsTrigger>
                    <TabsTrigger value="models" className="flex items-center gap-2">
                        <Cpu size={16} /> Models
                    </TabsTrigger>
                    <TabsTrigger value="voice" className="flex items-center gap-2">
                        <Mic size={16} /> Voice
                    </TabsTrigger>
                    <TabsTrigger value="helpdesk" className="flex items-center gap-2">
                        <HelpCircle size={16} /> Help Desk
                    </TabsTrigger>
                    <TabsTrigger value="faq" className="flex items-center gap-2">
                        <Brain size={16} /> Knowledge
                    </TabsTrigger>
                    <TabsTrigger value="access" className="flex items-center gap-2">
                        <Shield size={16} /> Access
                    </TabsTrigger>
                </TabsList>

                {/* Models, limits and image settings. Extracted into its own
                    component because it owns its data (the live OpenRouter
                    catalogue) rather than reading from the settings blob. */}
                <TabsContent value="models" className="space-y-6 mt-6">
                    <AiModelSettings settings={settings} setSettings={setSettings} token={user?.token} />
                </TabsContent>

                {/* General Tab */}
                <TabsContent value="general" className="space-y-6 mt-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Mascot Settings */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Sparkles size={20} /> Mascot Settings
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <Label>Avatar Type</Label>
                                    <Select
                                        value={settings?.mascot?.avatarType || "lottie"}
                                        onValueChange={(v) => setSettings(prev => ({
                                            ...prev,
                                            mascot: { ...prev.mascot, avatarType: v }
                                        }))}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="lottie">Lottie Animation</SelectItem>
                                            <SelectItem value="png">Static PNG</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>Position</Label>
                                    <Select
                                        value={settings?.mascot?.position || "bottom-right"}
                                        onValueChange={(v) => setSettings(prev => ({
                                            ...prev,
                                            mascot: { ...prev.mascot, position: v }
                                        }))}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="bottom-right">Bottom Right</SelectItem>
                                            <SelectItem value="bottom-left">Bottom Left</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Proactive Messages */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <MessageSquare size={20} /> Proactive Messages
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {[
                                    { key: "morningGreeting", label: "Morning Greeting" },
                                    { key: "deadlineWatch", label: "Deadline Alerts" },
                                    { key: "breakReminder", label: "Break Reminders" },
                                    { key: "endOfDaySummary", label: "End-of-Day Summary" },
                                    { key: "errorAlert", label: "Error Notifications" }
                                ].map(({ key, label }) => (
                                    <div key={key} className="flex items-center justify-between">
                                        <Label>{label}</Label>
                                        <Switch
                                            checked={settings?.proactive?.[key]}
                                            onCheckedChange={(v) => setSettings(prev => ({
                                                ...prev,
                                                proactive: { ...prev.proactive, [key]: v }
                                            }))}
                                        />
                                    </div>
                                ))}
                                <Separator />
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Shift Start</Label>
                                        <Input
                                            type="time"
                                            value={settings?.proactive?.shiftStart || "08:45"}
                                            onChange={(e) => setSettings(prev => ({
                                                ...prev,
                                                proactive: { ...prev.proactive, shiftStart: e.target.value }
                                            }))}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Shift End</Label>
                                        <Input
                                            type="time"
                                            value={settings?.proactive?.shiftEnd || "18:15"}
                                            onChange={(e) => setSettings(prev => ({
                                                ...prev,
                                                proactive: { ...prev.proactive, shiftEnd: e.target.value }
                                            }))}
                                        />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                {/* Voice Tab */}
                <TabsContent value="voice" className="space-y-6 mt-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Volume2 size={20} /> Voice Engine Selection
                            </CardTitle>
                            <CardDescription>Select which voice technology to use for the AI assistant</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {/* Option A - Browser (Free) */}
                                <Card
                                    className={`cursor-pointer transition-all border-2 ${settings?.voice?.voiceEngine === "browser" || !settings?.voice?.voiceEngine ? "ring-2 ring-primary border-primary" : "hover:bg-muted/50 border-transparent"}`}
                                    onClick={() => {
                                        updateVoiceEngine("browser");
                                        toast.info("Browser Hybrid selected - click Save to apply");
                                    }}
                                >
                                    <CardContent className="p-4 text-center relative group">
                                        <Badge variant="secondary" className="mb-2">FREE</Badge>
                                        <h3 className="font-semibold">Browser Hybrid</h3>
                                        <p className="text-xs text-muted-foreground mt-1">Web Speech API</p>
                                        <p className="text-xs text-muted-foreground">⭐⭐⭐ Realism</p>
                                        <Button
                                            size="icon"
                                            variant="secondary"
                                            className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                testVoice('browser');
                                            }}
                                        >
                                            <Play size={14} />
                                        </Button>
                                    </CardContent>
                                </Card>

                                {/* Option B - Google Cloud TTS */}
                                <Card
                                    className={`cursor-pointer transition-all border-2 ${settings?.voice?.voiceEngine === "google-cloud" ? "ring-2 ring-primary border-primary" : "hover:bg-muted/50 border-transparent"}`}
                                    onClick={() => {
                                        updateVoiceEngine("google-cloud");
                                        toast.info("Google Cloud TTS selected - click Save to apply");
                                    }}
                                >
                                    <CardContent className="p-4 text-center relative group">
                                        <Badge variant="destructive" className="mb-2">PREMIUM</Badge>
                                        <h3 className="font-semibold">Google Cloud TTS</h3>
                                        <p className="text-xs text-muted-foreground mt-1">Neural2 Voices</p>
                                        <p className="text-xs text-muted-foreground">⭐⭐⭐⭐⭐ Realism</p>
                                        <Button
                                            size="icon"
                                            variant="secondary"
                                            className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                testVoice('google-cloud');
                                            }}
                                        >
                                            <Play size={14} />
                                        </Button>
                                    </CardContent>
                                </Card>

                                {/* Option C - Unreal Speech */}
                                <Card
                                    className={`cursor-pointer transition-all border-2 ${settings?.voice?.voiceEngine === "unreal-speech" ? "ring-2 ring-primary border-primary" : "hover:bg-muted/50 border-transparent"}`}
                                    onClick={() => {
                                        updateVoiceEngine("unreal-speech");
                                        toast.info("Unreal Speech selected - click Save to apply");
                                    }}
                                >
                                    <CardContent className="p-4 text-center relative group">
                                        <Badge variant="outline" className="mb-2 border-green-500 text-green-500">FREE + REALISTIC</Badge>
                                        <h3 className="font-semibold">Unreal Speech</h3>
                                        <p className="text-xs text-muted-foreground mt-1">250K chars/mo free</p>
                                        <p className="text-xs text-muted-foreground">⭐⭐⭐⭐ Realism</p>
                                        <Button
                                            size="icon"
                                            variant="secondary"
                                            className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                testVoice('unreal-speech');
                                            }}
                                        >
                                            <Play size={14} />
                                        </Button>
                                    </CardContent>
                                </Card>
                            </div>

                            <Separator />

                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <Label>Fallback to Text Chat</Label>
                                    <Switch
                                        checked={settings?.voice?.fallbackToText}
                                        onCheckedChange={(v) => setSettings(prev => ({
                                            ...prev,
                                            voice: { ...prev.voice, fallbackToText: v }
                                        }))}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Personality: {settings?.voice?.personalityLevel || 50}% Friendly</Label>
                                    <Slider
                                        value={[settings?.voice?.personalityLevel || 50]}
                                        onValueChange={([v]) => setSettings(prev => ({
                                            ...prev,
                                            voice: { ...prev.voice, personalityLevel: v }
                                        }))}
                                        max={100}
                                        step={10}
                                    />
                                    <div className="flex justify-between text-xs text-muted-foreground">
                                        <span>Formal</span>
                                        <span>Friendly</span>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Help Desk Tab */}
                <TabsContent value="helpdesk" className="space-y-6 mt-6">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Help Desk Categories</CardTitle>
                                <CardDescription>Configure ticket categories and auto-assignment</CardDescription>
                            </div>
                            <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm"><Plus size={16} className="mr-1" /> Add Category</Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Add Help Desk Category</DialogTitle>
                                    </DialogHeader>
                                    <div className="space-y-4">
                                        <div className="space-y-2">
                                            <Label>Category Name</Label>
                                            <Input
                                                value={categoryForm.name}
                                                onChange={(e) => setCategoryForm(prev => ({ ...prev, name: e.target.value }))}
                                                placeholder="e.g., IT Support"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Description</Label>
                                            <Input
                                                value={categoryForm.description}
                                                onChange={(e) => setCategoryForm(prev => ({ ...prev, description: e.target.value }))}
                                                placeholder="Technical issues, login problems"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Priority</Label>
                                            <Select
                                                value={categoryForm.priority}
                                                onValueChange={(v) => setCategoryForm(prev => ({ ...prev, priority: v }))}
                                            >
                                                <SelectTrigger><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="low">Low</SelectItem>
                                                    <SelectItem value="medium">Medium</SelectItem>
                                                    <SelectItem value="high">High</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <DialogFooter>
                                        <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                                        <Button onClick={saveCategory}>Save Category</Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Category</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead>Priority</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {settings?.helpDesk?.categories?.map((cat, i) => (
                                        <TableRow key={i}>
                                            <TableCell className="font-medium">{cat.name}</TableCell>
                                            <TableCell className="text-muted-foreground">{cat.description}</TableCell>
                                            <TableCell>
                                                <Badge variant={cat.priority === "high" ? "destructive" : cat.priority === "medium" ? "default" : "secondary"}>
                                                    {cat.priority}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={cat.isActive ? "outline" : "secondary"}>
                                                    {cat.isActive ? "Active" : "Inactive"}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* FAQ/Knowledge Tab */}
                <TabsContent value="faq" className="space-y-6 mt-6">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Knowledge Base (FAQ)</CardTitle>
                                <CardDescription>Train the bot with frequently asked questions</CardDescription>
                            </div>
                            <Dialog open={faqDialogOpen} onOpenChange={setFaqDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" onClick={() => { setEditingFaq(null); setFaqForm({ question: "", answer: "", category: "General", keywords: "" }); }}>
                                        <Plus size={16} className="mr-1" /> Add FAQ
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="max-w-lg">
                                    <DialogHeader>
                                        <DialogTitle>{editingFaq ? "Edit FAQ" : "Add FAQ Entry"}</DialogTitle>
                                    </DialogHeader>
                                    <div className="space-y-4">
                                        <div className="space-y-2">
                                            <Label>Question</Label>
                                            <Input
                                                value={faqForm.question}
                                                onChange={(e) => setFaqForm(prev => ({ ...prev, question: e.target.value }))}
                                                placeholder="How do I apply for leave?"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Answer</Label>
                                            <Textarea
                                                value={faqForm.answer}
                                                onChange={(e) => setFaqForm(prev => ({ ...prev, answer: e.target.value }))}
                                                placeholder="To apply for leave, go to..."
                                                rows={4}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Category</Label>
                                            <Input
                                                value={faqForm.category}
                                                onChange={(e) => setFaqForm(prev => ({ ...prev, category: e.target.value }))}
                                                placeholder="General"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Keywords (comma-separated)</Label>
                                            <Input
                                                value={faqForm.keywords}
                                                onChange={(e) => setFaqForm(prev => ({ ...prev, keywords: e.target.value }))}
                                                placeholder="leave, vacation, holiday"
                                            />
                                        </div>
                                    </div>
                                    <DialogFooter>
                                        <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                                        <Button onClick={saveFaq}>Save FAQ</Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                <div className="space-y-3">
                                    {settings?.faq?.length === 0 && (
                                        <div className="text-center py-8 text-muted-foreground">
                                            <Brain size={48} className="mx-auto mb-2 opacity-50" />
                                            <p>No FAQ entries yet. Add some to train your bot!</p>
                                        </div>
                                    )}
                                    {settings?.faq?.map((faq, i) => (
                                        <Card key={faq._id || i} className="p-4">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <Badge variant="outline">{faq.category}</Badge>
                                                        {!faq.isActive && <Badge variant="secondary">Inactive</Badge>}
                                                    </div>
                                                    <p className="font-medium">{faq.question}</p>
                                                    <p className="text-sm text-muted-foreground mt-1">{faq.answer}</p>
                                                    {faq.keywords?.length > 0 && (
                                                        <div className="flex gap-1 mt-2">
                                                            {faq.keywords.map((k, j) => (
                                                                <Badge key={j} variant="secondary" className="text-xs">{k}</Badge>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex gap-1">
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        onClick={() => {
                                                            setEditingFaq(faq);
                                                            setFaqForm({
                                                                question: faq.question,
                                                                answer: faq.answer,
                                                                category: faq.category,
                                                                keywords: faq.keywords?.join(", ") || ""
                                                            });
                                                            setFaqDialogOpen(true);
                                                        }}
                                                    >
                                                        <Edit2 size={16} />
                                                    </Button>
                                                    <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteFaq(faq._id)}>
                                                        <Trash2 size={16} />
                                                    </Button>
                                                </div>
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Access Control Tab */}
                <TabsContent value="access" className="space-y-6 mt-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Role-Based Data Access Matrix</CardTitle>
                            <CardDescription>Control what information each role can access through the AI bot</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Topic</TableHead>
                                        <TableHead className="text-center">Employee</TableHead>
                                        <TableHead className="text-center">Admin</TableHead>
                                        <TableHead className="text-center">Super Admin</TableHead>
                                        <TableHead className="text-center">Scope</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {settings?.dataAccessMatrix?.map((rule, i) => (
                                        <TableRow key={i}>
                                            <TableCell className="font-medium">{rule.topic}</TableCell>
                                            <TableCell className="text-center">
                                                <Switch
                                                    checked={rule.employee}
                                                    onCheckedChange={(v) => {
                                                        const updated = [...settings.dataAccessMatrix];
                                                        updated[i].employee = v;
                                                        setSettings(prev => ({ ...prev, dataAccessMatrix: updated }));
                                                    }}
                                                />
                                            </TableCell>
                                            <TableCell className="text-center">
                                                <Switch
                                                    checked={rule.admin}
                                                    onCheckedChange={(v) => {
                                                        const updated = [...settings.dataAccessMatrix];
                                                        updated[i].admin = v;
                                                        setSettings(prev => ({ ...prev, dataAccessMatrix: updated }));
                                                    }}
                                                />
                                            </TableCell>
                                            <TableCell className="text-center">
                                                <Switch
                                                    checked={rule.superAdmin}
                                                    onCheckedChange={(v) => {
                                                        const updated = [...settings.dataAccessMatrix];
                                                        updated[i].superAdmin = v;
                                                        setSettings(prev => ({ ...prev, dataAccessMatrix: updated }));
                                                    }}
                                                />
                                            </TableCell>
                                            <TableCell className="text-center">
                                                <Badge variant="outline">{rule.scope || "all"}</Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}

// Super admins only. `isAuth` defaults to ["admin","super","super developer",
// "user","employee"] when no roles are passed — i.e. everyone — so omitting the
// array left AI configuration (model selection, spend limits, the data-access
// matrix) open to every authenticated user.
export default isAuth(AIBotSettingsPage, ["super", "super developer"]);
