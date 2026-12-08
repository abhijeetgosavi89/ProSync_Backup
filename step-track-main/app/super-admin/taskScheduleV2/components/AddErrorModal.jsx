"use client";
import React, { useState, useMemo, useEffect } from "react";
import {
    Search,
    AlertTriangle,
    Plus,
    Minus,
    CheckCircle,
    AlertCircle,
    Trash2,
    Info,
    Check,
    X
} from "lucide-react";

// Shadcn UI Components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { isErrorSelectable, isErrorDisabled } from "./errorSelectable";

export default function AddErrorModal({
    isOpen,
    onClose,
    employee,
    errorList = [],
    currentErrors = [],
    onSave,
    onVerifyNoErrors,
}) {
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedTab, setSelectedTab] = useState("all");
    const [selectedErrors, setSelectedErrors] = useState([]);

    // Initialize with current errors when modal opens
    useEffect(() => {
        if (isOpen) {
            if (currentErrors && currentErrors.length > 0) {
                // Each existing error gets an instanceId for multi-instance support
                setSelectedErrors(currentErrors.map((err, index) => ({
                    instanceId: err.instanceId || `existing-${err._id}-${index}`,
                    _id: err._id,
                    errorTypeId: err.errorTypeId,
                    errorColor: err.errorColor || err.textColor || "#EF4444",
                })));
            } else {
                setSelectedErrors([]);
            }
            setSearchQuery("");
            setSelectedTab("all");
        }
    }, [isOpen, currentErrors]);

    // Disabled errors are not offered for new additions; ones this employee already has stay visible so they can be removed
    const pickable = useMemo(() => {
        const have = new Set(selectedErrors.map((e) => String(e._id)));
        return errorList.filter((err) => isErrorSelectable(err) || (!err.isDeleted && have.has(String(err._id))));
    }, [errorList, selectedErrors]);

    // Group errors by category (instead of first letter series)
    const errorGroups = useMemo(() => {
        const groups = {};
        pickable.forEach((err) => {
            if (err.isDeleted) return;
            // Use category name, fallback to 'Uncategorized'
            const categoryName = err.category?.name || 'Uncategorized';
            if (!groups[categoryName]) {
                groups[categoryName] = {
                    errors: [],
                    color: err.category?.color || '#6B7280',
                    code: err.category?.code || 'UNCAT'
                };
            }
            groups[categoryName].errors.push(err);
        });
        // Sort errors within each group by errorTypeId
        Object.keys(groups).forEach((key) => {
            groups[key].errors.sort((a, b) => a.errorTypeId.localeCompare(b.errorTypeId));
        });
        return groups;
    }, [pickable]);

    // Get available tabs
    const tabs = useMemo(() => {
        const sortedKeys = Object.keys(errorGroups).sort();
        return ["all", ...sortedKeys];
    }, [errorGroups]);

    // Filter errors based on search and tab
    const filteredErrors = useMemo(() => {
        let errors = [];

        if (selectedTab === "all") {
            errors = pickable.filter(err => !err.isDeleted);
        } else {
            errors = errorGroups[selectedTab]?.errors || [];
        }

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            errors = errors.filter(
                (err) =>
                    err.errorTypeId?.toLowerCase().includes(query) ||
                    err.description?.toLowerCase().includes(query)
            );
        }

        return errors;
    }, [pickable, errorGroups, selectedTab, searchQuery]);

    // Count how many times an error type is selected
    const getErrorCount = (errorId) => {
        return selectedErrors.filter((e) => e._id === errorId || e._id?.toString() === errorId?.toString()).length;
    };

    // Check if error is already selected (at least once)
    const isErrorSelected = (errorId) => {
        return getErrorCount(errorId) > 0;
    };

    // Add error instance (always adds, allows duplicates)
    const handleAddError = (error) => {
        const newInstance = {
            instanceId: `${error._id}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            _id: error._id,
            errorTypeId: error.errorTypeId,
            errorColor: error.textColor || "#EF4444",
        };
        setSelectedErrors((prev) => [...prev, newInstance]);
    };

    // Remove one instance of an error (removes the last added instance of that type)
    const handleRemoveOneInstance = (errorId) => {
        setSelectedErrors((prev) => {
            const indexToRemove = prev.findLastIndex((e) => e._id === errorId || e._id?.toString() === errorId?.toString());
            if (indexToRemove !== -1) {
                return prev.filter((_, i) => i !== indexToRemove);
            }
            return prev;
        });
    };

    // Remove specific instance by instanceId
    const handleRemoveInstance = (instanceId) => {
        setSelectedErrors((prev) => prev.filter((e) => e.instanceId !== instanceId));
    };

    // Click on error row: Always add a new instance
    const handleClickError = (error) => {
        handleAddError(error);
    };

    // Save and close
    const handleSave = () => {
        onSave(selectedErrors);
        onClose();
    };

    // Clear all
    const handleClearAll = () => {
        setSelectedErrors([]);
    };

    // Get error count by category for badges
    const getCategoryCount = (categoryName) => {
        if (categoryName === "all") {
            return selectedErrors.length;
        }
        // Count selected errors that belong to this category
        return selectedErrors.filter((e) => {
            const errorData = errorList.find(err => err._id === e._id);
            return (errorData?.category?.name || 'Uncategorized') === categoryName;
        }).length;
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-[960px] w-[92vw] sm:max-w-[960px] flex flex-col h-[85vh] max-h-[90vh] p-0 gap-0 shadow-2xl">
                <DialogHeader className="px-6 py-4 border-b shrink-0 bg-muted/10">
                    <div className="flex items-center gap-3">
                        <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-sm"
                            style={{ backgroundColor: employee?.color || "#6366f1" }}
                        >
                            {employee?.initial || employee?.name?.charAt(0) || "?"}
                        </div>
                        <div>
                            <DialogTitle className="flex items-center gap-2">
                                <AlertTriangle size={20} className="text-orange-500" />
                                Add QC Errors
                            </DialogTitle>
                            <DialogDescription className="text-sm text-muted-foreground">
                                for {employee?.name || employee?.initial || "Employee"}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="flex-1 overflow-hidden flex flex-col p-4 space-y-4">
                    {/* Search Bar */}
                    <div className="relative shrink-0">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search errors by code or description..."
                            className="pl-9 bg-background"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    {/* Selected Errors Summary */}
                    {selectedErrors.length > 0 && (
                        <div className="bg-orange-50 dark:bg-orange-900/10 rounded-lg p-3 border border-orange-100 dark:border-orange-800 shrink-0">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-sm font-semibold text-orange-700 dark:text-orange-300 flex items-center gap-2">
                                    <AlertCircle size={16} />
                                    Selected Errors ({selectedErrors.length})
                                </span>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                                    onClick={handleClearAll}
                                >
                                    <Trash2 size={12} className="mr-1" /> Clear All
                                </Button>
                            </div>
                            <div className="flex flex-wrap gap-2 max-h-[60px] overflow-y-auto">
                                {selectedErrors.map((err) => (
                                    <Badge
                                        key={err.instanceId}
                                        variant="outline"
                                        className="pl-2 pr-1 py-0.5 gap-1 bg-background"
                                        style={{
                                            borderColor: err.errorColor,
                                            color: err.errorColor,
                                        }}
                                    >
                                        {err.errorTypeId}
                                        <button
                                            onClick={() => handleRemoveInstance(err.instanceId)}
                                            className="ml-1 hover:bg-muted rounded-full p-0.5"
                                        >
                                            <X size={12} />
                                        </button>
                                    </Badge>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Error Series Tabs & List */}
                    <div className="flex-1 flex flex-col min-h-0">
                        <Tabs
                            value={selectedTab}
                            onValueChange={setSelectedTab}
                            className="flex-1 flex flex-col min-h-0"
                        >
                            <TabsList className="w-full justify-start h-auto flex-wrap gap-y-1 bg-transparent p-0 border-b rounded-none mb-2">
                                {tabs.map((tab) => (
                                    <TabsTrigger
                                        key={tab}
                                        value={tab}
                                        className="data-[state=active]:bg-background data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-3 py-2 h-auto"
                                    >
                                        <div className="flex items-center gap-1.5">
                                            {/* Show category color dot for non-All tabs */}
                                            {tab !== "all" && errorGroups[tab]?.color && (
                                                <div
                                                    className="w-2 h-2 rounded-full"
                                                    style={{ backgroundColor: errorGroups[tab].color }}
                                                />
                                            )}
                                            <span className="capitalize">
                                                {tab === "all" ? "All" : tab}
                                            </span>
                                            {getCategoryCount(tab) > 0 && (
                                                <Badge
                                                    variant="secondary"
                                                    className="px-1.5 h-4 min-w-[16px] flex justify-center bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                >
                                                    {getCategoryCount(tab)}
                                                </Badge>
                                            )}
                                        </div>
                                    </TabsTrigger>
                                ))}
                            </TabsList>

                            <ScrollArea className="flex-1 border rounded-md bg-muted/5">
                                <div className="p-2 space-y-1.5">
                                    {filteredErrors.length === 0 ? (
                                        <div className="text-center py-12 text-muted-foreground flex flex-col items-center">
                                            <Info size={32} className="mb-2 opacity-50" />
                                            <p>No errors found</p>
                                            {searchQuery && (
                                                <p className="text-sm mt-1">Try a different search term</p>
                                            )}
                                        </div>
                                    ) : (
                                        filteredErrors.map((error) => {
                                            const count = getErrorCount(error._id);
                                            const isSelected = count > 0;
                                            return (
                                                <div
                                                    key={error._id}
                                                    onClick={() => handleClickError(error)}
                                                    className={cn(
                                                        "flex items-center gap-3 p-3 rounded-lg transition-all duration-150 border-2 cursor-pointer select-none",
                                                        isSelected
                                                            ? "bg-primary/5 border-primary shadow-xs"
                                                            : "bg-background hover:bg-muted/70 border-transparent hover:border-border/50"
                                                    )}
                                                >
                                                    {/* Color Indicator */}
                                                    <div
                                                        className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                                                        style={{ backgroundColor: error.textColor || "#EF4444" }}
                                                    />

                                                    {/* Error Code */}
                                                    <div
                                                        className="font-mono font-bold text-sm min-w-[54px] shrink-0"
                                                        style={{ color: error.textColor || "#EF4444" }}
                                                    >
                                                        {error.errorTypeId}
                                                    </div>
                                                    {isErrorDisabled(error) && <span className="shrink-0 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800" title="Disabled in Error Management: can be removed, not added again">Disabled</span>}

                                                    {/* Description with 2-line description wrapping (line-clamp-2) */}
                                                    <div className="flex-1 text-sm text-foreground line-clamp-2 break-words leading-snug min-w-0 pr-2">
                                                        {error.description}
                                                    </div>

                                                    {/* Responsive Right-Side Stepper / + Add Button */}
                                                    <div className="flex items-center shrink-0">
                                                        {isSelected ? (
                                                            <div className="flex items-center gap-1.5 bg-muted/80 p-0.5 rounded-lg border border-border/60">
                                                                <Button
                                                                    type="button"
                                                                    size="icon"
                                                                    variant="ghost"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleRemoveOneInstance(error._id);
                                                                    }}
                                                                    className="h-7 w-7 rounded-md bg-red-100/90 hover:bg-red-200 text-red-600 dark:bg-red-950/60 dark:hover:bg-red-900/80 dark:text-red-400 p-0 transition-colors"
                                                                    title="Remove instance"
                                                                >
                                                                    <Minus size={14} className="stroke-[2.5]" />
                                                                </Button>
                                                                <span className="min-w-[24px] text-center text-xs font-bold text-foreground px-1">
                                                                    {count}
                                                                </span>
                                                                <Button
                                                                    type="button"
                                                                    size="icon"
                                                                    variant="ghost"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleClickError(error);
                                                                    }}
                                                                    className="h-7 w-7 rounded-md bg-emerald-100/90 hover:bg-emerald-200 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/80 dark:text-emerald-400 p-0 transition-colors"
                                                                    title="Add another instance"
                                                                >
                                                                    <Plus size={14} className="stroke-[2.5]" />
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleClickError(error);
                                                                }}
                                                                className="h-8 px-2.5 sm:px-3 text-xs font-semibold gap-1.5 border-emerald-300/80 text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/60 transition-all shadow-xs"
                                                            >
                                                                <Plus size={14} className="stroke-[2.5]" />
                                                                <span className="font-medium">Add</span>
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </ScrollArea>
                        </Tabs>
                    </div>
                </div>

                <DialogFooter className="px-6 py-4 border-t shrink-0">
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button onClick={handleSave}>
                        <CheckCircle size={16} className="mr-2" />
                        Save {selectedErrors.length > 0 && `(${selectedErrors.length})`}
                    </Button>
                    <Button
                        variant="secondary"
                        className="bg-green-100 text-green-700 hover:bg-green-200 border-green-200"
                        onClick={() => {
                            if (selectedErrors.length > 0) {
                                alert("Please clear selected errors first to verify 'No Errors'");
                                return;
                            }
                            if (onVerifyNoErrors) onVerifyNoErrors();
                            onClose();
                        }}
                    >
                        <CheckCircle size={16} className="mr-2" />
                        Verify No Errors
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog >
    );
}
