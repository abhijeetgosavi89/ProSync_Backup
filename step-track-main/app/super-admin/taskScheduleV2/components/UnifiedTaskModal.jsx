"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import {
    Loader2,
    Save,
    Users,
    FileText,
    Calendar as CalendarIcon,
    Link as LinkIcon,
    MessageCircle,
} from "lucide-react";

import { format } from "date-fns";
import { toast } from "sonner";

import { GetCall, PutCall, PostCall } from "@/app/assets/apicall";
import { getPermissions } from "@/app/utilities/permissions";
import { types } from "../../projects/components/AddProject";

import TaskInsightsPanel from "./TaskInsightsPanel";
import AddEmpModel from "./AddEmpModel";
import SelectProjectModal from "./SelectProjectModal";
import WorkLogs from "./WorkLogs";
import TaskComments from "@/app/components/TaskComments";

// Shadcn UI Components
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { Calendar } from "@/components/ui/calendar";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// Constants
const PRIORITY = ["Low", "Medium", "High", "Urgent"];
const DRAFTING_STATUS = [
    "Not Started",
    "In Progress",
    "On Hold",
    "Delivered",
    "Completed",
];
const TASK_TYPE = ["New", "Revision", "Rework", "Additional"];
const DIFFICULTY = ["Easy", "Moderate", "Complex"];

/**
 * UnifiedTaskModal - Combines task details and employee management in one view
 * Replaces the two-step AddTaskModal with a single unified interface
 */
