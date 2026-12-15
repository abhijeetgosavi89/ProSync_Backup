"use client";
/* eslint-disable @typescript-eslint/no-unused-vars */
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import PersonAvatar from "@/app/components/people/PersonAvatar";
import { useSelector } from "react-redux";
import QuickBasePanel, { showQuickBasePanel } from "@/app/components/quickbase/QuickBasePanel";
import TaskNoField, { isThermalProject } from "@/app/components/quickbase/TaskNoField";
import { GetCall, PutCall, PostCall, DeleteCall } from "@/app/assets/apicall";
import { toast } from "sonner";
import { format, addDays, differenceInCalendarDays, startOfDay, isBefore, isSameDay, parseISO } from "date-fns";
import { getPermissions, hasExactPermission, canManageCompletedTasks } from "@/app/utilities/permissions";
import { useOrderTypes } from "@/hooks/useOrderTypes";
import { useTaskTypes } from "@/hooks/useTaskTypes";
import { useCoordinators } from "@/hooks/useCoordinators";
import { resolveQbCoordinator, stripCoordinatorEmail } from "@/app/utilities/coordinatorDisplay";
import { canSeeClientEnd, DUE_HISTORY_LABEL, fmtMDY, visibleDueHistory } from "@/app/utilities/dueDates";
import { useDueDateReasons } from "@/app/hooks/useDueDateReasons";
import { useTeams } from "@/hooks/useTeams";
import { useWorkTypes } from "@/hooks/useWorkTypes";
import { useEmployeeAvailability } from "@/app/hooks/useEmployeeAvailability";
import axios from "axios";
import {
    MdAssignment,
    MdWork,
    MdPerson,
    MdAdd,
    MdDelete,
    MdContentCopy,
    MdSave,
    MdInfo,
    MdClose,
    MdCalendarToday // Kept for icons if needed
} from "react-icons/md";
import {
    Calendar as CalendarIcon,
    ChevronsUpDown,
    Search,
    Check,
    X,
    Loader2,
    MessageCircle,
    AlertTriangle,
} from "lucide-react";

import TaskAcknowledgmentStatus from "./TaskAcknowledgmentStatus";
import { useCompletionReview, ReviewTabBar, ReviewPanel, ReviewStatusBanner } from "./TaskReviewTab";

import SelectProjectModal from "./SelectProjectModal";
import AddEmpModel from "./AddEmpModel";
import AddErrorModal from "./AddErrorModal";
import OrderTypeBreakdownSection from "./OrderTypeBreakdownSection";
import TaskInsightsEnhanced from "./TaskInsightsEnhanced";
import { heroUiDateFormatter } from "@/app/utilities/globalFunctions";
import { parseDate } from "@internationalized/date"; // Might not be needed if we remove HeroUI DatePicker
import TaskComments from "@/app/components/TaskComments";

// Shadcn UI Components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogClose,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import useItCategories from "@/app/hooks/useItCategories";
import ITTaskFields, { ITSubTasksEditor } from "./it/ITTaskFields";
import SystemAdminFields from "./it/SystemAdminFields";




// Constants (ORDER_TYPES and TASK_TYPES now fetched dynamically)
const PRIORITY_OPTIONS = ["High", "Normal", "Low"];
const STATUS_OPTIONS = ["Not Started", "In Progress", "Completed", "On Hold"]; // Changed Pending to Not Started
// const WORK_TYPES = ["Designer", "Record Owner", "Task Leader", "QC Member", "QC+Task Leader", "QC+Record Owner", "Record Owner+Task Leader"];
const REVISION_CATEGORIES = ["RWK By Co.", "RWK By Client", "RWK By Designer"];

