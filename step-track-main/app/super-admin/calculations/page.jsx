"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { GetCall, PutCall, PostCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { clearCalculationSettingsCache } from "@/hooks/useCalculationSettings";

// shadcn UI components
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

// Icons
import {
    Calculator,
    Save,
    RotateCcw,
    Settings2,
    Heart,
    Award,
    Users,
    Zap,
    CheckCircle2,
    AlertTriangle,
    GraduationCap,
    Gauge,
    RefreshCw,
    Info,
    Loader2,
} from "lucide-react";

// Category icons and colors
const CATEGORY_CONFIG = {
    health: {
        label: "Health Score",
        icon: Heart,
        color: "text-red-500",
        bg: "bg-red-50 dark:bg-red-900/20",
        border: "border-red-200 dark:border-red-800",
        description: "Overall project health indicators",
    },
    quality_hub: {
        label: "Quality Hub",
        icon: Award,
        color: "text-purple-500",
        bg: "bg-purple-50 dark:bg-purple-900/20",
        border: "border-purple-200 dark:border-purple-800",
        description: "QC dashboard scoring parameters",
    },
    employee: {
        label: "Employee Score",
        icon: Users,
        color: "text-blue-500",
        bg: "bg-blue-50 dark:bg-blue-900/20",
        border: "border-blue-200 dark:border-blue-800",
        description: "Individual employee quality metrics",
    },
    efficiency: {
        label: "Task Efficiency",
        icon: Zap,
        color: "text-amber-500",
        bg: "bg-amber-50 dark:bg-amber-900/20",
        border: "border-amber-200 dark:border-amber-800",
        description: "Task-level efficiency calculations",
    },
    task_quality: {
        label: "Task Quality",
        icon: CheckCircle2,
        color: "text-green-500",
        bg: "bg-green-50 dark:bg-green-900/20",
        border: "border-green-200 dark:border-green-800",
        description: "Task quality scoring metrics",
    },
    risk: {
        label: "Risk Score",
        icon: AlertTriangle,
        color: "text-orange-500",
        bg: "bg-orange-50 dark:bg-orange-900/20",
        border: "border-orange-200 dark:border-orange-800",
        description: "Risk assessment calculations",
    },
    grades: {
        label: "Grade Thresholds",
        icon: GraduationCap,
        color: "text-indigo-500",
        bg: "bg-indigo-50 dark:bg-indigo-900/20",
        border: "border-indigo-200 dark:border-indigo-800",
        description: "Letter grade threshold definitions",
    },
    thresholds: {
        label: "Thresholds",
        icon: Gauge,
        color: "text-cyan-500",
        bg: "bg-cyan-50 dark:bg-cyan-900/20",
        border: "border-cyan-200 dark:border-cyan-800",
        description: "General threshold indicators",
    },
};

