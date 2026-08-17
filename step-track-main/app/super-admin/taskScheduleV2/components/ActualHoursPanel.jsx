"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardHeader,
    CardContent,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import {
    Clock,
    Plus,
    TrendingDown,
    TrendingUp,
    Minus,
    Equal,
    Loader2,
    Tag,
    CalendarDays,
    FileText,
    Pencil,
    Trash2,
    User,
    BarChart3,
    ChevronDown,
    Search,
    Sparkles,
} from "lucide-react";
import { format } from "date-fns";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";

/**
 * ⏱️ ActualHoursPanel — Category-Based Hour Logger
 *
 * Features:
 * - Shows categories from linked OrderType as filterable list
 * - Autocomplete category search with custom category support
 * - Per-category: estimated vs actual with variance indicator
 * - Color-coded variance: green (under), yellow (on track), red (over)
 * - Employee breakdown by category
 * - Log/Edit/Delete hour entries
 */
export default function ActualHoursPanel({
    taskId,
    task,
    isAdmin = false,
    currentUserId,
    onHoursUpdated,
}) {
    const user = useSelector((state) => state.user?.user);
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState(null);
    const [categories, setCategories] = useState([]);
    const [showLogDialog, setShowLogDialog] = useState(false);
    const [showCategorySearch, setShowCategorySearch] = useState(false);
    const [saving, setSaving] = useState(false);

    // Log form state
    const [logForm, setLogForm] = useState({
        category: "",
        hours: "",
        date: new Date(),
        notes: "",
        isCustomCategory: false,
        onBehalfOfId: "",
        onBehalfOfName: "",
    });
    const [editingLogId, setEditingLogId] = useState(null);
    const [showEmployeeBreakdown, setShowEmployeeBreakdown] = useState(false);

    // Admin log management state
    const [allLogs, setAllLogs] = useState([]);
    const [showAllLogs, setShowAllLogs] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState({ open: false, logId: null, logDesc: "" });
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (taskId) {
            fetchSummary();
            fetchCategories();
            if (isAdmin) fetchAllLogs();
        }
    }, [taskId]);

    const fetchSummary = useCallback(async () => {
        setLoading(true);
        try {
            const response = await GetCall(`task/${taskId}/actual-hours/summary`, null, user?.token);
            if (response?.data?.success) {
                setSummary(response.data.data || response.data);
            }
        } catch (error) {
            console.error("Error fetching hours summary:", error);
        } finally {
            setLoading(false);
        }
    }, [taskId]);

    const fetchCategories = useCallback(async (query = "") => {
        try {
            const response = await GetCall(
                `task/${taskId}/actual-hours/categories${query ? `?q=${encodeURIComponent(query)}` : ""}`,
                null,
                user?.token
            );
            if (response?.data?.success) {
                setCategories(response.data.categories || []);
            }
        } catch (error) {
            console.error("Error fetching categories:", error);
        }
    }, [taskId]);

    const handleLogHours = useCallback(async () => {
        if (!logForm.category || !logForm.hours) return;
        setSaving(true);
        try {
            const endpoint = editingLogId
                ? `task/${taskId}/actual-hours/${editingLogId}`
                : `task/${taskId}/actual-hours`;

            const apiCall = editingLogId ? PutCall : PostCall;
            const body = {
                category: logForm.category,
                hours: parseFloat(logForm.hours),
                date: logForm.date,
                notes: logForm.notes || undefined,
                isCustomCategory: logForm.isCustomCategory,
            };
            // Add proxy fields for new logs only (admin logging on behalf)
            if (!editingLogId && logForm.onBehalfOfId) {
                body.onBehalfOfId = logForm.onBehalfOfId;
                body.onBehalfOfName = logForm.onBehalfOfName;
            }
            const response = await apiCall(endpoint, body, user?.token);

            if (response?.data?.success) {
                setShowLogDialog(false);
                resetForm();
                fetchSummary();
                if (isAdmin) fetchAllLogs();
                onHoursUpdated?.(response.data);
            }
        } catch (error) {
            console.error("Error logging hours:", error);
        } finally {
            setSaving(false);
        }
    }, [taskId, logForm, editingLogId, fetchSummary, onHoursUpdated]);

    const handleDeleteLog = useCallback(
        async (logId) => {
            try {
                const response = await DeleteCall(`task/${taskId}/actual-hours/${logId}`, {}, user?.token);
                if (response?.data?.success) {
                    fetchSummary();
                    onHoursUpdated?.(response.data);
                }
            } catch (error) {
                console.error("Error deleting log:", error);
            }
        },
        [taskId, fetchSummary, onHoursUpdated]
    );

    const resetForm = () => {
        setLogForm({ category: "", hours: "", date: new Date(), notes: "", isCustomCategory: false, onBehalfOfId: "", onBehalfOfName: "" });
        setEditingLogId(null);
    };

    // Admin: fetch all raw log entries
    const fetchAllLogs = useCallback(async () => {
        try {
            const response = await GetCall(`task/${taskId}/actual-hours/logs`, null, user?.token);
            if (response?.data?.success) {
                setAllLogs(response.data.logs || []);
            }
        } catch (error) {
            console.error("Error fetching all logs:", error);
        }
    }, [taskId]);

    // Admin: confirm delete
    const handleConfirmDelete = useCallback(async () => {
        if (!deleteConfirm.logId) return;
        setDeleting(true);
        try {
            const response = await DeleteCall(`task/${taskId}/actual-hours/${deleteConfirm.logId}`, {}, user?.token);
            if (response?.data?.success) {
                fetchSummary();
                fetchAllLogs();
                onHoursUpdated?.(response.data);
            }
        } catch (error) {
            console.error("Error deleting log:", error);
        } finally {
            setDeleting(false);
            setDeleteConfirm({ open: false, logId: null, logDesc: "" });
        }
    }, [taskId, deleteConfirm, fetchSummary, fetchAllLogs, onHoursUpdated]);

    // Admin: edit a log entry
    const handleEditLog = (log) => {
        setLogForm({
            category: log.category,
            hours: String(log.hours),
            date: new Date(log.date),
            notes: log.notes || "",
            isCustomCategory: log.isCustomCategory || false,
            onBehalfOfId: "",
            onBehalfOfName: "",
        });
        setEditingLogId(log._id);
        setShowLogDialog(true);
    };

    // Get team members list for on-behalf-of dropdown
    const teamMembers = task?.employee || task?.teamMembers || [];

    const getVarianceColor = (status) => {
        switch (status) {
            case "under":
                return "text-amber-600 dark:text-amber-400";
            case "over":
                return "text-destructive";
            default:
                return "text-emerald-600 dark:text-emerald-400";
        }
    };

    const getVarianceIcon = (status) => {
        switch (status) {
            case "under":
                return <TrendingDown className="w-3 h-3" />;
            case "over":
                return <TrendingUp className="w-3 h-3" />;
            default:
                return <Equal className="w-3 h-3" />;
        }
    };

    const getVarianceBg = (status) => {
        switch (status) {
            case "under":
                return "bg-amber-500/10 border-amber-500/20";
            case "over":
                return "bg-destructive/10 border-destructive/20";
            default:
                return "bg-emerald-500/10 border-emerald-500/20";
        }
    };

    if (loading) {
        return (
            <Card className="shadow-sm">
                <CardContent className="flex justify-center items-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="shadow-sm overflow-hidden">
            <CardHeader className="pb-2 bg-muted/20">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-primary" />
                        <div>
                            <CardTitle className="text-sm">Actual Hours</CardTitle>
                            <CardDescription className="text-[11px]">
                                {summary?.totals
                                    ? `${summary.totals.actualTotal}h logged / ${summary.totals.estimatedTotal}h estimated`
                                    : "No hours logged yet"}
                            </CardDescription>
                        </div>
                    </div>
                    <Button
                        size="sm"
                        className="h-7 text-xs gap-1"
                        onClick={() => {
                            resetForm();
                            setShowLogDialog(true);
                        }}
                    >
                        <Plus className="w-3 h-3" />
                        Log Hours
                    </Button>
                </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
                {/* ── Totals Bar ── */}
                {summary?.totals && (
                    <div className={`rounded-lg p-3 border ${getVarianceBg(summary.totals.overallStatus)}`}>
                        <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-medium flex items-center gap-1">
                                <BarChart3 className="w-3 h-3" />
                                Overall
                            </span>
                            <span className={`font-semibold flex items-center gap-1 ${getVarianceColor(summary.totals.overallStatus)}`}>
                                {getVarianceIcon(summary.totals.overallStatus)}
                                {summary.totals.varianceTotal > 0 ? "+" : ""}
                                {summary.totals.varianceTotal}h ({summary.totals.variancePercentageTotal}%)
                            </span>
                        </div>
                        <div className="h-2 bg-background/60 rounded-full overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${summary.totals.overallStatus === "over"
                                    ? "bg-destructive"
                                    : summary.totals.overallStatus === "under"
                                        ? "bg-amber-500"
                                        : "bg-emerald-500"
                                    }`}
                                style={{
                                    width: `${summary.totals.estimatedTotal > 0
                                        ? Math.min(
                                            (summary.totals.actualTotal / summary.totals.estimatedTotal) * 100,
                                            100
                                        )
                                        : 0
                                        }%`,
                                }}
                            />
                        </div>
                        <div className="flex justify-between text-[10px] mt-1 text-muted-foreground">
                            <span>{summary.totals.actualTotal}h logged</span>
                            <span>{summary.totals.estimatedTotal}h est.</span>
                        </div>
                    </div>
                )}

                {/* ── Category Breakdown ── */}
                {summary?.categories?.length > 0 && (
                    <ScrollArea className="max-h-[260px]">
                        <div className="space-y-2">
                            {summary.categories.map((cat, i) => (
                                <div
                                    key={i}
                                    className="flex items-center gap-3 p-2.5 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors group"
                                >
                                    {/* Category name + badge */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-medium truncate">
                                                {cat.name}
                                            </span>
                                            {cat.isCustom && (
                                                <Badge
                                                    variant="outline"
                                                    className="text-[8px] px-1 py-0 h-3.5 border-primary/30 shrink-0"
                                                >
                                                    🏷️ Custom
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="flex gap-2 text-[10px] text-muted-foreground mt-0.5">
                                            <span>Est: {cat.estimatedHours}h</span>
                                            <span>•</span>
                                            <span>Actual: {cat.actualHours}h</span>
                                            <span>•</span>
                                            <span>{cat.logCount} logs</span>
                                        </div>
                                    </div>

                                    {/* Variance badge */}
                                    <Badge
                                        variant="outline"
                                        className={`text-[10px] px-1.5 py-0 h-5 shrink-0 ${getVarianceColor(cat.status)} border-current/20`}
                                    >
                                        {getVarianceIcon(cat.status)}
                                        <span className="ml-0.5">
                                            {cat.varianceHours > 0 ? "+" : ""}
                                            {cat.varianceHours}h
                                        </span>
                                    </Badge>
                                </div>
                            ))}
                        </div>
                    </ScrollArea>
                )}

                {/* Empty state */}
                {(!summary?.categories || summary.categories.length === 0) && (
                    <div className="text-center py-6 text-muted-foreground">
                        <Clock className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        <p className="text-sm">No hours logged yet</p>
                        <p className="text-xs mt-1">
                            Click &ldquo;Log Hours&rdquo; to start tracking time against categories
                        </p>
                    </div>
                )}

                {/* ── Employee Breakdown Toggle ── */}
                {summary?.employeeBreakdown?.length > 0 && (
                    <div>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="w-full h-7 text-[11px] gap-1 text-muted-foreground"
                            onClick={() => setShowEmployeeBreakdown(!showEmployeeBreakdown)}
                        >
                            <User className="w-3 h-3" />
                            Employee Breakdown
                            <ChevronDown
                                className={`w-3 h-3 ml-auto transition-transform ${showEmployeeBreakdown ? "rotate-180" : ""
                                    }`}
                            />
                        </Button>
                        {showEmployeeBreakdown && (
                            <div className="mt-2 space-y-2 animate-in slide-in-from-top-2 duration-200">
                                {summary.employeeBreakdown.map((emp, i) => {
                                    let vClass = "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800";
                                    let panelClass = "bg-emerald-50/50 dark:bg-emerald-900/10 border-emerald-100 dark:border-emerald-800/50";

                                    if (emp.totalHours < emp.assignedHours - 0.01) {
                                        vClass = "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800";
                                        panelClass = "bg-amber-50/50 dark:bg-amber-900/10 border-amber-100 dark:border-amber-800/50";
                                    } else if (emp.totalHours > emp.assignedHours + 0.01) {
                                        vClass = "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200 dark:border-red-800";
                                        panelClass = "bg-red-50/50 dark:bg-red-900/10 border-red-100 dark:border-red-800/50";
                                    }

                                    return (
                                        <div
                                            key={i}
                                            className={`p-2 rounded-lg border ${panelClass}`}
                                        >
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="font-medium">{emp.employeeName}</span>
                                                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 border ${vClass}`}>
                                                    {emp.totalHours}h logged / {emp.assignedHours}h est.
                                                </Badge>
                                            </div>
                                            <div className="flex flex-wrap gap-1 mt-1">
                                                {emp.categories.map((cat, j) => (
                                                    <span key={j} className="text-[9px] text-muted-foreground">
                                                        {cat.name}: {cat.hours}h
                                                        {j < emp.categories.length - 1 && " •"}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* ── Admin: All Logs Table ── */}
                {isAdmin && (
                    <div>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="w-full h-7 text-[11px] gap-1 text-muted-foreground"
                            onClick={() => setShowAllLogs(!showAllLogs)}
                        >
                            <FileText className="w-3 h-3" />
                            Manage All Logs ({allLogs.length})
                            <ChevronDown
                                className={`w-3 h-3 ml-auto transition-transform ${showAllLogs ? "rotate-180" : ""}`}
                            />
                        </Button>
                        {showAllLogs && (
                            <div className="mt-2 space-y-1.5 animate-in slide-in-from-top-2 duration-200">
                                {allLogs.length === 0 ? (
                                    <p className="text-xs text-muted-foreground text-center py-3">No logs yet</p>
                                ) : (
                                    <ScrollArea className="max-h-[300px]">
                                        <div className="space-y-1">
                                            {allLogs.map((log) => (
                                                <div
                                                    key={log._id}
                                                    className="flex items-center gap-2 p-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors text-xs group"
                                                >
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="font-medium">{log.loggedByName}</span>
                                                            <span className="text-muted-foreground">•</span>
                                                            <span className="text-muted-foreground">{log.category}</span>
                                                        </div>
                                                        <div className="flex gap-2 text-[10px] text-muted-foreground mt-0.5">
                                                            <span>{log.hours}h</span>
                                                            <span>•</span>
                                                            <span>{format(new Date(log.date), "MMM dd, yyyy")}</span>
                                                            {log.notes && (
                                                                <>
                                                                    <span>•</span>
                                                                    <span className="truncate max-w-[120px]" title={log.notes}>{log.notes}</span>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-6 w-6 p-0"
                                                            onClick={() => handleEditLog(log)}
                                                        >
                                                            <Pencil className="w-3 h-3" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                                                            onClick={() => setDeleteConfirm({
                                                                open: true,
                                                                logId: log._id,
                                                                logDesc: `${log.hours}h by ${log.loggedByName} on "${log.category}"`
                                                            })}
                                                        >
                                                            <Trash2 className="w-3 h-3" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </ScrollArea>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </CardContent>

            {/* ── Log Hours Dialog ── */}
            <Dialog
                open={showLogDialog}
                onOpenChange={(open) => {
                    setShowLogDialog(open);
                    if (!open) resetForm();
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editingLogId ? "Edit Hour Log" : "Log Actual Hours"}
                        </DialogTitle>
                        <DialogDescription>
                            Record time spent on a specific task category
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        {/* Category Selection */}
                        <div className="space-y-1.5">
                            <Label className="text-xs">Category</Label>
                            <Popover open={showCategorySearch} onOpenChange={setShowCategorySearch}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className="w-full justify-between text-sm h-9 font-normal"
                                    >
                                        {logForm.category || "Select category..."}
                                        <Search className="w-3.5 h-3.5 ml-2 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-full p-0" align="start">
                                    <Command>
                                        <CommandInput
                                            placeholder="Search categories..."
                                            onValueChange={(v) => fetchCategories(v)}
                                        />
                                        <CommandList>
                                            <CommandEmpty>
                                                <div className="py-2 text-center">
                                                    <p className="text-xs text-muted-foreground mb-2">
                                                        No matching category found
                                                    </p>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="text-xs h-7 gap-1"
                                                        onClick={() => {
                                                            // Create as custom category
                                                            const input = document.querySelector(
                                                                "[cmdk-input]"
                                                            );
                                                            if (input?.value) {
                                                                setLogForm((f) => ({
                                                                    ...f,
                                                                    category: input.value,
                                                                    isCustomCategory: true,
                                                                }));
                                                                setShowCategorySearch(false);
                                                            }
                                                        }}
                                                    >
                                                        <Plus className="w-3 h-3" />
                                                        Add as custom category
                                                    </Button>
                                                </div>
                                            </CommandEmpty>
                                            <CommandGroup>
                                                {categories.map((cat, i) => (
                                                    <CommandItem
                                                        key={i}
                                                        value={cat.name}
                                                        onSelect={(value) => {
                                                            setLogForm((f) => ({
                                                                ...f,
                                                                category: cat.name,
                                                                isCustomCategory: !cat.isTemplate,
                                                            }));
                                                            setShowCategorySearch(false);
                                                        }}
                                                    >
                                                        <div className="flex justify-between w-full items-center">
                                                            <div className="flex items-center gap-2">
                                                                <Tag className="w-3 h-3 text-muted-foreground" />
                                                                <span className="text-sm">{cat.name}</span>
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                {cat.defaultHours > 0 && (
                                                                    <span className="text-[10px] text-muted-foreground">
                                                                        {cat.defaultHours}h est.
                                                                    </span>
                                                                )}
                                                                {!cat.isTemplate && (
                                                                    <Badge
                                                                        variant="outline"
                                                                        className="text-[8px] px-1 py-0 h-3.5"
                                                                    >
                                                                        Custom
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>

                        {/* Hours + Date Row */}
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs">Hours</Label>
                                <Input
                                    type="number"
                                    step="0.25"
                                    min="0"
                                    max="24"
                                    placeholder="0.0"
                                    value={logForm.hours}
                                    onChange={(e) =>
                                        setLogForm((f) => ({ ...f, hours: e.target.value }))
                                    }
                                    className="h-9 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs">Date</Label>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            className="w-full h-9 text-xs justify-start font-normal"
                                        >
                                            <CalendarDays className="w-3 h-3 mr-1.5" />
                                            {format(logForm.date, "MMM dd, yyyy")}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar
                                            mode="single"
                                            selected={logForm.date}
                                            onSelect={(d) =>
                                                d && setLogForm((f) => ({ ...f, date: d }))
                                            }
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>
                        </div>

                        {/* Notes */}
                        <div className="space-y-1.5">
                            <Label className="text-xs">Notes (optional)</Label>
                            <Textarea
                                placeholder="What was worked on..."
                                value={logForm.notes}
                                onChange={(e) =>
                                    setLogForm((f) => ({ ...f, notes: e.target.value }))
                                }
                                className="min-h-[60px] text-sm"
                            />
                        </div>

                        {/* Admin: On behalf of employee */}
                        {isAdmin && !editingLogId && teamMembers.length > 0 && (
                            <div className="space-y-1.5">
                                <Label className="text-xs">Log on behalf of (optional)</Label>
                                <select
                                    className="w-full h-9 text-sm rounded-md border border-input bg-background px-3"
                                    value={logForm.onBehalfOfId}
                                    onChange={(e) => {
                                        const emp = teamMembers.find(m => (m._id?.toString() || m.employeeId?.toString()) === e.target.value);
                                        setLogForm(f => ({
                                            ...f,
                                            onBehalfOfId: e.target.value,
                                            onBehalfOfName: emp ? emp.name : ""
                                        }));
                                    }}
                                >
                                    <option value="">Myself</option>
                                    {teamMembers.map((emp, i) => (
                                        <option key={i} value={emp._id?.toString() || emp.employeeId?.toString()}>
                                            {emp.name} ({emp.workType || emp.role || "Team"})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setShowLogDialog(false);
                                resetForm();
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleLogHours}
                            disabled={saving || !logForm.category || !logForm.hours}
                            className="gap-1.5"
                        >
                            {saving ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Clock className="w-3.5 h-3.5" />
                                    {editingLogId ? "Update" : "Log Hours"}
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Delete Confirmation Dialog ── */}
            <Dialog open={deleteConfirm.open} onOpenChange={(open) => !open && setDeleteConfirm({ open: false, logId: null, logDesc: "" })}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="text-base text-destructive">Delete Hour Log</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete this log entry?
                            <span className="block mt-2 font-medium text-foreground">{deleteConfirm.logDesc}</span>
                            This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteConfirm({ open: false, logId: null, logDesc: "" })}>
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={handleConfirmDelete} disabled={deleting}>
                            {deleting ? (
                                <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> Deleting...</>
                            ) : (
                                <><Trash2 className="w-3.5 h-3.5 mr-1" /> Delete</>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card >
    );
}