export default function UnifiedTaskEditor({
    For = "add",
    employee,
    isOpen,
    onClose,
    reLoad,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    setSelectedEmployee,
    realTimeUserData,
    wsRef,
    globalDateRange,
}) {
    const user = useSelector((state) => state.user.user);
    const { names: dueReasonNames } = useDueDateReasons();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const darkMode = useSelector((state) => state.user.darkMode);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const permissions = getPermissions(user?.userRole, "tasks");

    // ✅ Fetch Order Types dynamically
    const { orderTypes: FULL_ORDER_TYPES, isLoading: orderTypesLoading } = useOrderTypes();

    // ✅ Fetch Task Types dynamically
    const { taskTypes: TASK_TYPES, isLoading: taskTypesLoading } = useTaskTypes();

    // ✅ Fetch Coordinators dynamically
    const { coordinators: COORDINATORS, isLoading: coordinatorsLoading } = useCoordinators();

    // ✅ Fetch Teams dynamically
    const { allTeams: EVERY_TEAM, isLoading: teamsLoading } = useTeams();

    // ✅ Fetch Work Types dynamically
    const { workTypeNames: WORK_TYPES, isLoading: workTypesLoading } = useWorkTypes();

    // Audit State
    const initialTaskData = useRef(null);

    // === STATE MANAGEMENT ===
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [selectProjectModal, setSelectProjectModal] = useState(false);
    const [addEmployeeModal, setAddEmployeeModal] = useState(false);
    const [errorList, setErrorList] = useState([]);
    const [errorModalOpen, setErrorModalOpen] = useState(false);
    const [selectedEmpForError, setSelectedEmpForError] = useState(null);
    const [orderTypeSearch, setOrderTypeSearch] = useState("");
    const [isClonedMode, setIsClonedMode] = useState(false);
    const [errorVerificationModalOpen, setErrorVerificationModalOpen] = useState(false); // For completion validation
    const [skipReviewPrompt, setSkipReviewPrompt] = useState(false); // optional review form not filled → ask before saving
    const [revisionNumberLoading, setRevisionNumberLoading] = useState(false);
    const [revisionNumberMode, setRevisionNumberMode] = useState("auto");
    const [revisionSuggestionError, setRevisionSuggestionError] = useState("");
    const [revisionDuplicateWarning, setRevisionDuplicateWarning] = useState("");
    const [revisionInputError, setRevisionInputError] = useState("");

    // Task Data State
    const [taskData, setTaskData] = useState({
        id: "",
        project: null,
        taskNo: "",
        assignDate: null,
        dueDate: null,
        // Original vs revised deadline (backend keeps the original; see services/task/revisedDue.ts)
        originalDueDate: null,
        revisedDueDate: null,
        dueDateHistory: [],
        dueReason: "",
        revisedEdited: false, // true once the user touches Revised Due Date (only then is it sent)
        deliveryDate: null,
        completedAt: null,
        orderType: new Set([]),
        taskName: "",
        priority: "Moderate",
        taskType: "New",
        draftingStatus: "In Progress",
        difficultyLevel: "Moderate",
        logSheet: false,
        queryRfi: false,
        taskDelivered: false,
        logSheetUrl: "",
        employee: [],
        otClassification: "paid", // "paid" (OT) or "unpaid" (Extra/Correction)
        coordinatorId: null,
        coordinator2Id: null,
        revisionCategory: null,
        revisionNumber: null,
        teams: [], // Selected Team IDs
    });

    const isITProject = taskData.project?.isITProject || (taskData.project?.projectNumber && String(taskData.project.projectNumber).startsWith("IT-"));
    // System Admin (IT) work is saved to the IT task list (it-task endpoints), as before.
    // A task left on the Design engine by the earlier IT trial (domain "it") is read-only here until it is moved.
    const isEngineLeftoverIT = For === "edit" && employee?.domain === "it";
    const { categories: itCategories } = useItCategories({ enabled: !!isITProject });
    // Development projects use the same IT editor; new tasks start in the "ProSync development" category.
    const isDevProject = taskData.project?.projectKind === "development";
    const itLabel = isDevProject ? "Development" : "IT Support";
    useEffect(() => {
        if (!isDevProject || For === "edit" || taskData.itCategory) return;
        const dev = (itCategories || []).find((c) => /prosync development/i.test(c.name));
        if (dev) setTaskData((p) => (p.itCategory ? p : { ...p, itCategory: dev.name }));
    }, [isDevProject, For, itCategories, taskData.itCategory]);

    // Validated Order Types based on Selected Teams
    const FILTERED_ORDER_TYPES = useMemo(() => {
        if (!FULL_ORDER_TYPES) return [];
        // If no teams selected, show all (or global)
        // Design choice: Show all if no teams selected to avoid empty list initially?
        // Or show only "Global" OTs (those with no teams)? 
        // Let's show ALL for backwards compatibility if no teams selected.
        if (taskData.teams.length === 0) return FULL_ORDER_TYPES;

        return FULL_ORDER_TYPES.filter(ot => {
            // Include if OT has NO teams assigned (Global)
            if (!ot.teams || ot.teams.length === 0) return true;

            // Include if OT shares ANY team with selected task teams
            const otTeamIds = ot.teams.map(t => typeof t === 'object' ? t._id : t);
            return otTeamIds.some(id => taskData.teams.includes(id));
        });
    }, [FULL_ORDER_TYPES, taskData.teams]);

    const ORDER_TYPES = useMemo(() => FILTERED_ORDER_TYPES.map(t => t.name), [FILTERED_ORDER_TYPES]);

    // Search-filtered view of the order types shown in the picker.
    const visibleOrderTypes = useMemo(() => {
        const term = orderTypeSearch.trim().toLowerCase();
        if (!term) return ORDER_TYPES;
        return ORDER_TYPES.filter((t) => t.toLowerCase().includes(term));
    }, [ORDER_TYPES, orderTypeSearch]);

    // Employee Hours State
    const [employees, setEmployees] = useState([]);
    const [tableHeaderDates, setTableHeaderDates] = useState([]);
    const [hideWeekends, setHideWeekends] = useState(true);

    const visibleDates = useMemo(() => {
        if (!hideWeekends) return tableHeaderDates;
        return tableHeaderDates.filter((date) => {
            const day = parseISO(date).getDay();
            return day !== 0 && day !== 6;
        });
    }, [tableHeaderDates, hideWeekends]);

    // ── Employee availability across the schedule window ───────────────────
    //
    // This screen previously showed nothing about whether the people being
    // scheduled are actually at work on the dates being filled in — leave,
    // half-days and company holidays were invisible here, so hours got logged
    // against days nobody was present. AddEmpModel already surfaced this for a
    // single date; this widens the same endpoint over the whole grid.
    const availabilityWindow = useMemo(() => {
        if (tableHeaderDates.length === 0) return { startDate: null, days: 3 };
        return {
            startDate: tableHeaderDates[0],
            // +1 because the range is inclusive of both ends.
            days: Math.min(tableHeaderDates.length, 62),
        };
    }, [tableHeaderDates]);

    const { getDayStatus: getAvailability } = useEmployeeAvailability({
        startDate: availabilityWindow.startDate,
        days: availabilityWindow.days,
        enabled: isOpen && tableHeaderDates.length > 0,
    });

    /**
     * Days where hours are booked against someone who isn't working.
     * Surfaced as a non-blocking warning: admins do legitimately need to
     * schedule over a holiday, so this informs rather than prevents.
     */
    const availabilityConflicts = useMemo(() => {
        const conflicts = [];
        for (const emp of employees) {
            const empId = emp._id || emp.employeeId?._id || emp.employeeId;
            if (!empId) continue;

            for (const log of emp.workLogs || []) {
                const booked = (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);
                if (booked <= 0) continue;

                const status = getAvailability(empId, log.date);
                if (!status) continue;
                if (status.severity === "unavailable" || status.severity === "non-working") {
                    conflicts.push({
                        name: `${emp.firstName || emp.name || "Employee"}`,
                        date: log.date,
                        hours: booked,
                        reason: status.reason,
                    });
                }
            }
        }
        return conflicts;
    }, [employees, getAvailability]);

    /** List APIs may omit nested fields (e.g. completed tasks strip workLogs). GET /task/:id loads the full document for edit. */
    const [fetchedTaskDetail, setFetchedTaskDetail] = useState(null);
    const [fetchedTaskDetailLoading, setFetchedTaskDetailLoading] = useState(false);

    const [accordionValue, setAccordionValue] = useState(["details", "team"]);

    // === LIVE UPDATE CONFLICT DETECTION ===
    // Listen for WebSocket updates to the task being edited
    const [hasConflictUpdate, setHasConflictUpdate] = useState(false);
    const latestRemoteData = useRef(null);

    useEffect(() => {
        if (For !== "edit" || !employee?._id) return;

        const taskId = employee._id?.toString() || employee._id;
        const currentUserId = user?._id || user?.id;

        const handler = (e) => {
            const { data, triggeredBy } = e.detail || {};
            const updatedId = data?._id?.toString() || data?._id;

            // Only show conflict if another user updated THIS task
            if (updatedId === taskId && triggeredBy !== currentUserId) {
                console.log('⚠️ Conflict: task updated by another user while editing');
                setHasConflictUpdate(true);
                latestRemoteData.current = data;

                // Show toast notification with action button
                try {
                    const { toast } = require("sonner");
                    toast.warning("This task was just updated by another user", {
                        description: "Your edits are preserved. Click 'Load Latest' to see their changes.",
                        duration: 15000,
                        action: {
                            label: "Load Latest",
                            onClick: () => {
                                // Reload the page to get fresh data
                                if (typeof window !== 'undefined') {
                                    window.location.reload();
                                }
                            }
                        }
                    });
                } catch (err) {
                    console.error('Toast error:', err);
                }
            }
        };

        window.addEventListener('task-live-update', handler);
        return () => window.removeEventListener('task-live-update', handler);
    }, [For, employee?._id, user?._id, user?.id]);

    // === REVISION NUMBER HELPERS (suggest + duplicate warning + fallback) ===
    useEffect(() => {
        if (taskData.taskType !== "Revision") {
            if (taskData.revisionNumber !== null || taskData.revisionCategory !== null) {
                setTaskData(prev => ({ ...prev, revisionNumber: null, revisionCategory: null }));
            }
            setRevisionNumberMode("auto");
            setRevisionSuggestionError("");
            setRevisionDuplicateWarning("");
            setRevisionInputError("");
            return;
        }

        const canResolveRevisionContext =
            (For === "clone" || For === "add") &&
            !!taskData.project &&
            taskData.teams.length > 0 &&
            taskData.orderType.size > 0;

        if (!canResolveRevisionContext) {
            setRevisionSuggestionError("");
            setRevisionDuplicateWarning("");
            setRevisionInputError("");
            return;
        }

        const projectId = taskData.project?._id || taskData.project?.id;
        const teams = taskData.teams;
        const orderType = Array.from(taskData.orderType);

        if (revisionNumberMode === "auto") {
            const fetchSuggestedRevision = async () => {
                setRevisionNumberLoading(true);
                setRevisionSuggestionError("");
                setRevisionDuplicateWarning("");
                setRevisionInputError("");
                try {
                    const revisionSuggestResponse = await PostCall(
                        "/task/suggest-revision",
                        { projectId, teams, orderType },
                        user?.token,
                        { silent: true }
                    );
                    const suggestedRevisionNumber = Number(revisionSuggestResponse?.data?.suggestedRevisionNumber);
                    if (Number.isInteger(suggestedRevisionNumber) && suggestedRevisionNumber > 0) {
                        setTaskData(prev => ({ ...prev, revisionNumber: suggestedRevisionNumber }));
                    } else {
                        setRevisionSuggestionError("Couldn’t fetch suggestion, enter revision number manually.");
                    }
                } catch (suggestionError) {
                    console.error("Failed to suggest revision number:", suggestionError);
                    setRevisionSuggestionError("Couldn’t fetch suggestion, enter revision number manually.");
                } finally {
                    setRevisionNumberLoading(false);
                }
            };

            const timeoutId = setTimeout(fetchSuggestedRevision, 300);
            return () => clearTimeout(timeoutId);
        }

        const typedRevisionNumber = Number(taskData.revisionNumber);
        if (!Number.isInteger(typedRevisionNumber) || typedRevisionNumber <= 0) {
            setRevisionInputError("Revision number must be a positive integer.");
            setRevisionDuplicateWarning("");
            return;
        }

        setRevisionInputError("");
        const checkDuplicateRevisionNumber = async () => {
            try {
                const duplicateCheckResponse = await PostCall(
                    "/task/check-revision-availability",
                    { projectId, teams, orderType, revisionNumber: typedRevisionNumber },
                    user?.token,
                    { silent: true }
                );
                if (duplicateCheckResponse?.data?.exists) {
                    setRevisionDuplicateWarning(`Rev ${typedRevisionNumber} already exists for this combination.`);
                } else {
                    setRevisionDuplicateWarning("");
                }
            } catch (duplicateCheckError) {
                console.error("Failed to check revision number availability:", duplicateCheckError);
                setRevisionDuplicateWarning("");
            }
        };

        const timeoutId = setTimeout(checkDuplicateRevisionNumber, 250);
        return () => clearTimeout(timeoutId);
    }, [
        taskData.taskType,
        taskData.project,
        taskData.teams,
        taskData.orderType,
        taskData.revisionNumber,
        revisionNumberMode,
        For,
        user?.token
    ]);

    // === COMPUTED VALUES ===
    const insights = useMemo(() => {
        let totalHours = 0;
        let totalQCHours = 0;
        let totalErrors = 0;

        employees.forEach((emp) => {
            if (emp.workLogs) {
                emp.workLogs.forEach((log) => {
                    totalHours += parseFloat(log.hours) || 0;
                    totalQCHours += parseFloat(log.qcHours) || 0;
                });
            }
            totalErrors += emp.employeeErrors?.length || 0;
        });

        const avgHours = employees.length > 0 ? totalHours / employees.length : 0;
        const qcRatio = totalHours > 0 ? (totalQCHours / totalHours) * 100 : 0;

        // Breakdown Stats
        const breakdown = taskData.orderTypeBreakdown || {};
        let breakdownTotal = 0;
        Object.values(breakdown).forEach(cats => {
            Object.values(cats || {}).forEach(h => breakdownTotal += (parseFloat(h) || 0));
        });

        // User Request: "Estimated value is Team Hours".
        // The sidebar "Estimated" will now reflect Team Hours, and Variance (Overtime) is Breakdown - Team.
        const estimatedTotal = totalHours;

        const breakdownVariance = breakdownTotal - estimatedTotal;
        const logDiscrepancy = Math.abs(totalHours - breakdownTotal);

        // Calculate days until deadline
        let daysUntilDeadline = null;
        if (taskData.dueDate) {
            const due = new Date(taskData.dueDate);
            if (!isNaN(due.getTime())) {
                daysUntilDeadline = differenceInCalendarDays(due, startOfDay(new Date()));
            }
        }

        // Risk score calculation
        let riskScore = 0;
        if (daysUntilDeadline !== null && daysUntilDeadline < 0) riskScore += 30;
        else if (daysUntilDeadline !== null && daysUntilDeadline <= 2) riskScore += 20;
        if (totalErrors > 0) riskScore += totalErrors * 10;
        if (avgHours > 9) riskScore += 15;
        if (breakdownVariance > 5) riskScore += 10; // High overtime risk
        riskScore = Math.min(riskScore, 100);

        return {
            totalHours,
            totalQCHours,
            avgHours,
            qcRatio,
            teamSize: employees.length,
            totalErrors,
            daysUntilDeadline,
            riskScore,
            breakdownTotal,
            estimatedTotal,
            breakdownVariance,
            logDiscrepancy
        };
    }, [employees, taskData.dueDate, taskData.orderTypeBreakdown, taskData.orderType, FULL_ORDER_TYPES]);

    // Permission Check Logic for "Completed" tasks
    // IMPORTANT: Must be defined BEFORE errorVerificationRequired (which uses it)
    const canManageCompleted = useMemo(() => {
        return hasExactPermission(user, 'task_schedule.manage_completed') ||
            user?.userRole === 'admin' ||
            user?.userRole === 'super' ||
            user?.userRole === 'super developer';
    }, [user]);

    // Check if error verification is required for task completion
    // NOTE: Admins and users with 'manage_completed' permission can skip this check
    const errorVerificationRequired = useMemo(() => {
        // Only relevant if status is "Completed"
        if (taskData.draftingStatus !== "Completed") return false;

        // If user has explicitly confirmed "No Errors" for the task, skip
        if (taskData.errorConfirmed) return false;

        // Check if ALL employees have been reviewed:
        // An employee is considered "reviewed" if they have at least one error assigned.
        // If ANY employee has zero errors AND errorConfirmed is false, verification is required.
        const allEmployeesHaveErrors = employees.length > 0 && employees.every(emp =>
            (emp.employeeErrors?.length || 0) > 0
        );

        // If every employee already has errors assigned, no verification needed
        if (allEmployeesHaveErrors) return false;

        return true;
    }, [taskData.draftingStatus, taskData.errorConfirmed, employees, canManageCompleted]);

    // List of employees needing error verification
    const employeesNeedingVerification = useMemo(() => {
        if (taskData.errorConfirmed) return [];
        return employees.filter(emp => (emp.employeeErrors?.length || 0) === 0);
    }, [employees, taskData.errorConfirmed]);

    // ── 📋 Task Review Form — shown as a tab as soon as Status becomes "Completed" ──
    // Applies when an existing live task is being completed (not clones / IT tasks /
    // tasks that were already Completed).
    const becomingCompleted = For === "edit" && !isClonedMode && !isITProject
        && taskData.draftingStatus === "Completed" && employee?.draftingStatus !== "Completed";
    // Already-completed task: show the submitted form read-only.
    const alreadyCompleted = For === "edit" && !isClonedMode && !isITProject && employee?.draftingStatus === "Completed";
    const review = useCompletionReview({
        enabled: (becomingCompleted || alreadyCompleted) && isOpen,
        viewOnly: alreadyCompleted,
        taskId: taskData.id || employee?._id,
        token: user?.token,
    });
    const errorsVerified = !errorVerificationRequired;
    const reviewReady = review.ready;
    const reviewRequired = becomingCompleted && review.status !== "not-required";
    const completionPending = becomingCompleted && (!reviewReady || !errorsVerified);

    const isCompletedAndLocked = useMemo(() => {
        if (For !== 'edit') return false;
        if (isClonedMode) return false;

        // Lock if originally completed (and no permission)
        const originalStatus = employee?.draftingStatus;
        if (originalStatus === "Completed" && !canManageCompleted) return true;

        return false;
    }, [For, isClonedMode, employee, canManageCompleted]);

    // === FORM VALIDATION ===
    const validationErrors = useMemo(() => {
        const errors = {};
        const isIT = taskData.project?.isITProject || (taskData.project?.projectNumber && String(taskData.project.projectNumber).startsWith("IT-"));
        if (!taskData.project) {
            errors.project = "Project is required";
        }
        if (isIT) {
            if (!taskData.taskName || taskData.taskName.trim() === "") {
                errors.taskName = "Task name is required";
            }
            if (!taskData.itCategory) {
                errors.itCategory = "Category is required";
            }
            if (taskData.linkedTo?.kind === "client" && !taskData.linkedTo?.clientName) {
                errors.itClient = "Choose the client";
            }
        } else {
            if (!taskData.teams || taskData.teams.length === 0) {
                errors.teams = "At least one team is required";
            }
        }
        return errors;
    }, [taskData.project, taskData.teams, taskData.taskName, taskData.itCategory, taskData.linkedTo]);

    const hasValidationErrors = Object.keys(validationErrors).length > 0;

    // === HELPER FUNCTIONS ===
    const generateDefaultDates = (startDate, endDate = null) => {
        const dates = [];
        let start = startDate ? new Date(startDate) : new Date();

        if (endDate) {
            let end = new Date(endDate);

            // ✅ Handle reversed dates (due before assign) by swapping
            if (isBefore(end, start)) {
                console.warn('[Clone] Due date is before assign date, swapping:', { start, end });
                [start, end] = [end, start];
            }

            // Generate all dates from start to end (for clone mode with both dates set)
            let currentDate = start;
            while (isBefore(currentDate, end) || isSameDay(currentDate, end)) {
                dates.push(format(currentDate, "yyyy-MM-dd"));
                currentDate = addDays(currentDate, 1);
            }
            console.log('[Clone] Generated date range:', { start: format(start, 'yyyy-MM-dd'), end: format(end, 'yyyy-MM-dd'), count: dates.length });
        } else {
            // Default: 5 days from start
            for (let i = 0; i < 5; i++) {
                dates.push(format(addDays(start, i), "yyyy-MM-dd"));
            }
        }

        return dates;
    };

    const extractDatesFromEmployees = (emps, assignedDate) => {
        const allDates = new Set();

        if (assignedDate) {
            allDates.add(format(new Date(assignedDate), "yyyy-MM-dd"));
        }

        emps.forEach((emp) => {
            (emp.workLogs || []).forEach((log) => {
                if (log.date) {
                    allDates.add(format(new Date(log.date), "yyyy-MM-dd"));
                }
            });
        });

        let sortedDates = Array.from(allDates).sort();

        if (sortedDates.length === 0) {
            return generateDefaultDates(assignedDate);
        }

        // Fill in missing dates between first and last
        const result = [];
        let currentDate = new Date(sortedDates[0]);
        const lastDate = new Date(sortedDates[sortedDates.length - 1]);

        while (isBefore(currentDate, lastDate) || isSameDay(currentDate, lastDate)) {
            result.push(format(currentDate, "yyyy-MM-dd"));
            currentDate = addDays(currentDate, 1);
        }

        return result;
    };

    // Fetch all errors (errors are now global, not client-specific)

    const fetchErrorList = async () => {
        try {
            // Use POST to error/get-all-errors-v2 endpoint
            const res = await PostCall("error/get-all-errors-v2", { page: 1, limit: 1000, filter: 'active' }, user.token);
            if (res.status === 200) {
                // Backend returns 'errors' array in the response
                const errors = res.data?.errors || [];
                setErrorList(errors);
            }
        } catch (error) {
            console.error("Error fetching error list:", error);
        }
    };

    useEffect(() => {
        if (!isOpen || For !== "edit" || !employee?._id) {
            setFetchedTaskDetail(null);
            setFetchedTaskDetailLoading(false);
            return;
        }

        setFetchedTaskDetail(null);
        setFetchedTaskDetailLoading(true);
        let cancelled = false;
        const taskId = employee._id;
        const isIT = employee?.domain !== "it" && (employee?.isITTask || employee?.project?.isITProject || (employee?.project?.projectNumber && String(employee.project.projectNumber).startsWith("IT-")));
        const endpoint = isIT ? `it-task/${taskId}` : `task/${taskId}`;

        GetCall(endpoint, null, user.token, { silent: true })
            .then((res) => {
                if (cancelled || res?.status !== 200 || !res?.data) return;
                const payload = res.data;
                if (String(payload._id) !== String(taskId)) return;
                setFetchedTaskDetail(payload);
            })
            .catch(() => {
                if (!cancelled) setFetchedTaskDetail(null);
            })
            .finally(() => {
                if (!cancelled) setFetchedTaskDetailLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, For, employee?._id, user?.token]);

    // === INITIALIZATION ===
    useEffect(() => {
        const initializeEditData = () => {
            const resolvedFull =
                fetchedTaskDetail && String(fetchedTaskDetail._id) === String(employee?._id)
                    ? fetchedTaskDetail
                    : null;
            const data =
                For === "clone"
                    ? employee
                    : For === "edit"
                        ? resolvedFull || employee
                        : employee;

            if (!data) return;
            const isClone = For === "clone"; // Check if cloning

            const isIT = data.isITTask || !!data.taskName || data.project?.isITProject || (data.project?.projectNumber && String(data.project.projectNumber).startsWith("IT-"));
            let projectObj = data.project || null;
            if (isIT && !projectObj && (data.projectId || data.project?._id)) {
                projectObj = {
                    _id: data.projectId || data.project?._id,
                    projectName: data.projectName || data.project?.projectName,
                    projectNumber: "IT-Project",
                    clientName: "IT",
                    clientDepartment: data.projectName || data.project?.projectName,
                    projectType: "it",
                    isITProject: true
                };
            }

            // Hack for Persistence: Parse specific data from logSheetLink if delimiter exists
            let parsedLink = data.logSheetLink || data.logSheetUrl || "";
            let parsedBreakdown = {};
            let parsedClassification = "paid";
            const DATA_DELIMITER = "|||DATA|||";

            if (parsedLink && parsedLink.includes(DATA_DELIMITER)) {
                try {
                    const parts = parsedLink.split(DATA_DELIMITER);
                    parsedLink = parts[0]; // The actual URL part
                    if (parts[1]) {
                        const decoded = JSON.parse(parts[1]);
                        parsedBreakdown = decoded.breakdown || {};
                        parsedClassification = decoded.classification || "paid";
                    }
                } catch (e) {
                    console.error("Failed to parse encoded breakdown data", e);
                }
            }

            // Due Date is the task's own due date. Revised Due Date is separate (set by QuickBase or by a user).
            const dueDateValue = data.dueDateByClient || data.dueDate;
            const deliveryDateValue = data.taskDeliveryDate || data.deliveryDate;

            const initialState = {
                id: isClone ? undefined : data._id, // Reset ID for clone
                project: projectObj,
                // QuickBase task number (Thermal). A clone / revision keeps its original's number.
                taskNo: data.taskNo ? String(data.taskNo) : (data.qb?.rid ? String(data.qb.rid) : ""),
                // Smart Clone: Reset dates to Today
                assignDate: isClone ? new Date() : (data.assignedDate ? new Date(data.assignedDate) : (data.assignDate ? new Date(data.assignDate) : null)),
                dueDate: isClone ? new Date() : (dueDateValue ? new Date(dueDateValue) : null),
                originalDueDate: isClone ? null : (data.dueDateByClient ? new Date(data.dueDateByClient) : null),
                revisedDueDate: isClone ? null : (data.revisedDueDate ? new Date(data.revisedDueDate) : null),
                originalRevisedDueDate: isClone ? null : (data.revisedDueDate ? new Date(data.revisedDueDate) : null),
                dueReasonSel: "",
                dueDateHistory: isClone ? [] : (Array.isArray(data.dueDateHistory) ? data.dueDateHistory : []),
                dueReason: "",
                revisedEdited: false,
                deliveryDate: isClone ? null : (deliveryDateValue ? new Date(deliveryDateValue) : null),
                completedAt: isClone ? null : (data.completedAt ? new Date(data.completedAt) : null),

                orderType: new Set(data.orderType || (isIT ? [] : ["Takeoff"])),
                taskName: data.taskName || data.title || (data.orderType ? (data.orderType instanceof Set ? Array.from(data.orderType)[0] : (Array.isArray(data.orderType) ? data.orderType[0] : data.orderType)) : ""),
                priority: data.priority || "Moderate",
                taskType: isClone ? "New" : (data.taskType || "New"),
                draftingStatus: isClone ? "Not Started" : (data.taskStatus || data.draftingStatus || "In Progress"), // Reset status
                difficultyLevel: data.difficultyLevel || "Moderate",
                logSheet: data.projectLogSheet || data.logSheet || false,
                queryRfi: isClone ? false : (data.queryRfi || false),
                taskDelivered: isClone ? false : (data.taskDelivered || false),

                logSheetUrl: isClone ? "" : parsedLink, // Reset log sheet link
                networkSharePath: isClone ? "" : (data.networkSharePath || ""),
                errorConfirmed: isClone ? false : (data.errorConfirmed || false),

                // Smart Clone: Keep employees but DON'T copy work logs - start completely fresh
                employee: isClone
                    ? (data.employee || []).map(emp => ({
                        _id: emp._id,
                        firstName: emp.firstName,
                        lastName: emp.lastName,
                        name: emp.name,
                        initial: emp.initial,
                        color: emp.color,
                        workType: emp.workType || "Designer",
                        username: emp.username,
                        // NO workLogs or employeeErrors - will be generated fresh
                    }))
                    : (data.employee || []),

                // Prioritize parsed data, but reset breakdown if cloning (assume new estimates needed? Or keep estimates?)
                // Strategy: Keep Breakdown structure (it might be the plan)
                orderTypeBreakdown: Object.keys(parsedBreakdown).length > 0 ? parsedBreakdown : (data.orderTypeBreakdown || data.extraHoursData?.breakdown || {}),

                extraHoursData: isClone ? {} : (data.extraHoursData || {}),
                otClassification: parsedClassification,
                coordinatorId: isClone ? null : (typeof data.coordinatorId === 'object' ? data.coordinatorId?._id : data.coordinatorId) || null,
                coordinator2Id: isClone ? null : (typeof data.coordinator2Id === 'object' ? data.coordinator2Id?._id : data.coordinator2Id) || null,
                revisionCategory: isClone ? null : (data.revisionCategory || null),
                revisionNumber: isClone ? null : (data.revisionNumber || null),
                teams: isClone ? [] : (data.teams ? data.teams.map(t => typeof t === 'object' ? t._id : t) : []),
                // System Admin (IT task list)
                itCategory: data.category || data.itCategory || "",
                itSubCategory: data.subCategory || data.itSubCategory || "",
                linkedTo: data.linkedTo?.kind ? data.linkedTo : { kind: "office", clientId: null, clientName: "" },
                itPriority: data.priority && ["Low", "Normal", "High", "Urgent"].includes(data.priority) ? data.priority : "Normal",
                itDue: data.dueDate ? String(data.dueDate).slice(0, 10) : null,
                itDescription: data.description || "",
                itVersion: isClone ? null : (data.version ?? null),
                itSourcePostId: isClone ? null : (data.sourcePostId || null),
                extraTasks: [],
                subTasks: Array.isArray(data.subTasks)
                    ? data.subTasks.map((st) => (isClone ? { ...st, _id: undefined, status: "Open", doneAt: null } : st))
                    : [],
            };
            setTaskData(initialState);
            initialTaskData.current = {
                ...initialState,
                // Convert Set to Array for easier audit comparison/logging
                orderType: Array.from(initialState.orderType)
            };

            // Initialize employees and dates
            // If cloning, we already pre-processed emps in initialState to clear logs
            const employeesToUse = isClone
                ? initialState.employee
                : (data.employee || []);

            if (employeesToUse && employeesToUse.length > 0) {
                // Generate dates first
                const dates = isClone
                    ? generateDefaultDates(initialState.assignDate, initialState.dueDate)
                    : extractDatesFromEmployees(employeesToUse, data.assignedDate || data.assignDate);
                setTableHeaderDates(dates);

                // For clone: employees already have NO work logs from initialization
                // Generate fresh work logs based on new dates
                const emps = isClone
                    ? employeesToUse.map(emp => ({
                        ...emp,
                        workLogs: dates.map(date => ({ date, hours: 0, qcHours: 0 })),
                        employeeErrors: []
                    }))
                    : employeesToUse.map((emp) => ({
                        ...emp,
                        workLogs: (emp.workLogs || []).map(log => ({
                            date: log.date,
                            hours: log.hours,
                            qcHours: log.qcHours || 0
                        })),
                        employeeErrors: emp.employeeErrors || [],
                    }));

                setEmployees(emps);
            } else {
                setEmployees([]);
                const dates = isClone
                    ? generateDefaultDates(initialState.assignDate, initialState.dueDate)
                    : generateDefaultDates(data.assignedDate);
                setTableHeaderDates(dates);
            }

            // Fetch global error list (errors are no longer client-specific)
            fetchErrorList();
        };

        const initializeNewTask = () => {
            const today = new Date();
            const initialState = {
                id: "",
                project: null,
                taskNo: "",
                assignDate: today,
                dueDate: null,
                deliveryDate: null,
                orderType: new Set([]),
                priority: "Moderate",
                taskType: "New",
                draftingStatus: "In Progress",
                difficultyLevel: "Moderate",
                logSheet: false,
                queryRfi: false,
                taskDelivered: false,
                logSheetUrl: "",
                networkSharePath: "",
                errorConfirmed: false, // New tasks need error confirmation before completion
                employee: [],
                orderTypeBreakdown: {},
                extraHoursData: {},
                revisionCategory: null,
                teams: [],
            };
            setTaskData(initialState);
            initialTaskData.current = null; // New task, no previous state
            setEmployees([]);
            setTableHeaderDates(generateDefaultDates(today));
        };

        if (isOpen) {
            if ((For === "edit" || For === "clone") && employee) {
                initializeEditData();
            } else if (For === "add") {
                initializeNewTask();
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
        // Re-init when modal opens, task id changes, or GET /task/:id payload arrives (merges list row + full document).
    }, [For, isOpen, employee?._id, fetchedTaskDetail, fetchedTaskDetailLoading]);


    // ✅ Sync tableHeaderDates when assignDate or dueDate changes (for new tasks and clones)
    useEffect(() => {
        // Only update dates for new tasks and clones (not editing existing tasks)
        // This ensures work hours columns match the selected assign/due date range
        if ((For === "add" || For === "clone") && taskData.assignDate && isOpen) {
            // Format dates for comparison to ensure proper triggering
            const assignDateStr = taskData.assignDate ? format(new Date(taskData.assignDate), "yyyy-MM-dd") : null;
            const dueDateStr = taskData.dueDate ? format(new Date(taskData.dueDate), "yyyy-MM-dd") : null;

            // For clone mode, use date range (assign to due), for add mode use assign date only
            const newDates = For === "clone" && dueDateStr
                ? generateDefaultDates(taskData.assignDate, taskData.dueDate)
                : generateDefaultDates(taskData.assignDate);

            // Only update if dates are different to avoid infinite loops
            const currentFirstDate = tableHeaderDates[0];
            const currentLastDate = tableHeaderDates[tableHeaderDates.length - 1];
            const newFirstDate = newDates[0];
            const newLastDate = newDates[newDates.length - 1];

            // Check if we need to update
            const needsUpdate = currentFirstDate !== newFirstDate ||
                currentLastDate !== newLastDate ||
                tableHeaderDates.length !== newDates.length;

            if (needsUpdate) {
                console.log('[Clone Debug] Updating dates:', { currentFirstDate, newFirstDate, currentLastDate, newLastDate });
                setTableHeaderDates(newDates);

                // Also update employee work logs to use the new dates
                if (employees.length > 0) {
                    console.log('[Clone Debug] Updating employee work logs for', employees.length, 'employees');
                    setEmployees((prev) =>
                        prev.map((emp) => ({
                            ...emp,
                            workLogs: newDates.map((date) => {
                                // For clone mode, ALWAYS start fresh with 0 hours
                                // For add mode, preserve existing hours if date matches
                                if (For === "clone") {
                                    return { date, hours: 0, qcHours: 0 };
                                }
                                const existingLog = emp.workLogs?.find(
                                    (log) => format(new Date(log.date), "yyyy-MM-dd") === date
                                );
                                return existingLog || { date, hours: 0, qcHours: 0 };
                            }),
                        }))
                    );
                }
            }
        }
    }, [
        taskData.assignDate ? format(new Date(taskData.assignDate), "yyyy-MM-dd") : null,
        taskData.dueDate ? format(new Date(taskData.dueDate), "yyyy-MM-dd") : null,
        For,
        isOpen,
        employees.length,
        tableHeaderDates.length
    ]);

    // === EVENT HANDLERS ===
    const handleProjectSelect = (project) => {
        setTaskData((prev) => {
            const next = { ...prev, project: project };
            // A project created/picked in Add Task brings its order type along when the task has none yet.
            const projectOrderType = project && !project.isTrainingProject && !project.isManagementProject && !project.isITProject ? project.projectType : null;
            if (For !== "edit" && projectOrderType && (!prev.orderType || prev.orderType.size === 0)) {
                next.orderType = new Set([projectOrderType]);
            }
            return next;
        });
        setHasUnsavedChanges(true);
        setSelectProjectModal(false);

        // Fetch global error list (errors are no longer client-specific)
        fetchErrorList();
    };

    const handleAddEmployee = (newEmployeeData) => {
        let employeesToAdd = [];
        let dataToProcess = newEmployeeData;

        if (typeof newEmployeeData === "function") {
            try {
                const resultAsArray = newEmployeeData(employees);
                if (Array.isArray(resultAsArray)) {
                    const existingIds = employees.map((e) => e._id);
                    const newFromCallback = resultAsArray.filter(
                        (e) => e._id && !existingIds.includes(e._id)
                    );
                    dataToProcess = newFromCallback;
                } else if (resultAsArray?.employee && Array.isArray(resultAsArray.employee)) {
                    dataToProcess = resultAsArray;
                } else {
                    const resultAsObject = newEmployeeData({ employee: employees });
                    dataToProcess = resultAsObject;
                }
            } catch (error) {
                console.error("Error executing AddEmpModel callback:", error);
                setAddEmployeeModal(false);
                return;
            }
        }

        if (dataToProcess?.employee && Array.isArray(dataToProcess.employee)) {
            employeesToAdd = dataToProcess.employee;
        } else if (Array.isArray(dataToProcess)) {
            employeesToAdd = dataToProcess;
        } else if (dataToProcess?._id) {
            employeesToAdd = [dataToProcess];
        }

        if (employeesToAdd.length === 0) {
            setAddEmployeeModal(false);
            return;
        }

        const processedEmployees = employeesToAdd.map((emp) => {
            const fullName =
                emp.name ||
                `${emp.firstName || ""} ${emp.lastName || ""}`.trim() ||
                "Unknown Employee";

            return {
                _id: emp._id,
                firstName: emp.firstName || fullName.split(" ")[0] || "Unknown",
                lastName: emp.lastName || fullName.split(" ").slice(1).join(" ") || "",
                name: fullName,
                initial:
                    emp.initial ||
                    emp.initials ||
                    (emp.firstName
                        ? emp.firstName.charAt(0).toUpperCase()
                        : fullName.charAt(0).toUpperCase()) ||
                    "U",
                color: emp.color || "#6366f1",
                username: emp.username,
                workType: emp.workType || emp.leadingBy || "Designer",
                workLogs: tableHeaderDates.map((date) => ({
                    date,
                    hours: emp.taskHours || 0,
                    qcHours: emp.qcHours || 0,
                })),
                employeeErrors: emp.employeeErrors || emp.errorList || [],
            };
        });

        const existingIds = employees.map((e) => e._id);
        const validNewEmployees = processedEmployees.filter(
            (e) => e._id && !existingIds.includes(e._id)
        );

        if (validNewEmployees.length > 0) {
            setEmployees((prev) => [...prev, ...validNewEmployees]);
            setHasUnsavedChanges(true);
        }

        setAddEmployeeModal(false);
    };

    const handleRemoveEmployee = (index) => {
        setEmployees((prev) => prev.filter((_, i) => i !== index));
        setHasUnsavedChanges(true);
    };

    const handleAddDate = () => {
        const lastDate = tableHeaderDates[tableHeaderDates.length - 1];
        const newDate = format(addDays(new Date(lastDate), 1), "yyyy-MM-dd");
        setTableHeaderDates((prev) => [...prev, newDate]);

        setEmployees((prev) =>
            prev.map((emp) => ({
                ...emp,
                workLogs: [
                    ...(emp.workLogs || []),
                    { date: newDate, hours: 0, qcHours: 0 },
                ],
            }))
        );
        setHasUnsavedChanges(true);
    };

    const handleRemoveDate = () => {
        if (tableHeaderDates.length <= 1) return;
        const dateToRemove = tableHeaderDates[tableHeaderDates.length - 1];
        setTableHeaderDates((prev) => prev.slice(0, -1));

        setEmployees((prev) =>
            prev.map((emp) => ({
                ...emp,
                workLogs: (emp.workLogs || []).filter(
                    (log) => format(new Date(log.date), "yyyy-MM-dd") !== dateToRemove
                ),
            }))
        );
        setHasUnsavedChanges(true);
    };

    const handleHoursChange = (empIndex, dateStr, field, value) => {
        setEmployees((prev) => {
            const updated = [...prev];
            const emp = { ...updated[empIndex] };
            const workLogs = [...(emp.workLogs || [])];
            const date = dateStr;

            const logIndex = workLogs.findIndex(
                (log) => format(parseISO(log.date), "yyyy-MM-dd") === date
            );

            if (logIndex >= 0) {
                workLogs[logIndex] = {
                    ...workLogs[logIndex],
                    [field]: parseFloat(value) || 0,
                };
            } else {
                workLogs.push({
                    date,
                    hours: field === "hours" ? parseFloat(value) || 0 : 0,
                    qcHours: field === "qcHours" ? parseFloat(value) || 0 : 0,
                });
            }

            emp.workLogs = workLogs;
            updated[empIndex] = emp;
            return updated;
        });
        setHasUnsavedChanges(true);
    };

    // Handler to verify all employees as "No Errors"
    const handleVerifyAllNoErrors = () => {
        // Clear all employee errors and set errorConfirmed to true
        setEmployees(prev => prev.map(emp => ({
            ...emp,
            employeeErrors: []
        })));
        setTaskData(prev => ({ ...prev, errorConfirmed: true }));
        setHasUnsavedChanges(true);
        setErrorVerificationModalOpen(false);
        toast.success("All employees verified as No Errors", {
            description: "Task can now be marked as completed."
        });
    };

    const handleSave = async (e, opts = {}) => {
        if (e && e.preventDefault) e.preventDefault();

        // Validation
        if (!taskData.project) {
            toast.error("Please select a project");
            setSaving(false);
            return;
        }

        const isIT = taskData.project?.isITProject || (taskData.project?.projectNumber && String(taskData.project.projectNumber).startsWith("IT-"));

        // A changed Due Date / Client End Date needs a reason from the Settings list.
        if (For === "edit" && !isClonedMode && !isIT && dueDatesChanged(taskData) && !String(taskData.dueReasonSel || "").trim()) {
            toast.error("Select a reason for the date change");
            setSaving(false);
            return;
        }

        if (isIT) {
            if (!taskData.taskName || taskData.taskName.trim() === "") {
                toast.error("Please enter a task name");
                setSaving(false);
                return;
            }
            if (isEngineLeftoverIT) {
                toast.error("This task is waiting to be moved to IT Support. Edit it after the move.");
                setSaving(false);
                return;
            }
            if (!taskData.itCategory) {
                toast.error("Please choose a category");
                setSaving(false);
                return;
            }
            if (taskData.linkedTo?.kind === "client" && !taskData.linkedTo?.clientName) {
                toast.error("Choose the client this work is for, or pick Office");
                setSaving(false);
                return;
            }
        } else {
            // Validate Teams (Mandatory)
            if (!taskData.teams || taskData.teams.length === 0) {
                toast.error("Please select at least one team");
                setSaving(false);
                return;
            }
        }

        if (!isIT && taskData.taskType === "Revision") {
            if (!taskData.revisionCategory) {
                toast.error("Please select Revision Category");
                setSaving(false);
                return;
            }

            const typedRevisionNumber = Number(taskData.revisionNumber);
            if (!Number.isInteger(typedRevisionNumber) || typedRevisionNumber <= 0) {
                toast.error("Revision number must be a positive integer");
                setSaving(false);
                return;
            }
        }

        // Validate Breakdown if Log Sheet is enabled
        if (!isIT && taskData.logSheet) {
            const breakdown = taskData.orderTypeBreakdown || {};
            const totalBD = Object.values(breakdown).reduce(
                (sum, cats) => sum + Object.values(cats || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0), 0
            );
            if (totalBD <= 0) {
                // NOTE: Order Type Breakdown validation is disabled per user request
            }
        }

        // 📋 Task Review Form must be complete before a task can be saved as Completed.
        if (!isIT && becomingCompleted) {
            if (review.status === "forbidden") {
                toast.error("Only QC / Task Leader, an Admin, or a Super Admin can mark this task Completed");
                setSaving(false);
                return;
            }
            if (review.status === "loading" || review.status === "error") {
                toast.warning("The review form isn't ready yet", { description: review.loadError || "Please wait a moment and try again." });
                review.openTab();
                setSaving(false);
                return;
            }
            if (review.status === "pending") {
                review.revealErrors();
                toast.warning("Complete the Task Review Form first", {
                    description: Object.values(review.v.errors)[0] || "Some answers are still missing.",
                });
                setSaving(false);
                return;
            }
            // Optional form not completed → ask once: fill it, or skip and save.
            if (review.status === "optional" && !opts.skipReview) {
                setSkipReviewPrompt(true);
                setSaving(false);
                return;
            }
        }

        // ✅ Mandatory Error Confirmation for Completed Tasks
        // ✅ Strict Error Verification: User MUST manually verify "No Errors"
        // ✅ EXCEPTION: If ALL employees have errors assigned, that counts as verified.
        // ✅ EXCEPTION: Whitelisted users editing an already-completed task skip this check.
        const isWhitelistedUser = canManageCompletedTasks(user);
        // isClonedMode = false means it's an actual edit (not a new clone), and For === "edit" confirms it
        const isEditingExistingCompletedTask = For === "edit" && isWhitelistedUser && taskData.draftingStatus === "Completed";

        if (!isIT && taskData.draftingStatus === "Completed" && !taskData.errorConfirmed && !isEditingExistingCompletedTask) {
            // Check if all employees have errors assigned — if so, no modal needed
            const allEmployeesHaveErrors = employees.length > 0 && employees.every(emp =>
                (emp.employeeErrors?.length || 0) > 0
            );

            if (!allEmployeesHaveErrors) {
                // Open the verification modal instead of just showing a toast
                setErrorVerificationModalOpen(true);
                setSaving(false);
                return;
            }
        }

        setSaving(true);

        try {
            if (isIT) {
                const finalDraftingHours = employees.reduce((sum, emp) => {
                    const empHours = (emp.workLogs || []).reduce((s, log) => s + (parseFloat(log.hours) || 0), 0);
                    return sum + empHours;
                }, 0);

                const payload = {
                    ...(For === "edit" && taskData.id && !isClonedMode ? { _id: taskData.id } : {}),
                    projectId: taskData.project?._id,
                    projectName: taskData.project?.projectName,
                    taskName: taskData.taskName,
                    assignedDate: taskData.assignDate ? format(taskData.assignDate, "yyyy-MM-dd") : null,
                    taskStatus: taskData.draftingStatus,
                    employee: employees
                        .filter((emp) => emp._id)
                        .map((emp) => {
                            const empName = emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "Employee";
                            return {
                                _id: emp._id,
                                name: empName,
                                firstName: emp.firstName || empName.split(" ")[0] || "Employee",
                                lastName: emp.lastName || empName.split(" ").slice(1).join(" ") || "",
                                initial: emp.initial || empName.charAt(0).toUpperCase() || "E",
                                color: emp.color || "#6B7280",
                                workType: emp.workType || "Designer",
                                workLogs: (emp.workLogs || [])
                                    .filter(log => parseFloat(log.hours) > 0)
                                    .map(log => ({
                                        date: format(new Date(log.date), "yyyy-MM-dd"),
                                        hours: parseFloat(log.hours) || 0
                                    }))
                            };
                        }),
                    draftingHours: finalDraftingHours,
                    recordOwnerId: (user._id || user.id)?.toString(),
                    recordOwnerName: user.displayName || user.fullName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || 'Unknown',
                    modifiedBy: (user._id || user.id)?.toString(),
                    // System Admin fields
                    category: taskData.itCategory,
                    subCategory: taskData.itSubCategory || "",
                    linkedTo: taskData.linkedTo?.kind === "client"
                        ? { kind: "client", clientId: taskData.linkedTo.clientId || null, clientName: taskData.linkedTo.clientName }
                        : { kind: "office" },
                    priority: taskData.itPriority || "Normal",
                    dueDate: taskData.itDue || null,
                    description: taskData.itDescription || "",
                    subTasks: (taskData.subTasks || [])
                        .filter((st) => (st.title || "").trim())
                        .map((st) => ({
                            ...(st._id ? { _id: st._id } : {}),
                            title: st.title.trim(),
                            category: st.category || "",
                            subCategory: st.subCategory || "",
                            assigneeId: st.assigneeId || null,
                            assigneeName: st.assigneeName || "",
                            status: st.status || "Open",
                            due: st.due || null,
                            hours: Number(st.hours) || 0,
                            doneAt: st.status === "Done" ? (st.doneAt || new Date().toISOString()) : null,
                        })),
                    ...(taskData.itVersion ? { version: taskData.itVersion } : {}),
                    ...(taskData.itSourcePostId ? { sourcePostId: taskData.itSourcePostId } : {}),
                };

                const res = (For === "edit" && !isClonedMode)
                    ? await PutCall("it-task", payload, user.token)
                    : await PostCall("it-task", payload, user.token);

                // "+ Add several": extra tasks in the same project (new tasks only; people and hours are not copied)
                const extraRows = For === "edit" && !isClonedMode ? [] : (taskData.extraTasks || []).filter((r) => (r.taskName || "").trim());
                if ((res.status === 200 || res.status === 201) && extraRows.length) {
                    let extraFailed = 0;
                    for (const r of extraRows) {
                        const er = await PostCall("it-task", {
                            ...payload,
                            taskName: r.taskName.trim(),
                            category: r.category || payload.category,
                            subCategory: r.category ? r.subCategory || "" : payload.subCategory,
                            subTasks: [],
                            employee: [],
                            draftingHours: 0,
                        }, user.token, { suppressErrorToast: true });
                        if (!(er?.status === 200 || er?.status === 201)) extraFailed++;
                    }
                    if (extraFailed) toast.error(`${extraFailed} of ${extraRows.length} extra tasks could not be created`);
                    else toast.success(`${extraRows.length} more task${extraRows.length > 1 ? "s" : ""} created`);
                }

                if (res.status === 200 || res.status === 201) {
                    toast.success(For === "edit" ? `${itLabel} task updated` : `${itLabel} task created`, {
                        description: taskData.project?.projectName || "Success",
                    });
                    setHasUnsavedChanges(false);
                    onClose();
                    if (reLoad) reLoad();
                    window.dispatchEvent(new CustomEvent('task-live-update', {
                        detail: {
                            data: res.data?.data || res.data,
                            eventType: For === "edit" ? 'task_updated' : 'task_created',
                        }
                    }));
                } else {
                    toast.error(res?.data?.message || `Failed to save the ${itLabel} task`);
                }
                return;
            }
            // -------------------------
            // 1. Calculate Hours
            // -------------------------
            const breakdown = taskData.orderTypeBreakdown || {};
            // Sum all hours from all categories in the breakdown
            const totalBreakdownHours = Object.values(breakdown).reduce(
                (sum, cats) => sum + Object.values(cats || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0),
                0
            );

            // Calculate Estimated Hours (Default) for selected order types
            const orderTypesArray = Array.from(taskData.orderType);
            const selectedTypes = FULL_ORDER_TYPES.filter(t => orderTypesArray.includes(t.name));
            let estimatedHours = 0;
            selectedTypes.forEach(ot => {
                (ot.taskCategories || []).forEach(cat => estimatedHours += (parseFloat(cat.defaultHours) || 0));
            });

            // Extra Hours = Actual (Breakdown) - Estimated
            const calculatedExtraHours = totalBreakdownHours - estimatedHours;
            const extraHoursDataToSave = {
                ...taskData.extraHoursData,
                calculatedTotal: calculatedExtraHours,
                breakdownTotal: totalBreakdownHours,
                estimatedTotal: estimatedHours,
                breakdown: breakdown, // Nest breakdown for persistence safety
                classification: taskData.otClassification
            };

            // Use totalBreakdownHours as actual hours if available. 
            // This satisfies the requirement to use breakdown as the "Task actual work hours".
            // If breakdown is 0, we fallback to insights.totalHours (employee logs) to avoid zeroing out data if not using breakdown.
            const finalDraftingHours = totalBreakdownHours > 0 ? totalBreakdownHours : insights.totalHours;


            // Encode Breakdown into LogSheetLink
            const DATA_DELIMITER = "|||DATA|||";
            const encodedData = JSON.stringify({
                breakdown: taskData.orderTypeBreakdown || {},
                classification: taskData.otClassification
            });
            const finalLogSheetLink = (taskData.logSheetUrl || "") + DATA_DELIMITER + encodedData;

            // -------------------------
            // 2. Prepare Payload
            // -------------------------
            const payload = {
                ...(For === "edit" && taskData.id && !isClonedMode ? { _id: taskData.id } : {}),
                assignedDate: taskData.assignDate ? format(taskData.assignDate, "yyyy-MM-dd") : null,
                project: {
                    _id: taskData.project?._id,
                    projectDate: taskData.project?.projectDate,
                    projectName: taskData.project?.projectName,
                    projectNumber: taskData.project?.projectNumber,
                    clientName: taskData.project?.clientName,
                    clientDepartment: taskData.project?.clientDepartment,
                    clientId: taskData.project?.clientId,
                    projectType: taskData.project?.projectType,
                    taskOwnerId: taskData.project?.taskOwnerId,
                    taskOwnerName: taskData.project?.taskOwnerName,
                },
                // Thermal Systems: QuickBase task number (optional; empty clears it on an edit).
                ...(isThermalProject(taskData.project) ? { taskNo: String(taskData.taskNo || "").trim() } : {}),
                taskType: taskData.taskType,
                taskFor: "live",
                priority: taskData.priority,
                orderType: orderTypesArray,
                draftingStatus: taskData.draftingStatus,
                qCStatus: "Not Started", // Changed Pending to Not Started
                difficultyLevel: taskData.difficultyLevel,
                scheduleType: "live",
                dueDateByClient: taskData.dueDate
                    ? format(taskData.dueDate, "yyyy-MM-dd")
                    : null,
                // Revision metadata - only meaningful when editing an existing task.
                ...(For === "edit" && !isClonedMode ? {
                    ...(!taskData.dueDate && (taskData.dueCleared || taskData.originalDueDate) ? { dueDateClear: true } : {}),
                    ...(dueDatesChanged(taskData) ? {
                        dueDateReasonRequired: true,
                        dueDateRevisionReason: [taskData.dueReasonSel, taskData.dueReason?.trim()].filter(Boolean).join(" - ").slice(0, 300),
                    } : {}),
                    // Revised Due Date is only sent when the user changed it here (an untouched value can never overwrite QuickBase's)
                    ...(taskData.revisedEdited ? {
                        revisedDueDateEdit: true,
                        revisedDueDate: taskData.revisedDueDate ? format(taskData.revisedDueDate, "yyyy-MM-dd") : null,
                    } : {}),
                } : {
                    // New / cloned task: the Due Date everyone sees (optional; empty = the Client End Date is used)
                    ...(taskData.revisedDueDate ? { revisedDueDate: format(taskData.revisedDueDate, "yyyy-MM-dd") } : {}),
                }),
                taskDeliveryDate: taskData.deliveryDate
                    ? format(taskData.deliveryDate, "yyyy-MM-dd")
                    : null,
                isTaskDelivered: taskData.taskDelivered || false,
                queryRfi: taskData.queryRfi || false,
                projectLogSheet: taskData.logSheet || false,
                logSheetLink: finalLogSheetLink,
                // Still send these just in case backend gets updated later
                orderTypeBreakdown: taskData.orderTypeBreakdown || {},
                extraHoursData: extraHoursDataToSave,
                employee: employees
                    .filter((emp) => emp._id)
                    .map((emp) => {
                        const empName =
                            emp.name ||
                            `${emp.firstName || ""} ${emp.lastName || ""}`.trim() ||
                            "Employee";

                        console.log(`[Save - ${For}] Processing employee:`, emp.name, 'with', emp.workLogs?.length, 'work logs');
                        if (For === "clone") {
                            console.log('[Save - Clone] Employee workLogs:', emp.workLogs);
                            console.log('[Save - Clone] tableHeaderDates:', tableHeaderDates);
                        }

                        return {
                            _id: emp._id,
                            firstName: emp.firstName || empName.split(" ")[0] || "Employee",
                            lastName:
                                emp.lastName || empName.split(" ").slice(1).join(" ") || "",
                            name: empName,
                            initial:
                                emp.initial ||
                                emp.firstName?.charAt(0)?.toUpperCase() ||
                                empName.charAt(0)?.toUpperCase() ||
                                "E",
                            color: emp.color || "#6B7280",
                            workType: emp.workType || "Designer",
                            employeeErrors: emp.employeeErrors || [],
                            workLogs:
                                (For === "clone"
                                    ? // For clone: ONLY include logs that match the new date range
                                    emp.workLogs?.filter(log => {
                                        const logDate = format(new Date(log.date), "yyyy-MM-dd");
                                        const matches = tableHeaderDates.includes(logDate) &&
                                            (parseFloat(log.hours) > 0 || parseFloat(log.qcHours) > 0);
                                        if (matches) {
                                            console.log('[Save - Clone] Including log:', logDate, log.hours, 'hours');
                                        }
                                        return matches;
                                    })
                                    : // For edit: filter out zero-hour logs
                                    emp.workLogs?.filter(
                                        (log) =>
                                            parseFloat(log.hours) > 0 || parseFloat(log.qcHours) > 0
                                    )
                                ) || [],
                        };
                    }),
                totalErrorCount: insights.totalErrors,
                draftingHours: finalDraftingHours,
                actualHours: totalBreakdownHours, // Explicit field
                qcHours: insights.totalQCHours,
                networkSharePath: taskData.networkSharePath || "",
                errorConfirmed: taskData.errorConfirmed || false,
                // (orderTypeBreakdown and extraHoursData already set above in payload)
                createdBy: user._id,
                coordinatorId: taskData.coordinatorId || null,
                coordinator2Id: taskData.coordinator2Id || null,
                revisionCategory: taskData.revisionCategory || null,
                revisionNumber: taskData.revisionNumber || null,
                teams: taskData.teams,
                modifiedBy: user._id,
                modifiedAt: new Date().toISOString()
            };

            // -------------------------
            // 3. Save Task
            // -------------------------
            if (isClonedMode) {
                payload.draftingStatus = "In Progress";
            }
            if (becomingCompleted && review.status === "done") {
                payload.reviewForm = review.payload();
            }

            const res =
                (For === "edit" && !isClonedMode)
                    ? await PutCall("task", payload, user.token, { suppressErrorToast: true })
                    : await PostCall("task", payload, user.token);
            if ((res.status === 200 || res.status === 201) && payload.reviewForm) review.clearDraft();

            if (res.status === 200 || res.status === 201) {
                // -------------------------
                // 4. Audit Logging (After successful save)
                // -------------------------
                try {
                    const changes = [];
                    if (For === "edit" && initialTaskData.current) {
                        const old = initialTaskData.current;
                        const curr = taskData;

                        // Compare Fields
                        if (old.priority !== curr.priority) changes.push({ field: "priority", previousValue: old.priority, newValue: curr.priority });
                        if (old.draftingStatus !== curr.draftingStatus) changes.push({ field: "status", previousValue: old.draftingStatus, newValue: curr.draftingStatus });

                        // Compare Order Types
                        const oldOT = Array.isArray(old.orderType)
                            ? old.orderType.join(", ")
                            : Array.from(old.orderType || []).join(", ");
                        const newOT = Array.from(curr.orderType).join(", ");
                        if (oldOT !== newOT) changes.push({ field: "orderType", previousValue: oldOT, newValue: newOT });

                        // Compare Hours
                        // If breakdown total changed significantly (> 0.1)
                        const oldBreakdown = old.orderTypeBreakdown || {};
                        const oldTotal = Object.values(oldBreakdown).reduce(
                            (sum, cats) => sum + Object.values(cats || {}).reduce((s, v) => s + (parseFloat(v) || 0), 0), 0);

                        if (Math.abs(totalBreakdownHours - oldTotal) > 0.1) {
                            changes.push({ field: "actualHours", previousValue: oldTotal.toFixed(2), newValue: totalBreakdownHours.toFixed(2) });
                        }

                        // Compare Employees
                        const oldEmps = old.employee || [];
                        const oldIds = new Set(oldEmps.map(e => e._id));
                        const newIds = new Set(employees.map(e => e._id));

                        // Added Employees
                        employees.forEach(e => {
                            if (!oldIds.has(e._id)) {
                                changes.push({
                                    field: "assigned",
                                    previousValue: null,
                                    newValue: e.name || `${e.firstName} ${e.lastName}`
                                });
                            }
                        });

                        // Removed Employees
                        oldEmps.forEach(e => {
                            if (!newIds.has(e._id)) {
                                changes.push({
                                    field: "unassigned",
                                    previousValue: e.name || `${e.firstName} ${e.lastName}`,
                                    newValue: null
                                });
                            }
                        });

                        // Compare and Log Error Changes (Per Employee)
                        employees.forEach(emp => {
                            const oldEmp = oldEmps.find(e => e._id === emp._id);
                            const oldErrors = oldEmp?.employeeErrors || [];
                            const newErrors = emp.employeeErrors || [];

                            // Count changes
                            const oldErrorIds = oldErrors.map(e => e._id || e.name || JSON.stringify(e));
                            const newErrorIds = newErrors.map(e => e._id || e.name || JSON.stringify(e));

                            const addedErrors = newErrors.filter(e => !oldErrorIds.includes(e._id || e.name || JSON.stringify(e)));
                            const removedErrors = oldErrors.filter(e => !newErrorIds.includes(e._id || e.name || JSON.stringify(e)));

                            if (addedErrors.length > 0) {
                                changes.push({
                                    field: "errorsAdded",
                                    previousValue: `${oldErrors.length} errors`,
                                    newValue: `Added ${addedErrors.length} error(s) to ${emp.firstName || emp.name}`,
                                    // Flag for post-completion edits
                                    isCompletedTaskEdit: employee?.draftingStatus === "Completed"
                                });
                            }

                            if (removedErrors.length > 0) {
                                changes.push({
                                    field: "errorsRemoved",
                                    previousValue: `${oldErrors.length} errors`,
                                    newValue: `Removed ${removedErrors.length} error(s) from ${emp.firstName || emp.name}`,
                                    isCompletedTaskEdit: employee?.draftingStatus === "Completed"
                                });
                            }
                        });
                    } else if (For === "add") {
                        changes.push({ field: "created", value: "New Task Created" });
                    }

                    if (changes.length > 0 || For === "add") {
                        // Check if any errors were added to determine the primary action
                        const hasErrorAdditions = changes.some(c => c.field === "errorsAdded");
                        const actionType = For === "add"
                            ? "CREATE"
                            : (hasErrorAdditions ? "ERROR_ADDED" : "UPDATE");

                        // Routed through PostCall so it hits NEXT_PUBLIC_API_BASE_URL like
                        // every other call. As a bare relative path via raw axios it
                        // depended on next.config.mjs's hardcoded 127.0.0.1:8080 rewrite,
                        // so audit logging silently 404'd anywhere but one dev machine.
                        // `silent` because a failed audit write must not surface as a
                        // save error — the save itself already succeeded.
                        await PostCall(
                            "audit-logs",
                            {
                                action: actionType,
                                entityId: res.data?._id || taskData.id || "unknown", // Use response ID if available
                                entityType: "Task",
                                user: { name: user.name, _id: user._id },
                                details: For === "edit" ? `Updated ${changes.length} fields` : `Created Task`,
                                changes: changes
                            },
                            user.token,
                            { silent: true }
                        );
                    }
                } catch (auditErr) {
                    console.error("Audit Log Error", auditErr);
                }

                toast.success(For === "edit" ? "Task Updated" : "Task Created", {
                    description: taskData.project?.projectName || "Success",
                });

                // Browser Notification
                if (typeof Notification !== "undefined") {
                    if (Notification.permission === "granted") {
                        new Notification(For === "edit" ? "Task Updated" : "Task Created", {
                            body: `${taskData.project?.projectName || "Task"} saved successfully. Total Hours: ${totalBreakdownHours.toFixed(1)}`
                        });
                    } else if (Notification.permission !== "denied") {
                        Notification.requestPermission().then(permission => {
                            if (permission === "granted") {
                                new Notification(For === "edit" ? "Task Updated" : "Task Created", {
                                    body: `${taskData.project?.projectName || "Task"} saved successfully.`
                                });
                            }
                        });
                    }
                }

                setHasUnsavedChanges(false);
                onClose();
                if (reLoad) reLoad();
            }
        } catch (error) {
            console.error("Error saving task:", error);
            const data = error?.response?.data || {};
            if (data.errorType === "TASK_ERRORS_UNVERIFIED") {
                setErrorVerificationModalOpen(true);
                toast.warning("Verify errors first", { description: data.message });
                return;
            }
            // Server-side review gate → take the user to the form with the field errors.
            if (String(data.errorType || "").startsWith("TASK_REVIEW")) {
                if (data.fields) review.setServerErrors(data.fields);
                review.revealErrors();
                toast.error(data.errorType === "TASK_REVIEW_FORBIDDEN" ? "You can't complete this task" : "Task Review Form", { description: data.message });
                return;
            }
            const errorMsg =
                data.message || error?.message || "Failed to save task";
            toast.error("Error", {
                description: errorMsg,
            });
        } finally {
            setSaving(false);
        }
    };

    const handleClose = () => {
        if (hasUnsavedChanges) {
            if (confirm("You have unsaved changes. Are you sure you want to close?")) {
                onClose();
            }
        } else {
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className="max-w-[95vw] w-full h-[90vh] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden shadow-2xl">
                {For === "edit" && fetchedTaskDetailLoading && (
                    <div
                        className="absolute top-0 left-0 right-0 z-[100] h-1 overflow-hidden bg-muted"
                        aria-busy="true"
                        aria-label="Loading full task details"
                    >
                        <div className="h-full w-1/3 animate-pulse bg-primary" />
                    </div>
                )}
                <DialogHeader className="px-6 py-4 border-b shrink-0 bg-background z-10">
                    <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-sm">
                                <MdAssignment className="text-white" size={24} />
                            </div>
                            <div>
                                <DialogTitle>
                                    {For === "edit" ? "Edit Task" : "Create New Task"}
                                </DialogTitle>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    {taskData.project?.projectName || "No project selected"}
                                    {taskData.project?.projectNumber &&
                                        ` • #${taskData.project.projectNumber}`}
                                </p>
                            </div>
                        </div>

                        {/* Quick Stats in Header */}
                        <div className="hidden md:flex items-center gap-3">
                            <Badge variant="secondary" className="gap-1.5 h-7">
                                <MdPerson size={14} /> {insights.teamSize} members
                            </Badge>
                            <Badge variant="outline" className="gap-1.5 h-7 text-green-600 border-green-200 bg-green-50 dark:bg-green-900/20 dark:border-green-800">
                                ⏱️ {insights.totalHours.toFixed(1)} hrs
                            </Badge>
                            <Badge variant="outline" className="gap-1.5 h-7 text-purple-600 border-purple-200 bg-purple-50 dark:bg-purple-900/20 dark:border-purple-800">
                                📊 {insights.avgHours.toFixed(1)} avg
                            </Badge>
                            {insights.totalErrors > 0 && (
                                <Badge variant="destructive" className="gap-1.5 h-7">
                                    ⚠️ {insights.totalErrors} errors
                                </Badge>
                            )}
                        </div>
                        {/* Close button is handled by DialogClose or manually if needed but Dialog gives X icon */}
                    </div>
                </DialogHeader>

                <div className="flex-1 overflow-hidden flex flex-col lg:flex-row bg-muted/5">
                    {/* LEFT PANEL: Insights & Quick Actions */}
                    <div className="lg:w-72 flex-shrink-0 border-r bg-background overflow-y-auto">
                        <div className="p-4 space-y-4">
                            {/* QuickBase mini view (Thermal / linked tasks, existing tasks only) — collapsed by default */}
                            {For === "edit" && !isClonedMode && employee?._id && showQuickBasePanel(employee) && (
                                <QuickBasePanel task={employee} token={user?.token} userRole={user?.userRole} />
                            )}

                            {/* Enhanced Task Insights Component */}
                            <TaskInsightsEnhanced
                                employees={employees}
                                draftingHours={insights.totalHours}
                                qcHours={insights.totalQCHours}
                                draftingStatus={taskData.draftingStatus}
                                dueDateByClient={taskData.revisedDueDate || taskData.dueDate}
                                priority={taskData.priority}
                                difficultyLevel={taskData.difficultyLevel}
                                assignedDate={taskData.assignedDate}
                                isITProject={isITProject}
                            />

                            {/* Quick Options */}
                            <Card>
                                <CardHeader className="p-4 pb-2">
                                    <CardTitle className="text-sm font-semibold">Quick Options</CardTitle>
                                </CardHeader>
                                <CardContent className="p-4 pt-2 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-medium">Query / RFI</span>
                                        <Switch
                                            checked={taskData.queryRfi}
                                            onCheckedChange={(val) => {
                                                setTaskData((prev) => ({ ...prev, queryRfi: val }));
                                                setHasUnsavedChanges(true);
                                            }}
                                        />
                                    </div>
                                    <Separator />
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-medium">Project Log Sheet</span>
                                        <Switch
                                            checked={taskData.logSheet}
                                            onCheckedChange={(val) => {
                                                setTaskData((prev) => ({ ...prev, logSheet: val }));
                                                setHasUnsavedChanges(true);
                                            }}
                                        />
                                    </div>
                                    {taskData.logSheet && (
                                        <Input
                                            className="h-8 text-xs"
                                            placeholder="Paste LogSheet URL..."
                                            value={taskData.logSheetUrl}
                                            onChange={(e) => {
                                                setTaskData((prev) => ({ ...prev, logSheetUrl: e.target.value }));
                                                setHasUnsavedChanges(true);
                                            }}
                                        />
                                    )}
                                    <Separator />
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-medium">Task Delivered</span>
                                        <Switch
                                            className="data-[state=checked]:bg-green-500"
                                            checked={taskData.taskDelivered}
                                            onCheckedChange={(val) => {
                                                setTaskData((prev) => ({ ...prev, taskDelivered: val }));
                                                setHasUnsavedChanges(true);
                                            }}
                                        />
                                    </div>
                                    <Separator />
                                    {/* Network Share Link */}
                                    <div className="space-y-2">
                                        <span className="text-xs font-medium">Task Data (Network Share)</span>
                                        <div className="flex gap-2">
                                            <Input
                                                className="h-8 text-xs flex-1"
                                                placeholder="\\SERVER\Share\Folder or Z:\ProjectFolder"
                                                value={taskData.networkSharePath || ""}
                                                onChange={(e) => {
                                                    setTaskData((prev) => ({ ...prev, networkSharePath: e.target.value }));
                                                    setHasUnsavedChanges(true);
                                                }}
                                            />
                                            {taskData.networkSharePath && (
                                                <>
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-8 px-2"
                                                                    onClick={() => {
                                                                        navigator.clipboard.writeText(taskData.networkSharePath);
                                                                        toast.success("Path copied to clipboard");
                                                                    }}
                                                                >
                                                                    <MdContentCopy size={14} />
                                                                </Button>
                                                            </TooltipTrigger>
                                                            <TooltipContent>Copy Path</TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-8 px-2"
                                                                    onClick={() => {
                                                                        // Try to open network share
                                                                        const path = taskData.networkSharePath;
                                                                        // Convert backslashes to forward slashes for file:// protocol
                                                                        const filePath = path.replace(/\\/g, '/');
                                                                        window.open(`file:///${filePath}`, '_blank');
                                                                        toast.info("Opening folder... If blocked, use the copy button");
                                                                    }}
                                                                >
                                                                    📁
                                                                </Button>
                                                            </TooltipTrigger>
                                                            <TooltipContent>Open Folder</TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>

                    {/* MAIN CONTENT */}
                    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
                        <div className="flex-1 overflow-y-auto p-4">
                            {review.showTabs && <ReviewTabBar review={review} errorsVerified={errorsVerified} />}
                            {review.showTabs && review.tab === "review" && (
                                <ReviewPanel review={review} onBack={() => review.setTab("details")} />
                            )}
                            <div className={cn(review.showTabs && review.tab === "review" && "hidden")}>
                            {isCompletedAndLocked && (
                                <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-900/20 max-w-5xl mx-auto">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40">
                                            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-amber-900 dark:text-amber-200">
                                                Read Only Mode
                                            </h3>
                                            <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
                                                This task is marked as completed. You do not have permission to edit it or add errors.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <fieldset
                                disabled={isCompletedAndLocked}
                                className={cn(
                                    "space-y-6 max-w-5xl mx-auto pb-8 transition-opacity",
                                    isCompletedAndLocked && "opacity-75 pointer-events-none"
                                )}
                            >
                                {/* Task Details Section */}
                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                                        <CardTitle className="text-sm font-semibold flex items-center gap-2">
                                            <MdWork className="text-primary" size={18} /> Task Details
                                        </CardTitle>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setSelectProjectModal(true)}
                                            className="h-8"
                                        >
                                            {taskData.project ? "Change Project" : "Select Project"}
                                        </Button>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                            {/* Project Display - Full Row */}
                                            <div className="lg:col-span-4 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">
                                                    Project <span className="text-red-500">*</span>
                                                </label>
                                                <div
                                                    onClick={() => setSelectProjectModal(true)}
                                                    className={cn(
                                                        "flex flex-col justify-center min-h-[40px] px-3 py-2 rounded-md border text-sm cursor-pointer transition-colors hover:bg-muted/50",
                                                        !taskData.project && "text-muted-foreground",
                                                        validationErrors.project && "border-red-500 bg-red-50 dark:bg-red-950/20"
                                                    )}
                                                >
                                                    {taskData.project ? (
                                                        <>
                                                            <span className="font-medium">{taskData.project.projectName}</span>
                                                            <span className="text-xs text-muted-foreground mt-0.5">
                                                                #{taskData.project.projectNumber} • {taskData.project.clientName}
                                                            </span>
                                                        </>
                                                    ) : (
                                                        "Select a project..."
                                                    )}
                                                </div>
                                            </div>

                                            {/* Task No — Thermal Systems only (QuickBase task number) */}
                                            {isThermalProject(taskData.project) && (
                                                <TaskNoField className="lg:col-span-2" token={user?.token} taskId={For === "edit" && !isClonedMode ? taskData.id : undefined}
                                                    value={taskData.taskNo} linkedRid={employee?.qb?.rid}
                                                    onChange={(v) => setTaskData((prev) => ({ ...prev, taskNo: v }))} />
                                            )}

                                            {/* Assign Date - Half Row */}
                                            <div className="lg:col-span-2 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">Assign Date</label>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="outline"
                                                            className={cn(
                                                                "w-full justify-start text-left font-normal h-10 px-3",
                                                                !taskData.assignDate && "text-muted-foreground"
                                                            )}
                                                        >
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {taskData.assignDate ? (
                                                                fmtMDY(taskData.assignDate)
                                                            ) : (
                                                                <span>Pick a date</span>
                                                            )}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0" align="start">
                                                        <Calendar
                                                            mode="single"
                                                            selected={taskData.assignDate}
                                                            onSelect={(date) => {
                                                                setTaskData(prev => ({ ...prev, assignDate: date }));
                                                                setHasUnsavedChanges(true);
                                                            }}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>

                                            {/* Due Date - Half Row */}
                                            <div className="lg:col-span-2 space-y-1.5">
                                                {For === "edit" && !isClonedMode ? (
                                                    <DueDatesEditor
                                                        taskData={taskData}
                                                        setTaskData={setTaskData}
                                                        onChange={() => setHasUnsavedChanges(true)}
                                                        isSuper={canSeeClientEnd(user)}
                                                        user={user}
                                                        reasons={dueReasonNames}
                                                    />
                                                ) : canSeeClientEnd(user) ? (
                                                    <DueDatesEditor
                                                        creating
                                                        taskData={taskData}
                                                        setTaskData={setTaskData}
                                                        onChange={() => setHasUnsavedChanges(true)}
                                                        isSuper
                                                        user={user}
                                                        reasons={dueReasonNames}
                                                    />
                                                ) : (
                                                    <>
                                                <div className="flex items-center justify-between">
                                                    <label className="text-xs font-medium text-muted-foreground">Due Date</label>
                                                    {taskData.dueDate && (
                                                        <button type="button" className="text-[11px] font-medium text-blue-600 hover:underline"
                                                            onClick={() => { setTaskData(prev => ({ ...prev, dueDate: null, dueCleared: true })); setHasUnsavedChanges(true); }}>
                                                            Set N/A
                                                        </button>
                                                    )}
                                                </div>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="outline"
                                                            className={cn(
                                                                "w-full justify-start text-left font-normal h-10 px-3",
                                                                !taskData.dueDate && "text-muted-foreground"
                                                            )}
                                                        >
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {taskData.dueDate ? (
                                                                fmtMDY(taskData.dueDate)
                                                            ) : (
                                                                <span>{(taskData.dueCleared || For === "edit") ? "N/A (no due date)" : "Pick a date"}</span>
                                                            )}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0" align="start">
                                                        <Calendar
                                                            mode="single"
                                                            selected={taskData.dueDate}
                                                            onSelect={(date) => {
                                                                setTaskData(prev => ({ ...prev, dueDate: date, dueCleared: false }));
                                                                setHasUnsavedChanges(true);
                                                            }}
                                                            initialFocus
                                                        />
                                                        <div className="border-t p-2">
                                                            <Button type="button" variant="ghost" size="sm" className="w-full justify-center text-xs"
                                                                onClick={() => { setTaskData(prev => ({ ...prev, dueDate: null, dueCleared: true })); setHasUnsavedChanges(true); }}>
                                                                N/A: no due date
                                                            </Button>
                                                        </div>
                                                    </PopoverContent>
                                                </Popover>
                                                    </>
                                                )}
                                            </div>

                                            {/* Coordinator 1 - Half Row */}
                                            <div className="lg:col-span-2 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">Coordinator 1</label>
                                                <select
                                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                                    value={taskData.coordinatorId || ""}
                                                    onChange={(e) => {
                                                        setTaskData(prev => ({ ...prev, coordinatorId: e.target.value || null }));
                                                        setHasUnsavedChanges(true);
                                                    }}
                                                >
                                                    <option value="">Select Coordinator</option>
                                                    {COORDINATORS.map((coord) => (
                                                        <option key={coord._id} value={coord._id}>
                                                            {stripCoordinatorEmail(coord.fullName)}
                                                        </option>
                                                    ))}
                                                </select>
                                                {!taskData.coordinatorId && employee?.qb?.coordinator && (() => {
                                                    const resolved = resolveQbCoordinator(employee.qb.coordinator, COORDINATORS);
                                                    if (!resolved.name || resolved.inProsync) return null;
                                                    return (
                                                        <div className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                                                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                                                            <span>
                                                                <b>{resolved.name}</b> is not added in ProSync yet.{" "}
                                                                <a href="/super-admin/coordinator" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                                                                    Add Coordinator
                                                                </a>
                                                            </span>
                                                        </div>
                                                    );
                                                })()}
                                            </div>

                                            {/* Coordinator 2 - Half Row */}
                                            <div className="lg:col-span-2 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">Coordinator 2</label>
                                                <select
                                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                                    value={taskData.coordinator2Id || ""}
                                                    onChange={(e) => {
                                                        setTaskData(prev => ({ ...prev, coordinator2Id: e.target.value || null }));
                                                        setHasUnsavedChanges(true);
                                                    }}
                                                >
                                                    <option value="">Select Coordinator</option>
                                                    {COORDINATORS.map((coord) => (
                                                        <option key={coord._id} value={coord._id}>
                                                            {stripCoordinatorEmail(coord.fullName)}
                                                        </option>
                                                    ))}
                                                </select>
                                                {!taskData.coordinator2Id && employee?.qb?.coordinator2 && (() => {
                                                    const resolved = resolveQbCoordinator(employee.qb.coordinator2, COORDINATORS);
                                                    if (!resolved.name || resolved.inProsync) return null;
                                                    return (
                                                        <div className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                                                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                                                            <span>
                                                                <b>{resolved.name}</b> is not added in ProSync yet.{" "}
                                                                <a href="/super-admin/coordinator" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                                                                    Add Coordinator
                                                                </a>
                                                            </span>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                            {/* Teams - Full Row */}
                                            {!isITProject && (
                                                <div className="lg:col-span-4 space-y-1.5">
                                                    <label className="text-xs font-medium text-muted-foreground">
                                                        Teams <span className="text-red-500">*</span>
                                                    </label>
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <Button
                                                                variant="outline"
                                                                className={cn(
                                                                    "w-full justify-between text-left font-normal h-10 px-3",
                                                                    validationErrors.teams && "border-red-500 bg-red-50 dark:bg-red-950/20"
                                                                )}
                                                            >
                                                                <span className="truncate flex-1 flex flex-wrap gap-1">
                                                                    {taskData.teams.length > 0 ? (
                                                                        taskData.teams.map(teamId => {
                                                                            const team = EVERY_TEAM?.find(t => t._id === teamId);
                                                                            return team ? (
                                                                                <Badge key={teamId} variant="secondary" className="mr-1 mb-0.5 text-[10px]">
                                                                                    {team.name}{team.isActive === false ? " (disabled)" : ""}
                                                                                </Badge>
                                                                            ) : null;
                                                                        })
                                                                    ) : (
                                                                        <span className="text-muted-foreground">Select Teams (Optional)...</span>
                                                                    )}
                                                                </span>
                                                                <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
                                                            </Button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-[300px] p-0" align="start">
                                                            <div className="p-2 space-y-1">
                                                                {(!EVERY_TEAM || EVERY_TEAM.length === 0) ? (
                                                                    <div className="text-sm text-center text-muted-foreground p-2">
                                                                        No teams available
                                                                    </div>
                                                                ) : (
                                                                    // disabled teams are not offered for new work; one this task already has stays listed so it can be removed
                                                                    EVERY_TEAM.filter(t => t.isActive !== false || taskData.teams.includes(t._id)).map((team) => {
                                                                        const isSelected = taskData.teams.includes(team._id);
                                                                        return (
                                                                            <div
                                                                                key={team._id}
                                                                                onClick={() => {
                                                                                    const currentTeams = [...taskData.teams];
                                                                                    if (isSelected) {
                                                                                        setTaskData(prev => ({ ...prev, teams: currentTeams.filter(id => id !== team._id) }));
                                                                                    } else {
                                                                                        setTaskData(prev => ({ ...prev, teams: [...currentTeams, team._id] }));
                                                                                    }
                                                                                    setHasUnsavedChanges(true);
                                                                                }}
                                                                                className={cn(
                                                                                    "flex items-center w-full px-2 py-1.5 text-sm rounded-sm cursor-pointer transition-colors",
                                                                                    isSelected ? "bg-accent text-accent-foreground" : "hover:bg-muted"
                                                                                )}
                                                                            >
                                                                                <div className={cn(
                                                                                    "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                                                                                    isSelected
                                                                                        ? "bg-primary text-primary-foreground"
                                                                                        : "opacity-50"
                                                                                )}>
                                                                                    {isSelected && <Check className="h-3 w-3" />}
                                                                                </div>
                                                                                <span>{team.name}{team.isActive === false ? " (disabled)" : ""}</span>
                                                                            </div>
                                                                        );
                                                                    })
                                                                )}
                                                            </div>
                                                        </PopoverContent>
                                                    </Popover>
                                                </div>
                                            )}

                                            {isITProject ? (
                                                <>
                                                {isEngineLeftoverIT && (
                                                    <div className="lg:col-span-4 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                                                        This task was created during the IT trial on the Design engine. It will be moved to IT Support; edit it after the move.
                                                    </div>
                                                )}
                                                {(
                                                    <ITTaskFields
                                                        categories={itCategories}
                                                        value={{ itCategory: taskData.itCategory, itSubCategory: taskData.itSubCategory, subTasks: taskData.subTasks || [] }}
                                                        employees={employees}
                                                        error={validationErrors.itCategory}
                                                        onChange={(patch) => {
                                                            setTaskData((prev) => ({ ...prev, ...patch }));
                                                            setHasUnsavedChanges(true);
                                                        }}
                                                    />
                                                )}
                                                <div className="lg:col-span-2 space-y-1.5">
                                                    <label className="text-xs font-medium text-muted-foreground">
                                                        Task Name <span className="text-red-500">*</span>
                                                    </label>
                                                    <Input
                                                        value={taskData.taskName || ""}
                                                        onChange={(e) => {
                                                            setTaskData(prev => ({ ...prev, taskName: e.target.value }));
                                                            setHasUnsavedChanges(true);
                                                        }}
                                                        placeholder="Enter task name..."
                                                        className={cn(
                                                            "h-10",
                                                            validationErrors.taskName && "border-red-500 bg-red-50 dark:bg-red-950/20"
                                                        )}
                                                    />
                                                </div>
                                                <SystemAdminFields
                                                    categories={itCategories}
                                                    allowSeveral={For !== "edit" || isClonedMode}
                                                    value={{
                                                        itCategory: taskData.itCategory,
                                                        linkedTo: taskData.linkedTo,
                                                        itPriority: taskData.itPriority,
                                                        itDue: taskData.itDue,
                                                        itDescription: taskData.itDescription,
                                                        extraTasks: taskData.extraTasks || [],
                                                    }}
                                                    onChange={(patch) => {
                                                        setTaskData((prev) => ({ ...prev, ...patch }));
                                                        setHasUnsavedChanges(true);
                                                    }}
                                                />
                                                {(
                                                    <ITSubTasksEditor
                                                        categories={itCategories}
                                                        value={{ itCategory: taskData.itCategory, subTasks: taskData.subTasks || [] }}
                                                        employees={employees}
                                                        onChange={(patch) => {
                                                            setTaskData((prev) => ({ ...prev, ...patch }));
                                                            setHasUnsavedChanges(true);
                                                        }}
                                                    />
                                                )}
                                                </>
                                            ) : (
                                                /* Order Type - Dynamic Col Span */
                                                <div className={cn("space-y-1.5", taskData.taskType === "Revision" ? "lg:col-span-1" : "lg:col-span-2")}>
                                                    <label className="text-xs font-medium text-muted-foreground">Order Type</label>
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <Button
                                                                variant="outline"
                                                                className="w-full justify-between text-left font-normal h-10 px-3"
                                                                disabled={orderTypesLoading && ORDER_TYPES.length === 0}
                                                            >
                                                                <span className="truncate flex-1">
                                                                    {orderTypesLoading && ORDER_TYPES.length === 0 ? (
                                                                        <span className="text-muted-foreground flex items-center gap-2">
                                                                            <Loader2 className="h-3 w-3 animate-spin" />
                                                                            Loading...
                                                                        </span>
                                                                    ) : taskData.orderType.size > 0 ? (
                                                                        Array.from(taskData.orderType).join(", ")
                                                                    ) : (
                                                                        <span className="text-muted-foreground">Select...</span>
                                                                    )}
                                                                </span>
                                                                <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
                                                            </Button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-[260px] p-0" align="start">
                                                            {/* Filter first: there are two dozen order types, and
                                                                scanning them is slower than typing three letters. */}
                                                            <div className="p-2 pb-1.5 border-b">
                                                                <div className="relative">
                                                                    <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                                                    <input
                                                                        value={orderTypeSearch}
                                                                        onChange={(e) => setOrderTypeSearch(e.target.value)}
                                                                        placeholder="Search order types…"
                                                                        className="h-8 w-full rounded-md border bg-transparent pl-7 pr-2 text-sm outline-none focus:ring-1 focus:ring-ring"
                                                                        autoFocus
                                                                    />
                                                                </div>
                                                                {taskData.orderType.size > 0 && (
                                                                    <div className="flex items-center justify-between pt-1.5">
                                                                        <span className="text-[11px] text-muted-foreground">
                                                                            {taskData.orderType.size} selected
                                                                        </span>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setTaskData(prev => ({ ...prev, orderType: new Set() }));
                                                                                setHasUnsavedChanges(true);
                                                                            }}
                                                                            className="text-[11px] text-muted-foreground underline hover:text-foreground"
                                                                        >
                                                                            Clear
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* Capped height + scroll. Without this the list rendered
                                                                every option past the bottom of the viewport, so the
                                                                only way to reach the last few was to zoom out. */}
                                                            <div className="max-h-[280px] overflow-y-auto overscroll-contain p-2 space-y-1">
                                                                {ORDER_TYPES.length === 0 ? (
                                                                    <div className="text-sm text-center text-muted-foreground p-2">
                                                                        No order types available
                                                                    </div>
                                                                ) : visibleOrderTypes.length === 0 ? (
                                                                    <div className="text-sm text-center text-muted-foreground p-2">
                                                                        No match for “{orderTypeSearch}”
                                                                    </div>
                                                                ) : (
                                                                    visibleOrderTypes.map((type) => {
                                                                        const isSelected = taskData.orderType.has(type);
                                                                        return (
                                                                            <div
                                                                                key={type}
                                                                                onClick={() => {
                                                                                    const newSet = new Set(taskData.orderType);
                                                                                    if (isSelected) {
                                                                                        newSet.delete(type);
                                                                                    } else {
                                                                                        newSet.add(type);
                                                                                    }
                                                                                    setTaskData(prev => ({ ...prev, orderType: newSet }));
                                                                                    setHasUnsavedChanges(true);
                                                                                }}
                                                                                className={cn(
                                                                                    "flex items-center w-full px-2 py-1.5 text-sm rounded-sm cursor-pointer transition-colors",
                                                                                    isSelected ? "bg-accent text-accent-foreground" : "hover:bg-muted"
                                                                                )}
                                                                            >
                                                                                <div className={cn(
                                                                                    "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                                                                                    isSelected
                                                                                        ? "bg-primary text-primary-foreground"
                                                                                        : "opacity-50"
                                                                                )}>
                                                                                    {isSelected && <Check className="h-3 w-3" />}
                                                                                </div>
                                                                                <span>{type}</span>
                                                                            </div>
                                                                        );
                                                                    })
                                                                )}
                                                            </div>
                                                        </PopoverContent>
                                                    </Popover>
                                                </div>
                                            )}

                                            {/* Priority - 1 Col */}
                                            <div className="lg:col-span-1 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">Priority</label>
                                                <Select
                                                    value={taskData.priority}
                                                    onValueChange={(val) => {
                                                        setTaskData(prev => ({ ...prev, priority: val }));
                                                        setHasUnsavedChanges(true);
                                                    }}
                                                >
                                                    <SelectTrigger className="h-10">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {PRIORITY_OPTIONS.map(p => (
                                                            <SelectItem key={p} value={p}>{p}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            {/* Task Type - 1 Col */}
                                            <div className="lg:col-span-1 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">Task Type</label>
                                                <Select
                                                    value={taskData.taskType}
                                                    onValueChange={(val) => {
                                                        const updates = { taskType: val };
                                                        if (val !== "Revision") {
                                                            updates.revisionCategory = null;
                                                            updates.revisionNumber = null;
                                                            setRevisionNumberMode("auto");
                                                            setRevisionSuggestionError("");
                                                            setRevisionDuplicateWarning("");
                                                            setRevisionInputError("");
                                                        } else {
                                                            setRevisionNumberMode("auto");
                                                            setRevisionSuggestionError("");
                                                            setRevisionDuplicateWarning("");
                                                            setRevisionInputError("");
                                                        }
                                                        setTaskData(prev => ({ ...prev, ...updates }));
                                                        setHasUnsavedChanges(true);
                                                    }}
                                                >
                                                    <SelectTrigger className="h-10">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {TASK_TYPES.map(t => (
                                                            <SelectItem key={t} value={t}>{t}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            {/* Revision Category - Conditional 1 Col */}
                                            {taskData.taskType === "Revision" && (
                                                <div className="lg:col-span-1 space-y-1.5">
                                                    <label className="text-xs font-medium text-blue-600 dark:text-blue-400">Revision Category</label>
                                                    <Select
                                                        value={taskData.revisionCategory || ""}
                                                        onValueChange={(val) => {
                                                            setTaskData(prev => ({ ...prev, revisionCategory: val }));
                                                            setHasUnsavedChanges(true);
                                                        }}
                                                    >
                                                        <SelectTrigger className="h-10 border-blue-200 dark:border-blue-800">
                                                            <SelectValue placeholder="Select Source" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {REVISION_CATEGORIES.map(rc => (
                                                                <SelectItem key={rc} value={rc}>{rc}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                            )}

                                            {/* Revision Number - Conditional 1 Col */}
                                            {taskData.taskType === "Revision" && (
                                                <div className="lg:col-span-1 space-y-1.5 flex flex-col">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <label className="text-xs font-medium text-blue-600 dark:text-blue-400 flex items-center gap-2">
                                                            <span>Revision No.</span>
                                                            {revisionNumberLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                                                        </label>
                                                        <div className="flex items-center rounded-md border border-blue-200 dark:border-blue-800 overflow-hidden">
                                                            <button
                                                                type="button"
                                                                onClick={() => setRevisionNumberMode("auto")}
                                                                className={cn(
                                                                    "px-2.5 py-1 text-[10px] font-semibold transition-colors",
                                                                    revisionNumberMode === "auto"
                                                                        ? "bg-blue-600 text-white"
                                                                        : "bg-transparent text-blue-600 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                                                                )}
                                                            >
                                                                Auto
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRevisionNumberMode("manual")}
                                                                className={cn(
                                                                    "px-2.5 py-1 text-[10px] font-semibold transition-colors border-l border-blue-200 dark:border-blue-800",
                                                                    revisionNumberMode === "manual"
                                                                        ? "bg-blue-600 text-white"
                                                                        : "bg-transparent text-blue-600 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                                                                )}
                                                            >
                                                                Manual
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <Input
                                                        type="number"
                                                        value={taskData.revisionNumber || ""}
                                                        onChange={(e) => {
                                                            if (revisionNumberMode === "auto") return;
                                                            setTaskData(prev => ({ ...prev, revisionNumber: e.target.value ? parseInt(e.target.value, 10) : null }));
                                                            setHasUnsavedChanges(true);
                                                        }}
                                                        placeholder="e.g. 1"
                                                        readOnly={revisionNumberMode === "auto"}
                                                        className={cn(
                                                            "h-10 border-blue-200 dark:border-blue-800",
                                                            revisionInputError && "border-red-400 focus-visible:ring-red-300",
                                                            revisionNumberMode === "auto" && "bg-blue-50/60 dark:bg-blue-950/20 cursor-not-allowed"
                                                        )}
                                                    />
                                                    <p className="text-[10px] text-blue-600/90 dark:text-blue-300/90">
                                                        Suggested from existing revisions for same project/team/order type.
                                                    </p>
                                                    {revisionSuggestionError && (
                                                        <p className="text-[10px] text-amber-600 dark:text-amber-400">
                                                            {revisionSuggestionError}
                                                        </p>
                                                    )}
                                                    {revisionInputError && revisionNumberMode === "manual" && (
                                                        <p className="text-[10px] text-red-600 dark:text-red-400">
                                                            {revisionInputError}
                                                        </p>
                                                    )}
                                                    {revisionDuplicateWarning && revisionNumberMode === "manual" && (
                                                        <div className="inline-flex items-center gap-1 self-start px-2 py-0.5 rounded-full text-[10px] font-medium border border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-700">
                                                            {revisionDuplicateWarning}
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Status - 2 Cols */}
                                            <div className="lg:col-span-2 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">Status</label>
                                                <Select
                                                    value={taskData.draftingStatus}
                                                    onValueChange={(val) => {
                                                        setTaskData(prev => ({ ...prev, draftingStatus: val }));
                                                        setHasUnsavedChanges(true);
                                                    }}
                                                >
                                                    <SelectTrigger className={cn(
                                                        "h-10",
                                                        errorVerificationRequired && "border-amber-500 ring-1 ring-amber-200"
                                                    )}>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {STATUS_OPTIONS.map(s => (
                                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>

                                                {becomingCompleted && <ReviewStatusBanner review={review} />}

                                                {/* Warning Banner for Error Verification */}
                                                {errorVerificationRequired && (
                                                    <div className="mt-2 p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700">
                                                        <div className="flex items-start gap-2">
                                                            <div className="shrink-0 mt-0.5">
                                                                <svg className="w-4 h-4 text-amber-600" fill="currentColor" viewBox="0 0 20 20">
                                                                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                                </svg>
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                                                                    Error verification required
                                                                </p>
                                                                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                                                                    {employeesNeedingVerification.length} employee{employeesNeedingVerification.length !== 1 ? 's' : ''} need error verification before completing.
                                                                </p>
                                                                <div className="flex gap-2 mt-2">
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-7 text-xs border-amber-400 text-amber-700 hover:bg-amber-100 dark:border-amber-600 dark:text-amber-300 dark:hover:bg-amber-900/40"
                                                                        onClick={() => {
                                                                            if (employees.length > 0) {
                                                                                setSelectedEmpForError({ emp: employees[0], index: 0 });
                                                                                setErrorModalOpen(true);
                                                                            }
                                                                        }}
                                                                    >
                                                                        Verify Manually
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"
                                                                        onClick={handleVerifyAllNoErrors}
                                                                    >
                                                                        ✓ Set All to No Errors
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Difficulty - 2 Cols */}
                                            <div className="lg:col-span-2 space-y-1.5">
                                                <label className="text-xs font-medium text-muted-foreground">Difficulty</label>
                                                <Select
                                                    value={taskData.difficultyLevel}
                                                    onValueChange={(val) => {
                                                        setTaskData(prev => ({ ...prev, difficultyLevel: val }));
                                                        setHasUnsavedChanges(true);
                                                    }}
                                                >
                                                    <SelectTrigger className="h-10">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {["Easy", "Moderate", "Complex"].map(d => (
                                                            <SelectItem key={d} value={d}>{d}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Team & Work Hours Section */}
                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                                        <CardTitle className="text-sm font-semibold flex items-center gap-2">
                                            <MdPerson className="text-primary" size={18} /> Team & Work Hours
                                            <Badge variant="secondary">{employees.length} members</Badge>
                                        </CardTitle>
                                        <div className="flex gap-2 items-center">
                                            <Button
                                                size="sm"
                                                variant={hideWeekends ? "secondary" : "outline"}
                                                onClick={() => setHideWeekends(!hideWeekends)}
                                                className="h-8 text-xs font-semibold"
                                                title={hideWeekends ? "Show weekend columns (Sat/Sun)" : "Hide weekend columns (Sat/Sun)"}
                                            >
                                                {hideWeekends ? "Show Weekends" : "Hide Weekends"}
                                            </Button>
                                            <Separator orientation="vertical" className="h-6" />
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={handleRemoveDate}
                                                disabled={tableHeaderDates.length <= 1}
                                                className="h-8"
                                            >
                                                - Date
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={handleAddDate}
                                                className="h-8"
                                            >
                                                + Date
                                            </Button>
                                            <Separator orientation="vertical" className="h-6" />
                                            <Button
                                                size="sm"
                                                onClick={() => setAddEmployeeModal(true)}
                                                className="h-8"
                                            >
                                                <MdAdd className="mr-1" /> Add Employee
                                            </Button>
                                        </div>
                                    </CardHeader>

                                    {/* Non-blocking heads-up: hours booked on days the person
                                        isn't working. Deliberately a warning, not a hard stop —
                                        scheduling over a holiday is sometimes intentional. */}
                                    {availabilityConflicts.length > 0 && (
                                        <div className="mx-4 mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
                                            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                                                {availabilityConflicts.length} day
                                                {availabilityConflicts.length === 1 ? " has" : "s have"} hours booked
                                                against someone who isn&apos;t available
                                            </p>
                                            <ul className="mt-1 space-y-0.5">
                                                {availabilityConflicts.slice(0, 5).map((c, i) => (
                                                    <li key={`${c.name}-${c.date}-${i}`} className="text-xs text-amber-800 dark:text-amber-300">
                                                        {c.name} — {format(parseISO(c.date), "MMM d")}: {c.hours}h ({c.reason})
                                                    </li>
                                                ))}
                                                {availabilityConflicts.length > 5 && (
                                                    <li className="text-xs italic text-amber-700 dark:text-amber-400">
                                                        …and {availabilityConflicts.length - 5} more
                                                    </li>
                                                )}
                                            </ul>
                                            <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                                                You can still save — this is a heads-up, not a block.
                                            </p>
                                        </div>
                                    )}

                                    <CardContent className="p-0 overflow-x-auto max-w-[85vw]">
                                        <div className="min-w-max">
                                            <table className="w-full border-separate border-spacing-0">
                                                <thead>
                                                    <tr className="border-b bg-muted/40">
                                                        <th className="w-10 min-w-[40px] max-w-[40px] p-2 sticky left-0 z-30 bg-gray-50 dark:bg-gray-800 border-b"></th>
                                                        <th className="text-left p-3 min-w-[170px] font-medium text-xs text-muted-foreground sticky left-[40px] z-30 bg-gray-50 dark:bg-gray-800 border-b border-r border-border shadow-[4px_0_8px_-4px_rgba(0,0,0,0.15)]">EMPLOYEE</th>
                                                        {visibleDates.map((date) => {
                                                            const d = parseISO(date);
                                                            return (
                                                                <th key={date} className="p-2 min-w-[100px] text-center border-l border-b bg-muted/5">
                                                                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-tighter">
                                                                        {format(d, "MMM d")}
                                                                    </div>
                                                                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-tight -mt-0.5">
                                                                        {format(d, "EEE")}
                                                                    </div>
                                                                    <div className="flex gap-1 text-[9px] mt-1 justify-center opacity-70">
                                                                        <span className={cn("text-blue-500 font-bold", isITProject ? "w-20" : "w-10")}>HOURS</span>
                                                                        {!isITProject && <span className="w-10 text-purple-500 font-bold">QC</span>}
                                                                    </div>
                                                                </th>
                                                            );
                                                        })}
                                                        <th className="p-2 min-w-[60px] text-center border-l border-b">
                                                            <span className="text-xs font-bold text-blue-600">HRS</span>
                                                        </th>
                                                        {!isITProject && (
                                                            <>
                                                                <th className="p-2 min-w-[60px] text-center border-l border-b">
                                                                    <span className="text-xs font-bold text-purple-600">QC</span>
                                                                </th>
                                                                <th className="p-2 min-w-[60px] text-center border-l border-b">
                                                                    <span className="text-xs font-bold text-orange-600">ERR</span>
                                                                </th>
                                                            </>
                                                        )}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {employees.length > 0 ? (
                                                        employees.map((emp, empIndex) => (
                                                            <tr key={emp._id || empIndex} className="hover:bg-muted/5 transition-colors group">
                                                                <td className="p-2 text-center w-10 min-w-[40px] max-w-[40px] sticky left-0 z-20 bg-white dark:bg-gray-900 group-hover:bg-gray-50 dark:group-hover:bg-gray-800 transition-colors border-b">
                                                                    <button
                                                                        onClick={() => handleRemoveEmployee(empIndex)}
                                                                        className="p-1.5 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
                                                                    >
                                                                        <MdDelete size={16} />
                                                                    </button>
                                                                </td>
                                                                <td className="p-3 min-w-[170px] sticky left-[40px] z-20 bg-white dark:bg-gray-900 group-hover:bg-gray-50 dark:group-hover:bg-gray-800 transition-colors border-b border-r border-border shadow-[4px_0_8px_-4px_rgba(0,0,0,0.15)]">
                                                                    <div className="flex items-center gap-3">
                                                                        <div
                                                                            className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm ring-1 ring-white dark:ring-gray-800 cursor-help shrink-0"
                                                                            style={{ backgroundColor: emp.color || "#6366f1" }}
                                                                        >
                                                                            <TooltipProvider>
                                                                                <Tooltip>
                                                                                    <TooltipTrigger asChild>
                                                                                        <span className="w-full h-full flex items-center justify-center">
                                                                                            <PersonAvatar person={emp} size={32} title="" />
                                                                                        </span>
                                                                                    </TooltipTrigger>
                                                                                    <TooltipContent side="right">
                                                                                        <div className="flex flex-col gap-1">
                                                                                            <p className="font-bold">{emp.name}</p>
                                                                                            {emp.username && <p className="text-xs text-muted-foreground">@{emp.username}</p>}
                                                                                            <p className="text-xs opacity-80">{emp.workType}</p>
                                                                                        </div>
                                                                                    </TooltipContent>
                                                                                </Tooltip>
                                                                            </TooltipProvider>
                                                                        </div>
                                                                        <div className="flex flex-col min-w-0">
                                                                            <span className="text-sm font-medium truncate max-w-[120px]">
                                                                                {emp.initial || emp.firstName || emp.name?.split(' ')[0] || "Employee"}
                                                                            </span>
                                                                            <select
                                                                                value={emp.workType || "Designer"}
                                                                                onChange={(e) => {
                                                                                    setEmployees((prev) => {
                                                                                        const updated = [...prev];
                                                                                        updated[empIndex] = { ...updated[empIndex], workType: e.target.value };
                                                                                        return updated;
                                                                                    });
                                                                                    setHasUnsavedChanges(true);
                                                                                }}
                                                                                className="text-[10px] text-muted-foreground bg-transparent border-none p-0 cursor-pointer hover:text-primary outline-none"
                                                                            >
                                                                                {WORK_TYPES.map((type) => (
                                                                                    <option key={type} value={type}>{type}</option>
                                                                                ))}
                                                                            </select>
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                {visibleDates.map((date) => {
                                                                    const workLog = emp.workLogs?.find(
                                                                        (log) => format(parseISO(log.date), "yyyy-MM-dd") === date
                                                                    ) || { hours: 0, qcHours: 0 };

                                                                    // Availability for THIS person on THIS day. `null` means we
                                                                    // genuinely don't know (not loaded / not in the response), in
                                                                    // which case the cell renders exactly as it always did rather
                                                                    // than implying availability we haven't confirmed.
                                                                    const avail = getAvailability(
                                                                        emp._id || emp.employeeId?._id || emp.employeeId,
                                                                        date
                                                                    );
                                                                    const hasBookedHours =
                                                                        (parseFloat(workLog.hours) || 0) + (parseFloat(workLog.qcHours) || 0) > 0;
                                                                    const isBlocked =
                                                                        avail?.severity === "unavailable" || avail?.severity === "non-working";

                                                                    return (
                                                                        <td
                                                                            key={date}
                                                                            title={avail ? `${avail.reason}${isBlocked && hasBookedHours ? " — hours are booked on this day" : ""}` : undefined}
                                                                            className={cn(
                                                                                "p-2 text-center border-l border-b group-hover:bg-transparent relative",
                                                                                // Tint the day so unavailability is visible at a glance
                                                                                // while scanning across the row.
                                                                                avail?.severity === "unavailable"
                                                                                    ? "bg-red-50 dark:bg-red-950/30"
                                                                                    : avail?.severity === "non-working"
                                                                                        ? "bg-slate-100 dark:bg-slate-800/50"
                                                                                        : avail?.severity === "partial"
                                                                                            ? "bg-amber-50 dark:bg-amber-950/20"
                                                                                            : "bg-muted/5"
                                                                            )}
                                                                        >
                                                                            {avail && avail.severity !== "available" && (
                                                                                <span
                                                                                    className={cn(
                                                                                        "block text-[9px] font-semibold uppercase leading-none mb-1 truncate",
                                                                                        avail.severity === "unavailable"
                                                                                            ? "text-red-600 dark:text-red-400"
                                                                                            : avail.severity === "partial"
                                                                                                ? "text-amber-600 dark:text-amber-400"
                                                                                                : "text-slate-500 dark:text-slate-400"
                                                                                    )}
                                                                                >
                                                                                    {avail.isFullLeave
                                                                                        ? "Leave"
                                                                                        : avail.isHalfDay
                                                                                            ? "Half day"
                                                                                            : avail.isShortDay
                                                                                                ? "Short"
                                                                                                : avail.isHoliday
                                                                                                    ? "Holiday"
                                                                                                    : "Off"}
                                                                                </span>
                                                                            )}
                                                                            <div className="flex gap-1 justify-center">
                                                                                <input
                                                                                    type="number"
                                                                                    min="0"
                                                                                    step="0.5"
                                                                                    value={workLog.hours || ""}
                                                                                    placeholder="-"
                                                                                    title="Drafting Hours"
                                                                                    onChange={(e) => handleHoursChange(empIndex, date, "hours", e.target.value)}
                                                                                    className={cn(
                                                                                        "h-8 text-center text-sm rounded-md border bg-background focus:ring-1 focus:ring-blue-500 focus:border-blue-500 hover:border-blue-300 font-medium placeholder:text-muted-foreground/30",
                                                                                        isITProject ? "w-20" : "w-10",
                                                                                        isBlocked && hasBookedHours && "border-red-400 ring-1 ring-red-300"
                                                                                    )}
                                                                                />
                                                                                {!isITProject && (
                                                                                    <input
                                                                                        type="number"
                                                                                        min="0"
                                                                                        step="0.5"
                                                                                        value={workLog.qcHours || ""}
                                                                                        placeholder="-"
                                                                                        title="QC Hours"
                                                                                        onChange={(e) => handleHoursChange(empIndex, date, "qcHours", e.target.value)}
                                                                                        className={cn(
                                                                                            "w-10 h-8 text-center text-sm rounded-md border bg-background focus:ring-1 focus:ring-purple-500 focus:border-purple-500 hover:border-purple-300 font-medium placeholder:text-muted-foreground/30",
                                                                                            isBlocked && hasBookedHours && "border-red-400 ring-1 ring-red-300"
                                                                                        )}
                                                                                    />
                                                                                )}
                                                                            </div>
                                                                        </td>
                                                                    );
                                                                })}

                                                                <td className="p-2 text-center border-l border-b">
                                                                    <span className="text-sm font-bold text-blue-600 block">
                                                                        {emp.workLogs?.reduce((sum, log) => sum + (parseFloat(log.hours) || 0), 0).toFixed(1)}
                                                                    </span>
                                                                </td>
                                                                {!isITProject && (
                                                                    <>
                                                                        <td className="p-2 text-center border-l border-b">
                                                                            <span className="text-sm font-bold text-purple-600 block">
                                                                                {emp.workLogs?.reduce((sum, log) => sum + (parseFloat(log.qcHours) || 0), 0).toFixed(1)}
                                                                            </span>
                                                                        </td>
                                                                        <td className="p-2 text-center border-l border-b">
                                                                            <TooltipProvider>
                                                                                <Tooltip>
                                                                                    <TooltipTrigger asChild>
                                                                                        <button
                                                                                            onClick={() => {
                                                                                                setSelectedEmpForError({ emp, index: empIndex });
                                                                                                setErrorModalOpen(true);
                                                                                            }}
                                                                                            className={cn(
                                                                                                "min-w-[28px] h-7 rounded-full text-xs font-bold transition-all px-2 flex items-center justify-center gap-1",
                                                                                                (emp.employeeErrors?.length || 0) > 0
                                                                                                    ? "bg-orange-100 text-orange-600 hover:bg-orange-200 border border-orange-300"
                                                                                                    : taskData.errorConfirmed
                                                                                                        ? "bg-green-100 text-green-600 hover:bg-green-200 border border-green-300"
                                                                                                        : "bg-amber-50 text-amber-600 hover:bg-amber-100 border-2 border-dashed border-amber-400 animate-pulse"
                                                                                            )}
                                                                                        >
                                                                                            {(emp.employeeErrors?.length || 0) > 0 ? (
                                                                                                // Has errors - show count
                                                                                                <>{emp.employeeErrors.length}</>
                                                                                            ) : taskData.errorConfirmed ? (
                                                                                                // Verified as no errors - show checkmark
                                                                                                <>
                                                                                                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                                                                                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                                                                    </svg>
                                                                                                    <span>0</span>
                                                                                                </>
                                                                                            ) : (
                                                                                                // Unverified - show warning with dash
                                                                                                <>
                                                                                                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                                                                                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                                                                    </svg>
                                                                                                </>
                                                                                            )}
                                                                                        </button>
                                                                                    </TooltipTrigger>
                                                                                    <TooltipContent>
                                                                                        {(emp.employeeErrors?.length || 0) > 0 ? (
                                                                                            <div className="max-w-xs space-y-1">
                                                                                                <p className="font-semibold">{emp.employeeErrors.length} error(s) - Click to manage</p>
                                                                                                {emp.employeeErrors.slice(0, 6).map((er, i) => (
                                                                                                    <p key={i} className="text-[11px] leading-snug">
                                                                                                        <b>{er.errorTypeId}</b>
                                                                                                        {(er.internal || er.external) && <span className="opacity-80"> · {[er.internal && "Internal", er.external && "External"].filter(Boolean).join(" + ")}</span>}
                                                                                                        {(er.reasons?.length > 0) && <span> — {er.reasons.join(", ")}</span>}
                                                                                                        {er.comment && <span> · {er.comment}</span>}
                                                                                                    </p>
                                                                                                ))}
                                                                                            </div>
                                                                                        ) : taskData.errorConfirmed ? (
                                                                                            <p>✓ Verified: No errors for {emp.firstName}</p>
                                                                                        ) : (
                                                                                            <p>⚠️ Click to verify errors for {emp.firstName}</p>
                                                                                        )}
                                                                                    </TooltipContent>
                                                                                </Tooltip>
                                                                            </TooltipProvider>
                                                                        </td>
                                                                    </>
                                                                )}
                                                            </tr>
                                                        ))
                                                    ) : (
                                                        <tr>
                                                            <td colSpan={visibleDates.length + (isITProject ? 3 : 5)} className="py-12 text-center text-muted-foreground">
                                                                <MdPerson size={48} className="mx-auto mb-3 opacity-20" />
                                                                <p className="mb-3">No employees assigned yet</p>
                                                                <Button
                                                                    variant="outline"
                                                                    onClick={() => setAddEmployeeModal(true)}
                                                                >
                                                                    <MdAdd className="mr-2" /> Add First Employee
                                                                </Button>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </tbody>
                                                {employees.length > 0 && (
                                                    <tfoot className="bg-muted/20 font-medium">
                                                        <tr className="border-t-2">
                                                            <td className="p-3 sticky left-0 z-20 bg-gray-50 dark:bg-gray-800 border-t-2 border-r border-border shadow-[4px_0_8px_-4px_rgba(0,0,0,0.15)]" colSpan={2}>
                                                                <span className="text-xs uppercase font-bold text-muted-foreground tracking-wider">Total</span>
                                                            </td>
                                                            {visibleDates.map((date) => {
                                                                const dayHours = employees.reduce((sum, emp) => {
                                                                    const log = emp.workLogs?.find((l) => format(parseISO(l.date), "yyyy-MM-dd") === date);
                                                                    return sum + (parseFloat(log?.hours) || 0);
                                                                }, 0);
                                                                const dayQC = employees.reduce((sum, emp) => {
                                                                    const log = emp.workLogs?.find((l) => format(parseISO(l.date), "yyyy-MM-dd") === date);
                                                                    return sum + (parseFloat(log?.qcHours) || 0);
                                                                }, 0);

                                                                return (
                                                                    <td key={date} className="p-2 text-center border-l border-t-2 border-b">
                                                                        <div className="flex gap-1 justify-center text-xs">
                                                                            <span className={cn("text-blue-600 font-bold", isITProject ? "w-20" : "w-10")}>{dayHours.toFixed(1)}</span>
                                                                            {!isITProject && <span className="w-10 text-purple-600 font-bold">{dayQC.toFixed(1)}</span>}
                                                                        </div>
                                                                    </td>
                                                                );
                                                            })}
                                                            <td className="p-2 text-center border-l border-t-2 border-b">
                                                                <span className="text-sm font-bold text-blue-600">{insights.totalHours.toFixed(1)}</span>
                                                            </td>
                                                            {!isITProject && (
                                                                <>
                                                                    <td className="p-2 text-center border-l border-t-2 border-b">
                                                                        <span className="text-sm font-bold text-purple-600">{insights.totalQCHours.toFixed(1)}</span>
                                                                    </td>
                                                                    <td className="p-2 text-center border-l border-t-2 border-b">
                                                                        <span className="text-sm font-bold text-orange-600">{insights.totalErrors}</span>
                                                                    </td>
                                                                </>
                                                            )}
                                                        </tr>
                                                    </tfoot>
                                                )}
                                            </table>
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Order Type Breakdown Section - HIDDEN (Feature temporarily disabled) */}
                                {/* 
                                {Array.from(taskData.orderType).length > 0 && (
                                    <OrderTypeBreakdownSection
                                        selectedOrderTypes={Array.from(taskData.orderType)}
                                        orderTypeBreakdown={taskData.orderTypeBreakdown || {}}
                                        onBreakdownChange={(bk) => {
                                            setTaskData((prev) => ({ ...prev, orderTypeBreakdown: bk }));
                                            setHasUnsavedChanges(true);
                                        }}
                                        extraHoursData={taskData.extraHoursData}
                                        onExtraHoursChange={(eh) => {
                                            setTaskData((prev) => ({ ...prev, extraHoursData: eh }));
                                            setHasUnsavedChanges(true);
                                        }}
                                        otClassification={taskData.otClassification}
                                        onClassificationChange={(val) => {
                                            setTaskData((prev) => ({ ...prev, otClassification: val }));
                                            setHasUnsavedChanges(true);
                                        }}
                                        mainWorklogHours={{}}
                                        totalTeamHours={insights.totalHours}
                                        disabled={loading || saving}
                                    />
                                )}
                                */}

                                {/* Acknowledgment Status Section — only for standard tasks */}
                                {For === "edit" && employee?._id && !isITProject && (
                                    <TaskAcknowledgmentStatus
                                        taskId={employee._id}
                                        userToken={user?.token}
                                    />
                                )}


                                {/* Comments Section — only for standard tasks (IT tasks have no comments endpoint) */}
                                {For === "edit" && employee?._id && !isITProject && (
                                    <Card className="border bg-card shadow-sm">
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-base flex items-center gap-2">
                                                <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 rounded text-blue-600">
                                                    <MessageCircle size={16} />
                                                </div>
                                                Comments
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <TaskComments
                                                taskId={employee._id}
                                                onCommentAdded={() => {
                                                    // Optionally refresh data
                                                    if (reLoad) reLoad();
                                                }}
                                            />
                                        </CardContent>
                                    </Card>
                                )}
                            </fieldset>
                            </div>
                        </div>
                    </div>
                </div>

                <DialogFooter className="px-6 py-4 border-t bg-background shrink-0 z-10 space-x-2">
                    <Button variant="outline" onClick={() => {
                        if (isClonedMode) setIsClonedMode(false);
                        else handleClose();
                    }}>
                        {isClonedMode ? "Cancel Clone" : (isCompletedAndLocked ? "Close" : "Cancel")}
                    </Button>



                    {becomingCompleted && (
                        <div className="mr-auto hidden md:flex items-center gap-2 text-xs">
                            {reviewRequired && (
                            <button type="button" onClick={review.mandatory ? review.revealErrors : review.openTab}
                                className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium",
                                    review.status === "done" ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300"
                                        : review.mandatory ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
                                        : "border-dashed border-gray-300 text-muted-foreground dark:border-gray-600")}>
                                {review.status === "done" ? <Check className="h-3.5 w-3.5" /> : <span className="h-3.5 w-3.5 rounded-full border-2 border-current" />}
                                1 · Review form {review.status === "skipped" ? "skipped" : `${review.v.answered}/${review.info?.template?.points?.length || 10}`}{review.mandatory ? "" : " (optional)"}
                            </button>
                            )}
                            <button type="button" onClick={() => !errorsVerified && setErrorVerificationModalOpen(true)}
                                className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium",
                                    errorsVerified ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300" : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300")}>
                                {errorsVerified ? <Check className="h-3.5 w-3.5" /> : <span className="h-3.5 w-3.5 rounded-full border-2 border-current" />}
                                {reviewRequired ? "2 · " : ""}Errors verified
                            </button>
                        </div>
                    )}

                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    onClick={handleSave}
                                    disabled={saving || (For === "edit" && employee?.draftingStatus === "Completed" && !isClonedMode && !canManageCompleted)}
                                    className={cn(
                                        "min-w-[140px]",
                                        errorVerificationRequired && "bg-amber-600 hover:bg-amber-700"
                                    )}
                                >
                                    {saving ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                                        </>
                                    ) : completionPending && !reviewReady ? (
                                        <>
                                            <MdSave className="mr-2" />
                                            Fill review form first
                                        </>
                                    ) : errorVerificationRequired ? (
                                        <>
                                            <svg className="mr-2 w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                            </svg>
                                            Verify & Save
                                        </>
                                    ) : (
                                        <>
                                            <MdSave className="mr-2" />
                                            {isClonedMode ? "Create Clone" : becomingCompleted ? "Complete Task" : (For === "edit" ? "Save Changes" : "Create Task")}
                                        </>
                                    )}
                                </Button>
                            </TooltipTrigger>
                            {(errorVerificationRequired || hasValidationErrors || completionPending) && (
                                <TooltipContent className="max-w-xs">
                                    {hasValidationErrors ? (
                                        <div className="space-y-1">
                                            <p className="font-medium text-red-400">⚠️ Missing required fields:</p>
                                            <ul className="list-disc list-inside text-xs">
                                                {Object.entries(validationErrors).map(([field, msg]) => (
                                                    <li key={field}>{msg}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    ) : (
                                        <div className="space-y-1 text-xs">
                                            <p className="font-medium">Before completing:</p>
                                            {reviewRequired && <p>{reviewReady ? "✅" : "⬜"} Task Review Form{review.mandatory ? " (all questions)" : " (optional)"}</p>}
                                            <p>{errorsVerified ? "✅" : "⬜"} Errors verified (or "No Errors" confirmed)</p>
                                        </div>
                                    )}
                                </TooltipContent>
                            )}
                        </Tooltip>
                    </TooltipProvider>
                </DialogFooter>
            </DialogContent>

            {/* === MODALS === */}
            <SelectProjectModal
                isOpen={selectProjectModal}
                onClose={() => setSelectProjectModal(false)}
                setSelectedProject={(project) => handleProjectSelect(project)}
                from={For === "training" ? "training" : "live"}
            />

            <AddEmpModel
                isOpen={addEmployeeModal}
                onClose={() => setAddEmployeeModal(false)}
                setAddSelectedEmployee={(emp) => handleAddEmployee(emp)}
                addSelectedEmployee={employees}
                from={For === "edit" ? "Edit" : "add"}
                selectedDate={taskData.assignDate || taskData.assignedDate || tableHeaderDates?.[0]}
            />

            {/* Error Modal */}
            <AddErrorModal
                isOpen={errorModalOpen}
                onClose={() => {
                    setErrorModalOpen(false);
                    setSelectedEmpForError(null);
                }}
                employee={selectedEmpForError?.emp}
                errorList={errorList}
                currentErrors={selectedEmpForError?.emp?.employeeErrors || []}
                onSave={(newErrors) => {
                    if (selectedEmpForError) {
                        setEmployees((prev) => {
                            const updated = [...prev];
                            updated[selectedEmpForError.index] = {
                                ...updated[selectedEmpForError.index],
                                employeeErrors: newErrors,
                            };
                            return updated;
                        });
                        // When errors are added, the employee is now "reviewed".
                        // Do NOT reset errorConfirmed — adding errors IS a form of verification.
                        // errorConfirmed is only for the "No Errors" case.
                        // The save logic now checks if all employees have errors assigned,
                        // which is a separate path from errorConfirmed.
                        setHasUnsavedChanges(true);
                    }
                }}
                onVerifyNoErrors={() => {
                    if (selectedEmpForError) {
                        setTaskData(prev => ({ ...prev, errorConfirmed: true }));
                        // Clear any errors for this employee just in case?
                        setEmployees((prev) => {
                            const updated = [...prev];
                            updated[selectedEmpForError.index] = {
                                ...updated[selectedEmpForError.index],
                                employeeErrors: [],
                            };
                            return updated;
                        });
                        setHasUnsavedChanges(true);
                        toast.success("No Errors Verified", { description: "Task can now be completed." });
                    }
                }}
            />

            {/* Optional review form not filled — skip or fill */}
            <AlertDialog open={skipReviewPrompt} onOpenChange={setSkipReviewPrompt}>
                <AlertDialogContent className="max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Complete without the review form?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-2 text-sm">
                                <p>The QC review form is <b>optional</b> for {review.info?.clientName || "this client"}.</p>
                                {review.touched && review.v.answered > 0 ? (
                                    <p className="text-amber-700 dark:text-amber-300">
                                        You started it ({review.v.answered}/{review.info?.template?.points?.length || 10} complete). If you skip, it won&apos;t be saved — finish it to keep your answers.
                                    </p>
                                ) : (
                                    <p>You can save the task as Completed now, or fill in the review first.</p>
                                )}
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 sm:gap-0">
                        <AlertDialogCancel onClick={() => review.revealErrors()}>Fill review form</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                review.setSkipped(true);
                                setSkipReviewPrompt(false);
                                handleSave(null, { skipReview: true });
                            }}
                        >
                            Skip &amp; save
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Error Verification Required Modal */}
            <AlertDialog open={errorVerificationModalOpen} onOpenChange={setErrorVerificationModalOpen}>
                <AlertDialogContent className="max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-amber-600">
                            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                            Error Verification Required
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3">
                                <p>
                                    This task cannot be marked as <strong>"Completed"</strong> until you verify that there are no errors.
                                </p>

                                {employeesNeedingVerification.length > 0 && (
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 p-3">
                                        <p className="text-xs font-medium text-amber-800 dark:text-amber-200 mb-2">
                                            Employees requiring verification:
                                        </p>
                                        <ul className="space-y-1">
                                            {employeesNeedingVerification.slice(0, 5).map((emp, idx) => (
                                                <li key={idx} className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                                    {emp.firstName} {emp.lastName}
                                                    <span className="text-amber-500">({emp.workType || 'Designer'})</span>
                                                </li>
                                            ))}
                                            {employeesNeedingVerification.length > 5 && (
                                                <li className="text-xs text-amber-600 dark:text-amber-400 italic">
                                                    ... and {employeesNeedingVerification.length - 5} more
                                                </li>
                                            )}
                                        </ul>
                                    </div>
                                )}

                                <div className="text-sm text-muted-foreground">
                                    <p className="font-medium mb-1">To complete this task:</p>
                                    <ol className="list-decimal list-inside space-y-1 text-xs">
                                        <li>Click on any employee's error button (⚠️)</li>
                                        <li>Either add errors or click "Verify No Errors"</li>
                                    </ol>
                                </div>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 sm:gap-0">
                        <AlertDialogCancel>Go Back to Edit</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-green-600 hover:bg-green-700 text-white"
                            onClick={handleVerifyAllNoErrors}
                        >
                            <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                            Verify All as "No Errors"
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Dialog>
    );
}


/** Days as yyyy-MM-dd, "" for none: dates are compared by calendar day. */
const dayOf = (d) => { if (!d) return ""; const x = new Date(d); return Number.isNaN(x.getTime()) ? "" : format(x, "yyyy-MM-dd"); };

/** True when the user changed the Due Date (ProSync) or the Client End Date on this edit. */
function dueDatesChanged(t) {
    const client = dayOf(t.dueDate) !== dayOf(t.originalDueDate);
    const due = !!t.revisedEdited && dayOf(t.revisedDueDate) !== dayOf(t.originalRevisedDueDate);
    return client || due;
}

/**
 * Edit Task dates.
 *  - Due Date: the date every user sees as the due date. When empty, the Client End Date is used.
 *  - Client End Date: the client's deadline (from QuickBase). Only Super users see and edit it; it can be N/A.
 *  - Changing either asks for a reason from Settings -> Due Date Reasons; the reason goes to the task history and audit log.
 */
function DueDatesEditor({ taskData, setTaskData, onChange, isSuper, user, reasons, creating = false }) {
    const history = visibleDueHistory(taskData.dueDateHistory, user).slice(-3).reverse();
    const changed = !creating && dueDatesChanged(taskData);
    const clientDay = fmtMDY(taskData.dueDate);
    const shown = taskData.revisedDueDate || (isSuper ? null : taskData.dueDate);
    const set = (patch) => { setTaskData((prev) => ({ ...prev, ...patch })); onChange(); };
    // A reason saved earlier may have been switched off since: keep it selectable for this task only.
    const options = taskData.dueReasonSel && !reasons.includes(taskData.dueReasonSel) ? [taskData.dueReasonSel, ...reasons] : reasons;
    return (
        <div className="space-y-2">
            <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-muted-foreground">Due Date <span className="font-normal">(shown to everyone)</span></label>
                    {taskData.revisedDueDate && (
                        <button type="button" className="text-[11px] font-medium text-blue-600 hover:underline"
                            onClick={() => set({ revisedDueDate: null, revisedEdited: true })}>
                            {isSuper ? "Use Client End Date" : "Clear"}
                        </button>
                    )}
                </div>
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-10 px-3", !shown && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {shown ? fmtMDY(shown) : <span>{isSuper ? (clientDay ? `Same as Client End Date (${clientDay})` : "N/A (no due date)") : "N/A (no due date)"}</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            mode="single"
                            selected={shown ? new Date(shown) : undefined}
                            onSelect={(date) => { if (date) set({ revisedDueDate: date, revisedEdited: true }); }}
                            initialFocus
                        />
                    </PopoverContent>
                </Popover>
            </div>

            {isSuper && (
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-muted-foreground">Client End Date <span className="font-normal">(Admin / Super only)</span></label>
                        {taskData.dueDate && (
                            <button type="button" className="text-[11px] font-medium text-blue-600 hover:underline"
                                onClick={() => set({ dueDate: null, dueCleared: true })}>
                                Set N/A
                            </button>
                        )}
                    </div>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-10 px-3", !taskData.dueDate && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {taskData.dueDate ? fmtMDY(taskData.dueDate) : <span>N/A (no client end date)</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                mode="single"
                                selected={taskData.dueDate}
                                onSelect={(date) => { if (date) set({ dueDate: date, dueCleared: false }); }}
                                initialFocus
                            />
                            <div className="border-t p-2">
                                <Button type="button" variant="ghost" size="sm" className="w-full justify-center text-xs"
                                    onClick={() => set({ dueDate: null, dueCleared: true })}>
                                    N/A: no client end date
                                </Button>
                            </div>
                        </PopoverContent>
                    </Popover>
                </div>
            )}

            {changed && (
                <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50/60 p-2 dark:border-amber-900 dark:bg-amber-950/20">
                    <label className="text-xs font-medium text-amber-900 dark:text-amber-200">Reason for the date change <span className="text-red-500">*</span></label>
                    <select
                        value={taskData.dueReasonSel || ""}
                        onChange={(e) => set({ dueReasonSel: e.target.value })}
                        className={cn("flex h-9 w-full rounded-md border bg-background px-2 text-sm", taskData.dueReasonSel ? "border-input" : "border-amber-400")}
                    >
                        <option value="">Select a reason…</option>
                        {options.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <input
                        value={taskData.dueReason || ""}
                        onChange={(e) => set({ dueReason: e.target.value })}
                        placeholder="Add a note (optional)"
                        className="w-full h-8 px-2 rounded-md border border-input bg-background text-xs"
                        maxLength={150}
                    />
                </div>
            )}

            {history.length > 0 && (
                <div className="text-[11px] text-muted-foreground">
                    {history.map((h, i) => (
                        <div key={i} className="truncate" title={h.reason || ""}>
                            {DUE_HISTORY_LABEL[h.kind] || "Date changed"}: {fmtMDY(h.from) || "N/A"} → {fmtMDY(h.to) || "N/A"} · {h.byName || "-"} · {fmtMDY(h.at)}{h.reason ? ` · ${h.reason}` : ""}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