export default function UnifiedTaskModal({
    isOpen,
    onClose,
    For = "edit", // "add" or "edit"
    employee: initialEmployee,
    setSelectedEmployee,
    reLoad,
    realTimeUserData,
    wsRef,
}) {
    const user = useSelector((state) => state.user.user);
    const taskPermissions = getPermissions(user?.userRole, "live-tasks");

    // State
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errorList, setErrorList] = useState([]);
    const [selectProjectModal, setSelectProjectModal] = useState(false);
    const [empIsOpen, setEmpIsOpen] = useState(false);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

    const [accordionValue, setAccordionValue] = useState(["details", "team"]);


    // Task data state
    const [taskData, setTaskData] = useState({
        _id: null,
        assignDate: new Date(),
        taskType: "New",
        taskFor: "live",
        priority: "High",
        orderType: ["Takeoff"],
        draftingStatus: "In Progress",
        qCStatus: "Pending",
        dueDateByClient: null,
        taskDeliveryDate: null,
        isTaskDelivered: false,
        queryRfi: false,
        projectLogSheet: false,
        difficultyLevel: "Moderate",
        scheduleType: "live",
        employee: [],
        draftingHours: 0,
        qcHours: 0,
        logSheetLink: "",
        coordinatorId: null,
        project: null,
    });

    // Ref for WorkLogs save function
    const workLogsSaveRef = useRef(null);

    // Fetch error list (errors are now global, not client-specific)
    const fetchErrorList = async () => {
        try {
            // Use POST to error/get-all-errors-v2 endpoint
            const res = await PostCall("error/get-all-errors-v2", { page: 1, limit: 1000, filter: 'active' }, user.token);
            if (res?.status === 200) {
                // Backend returns 'errors' array in the response
                const errors = res.data?.errors || [];
                setErrorList(errors);
            } else {
                setErrorList([]);
            }
        } catch (error) {
            console.error("Error fetching error list:", error);
            setErrorList([]);
        }
    };

    // Initialize task data when modal opens
    useEffect(() => {
        if (isOpen && initialEmployee) {
            const task = initialEmployee;

            // Helper to parse date string to Date object
            const safeDate = (dateStr) => {
                if (!dateStr) return null;
                const d = new Date(dateStr);
                return isNaN(d.getTime()) ? null : d;
            };

            setTaskData({
                _id: task._id,
                assignDate: safeDate(task.assignedDate) || new Date(),
                taskType: task.taskType || "New",
                taskFor: "live",
                priority: task.priority || "High",
                orderType: task.orderType ? [...task.orderType] : ["Takeoff"],
                draftingStatus: task.draftingStatus || "In Progress",
                qCStatus: task.qCStatus || "Pending",
                dueDateByClient: safeDate(task.dueDateByClient),
                taskDeliveryDate: safeDate(task.taskDeliveryDate),
                isTaskDelivered: task.isTaskDelivered || false,
                queryRfi: task.queryRfi || false,
                projectLogSheet: task.projectLogSheet || false,
                difficultyLevel: task.difficultyLevel || "Moderate",
                scheduleType: task.scheduleType || "live",
                employee: task.employee || [],
                draftingHours: task.draftingHours || 0,
                qcHours: task.qcHours || 0,
                logSheetLink: task.logSheetLink || "",
                coordinatorId: task.coordinatorId || null,
                coordinatorId: task.coordinatorId || null,
                project: task.project || null,
                errorConfirmed: task.errorConfirmed || false, // Initialize verified state
            });

            // Fetch global error list (errors are no longer client-specific)
            fetchErrorList();

            setHasUnsavedChanges(false);

        }
    }, [isOpen, initialEmployee]);


    // Handle unified field changes
    const handleFieldChange = useCallback((updates) => {
        setTaskData((prev) => ({ ...prev, ...updates }));
        setHasUnsavedChanges(true);
    }, []);

    // Handle project selection
    const handleProjectSelect = useCallback((project) => {
        handleFieldChange({
            project: {
                _id: project._id,
                projectDate: project.projectDate,
                projectName: project.projectName,
                projectNumber: project.projectNumber,
                clientName: project.clientName,
                clientDepartment: project.clientDepartment,
                clientId: project.clientId,
                projectType: project.projectType,
            },
        });

        // Fetch global error list (errors are no longer client-specific)
        fetchErrorList();
    }, [handleFieldChange]);

    // Save all changes
    const handleSave = async () => {
        setSaving(true);
        try {
            if (workLogsSaveRef.current) {
                await workLogsSaveRef.current();
            }

            // ✅ VALIDATION: Prevent completion if errors are unverified (still "-")
            if (taskData.draftingStatus === "Completed") {
                // Determine effective error count from current employee data
                // Note: 'totals' is calculated in render, we recalculate or use state if reliable.
                // Using the calculate logic here to be safe:
                const employees = taskData.employee || [];
                const currentErrorCount = employees.reduce((sum, emp) => sum + (emp.employeeErrors?.length || 0), 0);

                if (currentErrorCount === 0 && !taskData.errorConfirmed) {
                    toast.error("Cannot Complete Task", {
                        description: "Please confirm that there are 0 errors (click the Error badge) before marking as Completed."
                    });
                    setSaving(false);
                    return; // HARD STOP
                }
            }

            if (taskData._id) {
                // Ensure dates are formatted correctly for backend
                const payload = {
                    ...taskData,
                    assignedDate: taskData.assignDate, // Map back to key expected by backend
                };

                const res = await PutCall("task", payload, user.token);
                if (res.status === 200) {
                    toast.success("Task updated successfully");
                } else {
                    throw new Error("Failed to update task details");
                }
            } else {
                toast.success("Work logs updated");
            }

            setHasUnsavedChanges(false);
            if (reLoad) reLoad();
            onClose();
        } catch (error) {
            console.error("Error saving task:", error);
            toast.error("Failed to save task. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    // Handle close with unsaved changes warning
    const handleClose = () => {
        if (hasUnsavedChanges) {
            const confirm = window.confirm(
                "You have unsaved changes. Are you sure you want to close?"
            );
            if (!confirm) return;
        }
        onClose();
    };

    // Calculate totals for display
    const totals = useMemo(() => {
        const employees = taskData.employee || [];
        const totalHours = employees.reduce((sum, emp) => {
            const hours = emp.workLogs?.reduce((s, log) => s + (parseFloat(log.hours) || 0), 0) || 0;
            return sum + hours;
        }, 0);
        const totalQCHours = employees.reduce((sum, emp) => {
            const hours = emp.workLogs?.reduce((s, log) => s + (parseFloat(log.qcHours) || 0), 0) || 0;
            return sum + hours;
        }, 0);
        const errorCount = employees.reduce((sum, emp) => {
            return sum + (emp.employeeErrors?.length || 0);
        }, 0);
        return { totalHours, totalQCHours, errorCount };
    }, [taskData.employee]);

    // Format date for display
    const formatDisplayDate = (date) => {
        return date ? format(date, "MMM dd, yyyy") : "Pick a date";
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="max-w-[95vw] h-[95vh] flex flex-col p-0 gap-0">
                {/* Header */}
                <DialogHeader className="px-6 py-4 border-b flex flex-row items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <DialogTitle className="text-lg font-semibold">
                            {For === "add" ? "Add Task" : "Edit Task"}
                        </DialogTitle>
                        {taskData.project?.projectName && (
                            <Badge variant="secondary" className="font-normal">
                                {taskData.project.projectName}
                            </Badge>
                        )}
                        {hasUnsavedChanges && (
                            <Badge variant="destructive" className="animate-pulse">
                                Unsaved
                            </Badge>
                        )}
                    </div>
                    <div className="flex items-center gap-3 mr-8">
                        <Badge variant="outline" className="h-7">
                            {totals.totalHours.toFixed(1)} hrs | {totals.totalQCHours.toFixed(1)} QC
                        </Badge>

                        {/* Error Count Badge with Verification Logic */}
                        <div className="flex items-center gap-2">
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Badge
                                        variant={totals.errorCount > 0 ? "destructive" : "outline"}
                                        className={cn(
                                            "h-7 cursor-pointer hover:bg-muted/50 transition-colors gap-1",
                                            // Green if 0 errors AND verified
                                            totals.errorCount === 0 && taskData.errorConfirmed && "border-green-500 text-green-600 bg-green-50",
                                            // Warning/Default if unverified
                                            totals.errorCount === 0 && !taskData.errorConfirmed && "border-dashed border-amber-500 text-amber-600"
                                        )}
                                    >
                                        {/* Show count or '-' */}
                                        {totals.errorCount > 0
                                            ? `${totals.errorCount} Errors`
                                            : taskData.errorConfirmed
                                                ? "0 Errors (Verified)"
                                                : "- Errors (Unverified)"
                                        }
                                    </Badge>
                                </PopoverTrigger>
                                <PopoverContent className="w-64 p-3">
                                    <div className="space-y-2">
                                        <h4 className="font-medium text-sm">Error Validation</h4>
                                        <p className="text-xs text-muted-foreground">
                                            {totals.errorCount > 0
                                                ? "Errors detected. Please fix them to verify."
                                                : "Please confirm that there are truly no errors before completing the task."}
                                        </p>
                                        {totals.errorCount === 0 && (
                                            <div className="flex items-center space-x-2 pt-2">
                                                <Checkbox
                                                    id="error-confirm"
                                                    checked={taskData.errorConfirmed}
                                                    onCheckedChange={(checked) => handleFieldChange({ errorConfirmed: checked })}
                                                />
                                                <Label htmlFor="error-confirm" className="text-sm cursor-pointer">
                                                    Confirm 0 Errors
                                                </Label>
                                            </div>
                                        )}
                                    </div>
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>
                </DialogHeader>

                {/* Body - Two Column Layout */}
                <div className="flex-1 flex overflow-hidden">
                    {/* Left Sidebar - Insights */}
                    <div className="w-[300px] border-r bg-muted/20 p-4 hidden lg:block overflow-y-auto">
                        <TaskInsightsPanel
                            employees={taskData.employee || []}
                            draftingStatus={taskData.draftingStatus}
                            dueDateByClient={taskData.dueDateByClient ? format(taskData.dueDateByClient, "dd/MM/yyyy") : null}
                            taskDeliveryDate={taskData.taskDeliveryDate ? format(taskData.taskDeliveryDate, "dd/MM/yyyy") : null}
                            difficultyLevel={taskData.difficultyLevel}
                            priority={taskData.priority}
                            isTaskDelivered={taskData.isTaskDelivered}
                        />
                    </div>

                    {/* Main Content */}
                    <ScrollArea className="flex-1">
                        <div className="p-6 max-w-5xl mx-auto space-y-6">
                            <Accordion
                                type="multiple"
                                value={accordionValue}
                                onValueChange={setAccordionValue}
                                className="w-full"
                            >
                                {/* Task Details Section */}
                                <AccordionItem value="details" className="border rounded-lg px-4 mb-4">
                                    <AccordionTrigger className="hover:no-underline">
                                        <div className="flex items-center gap-2">
                                            <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 rounded text-blue-600">
                                                <FileText size={18} />
                                            </div>
                                            <span className="font-semibold text-base">Task Details</span>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-4 pb-6 space-y-6">
                                        {/* Row 1: Project & Dates */}
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                            <div onClick={() => setSelectProjectModal(true)} className="cursor-pointer">
                                                <Label>Project</Label>
                                                <Input
                                                    value={taskData.project?.projectName || ""}
                                                    placeholder="Select Project"
                                                    readOnly
                                                    className="mt-1.5 cursor-pointer hover:bg-muted/50"
                                                />
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <Label>Assign Date</Label>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="outline"
                                                            className={cn("w-full justify-start text-left font-normal", !taskData.assignDate && "text-muted-foreground")}
                                                        >
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {formatDisplayDate(taskData.assignDate)}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0">
                                                        <Calendar
                                                            mode="single"
                                                            selected={taskData.assignDate}
                                                            onSelect={(date) => handleFieldChange({ assignDate: date })}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>

                                            <div>
                                                <Label>Project Number</Label>
                                                <Input
                                                    value={taskData.project?.projectNumber || ""}
                                                    readOnly
                                                    className="mt-1.5 bg-muted/50"
                                                />
                                            </div>
                                        </div>

                                        {/* Row 2: Type, Priority, Status */}
                                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                            <div className="flex flex-col gap-1.5">
                                                <Label>Task Type</Label>
                                                <Select value={taskData.taskType} onValueChange={(val) => handleFieldChange({ taskType: val })}>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {TASK_TYPE.map((item) => (
                                                            <SelectItem key={item} value={item}>{item}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <Label>Priority</Label>
                                                <Select value={taskData.priority} onValueChange={(val) => handleFieldChange({ priority: val })}>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {PRIORITY.map((item) => (
                                                            <SelectItem key={item} value={item}>{item}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <Label>Drafting Status</Label>
                                                <Select value={taskData.draftingStatus} onValueChange={(val) => handleFieldChange({ draftingStatus: val })}>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {DRAFTING_STATUS.map((item) => (
                                                            <SelectItem key={item} value={item}>{item}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <Label>Difficulty</Label>
                                                <Select value={taskData.difficultyLevel} onValueChange={(val) => handleFieldChange({ difficultyLevel: val })}>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {DIFFICULTY.map((item) => (
                                                            <SelectItem key={item} value={item}>{item}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>

                                        {/* Row 3: Order Type & Deadlines */}
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                            <div className="flex flex-col gap-1.5">
                                                <Label>Order Type</Label>
                                                <Select
                                                    value={taskData.orderType[0] || ""}
                                                    onValueChange={(val) => handleFieldChange({ orderType: [val] })}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select Type" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {types?.map((item) => (
                                                            <SelectItem key={item} value={item}>{item}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <p className="text-[10px] text-muted-foreground w-full text-right">
                                                    *Currently single select
                                                </p>
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <Label>Due Date (Client)</Label>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="outline"
                                                            className={cn("w-full justify-start text-left font-normal", !taskData.dueDateByClient && "text-muted-foreground")}
                                                        >
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {formatDisplayDate(taskData.dueDateByClient)}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0">
                                                        <Calendar
                                                            mode="single"
                                                            selected={taskData.dueDateByClient}
                                                            onSelect={(date) => handleFieldChange({ dueDateByClient: date })}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <Label>Delivery Date</Label>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="outline"
                                                            className={cn("w-full justify-start text-left font-normal", !taskData.taskDeliveryDate && "text-muted-foreground")}
                                                        >
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {formatDisplayDate(taskData.taskDeliveryDate)}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0">
                                                        <Calendar
                                                            mode="single"
                                                            selected={taskData.taskDeliveryDate}
                                                            onSelect={(date) => handleFieldChange({ taskDeliveryDate: date })}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>
                                        </div>

                                        {/* Row 4: Checkboxes & Log Sheet */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                                            <div className="flex items-center gap-6">
                                                <div className="flex items-center space-x-2">
                                                    <Checkbox
                                                        id="query"
                                                        checked={taskData.queryRfi}
                                                        onCheckedChange={(checked) => handleFieldChange({ queryRfi: checked })}
                                                    />
                                                    <Label htmlFor="query" className="cursor-pointer">Query / RFI</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <Checkbox
                                                        id="logsheet"
                                                        checked={taskData.projectLogSheet}
                                                        onCheckedChange={(checked) => handleFieldChange({ projectLogSheet: checked })}
                                                    />
                                                    <Label htmlFor="logsheet" className="cursor-pointer">Log Sheet</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <Checkbox
                                                        id="delivered"
                                                        checked={taskData.isTaskDelivered}
                                                        onCheckedChange={(checked) => handleFieldChange({ isTaskDelivered: checked })}
                                                    />
                                                    <Label htmlFor="delivered" className="cursor-pointer">Delivered</Label>
                                                </div>
                                            </div>

                                            <div className="flex flex-col gap-1.5">
                                                <Label>Log Sheet URL</Label>
                                                <div className="relative">
                                                    <LinkIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                                    <Input
                                                        value={taskData.logSheetLink || ""}
                                                        onChange={(e) => handleFieldChange({ logSheetLink: e.target.value })}
                                                        placeholder="example.com"
                                                        className="pl-9"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* Team & Hours Section */}
                                <AccordionItem value="team" className="border rounded-lg px-4">
                                    <AccordionTrigger className="hover:no-underline">
                                        <div className="flex items-center gap-2">
                                            <div className="p-1.5 bg-green-100 dark:bg-green-900/30 rounded text-green-600">
                                                <Users size={18} />
                                            </div>
                                            <span className="font-medium text-base">Team & Work Hours</span>
                                            <Badge variant="secondary" className="ml-2">
                                                {taskData.employee?.length || 0} members
                                            </Badge>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-4 pb-6">
                                        {taskData._id && (
                                            <WorkLogs
                                                initialData={initialEmployee}
                                                isOpen={true}
                                                reLoad={() => {
                                                    if (reLoad) reLoad();
                                                }}
                                                totalErrorCount={totals.errorCount}
                                                externalErrorList={errorList}
                                                onSaveRef={workLogsSaveRef}
                                                errorConfirmed={taskData.errorConfirmed}
                                            />
                                        )}
                                    </AccordionContent>
                                </AccordionItem>

                                {/* Comments Section */}
                                {taskData._id && (
                                    <AccordionItem value="comments" className="border rounded-lg px-4 mt-4">
                                        <AccordionTrigger className="hover:no-underline">
                                            <div className="flex items-center gap-2">
                                                <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 rounded text-blue-600">
                                                    <MessageCircle size={18} />
                                                </div>
                                                <span className="font-medium text-base">Comments</span>
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="pt-4 pb-6">
                                            <TaskComments taskId={taskData._id} />
                                        </AccordionContent>
                                    </AccordionItem>
                                )}

                            </Accordion>
                        </div>
                    </ScrollArea>
                </div>

                {/* Footer */}
                <DialogFooter className="border-t px-6 py-4 flex items-center justify-between shrink-0 bg-background">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mr-auto">
                        {taskData._id && (
                            <span>ID: <span className="font-mono">{taskData._id.slice(-8)}</span></span>
                        )}
                    </div>
                    <div className="flex gap-3">
                        <Button variant="outline" onClick={handleClose}>
                            Cancel
                        </Button>
                        <Button onClick={handleSave} disabled={saving}>
                            {saving ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Save className="mr-2 h-4 w-4" />
                                    Save All Changes
                                </>
                            )}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>

            {/* Project Selection Modal */}
            <SelectProjectModal
                isOpen={selectProjectModal}
                onClose={() => setSelectProjectModal(false)}
                setSelectedProject={handleProjectSelect}
            />

            {/* Add Employee Modal - Re-implement if needed or wrap to verify style compatibility */}
            {
                empIsOpen && (
                    <AddEmpModel
                        isOpen={empIsOpen}
                        onClose={() => setEmpIsOpen(false)}
                        from="Edit"
                        addSelectedEmployee={taskData.employee}
                        setAddSelectedEmployee={(updater) => {
                            if (typeof updater === "function") {
                                setTaskData((prev) => ({
                                    ...prev,
                                    employee: updater(prev).employee || updater(prev),
                                }));
                            } else {
                                handleFieldChange({ employee: updater.employee || updater });
                            }
                        }}
                        selectedDate={taskData?.assignDate || taskData?.assignedDate}
                    />
                )
            }
        </Dialog >
    );
}
