"use client";

import React, { useState, useRef, useMemo } from "react";
import { useSelector } from "react-redux";
import { useTheme, colorSchemes, backgroundTypes } from "./ThemeProvider";
import {
    Popover,
    PopoverTrigger,
    PopoverContent,
    Tabs,
    Tab,
    Slider,
} from "@heroui/react";
import {
    Palette,
    Sun,
    Moon,
    Monitor,
    Check,
    Image as ImageIcon,
    Sparkles,
    Upload,
    X,
    Lock
} from "lucide-react";

/**
 * 🎨 Enhanced ThemeSelector Component
 * 
 * Features:
 * - Light/Dark mode toggle
 * - Multiple color scheme selection
 * - Animated background selection (Super Admin only)
 * - Background intensity control
 * - Custom image upload (Super Admin only)
 * 
 * Role-based access:
 * - Super Admin: Full access to Colors + Backgrounds
 * - Admin/User: Colors tab only
 */
export default function ThemeSelector({ className = "" }) {
    // Get user role from Redux
    const user = useSelector((state) => state.user.user);
    const isSuperAdmin = ["super", "super developer"].includes(user?.userRole?.toLowerCase());

    const {
        theme,
        colorScheme,
        backgroundType,
        backgroundImage,
        backgroundIntensity,
        backgroundsDisabled,
        enabledStyles,
        isAdminOverride,
        setTheme,
        setColorScheme,
        setBackgroundType,
        setBackgroundImage,
        setBackgroundIntensity,
        currentColors
    } = useTheme();

    const [isOpen, setIsOpen] = useState(false);
    const [activeTab, setActiveTab] = useState("colors");
    const fileInputRef = useRef(null);

    const isDark = theme === "dark";

    // Filter background types by enabled styles
    const visibleBackgroundTypes = useMemo(() => {
        if (!enabledStyles || enabledStyles.length === 0) {
            return backgroundTypes;
        }
        return backgroundTypes.filter(bg => enabledStyles.includes(bg.key));
    }, [enabledStyles]);

    const themeOptions = [
        { key: "light", label: "Light", icon: Sun },
        { key: "dark", label: "Dark", icon: Moon },
        { key: "system", label: "Auto", icon: Monitor },
    ];

    const handleThemeChange = (themeKey) => {
        if (themeKey === "system") {
            localStorage.removeItem("prosync-theme");
            const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
            setTheme(prefersDark ? "dark" : "light");
        } else {
            setTheme(themeKey);
        }
    };

    const handleImageUpload = (event) => {
        const file = event.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setBackgroundImage(reader.result);
                setBackgroundType("image");
            };
            reader.readAsDataURL(file);
        }
    };

    const handleRemoveImage = () => {
        setBackgroundImage(null);
        setBackgroundType("gradient");
    };

    const intensityLabels = { low: "Subtle", medium: "Normal", high: "Vivid" };

    return (
        <Popover
            isOpen={isOpen}
            onOpenChange={setIsOpen}
            placement="bottom-end"
            offset={12}
        >
            <PopoverTrigger>
                <button
                    className={`
                        relative flex items-center justify-center
                        w-10 h-10 rounded-xl
                        bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-cyan-500"}
                        text-white shadow-lg
                        hover:shadow-xl hover:scale-105
                        transition-all duration-300 ease-out
                        focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500
                        ${className}
                    `}
                    aria-label="Theme settings"
                    title="Theme & Appearance"
                >
                    <Palette className="w-5 h-5" />
                    <span className={`
                        absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full
                        border-2 border-white dark:border-gray-800
                        transition-colors duration-300
                        ${isDark ? "bg-indigo-500" : "bg-amber-400"}
                    `} />
                </button>
            </PopoverTrigger>

            <PopoverContent className="w-96 p-0 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
                {/* Header */}
                <div className={`px-5 py-4 bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-cyan-500"} text-white`}>
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <Sparkles className="w-5 h-5" />
                        Appearance
                        {isAdminOverride && !isSuperAdmin && (
                            <span className="ml-auto text-xs bg-white/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                Set by admin
                            </span>
                        )}
                    </h3>
                    <p className="text-sm text-white/80 mt-1">
                        {isAdminOverride && !isSuperAdmin
                            ? "Some settings managed by admin"
                            : "Make it yours"
                        }
                    </p>
                </div>

                {/* Tabs - Background only for Super Admin */}
                <Tabs
                    selectedKey={activeTab}
                    onSelectionChange={setActiveTab}
                    variant="underlined"
                    classNames={{
                        tabList: "px-4 pt-2",
                        tab: "text-sm",
                        cursor: `bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-cyan-500"}`,
                    }}
                >
                    <Tab key="colors" title="Colors" />
                    {isSuperAdmin && <Tab key="background" title="Background" />}
                </Tabs>

                <div className="p-4 max-h-[400px] overflow-y-auto">
                    {activeTab === "colors" && (
                        <div className="space-y-5">
                            {/* Theme Mode */}
                            <div>
                                <h4 className="text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-3 tracking-wider">
                                    Theme Mode
                                </h4>
                                <div className="grid grid-cols-3 gap-2">
                                    {themeOptions.map((option) => {
                                        const Icon = option.icon;
                                        const isActive = (option.key === "system" && !localStorage.getItem("prosync-theme")) ||
                                            (option.key !== "system" && theme === option.key && localStorage.getItem("prosync-theme"));

                                        return (
                                            <button
                                                key={option.key}
                                                onClick={() => handleThemeChange(option.key)}
                                                className={`
                                                    relative flex flex-col items-center justify-center
                                                    p-3 rounded-xl border-2 transition-all duration-200
                                                    ${isActive
                                                        ? `border-transparent bg-gradient-to-br ${currentColors?.gradient || "from-blue-500 to-cyan-500"} text-white shadow-lg`
                                                        : "border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600 bg-gray-50 dark:bg-slate-800"
                                                    }
                                                `}
                                            >
                                                <Icon className={`w-5 h-5 mb-1 ${isActive ? "text-white" : "text-gray-600 dark:text-gray-300"}`} />
                                                <span className={`text-xs font-medium ${isActive ? "text-white" : "text-gray-700 dark:text-gray-300"}`}>
                                                    {option.label}
                                                </span>
                                                {isActive && <Check className="absolute top-1.5 right-1.5 w-3 h-3 text-white" />}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Color Schemes */}
                            <div>
                                <h4 className="text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-3 tracking-wider">
                                    Accent Color
                                </h4>
                                <div className="grid grid-cols-4 gap-2">
                                    {Object.entries(colorSchemes).map(([key, scheme]) => {
                                        const isActive = colorScheme === key;
                                        return (
                                            <button
                                                key={key}
                                                onClick={() => setColorScheme(key)}
                                                className={`
                                                    relative flex flex-col items-center justify-center
                                                    p-2.5 rounded-xl border-2 transition-all duration-200 hover:scale-105
                                                    ${isActive
                                                        ? "border-gray-900 dark:border-white shadow-lg"
                                                        : "border-transparent hover:border-gray-300 dark:hover:border-slate-600"
                                                    }
                                                `}
                                                title={scheme.description}
                                            >
                                                <div className={`
                                                    w-8 h-8 rounded-full bg-gradient-to-br ${scheme.gradient} shadow-md mb-1
                                                    ${isActive ? "ring-2 ring-offset-2 ring-gray-900 dark:ring-white dark:ring-offset-slate-900" : ""}
                                                `} />
                                                <span className="text-[10px] font-medium text-gray-600 dark:text-gray-400">
                                                    {scheme.emoji}
                                                </span>
                                                {isActive && <Check className="absolute top-1 right-1 w-3 h-3 text-gray-900 dark:text-white" />}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "background" && (
                        <div className="space-y-5">
                            {/* Background Style */}
                            <div>
                                <h4 className="text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-3 tracking-wider">
                                    Background Style
                                </h4>
                                <div className="grid grid-cols-2 gap-2">
                                    {visibleBackgroundTypes.map((bg) => {
                                        const isActive = backgroundType === bg.key;
                                        return (
                                            <button
                                                key={bg.key}
                                                onClick={() => setBackgroundType(bg.key)}
                                                className={`
                                                    relative flex items-center gap-3 p-3 rounded-xl border-2
                                                    transition-all duration-200 text-left
                                                    ${isActive
                                                        ? `border-transparent bg-gradient-to-br ${currentColors?.gradient || "from-blue-500 to-cyan-500"} text-white shadow-lg`
                                                        : "border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600 bg-gray-50 dark:bg-slate-800"
                                                    }
                                                `}
                                            >
                                                <span className="text-xl">{bg.emoji}</span>
                                                <div>
                                                    <p className={`text-sm font-medium ${isActive ? "text-white" : "text-gray-700 dark:text-gray-300"}`}>
                                                        {bg.name}
                                                    </p>
                                                    <p className={`text-[10px] ${isActive ? "text-white/70" : "text-gray-500 dark:text-gray-400"}`}>
                                                        {bg.description}
                                                    </p>
                                                </div>
                                                {isActive && <Check className="absolute top-2 right-2 w-4 h-4 text-white" />}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Background Intensity */}
                            {backgroundType !== "image" && backgroundType !== "minimal" && (
                                <div>
                                    <h4 className="text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-3 tracking-wider">
                                        Intensity: {intensityLabels[backgroundIntensity]}
                                    </h4>
                                    <div className="flex gap-2">
                                        {["low", "medium", "high"].map((level) => (
                                            <button
                                                key={level}
                                                onClick={() => setBackgroundIntensity(level)}
                                                className={`
                                                    flex-1 py-2 px-3 rounded-lg text-xs font-medium
                                                    transition-all duration-200
                                                    ${backgroundIntensity === level
                                                        ? `bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-cyan-500"} text-white shadow`
                                                        : "bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-slate-700"
                                                    }
                                                `}
                                            >
                                                {intensityLabels[level]}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Custom Image Upload */}
                            <div>
                                <h4 className="text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-3 tracking-wider">
                                    Custom Background
                                </h4>
                                {backgroundImage ? (
                                    <div className="relative rounded-xl overflow-hidden">
                                        <img
                                            src={backgroundImage}
                                            alt="Custom background"
                                            className="w-full h-24 object-cover"
                                        />
                                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center gap-2">
                                            <button
                                                onClick={() => fileInputRef.current?.click()}
                                                className="p-2 bg-white/20 hover:bg-white/30 rounded-lg transition-colors"
                                            >
                                                <Upload className="w-4 h-4 text-white" />
                                            </button>
                                            <button
                                                onClick={handleRemoveImage}
                                                className="p-2 bg-red-500/80 hover:bg-red-500 rounded-lg transition-colors"
                                            >
                                                <X className="w-4 h-4 text-white" />
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="w-full p-4 border-2 border-dashed border-gray-300 dark:border-slate-600 rounded-xl
                                            hover:border-gray-400 dark:hover:border-slate-500 transition-colors
                                            flex flex-col items-center gap-2 text-gray-500 dark:text-gray-400"
                                    >
                                        <ImageIcon className="w-6 h-6" />
                                        <span className="text-sm">Upload an image</span>
                                        <span className="text-[10px]">PNG, JPG up to 5MB</span>
                                    </button>
                                )}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageUpload}
                                    className="hidden"
                                />
                            </div>
                        </div>
                    )}
                </div>

                {/* Preview Footer */}
                <div className="px-4 py-3 border-t border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${currentColors?.gradient || "from-blue-500 to-cyan-500"} shadow`} />
                            <div>
                                <p className="text-xs font-semibold text-gray-900 dark:text-white">
                                    {currentColors?.emoji} {currentColors?.name}
                                </p>
                                <p className="text-[10px] text-gray-500 dark:text-gray-400">
                                    {isDark ? "Dark" : "Light"} • {backgroundTypes.find(b => b.key === backgroundType)?.name}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    );
}

/**
 * Compact toggle for quick light/dark switch
 */
export function ThemeToggleCompact({ className = "" }) {
    const { theme, toggleTheme, currentColors } = useTheme();
    const isDark = theme === "dark";

    return (
        <button
            onClick={toggleTheme}
            className={`
                relative w-14 h-7 rounded-full p-1
                transition-all duration-300 ease-in-out
                focus:outline-none focus:ring-2 focus:ring-offset-2
                ${isDark
                    ? `bg-gradient-to-r ${currentColors?.gradient || "from-blue-500 to-cyan-500"} shadow-lg`
                    : "bg-gray-200 shadow-inner"
                }
                ${className}
            `}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
            <span
                className={`
                    absolute top-1 w-5 h-5 rounded-full
                    transition-all duration-300 ease-in-out
                    flex items-center justify-center
                    ${isDark ? "translate-x-7 bg-slate-900" : "translate-x-0 bg-white"}
                    shadow-md
                `}
            >
                {isDark ? (
                    <Moon className="w-3 h-3 text-indigo-200" />
                ) : (
                    <Sun className="w-3 h-3 text-yellow-500" />
                )}
            </span>
        </button>
    );
}
