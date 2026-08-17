"use client";

import { useState, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    Calendar as CalendarIcon, Users, Copy, CheckCircle2, AlertCircle,
    Loader2, Link2, Unlink, Hash, ArrowRight, Sparkles, GitBranch
} from "lucide-react";
import { format, addDays } from "date-fns";
import { toast } from "sonner";
import { PostCall, GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import { cn } from "@/lib/utils";

export default function QuickCloneDialog({ isOpen, onClose, originalTask, reLoad }) {
    const user = useSelector((state) => state.user.user);
    const [assignDate, setAssignDate] = useState(new Date());
    const [dueDate, setDueDate] = useState(addDays(new Date(), 7));
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState(null);

    // New Project Number state
    const [createNewProject, setCreateNewProject] = useState(false);
    const [newProjectNumber, setNewProjectNumber] = useState("");
    const [newProjectName, setNewProjectName] = useState(originalTask?.project?.projectName || "");
    const [projectNumberValid, setProjectNumberValid] = useState(null); // null = unchecked, true = valid, false = taken
    const [checkingProjectNumber, setCheckingProjectNumber] = useState(false);

    // Debounced project number uniqueness check
    useEffect(() => {
        if (!createNewProject || !newProjectNumber.trim()) {
            setProjectNumberValid(null);
            return;
        }

        const trimmed = newProjectNumber.trim().toUpperCase();
        if (trimmed === originalTask?.project?.projectNumber?.toUpperCase()) {
            setProjectNumberValid(false);
            return;
        }

        const timer = setTimeout(async () => {
            setCheckingProjectNumber(true);
            try {
                // Check against existing projects via the project get-all endpoint
                const res = await GetCall("project/all", {}, user?.token);
                const projects = res?.data?.projects || res?.data || [];
                const exists = Array.isArray(projects) &&
                    projects.some(p => p.projectNumber?.toUpperCase() === trimmed);
                setProjectNumberValid(!exists);
            } catch (err) {
                // If we can't validate, assume it's fine (backend will catch duplicates)
                setProjectNumberValid(true);
            } finally {
                setCheckingProjectNumber(false);
            }
        }, 500);

        return () => clearTimeout(timer);
    }, [newProjectNumber, createNewProject, user?.token]);

    const handleQuickClone = async () => {
        // Validation
        if (!assignDate || !dueDate) {
            setError("Please select both assign and due dates");
            return;
        }

        if (dueDate < assignDate) {
            setError("Due date must be after or equal to assign date");
            return;
        }

        if (createNewProject) {
            if (!newProjectNumber.trim()) {
                setError("Please enter a new project number");
                return;
            }
            if (projectNumberValid === false) {
                setError("This project number already exists. Please use a different one.");
                return;
            }
        }

        setCreating(true);
        setError(null);

        // Prepare clean payload
        const clonePayload = {
            // Copy from original task
            project: {
                _id: originalTask.project?._id,
                projectDate: originalTask.project?.projectDate,
                projectName: originalTask.project?.projectName,
                projectNumber: originalTask.project?.projectNumber,
                clientName: originalTask.project?.clientName,
                clientDepartment: originalTask.project?.clientDepartment,
                clientId: originalTask.project?.clientId,
                projectType: originalTask.project?.projectType,
                taskOwnerId: originalTask.project?.taskOwnerId,
                taskOwnerName: originalTask.project?.taskOwnerName,
            },
            coordinatorId: originalTask.coordinatorId || null,
            coordinator2Id: originalTask.coordinator2Id || null,
            teams: originalTask.teams || [],
            orderType: originalTask.orderType || ["Takeoff"],
            priority: originalTask.priority || "Medium",
            difficultyLevel: originalTask.difficultyLevel || "Moderate",
            taskType: originalTask.taskType || "General",

            // NEW dates
            assignedDate: format(assignDate, "yyyy-MM-dd"),
            dueDateByClient: format(dueDate, "yyyy-MM-dd"),
            taskDeliveryDate: null,

            // Reset status
            draftingStatus: "In Progress",
            qCStatus: "Not Started",

            // Copy employees WITHOUT work logs
            employee: (originalTask.employee || []).map((emp) => ({
                _id: emp._id,
                firstName: emp.firstName,
                lastName: emp.lastName,
                name: emp.name,
                initial: emp.initial,
                color: emp.color,
                workType: emp.workType || "Designer",
                workLogs: [],
                employeeErrors: [],
            })),

            // Reset hours
            draftingHours: 0,
            qcHours: 0,
            totalErrorCount: 0,

            // Reset flags
            queryRfi: false,
            projectLogSheet: false,
            errorConfirmed: false,
            isTaskDelivered: false,

            // Empty data
            networkSharePath: "",
            logSheetLink: "",
            orderTypeBreakdown: {},
            extraHoursData: {},

            // Metadata
            createdBy: user._id,
            taskFor: "live",
            scheduleType: "live",

            // Audit tracking
            clonedFrom: originalTask._id,
            clonedFromProject: originalTask.project?.projectName,

            // NEW: Create new project number (if toggle is on)
            ...(createNewProject && newProjectNumber.trim() ? {
                createNewProject: true,
                newProjectNumber: newProjectNumber.trim().toUpperCase(),
                newProjectName: newProjectName.trim(),
            } : {}),
        };

        console.log("[Quick Clone] Creating task with payload:", clonePayload);

        try {
            const response = await PostCall("task", clonePayload, user.token);

            if (response.status === 201 || response.status === 200) {
                const successMsg = createNewProject
                    ? `Cloned under new project #${newProjectNumber.trim().toUpperCase()} (linked to original)`
                    : `Created with dates ${format(assignDate, "MMM d")} - ${format(dueDate, "MMM d")}`;

                toast.success("Task cloned successfully!", {
                    description: successMsg,
                });
                onClose();
                if (reLoad) reLoad();
            } else {
                throw new Error(response.data?.message || "Failed to create clone");
            }
        } catch (err) {
            console.error("[Quick Clone] Error:", err);
            const msg = err?.response?.data?.message || err.message || "Failed to clone task. Please try again.";
            setError(msg);
            toast.error("Clone failed", { description: msg });
        } finally {
            setCreating(false);
        }
    };

    const handleClose = () => {
        if (!creating) {
            setError(null);
            setCreateNewProject(false);
            setNewProjectNumber("");
            setProjectNumberValid(null);
            onClose();
        }
    };

    const DatePickerButton = ({ date, setDate, label, minDate }) => (
        <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">{label}</label>
            <Popover>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        className={cn(
                            "w-full justify-start text-left font-normal",
                            !date && "text-muted-foreground"
                        )}
                    >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date ? format(date, "PPP") : <span>Pick a date</span>}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                        mode="single"
                        selected={date}
                        onSelect={setDate}
                        initialFocus
                        disabled={(date) => date < minDate}
                    />
                </PopoverContent>
            </Popover>
        </div>
    );

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[540px]">
                <DialogHeader>
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-gradient-to-br from-violet-500/15 to-purple-500/15 rounded-xl border border-violet-500/20">
                            <Copy className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                        </div>
                        <div>
                            <DialogTitle className="text-xl font-semibold">Clone Task</DialogTitle>
                            <div className="flex items-center gap-2 mt-1">
                                <Badge variant="outline" className="text-xs font-mono">
                                    #{originalTask?.project?.projectNumber}
                                </Badge>
                                <span className="text-sm text-muted-foreground truncate max-w-[280px]">
                                    {originalTask?.project?.projectName || "Task"}
                                </span>
                            </div>
                        </div>
                    </div>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    {/* Date Pickers */}
                    <div className="grid grid-cols-2 gap-4">
                        <DatePickerButton
                            label="Assign Date"
                            date={assignDate}
                            setDate={setAssignDate}
                            minDate={new Date(new Date().setHours(0, 0, 0, 0))}
                        />
                        <DatePickerButton
                            label="Due Date"
                            date={dueDate}
                            setDate={setDueDate}
                            minDate={assignDate || new Date()}
                        />
                    </div>

                    {/* ═══════════════════════════════════════════════════ */}
                    {/* NEW: Create Under New Project Number Section      */}
                    {/* ═══════════════════════════════════════════════════ */}
                    <Card className={cn(
                        "transition-all duration-300 border-2",
                        createNewProject
                            ? "border-violet-300 dark:border-violet-700 bg-gradient-to-br from-violet-50/50 to-purple-50/50 dark:from-violet-950/20 dark:to-purple-950/20 shadow-sm"
                            : "border-dashed border-muted-foreground/20 hover:border-muted-foreground/30"
                    )}>
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className={cn(
                                        "p-2 rounded-lg transition-colors",
                                        createNewProject
                                            ? "bg-violet-100 dark:bg-violet-900/40"
                                            : "bg-muted"
                                    )}>
                                        <GitBranch className={cn(
                                            "w-4 h-4 transition-colors",
                                            createNewProject
                                                ? "text-violet-600 dark:text-violet-400"
                                                : "text-muted-foreground"
                                        )} />
                                    </div>
                                    <div>
                                        <Label className="text-sm font-semibold cursor-pointer" htmlFor="newProjectToggle">
                                            Create under new project number
                                        </Label>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            Links old & new project for unified tracking
                                        </p>
                                    </div>
                                </div>
                                <Switch
                                    id="newProjectToggle"
                                    checked={createNewProject}
                                    onCheckedChange={setCreateNewProject}
                                />
                            </div>

                            {/* Animated reveal section */}
                            <div className={cn(
                                "grid transition-all duration-300 ease-in-out",
                                createNewProject
                                    ? "grid-rows-[1fr] opacity-100 mt-4"
                                    : "grid-rows-[0fr] opacity-0 mt-0"
                            )}>
                                <div className="overflow-hidden">
                                    <div className="space-y-3">
                                        {/* New Project Number Input */}
                                        <div className="relative">
                                            <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                                                New Project Number
                                            </Label>
                                            <div className="relative">
                                                <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                                <Input
                                                    value={newProjectNumber}
                                                    onChange={(e) => setNewProjectNumber(e.target.value.toUpperCase())}
                                                    placeholder="e.g. ABC-5678"
                                                    className={cn(
                                                        "pl-9 pr-10 font-mono text-sm uppercase tracking-wider",
                                                        projectNumberValid === false && "border-red-400 focus-visible:ring-red-400",
                                                        projectNumberValid === true && "border-green-400 focus-visible:ring-green-400"
                                                    )}
                                                    disabled={creating}
                                                />
                                                {/* Validation indicator */}
                                                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                                    {checkingProjectNumber && (
                                                        <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
                                                    )}
                                                    {!checkingProjectNumber && projectNumberValid === true && (
                                                        <CheckCircle2 className="w-4 h-4 text-green-500" />
                                                    )}
                                                    {!checkingProjectNumber && projectNumberValid === false && (
                                                        <AlertCircle className="w-4 h-4 text-red-500" />
                                                    )}
                                                </div>
                                            </div>
                                            {projectNumberValid === false && (
                                                <p className="text-xs text-red-500 mt-1">
                                                    This project number already exists
                                                </p>
                                            )}
                                        </div>

                                        {/* New Project Name Input */}
                                        <div className="relative mt-3">
                                            <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                                                New Project Name
                                            </Label>
                                            <Input
                                                value={newProjectName}
                                                onChange={(e) => setNewProjectName(e.target.value)}
                                                placeholder="e.g. Place 800 - Phase 2"
                                                className="text-sm"
                                                disabled={creating}
                                            />
                                        </div>

                                        {/* Link visualization */}
                                        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-gradient-to-r from-violet-100/60 to-purple-100/60 dark:from-violet-900/20 dark:to-purple-900/20 border border-violet-200/50 dark:border-violet-800/30">
                                            <Badge variant="secondary" className="font-mono text-xs">
                                                #{originalTask?.project?.projectNumber}
                                            </Badge>
                                            <div className="flex items-center gap-1 text-violet-500">
                                                <div className="w-4 h-px bg-violet-400" />
                                                <Link2 className="w-3.5 h-3.5" />
                                                <div className="w-4 h-px bg-violet-400" />
                                            </div>
                                            <Badge variant="secondary" className={cn(
                                                "font-mono text-xs",
                                                newProjectNumber.trim()
                                                    ? "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300"
                                                    : "text-muted-foreground"
                                            )}>
                                                #{newProjectNumber.trim() || "???"}
                                            </Badge>
                                            <span className="text-xs text-muted-foreground ml-auto">Linked</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Info Card */}
                    <Card className="bg-blue-50/50 dark:bg-blue-950/15 border-blue-200/60 dark:border-blue-900/30">
                        <CardContent className="p-3">
                            <div className="flex gap-2">
                                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                                <div className="text-sm text-blue-900 dark:text-blue-100">
                                    <p className="font-medium mb-1">What will be cloned:</p>
                                    <ul className="space-y-0.5 text-xs">
                                        <li>✓ Project details & coordinators</li>
                                        <li>✓ Team members ({originalTask?.employee?.length || 0} employees)</li>
                                        <li>✓ Task settings (priority, type, etc.)</li>
                                        <li>✗ Work hours (starts fresh)</li>
                                        <li>✗ Errors & logs</li>
                                        {createNewProject && newProjectNumber.trim() && (
                                            <li className="text-violet-700 dark:text-violet-300 font-medium">
                                                🔗 New project #{newProjectNumber.trim()} will be linked to original
                                            </li>
                                        )}
                                    </ul>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Team Preview */}
                    {originalTask?.employee && originalTask.employee.length > 0 && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Users className="w-4 h-4" />
                            <span>
                                Team: {originalTask.employee.slice(0, 3).map((e) => e.initial || e.name?.charAt(0)).join(", ")}
                                {originalTask.employee.length > 3 && ` +${originalTask.employee.length - 3} more`}
                            </span>
                        </div>
                    )}

                    {/* Error Message */}
                    {error && (
                        <div className="flex items-center p-3 text-sm text-red-800 border border-red-200 rounded-lg bg-red-50 dark:bg-red-900/20 dark:border-red-900 dark:text-red-200">
                            <AlertCircle className="h-4 w-4 mr-2 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="ghost" onClick={handleClose} disabled={creating}>
                        Cancel
                    </Button>
                    <Button
                        onClick={handleQuickClone}
                        disabled={creating || (createNewProject && (!newProjectNumber.trim() || projectNumberValid === false))}
                        className={cn(
                            "transition-all",
                            createNewProject
                                ? "bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white"
                                : ""
                        )}
                    >
                        {creating ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Creating...
                            </>
                        ) : (
                            <>
                                {createNewProject ? (
                                    <GitBranch className="mr-2 h-4 w-4" />
                                ) : (
                                    <Copy className="mr-2 h-4 w-4" />
                                )}
                                {createNewProject ? "Clone & Link" : "Create Clone"}
                            </>
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
