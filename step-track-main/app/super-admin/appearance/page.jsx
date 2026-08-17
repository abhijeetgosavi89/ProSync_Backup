"use client";

import React, { useState, useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    Palette, Upload, X, Lock, Unlock, Eye, EyeOff, Settings, Sparkles,
    Check, Loader2, Save, RefreshCw, Monitor, Sun, Moon, Image as ImageIcon, Users
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTheme, backgroundTypes, colorSchemes } from "@/app/components/ThemeProvider";

/**
 * 🎨 Appearance Management Page - SUPER ADMIN ONLY
 * 
 * Full-page module for managing global appearance settings:
 * - Upload global background image
 * - Select default background effect
 * - Select default color scheme
 * - Enable/disable individual styles
 * - Lock settings for users
 */

export default function AppearancePage() {
    const router = useRouter();
    const user = useSelector((state) => state.user.user);
    const isSuperAdmin = ["super", "super developer"].includes(user?.userRole?.toLowerCase());

    const { hasAdminImage, refreshAdminSettings, theme, setColorScheme, setTheme, setBackgroundType } = useTheme();
    const isDark = theme === "dark";

    const fileInputRef = useRef(null);
    const token = user?.token;

    // State
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);

    // Settings
    const [selectedBackground, setSelectedBackground] = useState("gradient");
    const [selectedColorScheme, setSelectedColorScheme] = useState("ocean");
    const [selectedTheme, setSelectedTheme] = useState("system");
    const [controlMode, setControlMode] = useState("all"); // 'full' | 'colors' | 'all'
    const [adminHasImage, setAdminHasImage] = useState(false);
    const [enabledStylesList, setEnabledStylesList] = useState(() =>
        backgroundTypes.filter(b => b.key !== "image").map(b => b.key)
    );

    // Redirect non-super admin
    useEffect(() => {
        if (user && !isSuperAdmin) {
            toast.error("Access denied", { description: "Only Super Admin can access this page" });
            router.push("/super-admin/dashboard");
        }
    }, [user, isSuperAdmin, router]);

    // Load settings
    useEffect(() => {
        const loadSettings = async () => {
            try {
                console.log("🎨 Appearance: Loading settings from /api/app-settings...");
                const res = await fetch("/api/app-settings");
                console.log("🎨 Appearance: API Response status:", res.status);

                if (res.ok) {
                    const data = await res.json();
                    console.log("🎨 Appearance: Full settings data:", data);

                    const settings = data.settings?.appearance;
                    console.log("🎨 Appearance: Appearance settings:", settings);

                    if (settings) {
                        setControlMode(settings.controlMode || 'all');
                        setSelectedBackground(settings.defaultBackgroundType || "gradient");
                        setSelectedColorScheme(settings.defaultColorScheme || "ocean");
                        setSelectedTheme(settings.defaultTheme || "system");
                        setAdminHasImage(!!settings.backgroundImage);

                        console.log("🎨 Appearance: Loaded values:", {
                            controlMode: settings.controlMode || 'all',
                            background: settings.defaultBackgroundType || 'gradient',
                            color: settings.defaultColorScheme || 'ocean',
                            theme: settings.defaultTheme || 'system',
                            hasImage: !!settings.backgroundImage
                        });

                        if (settings.enabledBackgroundStyles?.length > 0) {
                            setEnabledStylesList(settings.enabledBackgroundStyles);
                        }
                    } else {
                        console.warn("🎨 Appearance: No appearance settings found in response");
                    }
                } else {
                    console.error("🎨 Appearance: Failed to fetch settings, status:", res.status);
                }
            } catch (e) {
                console.error("🎨 Appearance: Error loading settings:", e);
            }
            setLoading(false);
        };
        loadSettings();
    }, []);

    // Handle image upload with compression
    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            toast.error("Image too large", { description: "Max size is 5MB" });
            return;
        }

        setUploading(true);
        try {
            // Compress image before upload
            const compressImage = (file, maxWidth = 1920, quality = 0.8) => {
                return new Promise((resolve, reject) => {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    const img = new Image();

                    img.onload = () => {
                        let { width, height } = img;

                        // Scale down if too large
                        if (width > maxWidth) {
                            height = (height * maxWidth) / width;
                            width = maxWidth;
                        }

                        canvas.width = width;
                        canvas.height = height;
                        ctx.drawImage(img, 0, 0, width, height);

                        // Convert to base64 JPEG
                        const compressed = canvas.toDataURL('image/jpeg', quality);
                        console.log(`🖼️ Image compressed: ${(file.size / 1024).toFixed(1)}KB → ${(compressed.length / 1024).toFixed(1)}KB`);
                        resolve(compressed);
                    };

                    img.onerror = reject;
                    img.src = URL.createObjectURL(file);
                });
            };

            const compressedBase64 = await compressImage(file);
            console.log("🖼️ Uploading compressed image...");

            const res = await fetch("/api/app-settings/background", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ imageBase64: compressedBase64 })
            });

            console.log("🖼️ Upload response status:", res.status);

            if (res.ok) {
                const data = await res.json();
                console.log("🖼️ Upload successful:", data);
                toast.success("Background image applied! 🖼️", {
                    description: "Image will be visible to all users based on control mode."
                });
                setAdminHasImage(true);
                setSelectedBackground("image");
                refreshAdminSettings?.();

                // Dispatch event for immediate sync
                window.dispatchEvent(new Event('prosync:adminThemeUpdated'));
            } else {
                const errorData = await res.json().catch(() => ({}));
                console.error("🖼️ Upload failed:", errorData);
                toast.error("Failed to upload image", {
                    description: errorData.message || `Server error: ${res.status}`
                });
            }
        } catch (err) {
            console.error("🖼️ Upload error:", err);
            toast.error("Upload failed", {
                description: err.message || "Check console for details"
            });
        } finally {
            setUploading(false);
        }
    };

    // Remove image
    const handleRemoveImage = async () => {
        setSaving(true);
        try {
            const res = await fetch("/api/app-settings/background", {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                toast.success("Background image removed");
                setAdminHasImage(false);
                refreshAdminSettings?.();
            }
        } catch (e) {
            toast.error("Failed to remove image");
        }
        setSaving(false);
    };

    // Toggle style
    const toggleStyle = (key) => {
        setEnabledStylesList(prev =>
            prev.includes(key) ? prev.filter(s => s !== key) : [...prev, key]
        );
    };

    // Save all settings
    const saveSettings = async () => {
        setSaving(true);
        try {
            const payload = {
                defaultBackgroundType: selectedBackground,
                defaultColorScheme: selectedColorScheme,
                defaultTheme: selectedTheme,
                controlMode: controlMode,
                enabledBackgroundStyles: enabledStylesList
            };

            console.log("🎨 Appearance: Saving settings:", payload);

            const res = await fetch("/api/app-settings/appearance", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            console.log("🎨 Appearance: Save response status:", res.status);

            if (res.ok) {
                const data = await res.json();
                console.log("🎨 Appearance: Save response:", data);

                // Provide mode-specific feedback
                if (controlMode === 'full') {
                    toast.success("Settings enforced for all users! 🔒", {
                        description: "All users will now see Admin-defined background and colors."
                    });
                } else if (controlMode === 'colors') {
                    toast.success("Background enforced, colors free! 🎨", {
                        description: "Users can change colors but background is locked."
                    });
                } else {
                    toast.success("Defaults saved! 👥", {
                        description: "These are defaults only. Users can customize their own appearance."
                    });
                }

                refreshAdminSettings?.();

                // Dispatch event for immediate sync
                window.dispatchEvent(new Event('prosync:adminThemeUpdated'));
            } else {
                const errorData = await res.json().catch(() => ({}));
                console.error("🎨 Appearance: Save failed:", errorData);
                toast.error("Failed to save settings", {
                    description: errorData.message || "Check console for details"
                });
            }
        } catch (e) {
            console.error("🎨 Appearance: Error saving settings:", e);
            toast.error("Error saving settings", {
                description: e.message || "Check console for details"
            });
        }
        setSaving(false);
    };

    if (!isSuperAdmin) {
        return (
            <div className="flex items-center justify-center h-96">
                <div className="text-center">
                    <Lock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                    <h2 className="text-xl font-bold text-gray-700 dark:text-gray-300">Access Restricted</h2>
                    <p className="text-gray-500">Only Super Admin can access this page</p>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center h-96">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
        );
    }

    return (
        <div className="p-6 max-w-6xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className={`text-2xl font-bold flex items-center gap-3 ${isDark ? "text-white" : "text-gray-900"}`}>
                        <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500">
                            <Palette className="w-6 h-6 text-white" />
                        </div>
                        Appearance Settings
                    </h1>
                    <p className={`mt-1 ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                        Configure global appearance for all users
                    </p>
                </div>
                <Badge className="bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300 px-3 py-1">
                    <Sparkles className="w-4 h-4 mr-1" />
                    Super Admin Only
                </Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left Column */}
                <div className="space-y-6">
                    {/* Background Image */}
                    <Card className={isDark ? "bg-slate-900/50 border-slate-700" : ""}>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2">
                                <ImageIcon className="w-5 h-5 text-indigo-500" />
                                Global Background Image
                            </CardTitle>
                            <CardDescription>Upload a custom image that applies to all users</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {adminHasImage ? (
                                <div className="flex items-center gap-3 p-4 bg-green-50 dark:bg-green-950/30 rounded-lg border border-green-200 dark:border-green-800">
                                    <Badge className="bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300">
                                        <Check className="w-3 h-3 mr-1" />
                                        Active
                                    </Badge>
                                    <span className="text-sm text-gray-600 dark:text-gray-400">Custom image set</span>
                                    <Button size="sm" variant="destructive" onClick={handleRemoveImage} disabled={saving} className="ml-auto">
                                        <X className="w-4 h-4 mr-1" />
                                        Remove
                                    </Button>
                                </div>
                            ) : (
                                <div className="border-2 border-dashed border-gray-300 dark:border-slate-600 rounded-lg p-6 text-center hover:border-indigo-400 transition-colors">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        onChange={handleImageUpload}
                                        className="hidden"
                                    />
                                    <ImageIcon className="w-10 h-10 mx-auto text-gray-400 mb-3" />
                                    <Button
                                        variant="outline"
                                        disabled={uploading}
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        {uploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                                        Upload Image
                                    </Button>
                                    <p className="text-xs text-gray-500 mt-2">PNG, JPG up to 2MB</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Background Effects */}
                    <Card className={isDark ? "bg-slate-900/50 border-slate-700" : ""}>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2">
                                <Sparkles className="w-5 h-5 text-purple-500" />
                                Default Background Effect
                            </CardTitle>
                            <CardDescription>Choose the default effect for all users</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {backgroundTypes.filter(b => b.key !== "image").map((bg) => (
                                    <button
                                        key={bg.key}
                                        onClick={() => {
                                            setSelectedBackground(bg.key);
                                            setBackgroundType(bg.key); // Live preview
                                        }}
                                        className={`
                                            p-3 rounded-xl border-2 transition-all text-left
                                            ${selectedBackground === bg.key
                                                ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 shadow-lg"
                                                : "border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600"
                                            }
                                        `}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-xl">{bg.emoji}</span>
                                            <div>
                                                <p className={`text-sm font-medium ${isDark ? "text-gray-200" : "text-gray-700"}`}>
                                                    {bg.name}
                                                </p>
                                            </div>
                                        </div>
                                        {selectedBackground === bg.key && (
                                            <Check className="absolute top-2 right-2 w-4 h-4 text-indigo-500" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column */}
                <div className="space-y-6">
                    {/* Color Scheme */}
                    <Card className={isDark ? "bg-slate-900/50 border-slate-700" : ""}>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2">
                                <Palette className="w-5 h-5 text-pink-500" />
                                Default Color Scheme
                            </CardTitle>
                            <CardDescription>Choose the accent color for all users</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-4 gap-2">
                                {Object.entries(colorSchemes).map(([key, scheme]) => (
                                    <button
                                        key={key}
                                        onClick={() => {
                                            setSelectedColorScheme(key);
                                            setColorScheme(key); // Live preview
                                        }}
                                        className={`
                                            p-3 rounded-xl border-2 transition-all flex flex-col items-center
                                            ${selectedColorScheme === key
                                                ? "border-gray-900 dark:border-white shadow-lg"
                                                : "border-transparent hover:border-gray-300 dark:hover:border-slate-600"
                                            }
                                        `}
                                        title={scheme.description}
                                    >
                                        <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${scheme.gradient} shadow-md mb-1 ${selectedColorScheme === key ? "ring-2 ring-offset-2 ring-gray-900 dark:ring-white" : ""}`} />
                                        <span className="text-xs text-gray-600 dark:text-gray-400">{scheme.emoji}</span>
                                    </button>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Theme Mode */}
                    <Card className={isDark ? "bg-slate-900/50 border-slate-700" : ""}>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2">
                                <Monitor className="w-5 h-5 text-cyan-500" />
                                Default Theme Mode
                            </CardTitle>
                            <CardDescription>Auto follows user's system preference</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { key: "system", label: "Auto", icon: Monitor },
                                    { key: "light", label: "Light", icon: Sun },
                                    { key: "dark", label: "Dark", icon: Moon }
                                ].map(({ key, label, icon: Icon }) => (
                                    <button
                                        key={key}
                                        onClick={() => {
                                            setSelectedTheme(key);
                                            if (key !== "system") {
                                                setTheme(key); // Live preview for light/dark
                                            }
                                        }}
                                        className={`
                                            p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2
                                            ${selectedTheme === key
                                                ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50"
                                                : "border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600"
                                            }
                                        `}
                                    >
                                        <Icon className={`w-6 h-6 ${selectedTheme === key ? "text-indigo-500" : "text-gray-500"}`} />
                                        <span className={`text-sm font-medium ${selectedTheme === key ? "text-indigo-600 dark:text-indigo-400" : isDark ? "text-gray-300" : "text-gray-600"}`}>
                                            {label}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Visible Styles */}
                    <Card className={isDark ? "bg-slate-900/50 border-slate-700" : ""}>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2">
                                <Eye className="w-5 h-5 text-emerald-500" />
                                Visible Styles in Menu
                            </CardTitle>
                            <CardDescription>Uncheck to hide from appearance menu</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                                {backgroundTypes.filter(b => b.key !== "image").map((bg) => (
                                    <label
                                        key={bg.key}
                                        className={`
                                            flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors
                                            ${enabledStylesList.includes(bg.key) ? "bg-emerald-50 dark:bg-emerald-950/30" : "bg-gray-50 dark:bg-slate-800"}
                                        `}
                                    >
                                        <Checkbox
                                            checked={enabledStylesList.includes(bg.key)}
                                            onCheckedChange={() => toggleStyle(bg.key)}
                                        />
                                        <span>{bg.emoji}</span>
                                        <span className={`text-sm ${isDark ? "text-gray-300" : "text-gray-700"}`}>{bg.name}</span>
                                    </label>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Control Mode & Save */}
            <Card className={`${isDark ? "bg-slate-900/50 border-slate-700" : ""} border-2 ${controlMode === 'full' ? "border-amber-400" : "border-transparent"}`}>
                <CardContent className="p-6">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4 flex-1">
                            <div className={`p-3 rounded-xl ${controlMode === 'full' ? "bg-amber-100 dark:bg-amber-900/50" : controlMode === 'colors' ? "bg-blue-100 dark:bg-blue-900/50" : "bg-green-100 dark:bg-green-900/50"}`}>
                                {controlMode === 'full' ? <Lock className="w-6 h-6 text-amber-600" /> : controlMode === 'colors' ? <Palette className="w-6 h-6 text-blue-600" /> : <Users className="w-6 h-6 text-green-600" />}
                            </div>
                            <div className="flex-1">
                                <Label className="text-sm font-medium mb-2 block">Employee Control Level</Label>
                                <Select value={controlMode} onValueChange={setControlMode}>
                                    <SelectTrigger className="w-full max-w-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="full">
                                            <div className="flex items-center gap-2">
                                                <Lock className="w-4 h-4 text-amber-600" />
                                                <span>Full Control - Admin controls all</span>
                                            </div>
                                        </SelectItem>
                                        <SelectItem value="colors">
                                            <div className="flex items-center gap-2">
                                                <Palette className="w-4 h-4 text-blue-600" />
                                                <span>Colors Only - Users can change colors/theme</span>
                                            </div>
                                        </SelectItem>
                                        <SelectItem value="all">
                                            <div className="flex items-center gap-2">
                                                <Users className="w-4 h-4 text-green-600" />
                                                <span>Allow All - Users have full control</span>
                                            </div>
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                                <p className="text-xs text-gray-500 mt-1">
                                    {controlMode === 'full' && "All appearance settings are forced for every user"}
                                    {controlMode === 'colors' && "Users can change colors and light/dark mode only"}
                                    {controlMode === 'all' && "Users have full customization, admin settings are defaults"}
                                </p>
                            </div>
                        </div>
                        <Button
                            size="lg"
                            className="bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white shadow-lg"
                            onClick={saveSettings}
                            disabled={saving}
                        >
                            {saving ? (
                                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                            ) : (
                                <Save className="w-5 h-5 mr-2" />
                            )}
                            Save & Apply to All Users
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Info Box */}
            <div className={`p-4 rounded-xl ${isDark ? "bg-blue-950/30 border-blue-800" : "bg-blue-50 border-blue-200"} border`}>
                <div className="flex items-start gap-3">
                    <RefreshCw className="w-5 h-5 text-blue-500 mt-0.5" />
                    <div>
                        <h4 className={`font-medium ${isDark ? "text-blue-300" : "text-blue-700"}`}>Real-time Sync</h4>
                        <p className={`text-sm ${isDark ? "text-blue-400/70" : "text-blue-600"}`}>
                            Changes are immediately synced to all users. If unlocked, users can change colors and light/dark mode only.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