function CalculationSettingsPage() {
    const user = useSelector((state) => state.user.user);
    const [settings, setSettings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [activeTab, setActiveTab] = useState("health");
    const [modifiedSettings, setModifiedSettings] = useState({});
    const [hasChanges, setHasChanges] = useState(false);

    // Fetch settings on mount
    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            setLoading(true);
            const response = await GetCall("calculation-settings", {}, user.token);
            if (response?.status === 200 && response.data?.data) {
                setSettings(response.data.data);
                setModifiedSettings({});
                setHasChanges(false);
            } else {
                toast.error("Failed to load calculation settings");
            }
        } catch (error) {
            console.error("Error fetching settings:", error);
            toast.error("Error loading settings");
        } finally {
            setLoading(false);
        }
    };

    // Group settings by category
    const settingsByCategory = useMemo(() => {
        const grouped = {};
        settings.forEach((setting) => {
            if (!grouped[setting.category]) {
                grouped[setting.category] = [];
            }
            grouped[setting.category].push(setting);
        });
        return grouped;
    }, [settings]);

    // Handle value change
    const handleValueChange = (settingId, value, dataType) => {
        let parsedValue = value;

        // Handle different data types
        if (dataType === "number" || dataType === "percentage" || dataType === "multiplier") {
            parsedValue = value === "" ? "" : parseFloat(value);
        } else if (dataType === "threshold_object") {
            try {
                parsedValue = typeof value === "string" ? JSON.parse(value) : value;
            } catch {
                parsedValue = value;
            }
        }

        setModifiedSettings((prev) => ({
            ...prev,
            [settingId]: parsedValue,
        }));
        setHasChanges(true);
    };

    // Get current value (modified or original)
    const getCurrentValue = (setting) => {
        if (modifiedSettings.hasOwnProperty(setting._id)) {
            return modifiedSettings[setting._id];
        }
        return setting.value;
    };

    // Check if setting is modified
    const isModified = (setting) => {
        if (!modifiedSettings.hasOwnProperty(setting._id)) return false;
        return modifiedSettings[setting._id] !== setting.value;
    };

    // Save all changes
    const handleSaveAll = async () => {
        const updates = Object.entries(modifiedSettings)
            .filter(([id, value]) => {
                const original = settings.find((s) => s._id === id);
                return original && value !== original.value;
            })
            .map(([id, value]) => ({ id, value }));

        if (updates.length === 0) {
            toast.info("No changes to save");
            return;
        }

        // Validate all updates against min/max before sending
        for (const update of updates) {
            const setting = settings.find((s) => s._id === update.id);
            if (setting && typeof update.value === "number") {
                if (setting.minValue !== undefined && update.value < setting.minValue) {
                    toast.error(`${setting.name}: Value must be at least ${setting.minValue}`);
                    return;
                }
                if (setting.maxValue !== undefined && update.value > setting.maxValue) {
                    toast.error(`${setting.name}: Value must be at most ${setting.maxValue}`);
                    return;
                }
            }
        }

        try {
            setSaving(true);
            const response = await PutCall("calculation-settings/batch", { updates }, user.token);
            if (response?.status === 200) {
                toast.success(`${updates.length} settings saved successfully`);
                // Clear the calculation settings cache so all dashboards get fresh values
                clearCalculationSettingsCache();
                await fetchSettings();
            } else {
                toast.error(response?.data?.message || "Failed to save settings");
            }
        } catch (error) {
            console.error("Error saving settings:", error);
            toast.error(error?.response?.data?.message || "Error saving settings");
        } finally {
            setSaving(false);
        }
    };

    // Reset single setting
    const handleResetSingle = async (settingId) => {
        try {
            const response = await PostCall(`calculation-settings/reset/${settingId}`, {}, user.token);
            if (response?.status === 200) {
                toast.success("Setting reset to default");
                clearCalculationSettingsCache();
                await fetchSettings();
            } else {
                toast.error("Failed to reset setting");
            }
        } catch (error) {
            console.error("Error resetting setting:", error);
            toast.error("Error resetting setting");
        }
    };

    // Reset all settings
    const handleResetAll = async () => {
        try {
            setSaving(true);
            const response = await PostCall("calculation-settings/reset-all", {}, user.token);
            if (response?.status === 200) {
                toast.success(`${response.data.count} settings reset to defaults`);
                clearCalculationSettingsCache();
                await fetchSettings();
            } else {
                toast.error("Failed to reset all settings");
            }
        } catch (error) {
            console.error("Error resetting all settings:", error);
            toast.error("Error resetting all settings");
        } finally {
            setSaving(false);
        }
    };

    // Render setting input based on data type
    const renderSettingInput = (setting) => {
        const value = getCurrentValue(setting);
        const modified = isModified(setting);

        if (setting.dataType === "threshold_object") {
            return (
                <div className="space-y-2">
                    {Object.entries(value || {}).map(([grade, threshold]) => (
                        <div key={grade} className="flex items-center gap-2">
                            <Badge variant="outline" className="w-12 justify-center">
                                {grade}
                            </Badge>
                            <span className="text-sm text-muted-foreground">≥</span>
                            <Input
                                type="number"
                                className="w-20 h-8"
                                value={threshold}
                                onChange={(e) => {
                                    const newValue = { ...value, [grade]: parseFloat(e.target.value) || 0 };
                                    handleValueChange(setting._id, newValue, setting.dataType);
                                }}
                            />
                        </div>
                    ))}
                </div>
            );
        }

        return (
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                    <Input
                        type="number"
                        step={setting.dataType === "multiplier" ? "0.1" : "1"}
                        min={setting.minValue}
                        max={setting.maxValue}
                        className={`w-24 h-9 ${modified ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20" : ""}`}
                        value={value}
                        onChange={(e) => handleValueChange(setting._id, e.target.value, setting.dataType)}
                    />
                    {setting.unit && (
                        <span className="text-sm text-muted-foreground min-w-[50px]">{setting.unit}</span>
                    )}
                    {modified && (
                        <Badge variant="outline" className="text-blue-500 border-blue-300">
                            Modified
                        </Badge>
                    )}
                </div>
                {setting.minValue !== undefined && setting.maxValue !== undefined && (
                    <span className="text-xs text-muted-foreground">
                        Range: {setting.minValue} - {setting.maxValue}
                    </span>
                )}
            </div>
        );
    };

    // Render setting card
    const renderSettingCard = (setting) => {
        const modified = isModified(setting);
        const config = CATEGORY_CONFIG[setting.category] || CATEGORY_CONFIG.thresholds;

        return (
            <div
                key={setting._id}
                className={`p-4 rounded-lg border bg-card transition-all ${modified ? "border-blue-300 shadow-sm" : "border-border"
                    }`}
            >
                <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                            <Label className="font-medium">{setting.name}</Label>
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger>
                                        <Info size={14} className="text-muted-foreground" />
                                    </TooltipTrigger>
                                    <TooltipContent side="right">
                                        <p className="max-w-xs">{setting.description}</p>
                                        {setting.minValue !== undefined && (
                                            <p className="text-xs text-muted-foreground mt-1">
                                                Range: {setting.minValue} - {setting.maxValue}
                                            </p>
                                        )}
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                            {setting.description}
                        </p>
                        <p className="text-xs text-muted-foreground/60 mt-0.5">
                            Default: {typeof setting.defaultValue === "object"
                                ? JSON.stringify(setting.defaultValue)
                                : `${setting.defaultValue}${setting.unit ? ` ${setting.unit}` : ""}`}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {renderSettingInput(setting)}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8"
                                        onClick={() => handleResetSingle(setting._id)}
                                    >
                                        <RotateCcw size={14} />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Reset to default</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>
                </div>
            </div>
        );
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[60vh]">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg">
                        <Calculator className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold">Calculation Settings</h1>
                        <p className="text-sm text-muted-foreground">
                            Configure scoring formulas and thresholds for all metrics
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={fetchSettings} disabled={saving}>
                        <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="outline" className="text-orange-500 border-orange-300">
                                <RotateCcw className="w-4 h-4 mr-2" />
                                Reset All
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Reset All Settings?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This will reset all {settings.length} calculation settings to their default values.
                                    This action cannot be undone.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleResetAll}>
                                    Reset All
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                    <Button
                        onClick={handleSaveAll}
                        disabled={!hasChanges || saving}
                        className="bg-gradient-to-r from-blue-500 to-purple-600 text-white"
                    >
                        {saving ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                            <Save className="w-4 h-4 mr-2" />
                        )}
                        Save Changes
                        {hasChanges && (
                            <Badge variant="secondary" className="ml-2">
                                {Object.keys(modifiedSettings).length}
                            </Badge>
                        )}
                    </Button>
                </div>
            </div>

            {/* Stats Bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
                {Object.entries(CATEGORY_CONFIG).map(([key, config]) => {
                    const count = settingsByCategory[key]?.length || 0;
                    const Icon = config.icon;
                    return (
                        <Card
                            key={key}
                            className={`cursor-pointer transition-all hover:shadow-md ${activeTab === key ? `ring-2 ring-primary ${config.bg}` : ""
                                }`}
                            onClick={() => setActiveTab(key)}
                        >
                            <CardContent className="p-3 flex items-center gap-2">
                                <Icon className={`w-4 h-4 ${config.color}`} />
                                <div className="min-w-0">
                                    <p className="text-xs font-medium truncate">{config.label}</p>
                                    <p className="text-lg font-bold">{count}</p>
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* Main Content */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid grid-cols-4 lg:grid-cols-8 w-full">
                    {Object.entries(CATEGORY_CONFIG).map(([key, config]) => {
                        const Icon = config.icon;
                        return (
                            <TabsTrigger key={key} value={key} className="gap-1.5">
                                <Icon className="w-4 h-4" />
                                <span className="hidden md:inline">{config.label}</span>
                            </TabsTrigger>
                        );
                    })}
                </TabsList>

                {Object.entries(CATEGORY_CONFIG).map(([key, config]) => {
                    const categorySettings = settingsByCategory[key] || [];
                    const Icon = config.icon;

                    return (
                        <TabsContent key={key} value={key} className="mt-4">
                            <Card className={`${config.bg} ${config.border}`}>
                                <CardHeader className="pb-3">
                                    <div className="flex items-center gap-2">
                                        <Icon className={`w-5 h-5 ${config.color}`} />
                                        <CardTitle>{config.label}</CardTitle>
                                    </div>
                                    <CardDescription>{config.description}</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <ScrollArea className="h-[calc(100vh-400px)]">
                                        <div className="grid gap-3">
                                            {categorySettings.length === 0 ? (
                                                <div className="text-center py-8 text-muted-foreground">
                                                    No settings in this category
                                                </div>
                                            ) : (
                                                categorySettings.map((setting) => renderSettingCard(setting))
                                            )}
                                        </div>
                                    </ScrollArea>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    );
                })}
            </Tabs>

            {/* Formula Preview */}
            <Card className="bg-slate-50 dark:bg-slate-900">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <Settings2 className="w-4 h-4" />
                        Formula Reference
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs font-mono">
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-lg">
                            <p className="font-semibold text-red-500 mb-1">Health Score</p>
                            <code className="text-muted-foreground">
                                100 - min(max, overdue×penalty) - (errors{">"}threshold ? penalty : 0) - (completion{"<"}threshold ? penalty : 0)
                            </code>
                        </div>
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-lg">
                            <p className="font-semibold text-purple-500 mb-1">Quality Hub Score</p>
                            <code className="text-muted-foreground">
                                100 - (qcLow ? penalty) - (qcHigh ? penalty) - errorRate×mult - min(errors×mult, max)
                            </code>
                        </div>
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-lg">
                            <p className="font-semibold text-blue-500 mb-1">Employee Score</p>
                            <code className="text-muted-foreground">
                                100 - (lowQC ? penalty) - errorRate×mult - errors×mult + (goodPerf ? bonus)
                            </code>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

export default isAuth(CalculationSettingsPage, ["super", "Super Developer", "Super", "admin"]);
