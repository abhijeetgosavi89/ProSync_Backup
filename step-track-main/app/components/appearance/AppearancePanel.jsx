"use client";

import React, { useState, useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import {
    Palette, Upload, X, Lock, Ban, Settings, Eye, EyeOff,
    ChevronDown, ChevronUp, Check, Loader2, Sparkles
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { useTheme, backgroundTypes } from "../ThemeProvider";

/**
 * 🎨 Appearance Panel for Sidebar - SUPER ADMIN ONLY
 * 
 * Controls:
 * - Upload global background image
 * - Select default background effect
 * - Enable/disable individual background styles
 * - Lock settings for all users
 */

export default function AppearancePanel({ collapsed = false }) {
    const user = useSelector((state) => state.user.user);
    const isSuperAdmin = ["super", "super developer"].includes(user?.userRole?.toLowerCase());

    const {
        hasAdminImage, refreshAdminSettings, backgroundType
    } = useTheme();

    const fileInputRef = useRef(null);
    const token = user?.token;

    const [expanded, setExpanded] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [lockSettings, setLockSettings] = useState(false);
    const [saving, setSaving] = useState(false);
    const [selectedBackground, setSelectedBackground] = useState("gradient");
    const [enabledStylesList, setEnabledStylesList] = useState(() =>
        backgroundTypes.filter(b => b.key !== "image").map(b => b.key)
    );

    // Load admin settings
    useEffect(() => {
        const loadSettings = async () => {
            try {
                const res = await fetch("/api/app-settings");
                if (res.ok) {
                    const data = await res.json();
                    const settings = data.settings?.appearance;
                    if (settings) {
                        setLockSettings(settings.allowUserCustomization === false);
                        if (settings.defaultBackgroundType) {
                            setSelectedBackground(settings.defaultBackgroundType);
                        }
                        if (settings.enabledBackgroundStyles && settings.enabledBackgroundStyles.length > 0) {
                            setEnabledStylesList(settings.enabledBackgroundStyles);
                        }
                    }
                }
            } catch (e) {
                console.log("Could not load admin settings");
            }
        };
        loadSettings();
    }, []);

    // Handle image upload
    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            toast.error("Image too large", { description: "Max size is 2MB" });
            return;
        }

        if (!token) {
            toast.error("Not authenticated");
            return;
        }

        setUploading(true);
        try {
            const reader = new FileReader();
            reader.onloadend = async () => {
                const base64 = reader.result;
                const res = await fetch("/api/app-settings/background", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({ imageBase64: base64 })
                });

                if (res.ok) {
                    toast.success("Background image applied to all users!");
                    refreshAdminSettings?.();
                } else {
                    toast.error("Failed to upload image");
                }
                setUploading(false);
            };
            reader.readAsDataURL(file);
        } catch (err) {
            toast.error("Upload failed");
            setUploading(false);
        }
    };

    // Remove admin background
    const handleRemoveImage = async () => {
        if (!token) return;
        setSaving(true);
        try {
            const res = await fetch("/api/app-settings/background", {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                toast.success("Background image removed");
                refreshAdminSettings?.();
            }
        } catch (e) {
            toast.error("Failed to remove image");
        }
        setSaving(false);
    };

    // Toggle a style enabled/disabled
    const toggleStyle = (styleKey) => {
        setEnabledStylesList(prev =>
            prev.includes(styleKey)
                ? prev.filter(s => s !== styleKey)
                : [...prev, styleKey]
        );
    };

    // Save all admin settings
    const saveAdminSettings = async () => {
        if (!token) {
            toast.error("Not authenticated");
            return;
        }

        setSaving(true);
        try {
            const res = await fetch("/api/app-settings/appearance", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    defaultBackgroundType: selectedBackground,
                    allowUserCustomization: !lockSettings,
                    enabledBackgroundStyles: enabledStylesList
                })
            });

            if (res.ok) {
                toast.success("Settings saved for all users!");
                refreshAdminSettings?.();
            } else {
                toast.error("Failed to save settings");
            }
        } catch (e) {
            toast.error("Error saving settings");
        }
        setSaving(false);
    };

    // Only show for Super Admin
    if (!isSuperAdmin) {
        return null;
    }

    if (collapsed) {
        return (
            <button
                onClick={() => setExpanded(!expanded)}
                className="w-full p-2 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                title="Appearance Settings"
            >
                <Settings className="w-5 h-5 text-indigo-500" />
            </button>
        );
    }

    return (
        <div className="border-t border-gray-200 dark:border-gray-700">
            {/* Header */}
            <button
                onClick={() => setExpanded(!expanded)}
                className="w-full px-3 py-3 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-indigo-500" />
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Appearance</span>
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-indigo-100 dark:bg-indigo-900 text-indigo-600 dark:text-indigo-300">
                        Super Admin
                    </Badge>
                </div>
                {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {/* Content */}
            {expanded && (
                <div className="px-3 pb-3 space-y-4">
                    {/* Background Image */}
                    <div className="p-3 rounded-lg bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-950/50 dark:to-purple-950/50 border border-indigo-200 dark:border-indigo-800">
                        <Label className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-2 block">
                            Global Background Image
                        </Label>
                        {hasAdminImage ? (
                            <div className="flex items-center gap-2">
                                <Badge className="bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300">✓ Active</Badge>
                                <Button size="sm" variant="destructive" onClick={handleRemoveImage} disabled={saving}>
                                    {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
                                    Remove
                                </Button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageUpload}
                                    className="hidden"
                                />
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1"
                                    disabled={uploading}
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                                    Upload
                                </Button>
                                <span className="text-xs text-gray-500">Max 2MB</span>
                            </div>
                        )}
                    </div>

                    {/* Default Background Effect */}
                    <div>
                        <Label className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2 block">
                            Default Background Effect
                        </Label>
                        <div className="grid grid-cols-2 gap-1.5">
                            {backgroundTypes.filter(b => b.key !== "image").slice(0, 8).map((bg) => (
                                <button
                                    key={bg.key}
                                    onClick={() => setSelectedBackground(bg.key)}
                                    className={cn(
                                        "p-2 rounded-lg text-left transition-all text-xs",
                                        selectedBackground === bg.key
                                            ? "bg-indigo-100 dark:bg-indigo-900 ring-2 ring-indigo-500"
                                            : "bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700"
                                    )}
                                >
                                    <span className="mr-1">{bg.emoji}</span>
                                    <span className="text-gray-700 dark:text-gray-300">{bg.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Enable/Disable Styles */}
                    <div>
                        <Label className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2 block flex items-center gap-1">
                            <Eye className="w-3 h-3" />
                            Visible Styles in Menu
                        </Label>
                        <div className="space-y-1.5 max-h-32 overflow-y-auto">
                            {backgroundTypes.filter(b => b.key !== "image").map((bg) => (
                                <label
                                    key={bg.key}
                                    className="flex items-center gap-2 p-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                                >
                                    <Checkbox
                                        checked={enabledStylesList.includes(bg.key)}
                                        onCheckedChange={() => toggleStyle(bg.key)}
                                    />
                                    <span className="text-sm">{bg.emoji}</span>
                                    <span className="text-xs text-gray-700 dark:text-gray-300">{bg.name}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Lock Settings */}
                    <div className="flex items-center justify-between p-2 bg-amber-50 dark:bg-amber-950/30 rounded-lg">
                        <Label className="text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            Lock all settings for users
                        </Label>
                        <Switch checked={lockSettings} onCheckedChange={setLockSettings} />
                    </div>

                    {/* Save Button */}
                    <Button
                        size="sm"
                        className="w-full bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600"
                        onClick={saveAdminSettings}
                        disabled={saving}
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Sparkles className="w-4 h-4 mr-1" />}
                        Save & Apply to All Users
                    </Button>
                </div>
            )}
        </div>
    );
}
