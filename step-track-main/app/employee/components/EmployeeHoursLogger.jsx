"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import {
    Card, CardBody, CardHeader, Button, Chip, Progress, Modal,
    ModalContent, ModalHeader, ModalBody, ModalFooter, Input,
    Textarea, Select, SelectItem, Divider,
} from "@heroui/react";
import {
    Clock, Plus, TrendingDown, TrendingUp, Minus, Loader2, Tag,
    Calendar as CalendarIcon, FileText, BarChart3, User, ChevronDown,
    ChevronUp, Trash2, Pencil,
} from "lucide-react";
import { GetCall, PostCall, PutCall, DeleteCall } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";

/**
 * EmployeeHoursLogger — HeroUI-styled category-based hour logger
 *
 * Features:
 * - Categories auto-populated from linked OrderType
 * - Per-category estimated vs actual with variance
 * - Log/Edit/Delete hour entries
 * - Employee's own logged hours
 */
export default function EmployeeHoursLogger({ taskId, task, onHoursUpdated }) {
    const user = useSelector((state) => state.user?.user);
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState(null);
    const [categories, setCategories] = useState([]);
    const [showLogModal, setShowLogModal] = useState(false);
    const [saving, setSaving] = useState(false);
    const [showBreakdown, setShowBreakdown] = useState(false);

    // Log form state
    const [logForm, setLogForm] = useState({
        category: "",
        isCustomCategory: false,
        hours: "",
        date: new Date().toISOString().split("T")[0],
        notes: "",
    });
    const [editingLogId, setEditingLogId] = useState(null);

    useEffect(() => {
        if (taskId) {
            fetchSummary();
            fetchCategories();
        }
    }, [taskId]);

    const fetchSummary = useCallback(async () => {
        setLoading(true);
        try {
            const response = await GetCall(`task/${taskId}/actual-hours/summary`, null, user?.token);
            if (response?.data?.success) {
                setSummary(response.data.data || response.data);
            }
        } catch (err) {
            console.error("Error fetching hours summary:", err);
        } finally {
            setLoading(false);
        }
    }, [taskId, user]);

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
        } catch (err) {
            console.error("Error fetching categories:", err);
        }
    }, [taskId, user]);

    const handleLogHours = useCallback(async () => {
        if (!logForm.category || !logForm.hours) return;
        setSaving(true);
        try {
            const endpoint = editingLogId
                ? `task/${taskId}/actual-hours/${editingLogId}`
                : `task/${taskId}/actual-hours`;

            const payload = {
                category: logForm.category,
                hours: parseFloat(logForm.hours),
                date: logForm.date,
                notes: logForm.notes || undefined,
            };

            const response = editingLogId
                ? await PutCall(endpoint, payload, user?.token)
                : await PostCall(endpoint, payload, user?.token);

            if (response?.data?.success) {
                setShowLogModal(false);
                resetForm();
                fetchSummary();
                onHoursUpdated?.();
                addToast({
                    title: editingLogId ? "Hours Updated ✏️" : "Hours Logged ⏱️",
                    description: `${logForm.hours}h logged for ${logForm.category}`,
                    color: "success",
                });
            } else {
                addToast({
                    title: "Error",
                    description: response?.data?.message || "Failed to log hours",
                    color: "danger",
                });
            }
        } catch (err) {
            console.error("Error logging hours:", err);
            addToast({ title: "Error", description: "Failed to save hours", color: "danger" });
        } finally {
            setSaving(false);
        }
    }, [taskId, logForm, editingLogId, user, fetchSummary, onHoursUpdated]);

    const handleDeleteLog = useCallback(async (logId) => {
        try {
            const response = await DeleteCall(`task/${taskId}/actual-hours/${logId}`, {}, user?.token);
            if (response?.data?.success) {
                fetchSummary();
                onHoursUpdated?.();
                addToast({ title: "Log Deleted", description: "Hour entry removed", color: "warning" });
            }
        } catch (err) {
            console.error("Error deleting log:", err);
        }
    }, [taskId, user, fetchSummary, onHoursUpdated]);

    const resetForm = () => {
        setLogForm({ category: "", isCustomCategory: false, hours: "", date: new Date().toISOString().split("T")[0], notes: "" });
        setEditingLogId(null);
    };

    const getVarianceColor = (status) => {
        switch (status) {
            case "under": return "warning";
            case "over": return "danger";
            default: return "success";
        }
    };

    const getVarianceIcon = (status) => {
        switch (status) {
            case "under": return <TrendingDown className="w-3 h-3" />;
            case "over": return <TrendingUp className="w-3 h-3" />;
            default: return <Minus className="w-3 h-3" />;
        }
    };

    if (loading) {
        return (
            <Card>
                <CardBody className="flex justify-center items-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </CardBody>
            </Card>
        );
    }

    const totals = summary?.totals;

    return (
        <>
            <Card className="shadow-md">
                <CardHeader className="flex justify-between items-center pb-2">
                    <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        <div>
                            <h4 className="font-semibold text-sm">Actual Hours</h4>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {totals
                                    ? `${totals.actualTotal}h logged / ${totals.estimatedTotal}h estimated`
                                    : "No hours logged yet"}
                            </p>
                        </div>
                    </div>
                    <Button
                        size="sm"
                        color="primary"
                        variant="shadow"
                        startContent={<Plus className="h-3.5 w-3.5" />}
                        onPress={() => {
                            resetForm();
                            setShowLogModal(true);
                        }}
                    >
                        Log Hours
                    </Button>
                </CardHeader>

                <CardBody className="space-y-4 pt-0">
                    {/* Totals Bar */}
                    {totals && (
                        <div className={`rounded-lg p-3 border ${totals.overallStatus === "over"
                            ? "bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-800"
                            : totals.overallStatus === "under"
                                ? "bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800"
                                : "bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800"
                            }`}>
                            <div className="flex items-center justify-between text-xs mb-2">
                                <span className="font-medium flex items-center gap-1">
                                    <BarChart3 className="w-3 h-3" />
                                    Overall
                                </span>
                                <Chip
                                    size="sm"
                                    variant="flat"
                                    color={getVarianceColor(totals.overallStatus)}
                                    startContent={getVarianceIcon(totals.overallStatus)}
                                    className="text-[10px] h-5"
                                >
                                    {totals.varianceTotal > 0 ? "+" : ""}
                                    {totals.varianceTotal}h ({totals.variancePercentageTotal}%)
                                </Chip>
                            </div>
                            <Progress
                                value={totals.estimatedTotal > 0
                                    ? Math.min((totals.actualTotal / totals.estimatedTotal) * 100, 100) : 0}
                                color={getVarianceColor(totals.overallStatus)}
                                size="sm"
                                className="max-w-full"
                            />
                            <div className="flex justify-between text-[10px] mt-1 text-gray-500">
                                <span>0h</span>
                                <span>{totals.estimatedTotal}h est.</span>
                            </div>
                        </div>
                    )}

                    {/* Category Breakdown */}
                    {summary?.categories?.length > 0 && (
                        <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                            {summary.categories.map((cat, i) => (
                                <div
                                    key={i}
                                    className="flex items-center gap-3 p-2.5 rounded-lg bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                >
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-medium truncate">{cat.name}</span>
                                            {cat.isCustom && (
                                                <Chip size="sm" variant="flat" className="text-[8px] h-4 px-1">Custom</Chip>
                                            )}
                                        </div>
                                        <div className="flex gap-2 text-[10px] text-gray-500 mt-0.5">
                                            <span>Est: {cat.estimatedHours}h</span>
                                            <span>•</span>
                                            <span>Actual: {cat.actualHours}h</span>
                                            <span>•</span>
                                            <span>{cat.logCount} logs</span>
                                        </div>
                                    </div>
                                    <Chip
                                        size="sm"
                                        variant="flat"
                                        color={getVarianceColor(cat.status)}
                                        startContent={getVarianceIcon(cat.status)}
                                        className="text-[10px] h-5 shrink-0"
                                    >
                                        {cat.varianceHours > 0 ? "+" : ""}
                                        {cat.varianceHours}h
                                    </Chip>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Empty state */}
                    {(!summary?.categories || summary.categories.length === 0) && (
                        <div className="text-center py-6 text-gray-400">
                            <Clock className="w-8 h-8 mx-auto mb-2 opacity-40" />
                            <p className="text-sm">No hours logged yet</p>
                            <p className="text-xs mt-1">Click "Log Hours" to start tracking time against categories</p>
                        </div>
                    )}

                    {/* Employee Breakdown Toggle */}
                    {summary?.employeeBreakdown?.length > 0 && (
                        <div>
                            <Button
                                variant="light"
                                size="sm"
                                className="w-full text-gray-500 text-xs h-7"
                                startContent={<User className="w-3 h-3" />}
                                endContent={showBreakdown ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                onPress={() => setShowBreakdown(!showBreakdown)}
                            >
                                Employee Breakdown
                            </Button>
                            {showBreakdown && (
                                <div className="mt-2 space-y-2 animate-appearance-in">
                                    {summary.employeeBreakdown.map((emp, i) => {
                                        let vColor = "success";
                                        if (emp.totalHours < emp.assignedHours - 0.01) vColor = "warning";
                                        else if (emp.totalHours > emp.assignedHours + 0.01) vColor = "danger";

                                        return (
                                            <div key={i} className={`p-2 rounded-lg border ${vColor === "danger" ? "bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-800" : vColor === "warning" ? "bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800" : "bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800"}`}>
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="font-medium">{emp.employeeName}</span>
                                                    <Chip size="sm" variant="flat" color={vColor} className="text-[10px] h-4">
                                                        {emp.totalHours}h logged / {emp.assignedHours}h est.
                                                    </Chip>
                                                </div>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {emp.categories?.map((cat, j) => (
                                                        <span key={j} className="text-[9px] text-gray-500">
                                                            {cat.name}: {cat.hours}h{j < emp.categories.length - 1 && " •"}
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
                </CardBody>
            </Card>

            {/* Log Hours Modal */}
            <Modal
                isOpen={showLogModal}
                onClose={() => { setShowLogModal(false); resetForm(); }}
                size="md"
            >
                <ModalContent>
                    <ModalHeader>
                        <div>
                            <h3 className="text-base font-bold">
                                {editingLogId ? "Edit Hour Log" : "Log Actual Hours"}
                            </h3>
                            <p className="text-xs text-gray-500">
                                Record time spent on a specific task category
                            </p>
                        </div>
                    </ModalHeader>
                    <ModalBody className="space-y-4">
                        {/* Category Selection — auto from order type or custom input */}
                        {logForm.isCustomCategory ? (
                            <div className="space-y-2">
                                <div className="flex justify-between items-center px-1">
                                    <span className="text-sm font-medium">Custom Category</span>
                                    <Button
                                        size="sm"
                                        variant="light"
                                        color="primary"
                                        className="h-6 min-h-0 px-2 text-[10px]"
                                        onPress={() => setLogForm(f => ({ ...f, isCustomCategory: false, category: "" }))}
                                    >
                                        Use predefined list
                                    </Button>
                                </div>
                                <Input
                                    placeholder="e.g., PDF Downloading, Extra Research..."
                                    value={logForm.category}
                                    onValueChange={(v) => setLogForm((f) => ({ ...f, category: v }))}
                                    startContent={<Pencil className="h-3.5 w-3.5 text-gray-400" />}
                                />
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex justify-between items-center px-1">
                                    <span className="text-sm font-medium">Category</span>
                                    <Button
                                        size="sm"
                                        variant="light"
                                        color="primary"
                                        className="h-6 min-h-0 px-2 text-[10px]"
                                        onPress={() => setLogForm(f => ({ ...f, isCustomCategory: true, category: "" }))}
                                    >
                                        + Add custom category
                                    </Button>
                                </div>
                                <Select
                                    placeholder="Select a category"
                                    selectedKeys={logForm.category ? [logForm.category] : []}
                                    onSelectionChange={(keys) => {
                                        const val = Array.from(keys)[0];
                                        setLogForm((f) => ({ ...f, category: val }));
                                    }}
                                    description={categories.length > 0
                                        ? `${categories.length} categories from order type`
                                        : "Loading categories..."
                                    }
                                    startContent={<Tag className="h-3.5 w-3.5 text-gray-400" />}
                                >
                                    {categories.map((cat) => (
                                        <SelectItem key={cat.name} textValue={cat.name}>
                                            <div className="flex justify-between items-center w-full">
                                                <span>{cat.name}</span>
                                                <div className="flex items-center gap-2">
                                                    {cat.defaultHours > 0 && (
                                                        <span className="text-[10px] text-gray-400">
                                                            {cat.defaultHours}h est.
                                                        </span>
                                                    )}
                                                    {!cat.isTemplate && (
                                                        <Chip size="sm" variant="flat" className="text-[8px] h-4">Custom</Chip>
                                                    )}
                                                </div>
                                            </div>
                                        </SelectItem>
                                    ))}
                                </Select>
                            </div>
                        )}

                        {/* Hours & Date */}
                        <div className="grid grid-cols-2 gap-3">
                            <Input
                                type="number"
                                label="Hours"
                                placeholder="0.0"
                                step="0.25"
                                min="0"
                                max="24"
                                value={logForm.hours}
                                onValueChange={(v) => setLogForm((f) => ({ ...f, hours: v }))}
                                startContent={<Clock className="h-3.5 w-3.5 text-gray-400" />}
                            />
                            <Input
                                type="date"
                                label="Date"
                                value={logForm.date}
                                onValueChange={(v) => setLogForm((f) => ({ ...f, date: v }))}
                                startContent={<CalendarIcon className="h-3.5 w-3.5 text-gray-400" />}
                            />
                        </div>

                        {/* Notes */}
                        <Textarea
                            label="Notes (optional)"
                            placeholder="What was worked on..."
                            value={logForm.notes}
                            onValueChange={(v) => setLogForm((f) => ({ ...f, notes: v }))}
                            minRows={2}
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => { setShowLogModal(false); resetForm(); }}>
                            Cancel
                        </Button>
                        <Button
                            color="primary"
                            isLoading={saving}
                            isDisabled={!logForm.category || !logForm.hours}
                            startContent={!saving && <Clock className="h-4 w-4" />}
                            onPress={handleLogHours}
                        >
                            {saving ? "Saving..." : editingLogId ? "Update" : "Log Hours"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </>
    );
}
