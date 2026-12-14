"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import useUiPrefs from "@/app/hooks/useUiPrefs";
import { createPortal } from "react-dom";

/** Persisted collapse state for the metrics panel. */
const STATS_PANEL_KEY = "prosync-schedule-stats-open";
import { useSelector } from "react-redux";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import {
    LayoutList,
    CalendarClock,
    TrendingUp,
    CheckCircle2,
    RefreshCw,
    Clock,
    AlertTriangle,
    Zap,
    Loader2,
    Search,
    Plus,
    Calendar,
    Timer,
    Users,
    FilterX,
    Rows3,
    Activity,
    Terminal, // Added for IT Tasks
    ChevronUp,
    ChevronDown,
} from "lucide-react";
import {
    differenceInCalendarDays,
    startOfDay,
    endOfDay,
    isToday,
    isThisWeek,
    isThisMonth,
    isThisQuarter,
    isThisYear,
    subDays,
    parseISO,
    isWithinInterval,
    format,
    startOfMonth,
    endOfMonth,
    startOfQuarter,
    endOfQuarter,
    startOfYear,
    endOfYear,
    subMonths,
    subQuarters
} from "date-fns";
import { PostCall } from "@/app/assets/apicall";
import { useIsWebSocketConnected } from "@/app/WebSocketContext/WebSocketContext";

/** yyyy-MM-dd range for completed-task API and schedule metrics; null = all time (no date filter on completed list). */
function getScheduleDateRangeYmd(dateFilter, customDateRange) {
    const today = new Date();
    if (dateFilter === "all") return null;
    if (dateFilter === "custom") {
        if (!customDateRange?.from || !customDateRange?.to) return null;
        return {
            startDate: format(customDateRange.from, "yyyy-MM-dd"),
            endDate: format(customDateRange.to, "yyyy-MM-dd"),
        };
    }
    let startDate;
    let endDate = today;
    switch (dateFilter) {
        case "today":
            startDate = startOfDay(today);
            endDate = today;
            break;
        case "last7days":
            startDate = subDays(today, 7);
            break;
        case "month":
            startDate = startOfMonth(today);
            endDate = endOfMonth(today);
            break;
        case "lastMonth": {
            const ref = subMonths(today, 1);
            startDate = startOfMonth(ref);
            endDate = endOfMonth(ref);
            break;
        }
        case "quarter":
            startDate = startOfQuarter(today);
            endDate = endOfQuarter(today);
            break;
        case "lastQuarter": {
            const ref = subQuarters(today, 1);
            startDate = startOfQuarter(ref);
            endDate = endOfQuarter(ref);
            break;
        }
        case "year":
            startDate = startOfYear(today);
            endDate = endOfYear(today);
            break;
        default:
            return null;
    }
    return {
        startDate: format(startDate, "yyyy-MM-dd"),
        endDate: format(endDate, "yyyy-MM-dd"),
    };
}
import { canManageCompletedTasks } from "@/app/utilities/permissions";
import TaskDataTable from "./TaskDataTable";
import TaskGanttView from "./TaskGanttView";
import TaskCalendarView from "./TaskCalendarView";
import TaskHistoryModal from "./TaskHistoryModal";
import TaskActivityFeed from "./TaskActivityFeed";
import TaskDetailDrawer from "./TaskDetailDrawer";
import EmployeeTaskView from "./EmployeeTaskView";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

/**
 * 🎯 EnhancedModernTaskView - Simplified Task View with Minimal Insights
 * Clean 2-row layout: Quick Stats + Search/Actions, then Task List/Timeline
 */
export default function EnhancedModernTaskView({
    tasks = [],
    completedTasks = [],
    loading,
    reLoad,
    realTimeUserData,
    setRealTimeUserData,
    onEdit,
    onDelete,
    onComplete,
    onAddTask,
    onQuickClone,
    canAdd = false,
    currentUser,
    permissions,
    searchTerm = "",
    onSearchChange,
    quickFilter = "all",
    onQuickFilterChange,

    // Pagination props
    activePage,
    onActivePageChange,
    activeLimit,
    onActiveLimitChange,
    activeTotalCount,
    completedPage,
    onCompletedPageChange,
    completedLimit,
    onCompletedLimitChange,
    completedTotalCount,
    onCompletedApiRangeChange,

    glassStyle = {},
    isDark = false,
    primaryColor = "#3B82F6",
    secondaryColor = "#06B6D4",
}) {
    // ✅ Robust IST Today
    const { getISTStartOfToday } = require("@/app/utilities/globalFunctions");
    const nowIST = useMemo(() => getISTStartOfToday(), []);

    // Default view is the Gantt timeline; each user's last choice is remembered on their account.
    const [viewPrefs, setViewPrefs] = useUiPrefs("taskView", { view: "timeline", groupByClient: true });
    const viewMode = viewPrefs.view || "timeline";
    const setViewMode = useCallback((v) => setViewPrefs({ view: v }), [setViewPrefs]);
    const [showCompletedTasks, setShowCompletedTasks] = useState(false); // 'both', true (completed), or false (live)
    const [dateFilter, setDateFilter] = useState("today"); // Default to today as requested
    const [customDateRange, setCustomDateRange] = useState({ from: null, to: null });
    // Per Client: on by default, remembered per user.
    const groupByClient = viewPrefs.groupByClient !== false;
    const setGroupByClient = useCallback((v) => setViewPrefs({ groupByClient: !!v }), [setViewPrefs]);
    const [clientFilter, setClientFilter] = useState("all");

    /**
     * Stats panel collapse.
     *
     * The metrics + client breakdown block occupies roughly a third of the
     * viewport before a single task row is visible. Collapsing it is persisted
     * per user, because someone who works from the task list wants it collapsed
     * every day, not once per session.
     */
    const [statsPanelOpen, setStatsPanelOpen] = useState(true);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        const saved = localStorage.getItem(STATS_PANEL_KEY);
        if (saved !== null) setStatsPanelOpen(saved === "true");
    }, []);

    const toggleStatsPanel = useCallback(() => {
        setStatsPanelOpen((prev) => {
            localStorage.setItem(STATS_PANEL_KEY, String(!prev));
            return !prev;
        });
    }, []);

    // Real-time WebSocket connection state
    const isConnected = useIsWebSocketConnected();

    const isCompletedView = showCompletedTasks || quickFilter === "completed";

    // Super Admin / Super Developer (email whitelist only) can edit/delete completed tasks
    const canEditCompleted = canManageCompletedTasks(currentUser);

    // History modal state
    const [historyModalOpen, setHistoryModalOpen] = useState(false);
    const [historyTaskId, setHistoryTaskId] = useState(null);
    const [historyTaskName, setHistoryTaskName] = useState("");

    // Task Detail Drawer state — opens rich read view when a row is clicked
    const [detailTask, setDetailTask] = useState(null);

    // Helpers for task categorization
    const isTaskTraining = useCallback((task) => {
        if (!task) return false;
        const pType = (task.project?.projectType || "").toLowerCase().trim();
        const sType = (task.scheduleType || "").toLowerCase().trim();
        const projNum = (task.project?.projectNumber || "").toUpperCase().trim();
        return pType === "training" || sType === "training" || projNum.startsWith("TRAIN-");
    }, []);

    const isTaskIT = useCallback((task) => {
        if (!task) return false;
        const pType = (task.project?.projectType || "").toLowerCase().trim();
        const sType = (task.scheduleType || "").toLowerCase().trim();
        const projNum = (task.project?.projectNumber || "").toUpperCase().trim();
        return pType === "it" || sType === "it" || projNum.startsWith("IT-") || task.isITTask === true || task.project?.isITProject === true;
    }, []);

    const isTaskManagement = useCallback((task) => {
        if (!task) return false;
        // Management shouldn't include training or IT
        if (isTaskTraining(task) || isTaskIT(task)) return false;
        const pType = (task.project?.projectType || "").toLowerCase().trim();
        const sType = (task.scheduleType || "").toLowerCase().trim();
        return pType === "management" || pType === "general" || sType === "management";
    }, [isTaskTraining, isTaskIT]);

    // === BACKEND STATS STATE ===
    const [backendStats, setBackendStats] = useState(null);
    const [statsLoading, setStatsLoading] = useState(false);
    const [serverScheduleMetrics, setServerScheduleMetrics] = useState(null);

    useEffect(() => {
        const rangeYmd = getScheduleDateRangeYmd(dateFilter, customDateRange);
        onCompletedApiRangeChange?.(rangeYmd ?? null);
    }, [dateFilter, customDateRange, onCompletedApiRangeChange]);

    useEffect(() => {
        if (!currentUser?.token) return;

        const body = (() => {
            const ymd = getScheduleDateRangeYmd(dateFilter, customDateRange);
            if (ymd) return { startDate: ymd.startDate, endDate: ymd.endDate };
            return { startDate: "2000-01-01", endDate: "2099-12-31" };
        })();

        let cancelled = false;
        (async () => {
            try {
                const response = await PostCall(
                    "task/schedule-metrics",
                    body,
                    currentUser.token,
                    { silent: true }
                );
                if (cancelled) return;
                const metricsPayload = response?.data?.metrics ?? response?.data;
                setServerScheduleMetrics(metricsPayload && typeof metricsPayload === "object" ? metricsPayload : null);
            } catch {
                if (!cancelled) setServerScheduleMetrics(null);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [dateFilter, customDateRange, currentUser?.token]);

    useEffect(() => {
        if (quickFilter === "completed") {
            // When user clicks the Completed card, switch to completed view
            setShowCompletedTasks(true);
        } else if (quickFilter !== "all") {
            // For specific filters (inProgress, dueToday, overdue, etc.) show live only
            setShowCompletedTasks(false);
        }
        // When quickFilter === "all", preserve the current Live/Both/Completed toggle
        // so the default (Live) is respected on initial load
    }, [quickFilter]);

    // === LIVE UPDATES ===
    // No polling interval needed — WebSocket pushes updates directly into React Query cache.
    // Only the manual refresh button remains as a fallback.

    // Manual Refresh Handler
    const handleManualRefresh = () => {
        if (reLoad) reLoad();
    };

    // === FETCH BACKEND LOG SHEET DATA ===
    useEffect(() => {
        const fetchLogSheetData = async () => {
            // Determine Date Range
            let startDate, endDate;
            const today = new Date();

            if (dateFilter === "all") {
                // Determine a default range or skip.
                // Log Sheet API requires dates. "All Time" might be too heavy.
                // Decision: Fetch for current year or last 365 days if "All Time" is selected to provide meaningful stats?
                // Or simply don't fetch and rely on frontend calc (which we know is incomplete for Leaves).
                // User wants "Accuracy". Let's fetch for a wide reasonable range, e.g., current year.
                startDate = startOfYear(today);
                endDate = endOfYear(today);
            } else if (dateFilter === "today") {
                startDate = startOfDay(today);
                endDate = today;
            } else if (dateFilter === "last7days") {
                startDate = subDays(today, 7);
                endDate = today;
            } else if (dateFilter === "month") {
                startDate = startOfMonth(today);
                endDate = endOfMonth(today);
            } else if (dateFilter === "lastMonth") {
                const ref = subMonths(today, 1);
                startDate = startOfMonth(ref);
                endDate = endOfMonth(ref);
            } else if (dateFilter === "quarter") {
                startDate = startOfQuarter(today);
                endDate = endOfQuarter(today);
            } else if (dateFilter === "lastQuarter") {
                const ref = subQuarters(today, 1);
                startDate = startOfQuarter(ref);
                endDate = endOfQuarter(ref);
            } else if (dateFilter === "year") {
                startDate = startOfYear(today);
                endDate = endOfYear(today);
            } else if (dateFilter === "custom") {
                if (!customDateRange.from || !customDateRange.to) {
                    setBackendStats(null);
                    return;
                }
                startDate = customDateRange.from;
                endDate = customDateRange.to;
            }

            if (!startDate || !endDate) return;

            // ✅ Prevent API call if user/token is not yet loaded
            if (!currentUser?.token) return;

            setStatsLoading(true);
            try {
                const response = await PostCall("/user/log-sheet", {
                    userId: "all",
                    startDate: format(startDate, "yyyy-MM-dd"),
                    endDate: format(endDate, "yyyy-MM-dd"),
                }, currentUser.token);

                if (response?.data) {
                    const resData = response.data.data || response.data;
                    const rawClientBreakdown = response.data.clientBreakdown || resData.clientBreakdown || null;

                    let aggregated = {
                        taskHours: 0,
                        qcHours: 0,
                        leaveHours: 0,
                        managementHours: 0,
                        trainingHours: 0,
                        itHours: 0,
                        totalHours: 0
                    };

                    // ✅ NEW BACKEND FORMAT: top-level pre-aggregated values
                    if (typeof resData === 'object' && !Array.isArray(resData) && typeof resData.taskHours === 'number') {
                        aggregated.taskHours = resData.taskHours || 0;
                        aggregated.qcHours = resData.qcHours || 0;
                        aggregated.leaveHours = resData.leaveHours || 0;
                        aggregated.managementHours = resData.managementHours || 0;
                        aggregated.trainingHours = resData.trainingHours || 0;
                        aggregated.itHours = resData.itHours || 0;
                        aggregated.totalHours = resData.totalHours || 0;
                    } else {
                        // LEGACY FALLBACK
                        const employees = Array.isArray(resData) ? resData : (Array.isArray(resData.logs) ? resData.logs : []);
                        employees.forEach(emp => {
                            const h = emp.hoursByCategory || {};
                            aggregated.taskHours += parseFloat(h.taskHours) || 0;
                            aggregated.qcHours += parseFloat(h.qcHours) || 0;
                            aggregated.leaveHours += parseFloat(h.leaveHours) || 0;
                            aggregated.managementHours += parseFloat(h.managementHours) || 0;
                            aggregated.trainingHours += parseFloat(h.trainingHours) || 0;
                            aggregated.itHours += parseFloat(h.itHours) || 0;
                            aggregated.totalHours += parseFloat(h.totalHours) || 0;
                        });
                    }

                    // ✅ ZERO-COST FRONTEND CLIENT SCOPING for Admin users
                    // Backend returns the full shared cached result. We filter here — no extra server call.
                    const isAdminRole = currentUser?.userRole === 'Admin' || currentUser?.userRole === 'admin';
                    const adminClients = isAdminRole && Array.isArray(currentUser?.assignedClients) && currentUser.assignedClients.length > 0
                        ? currentUser.assignedClients.map(c => c.trim().toLowerCase())
                        : null;

                    // Special non-client keys that are always shown (attendance-related + IT)
                    const ALWAYS_SHOW_KEYS = new Set(['LEAVE', 'MGMT', 'TRAINING', 'IT']);

                    let filteredBreakdown = rawClientBreakdown;
                    let isScoped = false;

                    if (adminClients && rawClientBreakdown) {
                        isScoped = true;
                        filteredBreakdown = {};

                        // Recalculate totals from allowed entries only
                        let filteredTask = 0, filteredQc = 0, filteredLeave = 0, filteredMgmt = 0, filteredTraining = 0, filteredIT = 0;

                        Object.entries(rawClientBreakdown).forEach(([key, data]) => {
                            if (ALWAYS_SHOW_KEYS.has(key)) {
                                // Always include Leave/Mgmt/Training/IT
                                filteredBreakdown[key] = data;
                                if (key === 'LEAVE') filteredLeave += data.totalHours || 0;
                                else if (key === 'MGMT') filteredMgmt += data.totalHours || 0;
                                else if (key === 'TRAINING') filteredTraining += data.totalHours || 0;
                                else if (key === 'IT') filteredIT += data.totalHours || 0;
                            } else if (adminClients.includes(key.trim().toLowerCase())) {
                                // Include if it matches admin's allowed clients
                                filteredBreakdown[key] = data;
                                filteredTask += data.taskHours || 0;
                                filteredQc += data.qcHours || 0;
                            }
                        });

                        // Override aggregated totals with scoped values
                        aggregated = {
                            taskHours: Math.round(filteredTask * 10) / 10,
                            qcHours: Math.round(filteredQc * 10) / 10,
                            leaveHours: Math.round(filteredLeave * 10) / 10,
                            managementHours: Math.round(filteredMgmt * 10) / 10,
                            trainingHours: Math.round(filteredTraining * 10) / 10,
                            itHours: Math.round(filteredIT * 10) / 10,
                            totalHours: Math.round((filteredTask + filteredQc + filteredLeave + filteredMgmt + filteredTraining + filteredIT) * 10) / 10,
                        };
                    }

                    setBackendStats({
                        ...aggregated,
                        clientBreakdown: filteredBreakdown,
                        isScoped,
                    });
                } else {
                    setBackendStats(null);
                }

            } catch (error) {
                console.error("Failed to fetch log sheet stats:", error);
                setBackendStats(null);
            } finally {
                setStatsLoading(false);
            }
        };

        const timerId = window.setTimeout(() => {
            fetchLogSheetData();
        }, 400);

        let liveUpdateTimeout;
        const handleLiveUpdate = () => {
            if (liveUpdateTimeout) clearTimeout(liveUpdateTimeout);
            liveUpdateTimeout = setTimeout(() => {
                fetchLogSheetData();
            }, 500);
        };

        window.addEventListener('task-live-update', handleLiveUpdate);

        return () => {
            window.clearTimeout(timerId);
            window.removeEventListener('task-live-update', handleLiveUpdate);
            if (liveUpdateTimeout) clearTimeout(liveUpdateTimeout);
        };
    }, [dateFilter, customDateRange.from, customDateRange.to, currentUser?.token]);

    // === FLATTEN TASKS ===
    const flatTasks = useMemo(() => {
        if (!tasks) return [];
        if (tasks.length > 0 && tasks[0]?.tasks) {
            return tasks.flatMap(dept => dept.tasks || []);
        }
        return tasks;
    }, [tasks]);

    const flatCompletedTasks = useMemo(() => {
        if (!completedTasks) return [];
        if (completedTasks.length > 0 && completedTasks[0]?.tasks) {
            return completedTasks.flatMap(dept => dept.tasks || []);
        }
        return completedTasks;
    }, [completedTasks]);

    const isTaskCompleted = useCallback((task) => {
        return task?.isTaskDelivered === true
            || task?.draftingStatus === "Completed"
            || task?.draftingStatus === "Delivered";
    }, []);

    const getTaskDateForDateFilter = useCallback((task) => {
        if (isTaskCompleted(task)) {
            const rawDate = task?.completedAt || task?.taskDeliveryDate || task?.updatedAt || task?.modifiedAt || task?.assignedDate || task?.createdAt;
            if (!rawDate) return null;
            const date = new Date(rawDate);
            return Number.isNaN(date.getTime()) ? null : date;
        }
        const rawDate = task?.assignedDate;
        if (!rawDate) return null;
        const date = new Date(rawDate);
        return Number.isNaN(date.getTime()) ? null : date;
    }, [isTaskCompleted]);

    // Helper to check if task matches date filter
    const matchesDateFilter = useCallback((taskOrDate) => {
        if (dateFilter === "all") return true;

        let date;
        if (taskOrDate instanceof Date) {
            date = taskOrDate;
        } else {
            date = getTaskDateForDateFilter(taskOrDate);
        }

        if (!date) return false;

        const today = new Date();
        switch (dateFilter) {
            case "today":
                return isToday(date);
            case "last7days":
                return isWithinInterval(date, { start: subDays(today, 7), end: today });
            case "month":
                return isThisMonth(date);
            case "lastMonth": {
                const ref = subMonths(today, 1);
                return isWithinInterval(date, { start: startOfMonth(ref), end: endOfMonth(ref) });
            }
            case "quarter":
                return isThisQuarter(date);
            case "lastQuarter": {
                const ref = subQuarters(today, 1);
                return isWithinInterval(date, { start: startOfQuarter(ref), end: endOfQuarter(ref) });
            }
            case "year":
                return isThisYear(date);
            case "custom":
                if (customDateRange.from && customDateRange.to) {
                    return isWithinInterval(date, {
                        start: startOfDay(customDateRange.from),
                        end: endOfDay(customDateRange.to)
                    });
                }
                return false;
            default:
                return true;
        }
    }, [dateFilter, customDateRange, getTaskDateForDateFilter]);

    // === CALCULATE METRICS ===
    const metrics = useMemo(() => {
        const now = nowIST;

        let dueToday = 0;
        let overdueCount = 0;
        let highPriorityCount = 0;
        let extendedCount = 0;
        const statusCounts = {};

        // Filter tasks first based on date range
        const filteredActiveTasks = flatTasks.filter(matchesDateFilter);
        const filteredCompletedTasks = flatCompletedTasks.filter(matchesDateFilter);

        // Process function for counts
        const processTask = (task, isCompleted = false) => {
            if (!isCompleted) {
                // Due dates - Check if due today/overdue explicitly, regardless of filter?
                // OR should we only show "Overdue" tasks that were assigned in the last 7 days?
                // User said: "apply the filter on the top row as well... Show it for last 7days by default".
                // This implies: "Of the tasks assigned in the last 7 days, how many are overdue?"
                // This seems strict but accurate to the request.

                const dueDate = (task.revisedDueDate || task.dueDateByClient) || task.dueDate;
                if (dueDate) {
                    const daysLeft = differenceInCalendarDays(new Date(dueDate), now);
                    if (daysLeft === 0) dueToday++;
                    if (daysLeft < 0) overdueCount++;
                }

                // Priority
                if (task.priority === "High" || task.priority === "Urgent") {
                    highPriorityCount++;
                }

                // ✅ Extended Task Detection
                if (dueDate) {
                    const dueDateObj = startOfDay(new Date(dueDate));
                    const isExt = (task.employee || []).some(emp =>
                        (emp.workLogs || []).some(log => {
                            const logDate = startOfDay(new Date(log.date));
                            const h = parseFloat(log.hours) || 0;
                            const qh = parseFloat(log.qcHours) || 0;
                            return logDate > dueDateObj && (h > 0 || qh > 0);
                        })
                    );
                    if (isExt) extendedCount++;
                }
            }

            // Status Map
            const status = task.draftingStatus || "Unknown";
            statusCounts[status] = (statusCounts[status] || 0) + 1;
        };

        filteredActiveTasks.forEach(t => processTask(t));
        filteredCompletedTasks.forEach(t => processTask(t, true));

        const completedCount = filteredCompletedTasks.length;
        const activeCount = filteredActiveTasks.length;

        return {
            total: activeCount + completedCount,
            active: activeCount,
            completed: completedCount,
            dueToday,
            overdueCount,
            highPriorityCount,
            extendedCount,
            statusCounts,
            // Hours are calculated in hourDistribution below
            inProgress: statusCounts["In Progress"] || 0,
            notStarted: statusCounts["Not Started"] || 0,
            onHold: statusCounts["On Hold"] || 0,
        };
    }, [flatTasks, flatCompletedTasks, matchesDateFilter]);

    const displayMetrics = useMemo(() => {
        if (!serverScheduleMetrics) return metrics;
        const s = serverScheduleMetrics;
        return {
            ...metrics,
            total: s.totalCount ?? metrics.total,
            active: s.activeCount ?? metrics.active,
            completed: s.completedCount ?? metrics.completed,
            dueToday: s.dueTodayCount ?? metrics.dueToday,
            overdueCount: s.overdueCount ?? metrics.overdueCount,
            highPriorityCount: s.highPriorityCount ?? metrics.highPriorityCount,
            extendedCount: s.extendedCount ?? metrics.extendedCount,
            inProgress: s.inProgressCount ?? metrics.inProgress,
            notStarted: s.notStartedCount ?? metrics.notStarted,
            onHold: s.onHoldCount ?? metrics.onHold,
        };
    }, [serverScheduleMetrics, metrics]);

    // Apply Filter Logic (Cards + Date)
    const displayTasks = useMemo(() => {
        let currentTasks = [];
        const now = nowIST;

        // 1. Selector logic based on quickFilter
        if (quickFilter === "all") {
            if (showCompletedTasks === 'both') {
                currentTasks = [...tasks, ...completedTasks];
            } else if (showCompletedTasks === true) {
                currentTasks = completedTasks;
            } else {
                currentTasks = tasks;
            }
        } else if (quickFilter === "completed") {
            currentTasks = completedTasks;
        } else {
            // For specific filters (inProgress, etc.), we only work on active tasks
            currentTasks = tasks;
        }

        // 2. Filter tasks within departments
        const filteredResult = currentTasks.map(dept => {
            if (!dept.tasks) return dept;
            const filtered = dept.tasks.filter(task => {
                let match = true;

                // Status/Priority Filters (Bypassed on frontend because server-side filtering is active)
                // The server query now perfectly filters tasks before returning them, ensuring alignment.

                // Date filter: completed tasks are already scoped by server API when showCompletedTasks is active
                if (match && dateFilter !== "all") {
                    const isCompleted = isTaskCompleted(task);
                    if (isCompleted && showCompletedTasks === true) {
                        // Already filtered by server (startDate/endDate)
                    } else {
                        const date = getTaskDateForDateFilter(task);
                        if (!date) return false;
                        const today = new Date();
                        switch (dateFilter) {
                            case "today": match = match && isToday(date); break;
                            case "last7days": match = match && isWithinInterval(date, { start: subDays(today, 7), end: today }); break;
                            case "month": match = match && isThisMonth(date); break;
                            case "lastMonth": {
                                const ref = subMonths(today, 1);
                                match = match && isWithinInterval(date, { start: startOfMonth(ref), end: endOfMonth(ref) });
                                break;
                            }
                            case "quarter": match = match && isThisQuarter(date); break;
                            case "lastQuarter": {
                                const ref = subQuarters(today, 1);
                                match = match && isWithinInterval(date, { start: startOfQuarter(ref), end: endOfQuarter(ref) });
                                break;
                            }
                            case "year": match = match && isThisYear(date); break;
                            case "custom":
                                if (customDateRange.from && customDateRange.to) {
                                    match = match && isWithinInterval(date, {
                                        start: startOfDay(customDateRange.from),
                                        end: endOfDay(customDateRange.to)
                                    });
                                }
                                break;
                            default: break;
                        }
                    }
                }

                // Client Filter
                if (match && clientFilter !== "all") {
                    const clientName = (task.project?.clientName || task.clientName || "").trim();
                    const isTraining = isTaskTraining(task);
                    const isManagement = isTaskManagement(task);
                    const isIT = isTaskIT(task);

                    if (clientFilter === "TRAINING") {
                        match = match && isTraining;
                    } else if (clientFilter === "MGMT") {
                        match = match && isManagement;
                    } else if (clientFilter === "IT") {
                        match = match && isIT;
                    } else {
                        // Regular client filter - exclude if the task is training/mgmt/it to keep them isolated in their own buckets
                        match = match && !isTraining && !isManagement && !isIT && clientName.toLowerCase() === clientFilter.trim().toLowerCase();
                    }
                }

                return match;
            });
            return { ...dept, tasks: filtered };
        }).filter(dept => dept.tasks && dept.tasks.length > 0);

        return filteredResult;

    }, [tasks, completedTasks, quickFilter, dateFilter, customDateRange, showCompletedTasks, clientFilter, isTaskTraining, isTaskManagement, isTaskIT]);

    // === MASTER CLIENTS LIST (for robust filtering) ===
    const allClientsList = useMemo(() => {
        const clientSet = new Set();
        const allGroups = [...tasks, ...completedTasks];
        allGroups.forEach(dept => {
            if (dept.clientName && dept.clientName !== "Unknown" && dept.clientName !== "TRAINING" && dept.clientName !== "MGMT" && dept.clientName !== "IT" && dept.clientName !== "System Admin" && dept.clientName !== "IT Support" && dept.clientName !== "Development") {
                clientSet.add(dept.clientName.trim());
            }
            (dept.tasks || []).forEach(task => {
                const cName = (task.project?.clientName || task.clientName || "").trim();
                if (cName && cName !== "Unknown" && !isTaskTraining(task) && !isTaskManagement(task) && !isTaskIT(task)) {
                    clientSet.add(cName);
                }
            });
        });
        return Array.from(clientSet).sort((a, b) => a.localeCompare(b));
    }, [tasks, completedTasks, isTaskTraining, isTaskManagement, isTaskIT]);

    // === CLIENT HOURS HELPER ===
    const getClientShortName = (fullName) => {
        if (!fullName || fullName === "Unknown") return "N/A";

        // If no global match found, apply the fallback logic
        if (fullName.length <= 6) return fullName.toUpperCase();
        const hyphenMatch = fullName.match(/^([A-Za-z]+-[A-Za-z&]+)/)
        if (hyphenMatch) return hyphenMatch[1].toUpperCase().substring(0, 6);
        const words = fullName.split(/\s+/).filter(Boolean);
        if (words.length === 1) return fullName.substring(0, 4).toUpperCase();
        return words.map(w => w[0]?.toUpperCase() || "").join("").substring(0, 4);
    };

    const CLIENT_PILL_COLORS = [
        { bg: "rgba(56, 189, 248, 0.15)", border: "rgba(56, 189, 248, 0.4)", text: "#38bdf8" },  // sky
        { bg: "rgba(251, 146, 60, 0.15)", border: "rgba(251, 146, 60, 0.4)", text: "#fb923c" },  // orange
        { bg: "rgba(168, 85, 247, 0.15)", border: "rgba(168, 85, 247, 0.4)", text: "#a855f7" },  // violet
        { bg: "rgba(52, 211, 153, 0.15)", border: "rgba(52, 211, 153, 0.4)", text: "#34d399" },  // emerald
        { bg: "rgba(251, 191, 36, 0.15)", border: "rgba(251, 191, 36, 0.4)", text: "#fbbf24" },  // amber
        { bg: "rgba(244, 114, 182, 0.15)", border: "rgba(244, 114, 182, 0.4)", text: "#f472b6" }, // pink
        { bg: "rgba(96, 165, 250, 0.15)", border: "rgba(96, 165, 250, 0.4)", text: "#60a5fa" },  // blue
        { bg: "rgba(248, 113, 113, 0.15)", border: "rgba(248, 113, 113, 0.4)", text: "#f87171" }, // red
        { bg: "rgba(45, 212, 191, 0.15)", border: "rgba(45, 212, 191, 0.4)", text: "#2dd4bf" },  // teal
        { bg: "rgba(163, 230, 53, 0.15)", border: "rgba(163, 230, 53, 0.4)", text: "#a3e635" },  // lime
    ];

    const getClientColor = (clientName, index) => {
        // Deterministic color based on client name hash for consistency
        let hash = 0;
        for (let i = 0; i < (clientName || "").length; i++) {
            hash = clientName.charCodeAt(i) + ((hash << 5) - hash);
        }
        const colorIndex = Math.abs(hash) % CLIENT_PILL_COLORS.length;
        return CLIENT_PILL_COLORS[colorIndex];
    };

    // === HOUR DISTRIBUTION CALCULATION (with client breakdown) ===
    const hourDistribution = useMemo(() => {
        // Client hours map — always computed from frontend task data
        const clientHoursMap = {};

        const addToClientMap = (clientName, taskH, qcH, taskObj) => {
            const name = clientName || "Unknown";

            // Extract shortName from task's populates
            const explicitShortName = taskObj?.project?.clientShortName || taskObj?.clientShortName;

            if (!clientHoursMap[name]) {
                clientHoursMap[name] = {
                    total: 0,
                    task: 0,
                    qc: 0,
                    count: 0,
                    shortName: name === "TRAINING" ? "TRAINING" : (name === "MGMT" ? "MGMT" : (name === "IT" ? "SYS ADMIN" : (explicitShortName || getClientShortName(name))))
                };
            }
            clientHoursMap[name].total += taskH + qcH;
            clientHoursMap[name].task += taskH;
            clientHoursMap[name].qc += qcH;
            clientHoursMap[name].count += 1;

            if (name !== "TRAINING" && name !== "MGMT" && name !== "IT" && explicitShortName && clientHoursMap[name].shortName !== explicitShortName) {
                clientHoursMap[name].shortName = explicitShortName;
            }
        };

        // Helper to check if task matches date filter
        const matchesDateFilter = (taskOrDate) => {
            if (dateFilter === "all") return true;

            let date;
            if (taskOrDate instanceof Date) {
                date = taskOrDate;
            } else {
                date = getTaskDateForDateFilter(taskOrDate);
            }

            if (!date) return false;
            const today = new Date();
            switch (dateFilter) {
                case "today": return isToday(date);
                case "last7days": return isWithinInterval(date, { start: subDays(today, 7), end: today });
                case "month": return isThisMonth(date);
                case "lastMonth": {
                    const ref = subMonths(today, 1);
                    return isWithinInterval(date, { start: startOfMonth(ref), end: endOfMonth(ref) });
                }
                case "quarter": return isThisQuarter(date);
                case "lastQuarter": {
                    const ref = subQuarters(today, 1);
                    return isWithinInterval(date, { start: startOfQuarter(ref), end: endOfQuarter(ref) });
                }
                case "year": return isThisYear(date);
                case "custom":
                    if (customDateRange.from && customDateRange.to) {
                        return isWithinInterval(date, {
                            start: startOfDay(customDateRange.from),
                            end: endOfDay(customDateRange.to)
                        });
                    }
                    return false;
                default: return true;
            }
        };

        // ✅ PRIORITY: Use Backend Stats for category breakdown if available
        if (backendStats) {
            let clientHoursList = [];

            // Prefer backend IT hours; fall back to frontend task workLogs when unavailable
            let itHours = backendStats.itHours || 0;
            if (!itHours) {
                const allTasks = [...flatTasks, ...flatCompletedTasks];
                allTasks.forEach(task => {
                    if (isTaskIT(task)) {
                        const employees = task.employee || [];
                        employees.forEach(emp => {
                            if (!emp) return;
                            const workLogs = emp.workLogs || [];
                            if (Array.isArray(workLogs) && workLogs.length > 0) {
                                workLogs.forEach(log => {
                                    if (!log || !log.date) return;
                                    const logDate = new Date(log.date);
                                    if (matchesDateFilter(logDate)) {
                                        itHours += parseFloat(log.hours) || 0;
                                    }
                                });
                            }
                        });
                    }
                });
            }

            if (backendStats.clientBreakdown) {
                // Use 100% accurate backend-aggregated client stats
                clientHoursList = Object.entries(backendStats.clientBreakdown)
                    .map(([name, data]) => ({
                        name,
                        shortName: data.shortName || (name === "TRAINING" ? "TRAINING" : (name === "MGMT" ? "MGMT" : getClientShortName(name))),
                        total: Math.round(data.totalHours * 10) / 10,
                        task: Number(data.taskHours || 0),
                        qc: Number(data.qcHours || 0),
                        count: data.count || 0
                    }))
                    .filter(c => (c.total || 0) > 0);

                // Add IT to client breakdown when backend omits it but we have hours
                if (itHours > 0 && !clientHoursList.some(c => c.name === "IT")) {
                    clientHoursList.push({
                        name: "IT",
                        shortName: "SYS ADMIN",
                        total: Math.round(itHours * 10) / 10,
                        task: Math.round(itHours * 10) / 10,
                        qc: 0,
                        count: [...flatTasks, ...flatCompletedTasks].filter(isTaskIT).length
                    });
                }

                clientHoursList.sort((a, b) => (b.total || 0) - (a.total || 0));
            } else {
                // Fallback to frontend calculation (less accurate for large date ranges)
                const allTasks = [...flatTasks, ...flatCompletedTasks];
                allTasks.forEach(task => {
                    const clientName = task.project?.clientName || task.clientName || "Unknown";
                    const employees = task.employee || [];
                    let taskTotalH = 0, taskTotalQcH = 0;
                    let hasValidLogs = false;

                    employees.forEach(emp => {
                        if (!emp) return;
                        const workLogs = emp.workLogs || [];
                        if (Array.isArray(workLogs) && workLogs.length > 0) {
                            workLogs.forEach(log => {
                                if (!log || !log.date) return;
                                const logDate = new Date(log.date);
                                let matches = matchesDateFilter(logDate);
                                if (matches) {
                                    taskTotalH += parseFloat(log.hours) || 0;
                                    taskTotalQcH += parseFloat(log.qcHours) || 0;
                                    hasValidLogs = true;
                                }
                            });
                        }
                    });

                    if (taskTotalH > 0 || taskTotalQcH > 0) {
                        const isTraining = isTaskTraining(task);
                        const isManagement = isTaskManagement(task);
                        const isIT = isTaskIT(task);
                        let mapName = clientName;
                        if (isTraining) mapName = "TRAINING";
                        else if (isManagement) mapName = "MGMT";
                        else if (isIT) mapName = "IT";
                        addToClientMap(mapName, taskTotalH, taskTotalQcH, task);
                    }
                });

                clientHoursList = Object.entries(clientHoursMap)
                    .map(([name, data]) => ({ name, ...data }))
                    .sort((a, b) => b.total - a.total);
            }

            return {
                taskHours: Math.round(backendStats.taskHours * 10) / 10,
                qcHours: Math.round(backendStats.qcHours * 10) / 10,
                leaveHours: Math.round(backendStats.leaveHours * 10) / 10,
                managementHours: Math.round(backendStats.managementHours * 10) / 10,
                trainingHours: Math.round(backendStats.trainingHours * 10) / 10,
                itHours: Math.round(itHours * 10) / 10,
                totalHours: Math.round(backendStats.totalHours * 10) / 10,
                clientHours: clientHoursList,
            };
        }

        // FALLBACK: Frontend Calculation
        let taskHours = 0;
        let qcHours = 0;
        let leaveHours = 0;
        let managementHours = 0;
        let trainingHours = 0;
        let itHours = 0;

        const allTasks = [...flatTasks, ...flatCompletedTasks];
        allTasks.forEach(task => {
            processTaskWithLogs(task);
        });

        function processTaskWithLogs(task) {
            if (!task) return;
            const clientName = task.project?.clientName || task.clientName || "Unknown";
            const orderTypes = Array.isArray(task.orderType) ? task.orderType : [task.orderType];
            const taskType = (task.taskType || '').toLowerCase();
            const isLeave = orderTypes.some(t => (t || '').toLowerCase().includes('leave')) || taskType.includes('leave');
            const isTraining = isTaskTraining(task);
            const isManagement = isTaskManagement(task);
            const isIT = isTaskIT(task);

            const employees = task.employee || [];
            let taskTotalH = 0, taskTotalQcH = 0;
            let hasValidLogs = false;

            employees.forEach(emp => {
                if (!emp) return;
                const workLogs = emp.workLogs || [];

                if (Array.isArray(workLogs) && workLogs.length > 0) {
                    workLogs.forEach(log => {
                        if (!log || !log.date) return;

                        // Check if log date matches current filter
                        const logDate = new Date(log.date);
                        let matches = false;
                        const today = new Date();

                        switch (dateFilter) {
                            case "all": matches = true; break;
                            case "today": matches = isToday(logDate); break;
                            case "last7days": matches = isWithinInterval(logDate, { start: subDays(today, 7), end: today }); break;
                            case "month": matches = isThisMonth(logDate); break;
                            case "lastMonth": {
                                const ref = subMonths(today, 1);
                                matches = isWithinInterval(logDate, { start: startOfMonth(ref), end: endOfMonth(ref) });
                                break;
                            }
                            case "quarter": matches = isThisQuarter(logDate); break;
                            case "lastQuarter": {
                                const ref = subQuarters(today, 1);
                                matches = isWithinInterval(logDate, { start: startOfQuarter(ref), end: endOfQuarter(ref) });
                                break;
                            }
                            case "year": matches = isThisYear(logDate); break;
                            case "custom":
                                if (customDateRange.from && customDateRange.to) {
                                    matches = isWithinInterval(logDate, {
                                        start: startOfDay(customDateRange.from),
                                        end: endOfDay(customDateRange.to)
                                    });
                                }
                                break;
                            default: matches = true; break;
                        }

                        if (matches) {
                            taskTotalH += parseFloat(log.hours) || 0;
                            taskTotalQcH += parseFloat(log.qcHours) || 0;
                            hasValidLogs = true;
                        }
                    });
                }
            });

            if (taskTotalH > 0 || taskTotalQcH > 0) {
                if (isLeave) { leaveHours += taskTotalH + taskTotalQcH; }
                else if (isTraining) { trainingHours += taskTotalH + taskTotalQcH; }
                else if (isManagement) { managementHours += taskTotalH + taskTotalQcH; }
                else if (isIT) { itHours += taskTotalH + taskTotalQcH; }
                else { taskHours += taskTotalH; qcHours += taskTotalQcH; }

                // Determine name for the pill
                let mapName = clientName;
                if (isTraining) mapName = "TRAINING";
                else if (isManagement) mapName = "MGMT";
                else if (isIT) mapName = "IT";

                // Add to Client Map
                addToClientMap(mapName, taskTotalH, taskTotalQcH, task);
            }
        }

        const grandTotal = taskHours + qcHours + leaveHours + managementHours + trainingHours + itHours;

        const clientHoursList = Object.entries(clientHoursMap)
            .map(([name, data]) => ({ name, ...data }))
            .sort((a, b) => b.total - a.total);

        return {
            taskHours: Math.round(taskHours * 10) / 10,
            qcHours: Math.round(qcHours * 10) / 10,
            leaveHours: Math.round(leaveHours * 10) / 10,
            managementHours: Math.round(managementHours * 10) / 10,
            trainingHours: Math.round(trainingHours * 10) / 10,
            itHours: Math.round(itHours * 10) / 10,
            totalHours: Math.round(grandTotal * 10) / 10,
            clientHours: clientHoursList,
        };
    }, [flatTasks, flatCompletedTasks, dateFilter, customDateRange, backendStats, getTaskDateForDateFilter, isTaskIT, isTaskTraining, isTaskManagement]);

    // === DATE RANGE LABEL ===
    const getDateRangeLabel = () => {
        const today = new Date();
        switch (dateFilter) {
            case "today":
                return format(today, "MMM d, yyyy");
            case "last7days":
                return `${format(subDays(today, 7), "MMM d")} - ${format(today, "MMM d, yyyy")}`;
            case "month":
                return format(today, "MMMM yyyy");
            case "lastMonth": {
                const ref = subMonths(today, 1);
                return format(ref, "MMMM yyyy");
            }
            case "quarter":
                return `Q${Math.floor(today.getMonth() / 3) + 1} ${format(today, "yyyy")}`;
            case "lastQuarter": {
                const ref = subQuarters(today, 1);
                return `Q${Math.floor(ref.getMonth() / 3) + 1} ${format(ref, "yyyy")}`;
            }
            case "year":
                return format(today, "yyyy");
            case "custom":
                if (customDateRange.from && customDateRange.to) {
                    return `${format(customDateRange.from, "MMM d")} - ${format(customDateRange.to, "MMM d, yyyy")}`;
                }
                return "Custom Range";
            default:
                return "All Time";
        }
    };

    // Minimized stats & client pills element (mounted into top navbar when collapsed)
    const renderMinimizedStatsStrip = (inNavbar = false) => (
        <div className={cn(
            "w-full shrink-0 flex flex-col gap-1 overflow-hidden transition-all duration-300 animate-in fade-in",
            inNavbar ? "py-0 px-1" : "px-3 py-2 rounded-xl bg-white/50 dark:bg-gray-900/40 backdrop-blur-2xl border border-white/20 dark:border-gray-800/50"
        )}>
            {/* Row 1: Toggle + Mini Stats */}
            <div className="flex items-center gap-2.5">
                <button
                    type="button"
                    onClick={toggleStatsPanel}
                    className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors bg-gray-100/90 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/20 px-2 py-0.5 rounded-md flex-shrink-0 border border-gray-200/50 dark:border-white/10"
                    title="Show full stats dashboard"
                >
                    <ChevronDown className="w-3.5 h-3.5" />
                    Stats
                </button>

                <div className="flex-1 flex items-center gap-3 overflow-x-auto no-scrollbar text-[11px]">
                    <span className="whitespace-nowrap">
                        <span className="font-black text-blue-600 dark:text-blue-400">{displayMetrics.dueToday || 0}</span>
                        <span className="text-gray-500 ml-0.5 text-[10px]">due today</span>
                    </span>
                    <span className="whitespace-nowrap">
                        <span className={cn("font-black", (displayMetrics.overdueCount || 0) > 0 ? "text-red-600 dark:text-red-400" : "text-gray-400")}>
                            {displayMetrics.overdueCount || 0}
                        </span>
                        <span className="text-gray-500 ml-0.5 text-[10px]">overdue</span>
                    </span>
                    <span className="whitespace-nowrap">
                        <span className="font-black text-gray-700 dark:text-gray-300">{displayMetrics.total || 0}</span>
                        <span className="text-gray-500 ml-0.5 text-[10px]">tasks</span>
                    </span>
                    <span className="whitespace-nowrap">
                        <span className="font-black text-indigo-600 dark:text-indigo-400">
                            {Math.round((hourDistribution?.totalHours || 0) * 10) / 10}h
                        </span>
                        <span className="text-gray-500 ml-0.5 text-[10px]">total</span>
                    </span>
                    <span className="whitespace-nowrap">
                        <span className="font-black text-blue-500 dark:text-blue-300">
                            {Math.round((hourDistribution?.taskHours || 0) * 10) / 10}h
                        </span>
                        <span className="text-gray-500 ml-0.5 text-[10px]">task</span>
                    </span>
                    <span className="whitespace-nowrap">
                        <span className="font-black text-purple-600 dark:text-purple-400">
                            {Math.round((hourDistribution?.qcHours || 0) * 10) / 10}h
                        </span>
                        <span className="text-gray-500 ml-0.5 text-[10px]">QC</span>
                    </span>
                </div>
            </div>

            {/* Row 2: Client Breakdown Pills */}
            {hourDistribution.clientHours && hourDistribution.clientHours.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scrollbar-hide py-0.5">
                    <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-gray-100/90 dark:bg-white/10 border border-gray-200/50 dark:border-white/10 flex-shrink-0">
                        <Users className="w-2.5 h-2.5 text-gray-500" />
                        <span className="text-[8.5px] font-black text-gray-600 dark:text-gray-400 uppercase tracking-wider">Clients</span>
                    </div>
                    {hourDistribution.clientHours.map((client, idx) => {
                        const color = getClientColor(client.name, idx);
                        const roundedTotal = Math.round(client.total * 10) / 10;
                        return (
                            <TooltipProvider key={client.name} delayDuration={150}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div
                                            className={cn(
                                                "flex items-center gap-1 px-2 py-0.5 rounded-full cursor-pointer transition-all duration-200 hover:scale-105 border shadow-sm flex-shrink-0",
                                                clientFilter !== "all" && clientFilter !== client.name && "opacity-30 grayscale blur-[0.5px]"
                                            )}
                                            style={{
                                                background: color.bg,
                                                borderColor: clientFilter === client.name ? color.text : color.border,
                                            }}
                                            onClick={() => setClientFilter(clientFilter === client.name ? "all" : client.name)}
                                        >
                                            <span className="text-[9.5px] font-black" style={{ color: color.text }}>
                                                {client.shortName}
                                            </span>
                                            <div className="w-px h-2.5 bg-black/10 dark:bg-white/10" />
                                            <span className="text-[9.5px] font-black text-gray-700 dark:text-white/90">
                                                {roundedTotal}h
                                            </span>
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent side="bottom" className="p-3 rounded-xl border border-white/20 backdrop-blur-xl bg-white/90 dark:bg-gray-900/95 shadow-2xl z-50">
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between gap-4 border-b border-gray-100 dark:border-white/10 pb-1">
                                                <span className="font-black text-sm text-gray-900 dark:text-white">{client.name}</span>
                                                <Badge variant="secondary" className="text-[10px] font-bold">{client.count || 0} Tasks</Badge>
                                            </div>
                                            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="text-gray-500">Task Hours:</span>
                                                    <span className="font-bold text-blue-500">{client.task?.toFixed(1) || '0.0'}h</span>
                                                </div>
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="text-gray-500">QC Hours:</span>
                                                    <span className="font-bold text-purple-500">{client.qc?.toFixed(1) || '0.0'}h</span>
                                                </div>
                                                <div className="col-span-2 pt-1 mt-1 border-t border-gray-100 dark:border-white/10 flex items-center justify-between text-[12px]">
                                                    <span className="font-bold text-gray-700 dark:text-gray-300">Total:</span>
                                                    <span className="font-black text-indigo-600 dark:text-indigo-400">{roundedTotal}h</span>
                                                </div>
                                            </div>
                                        </div>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        );
                    })}
                </div>
            )}
        </div>
    );

    const navbarCenterSlot = mounted && typeof document !== "undefined"
        ? document.getElementById("navbar-center-slot")
        : null;

    return (
        <div className="flex flex-col gap-1 animate-in fade-in duration-300 h-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
            {/* === STATS PANEL: PORTALED TO NAVBAR WHEN COLLAPSED, EXPANDED IN PAGE WHEN OPEN === */}
            {!statsPanelOpen ? (
                navbarCenterSlot ? (
                    createPortal(renderMinimizedStatsStrip(true), navbarCenterSlot)
                ) : (
                    renderMinimizedStatsStrip(false)
                )
            ) : (
                <div className="w-full shrink-0 flex flex-col gap-3 p-3 rounded-2xl bg-white/50 dark:bg-gray-900/40 backdrop-blur-2xl border border-white/20 dark:border-gray-800/50 shadow-[0_8px_32px_rgba(0,0,0,0.08)] overflow-hidden transition-all duration-500">

                    {/* Collapse control */}
                    <div className="flex items-center justify-end -mb-1">
                        <button
                            type="button"
                            onClick={toggleStatsPanel}
                            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
                            title="Hide stats panel for more task rows"
                        >
                            <ChevronUp className="w-3.5 h-3.5" />
                            Hide
                        </button>
                    </div>

                    {/* Metrics Row: Spans entire width */}
                    <div className="flex flex-wrap lg:flex-nowrap items-stretch justify-between gap-3 w-full">

                        {/* 1. CRITICAL GROUP (High Urgency) - Subtle Red Glow */}
                        <div className="flex flex-1 items-center gap-2 p-1.5 rounded-2xl bg-red-50/20 dark:bg-red-950/10 border border-red-200/40 dark:border-red-900/30 shadow-[0_0_15px_rgba(239,68,68,0.05)]">
                            {/* Due Today */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "dueToday"
                                        ? "bg-blue-100/80 border-blue-300 dark:bg-blue-900/30 ring-2 ring-blue-300/30"
                                        : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-blue-200"
                                )}
                                onClick={() => onQuickFilterChange?.("dueToday")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-blue-500/10 mb-1">
                                        <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                    </div>
                                    <p className="text-2xl font-black text-blue-600 dark:text-blue-400 leading-none">{displayMetrics.dueToday}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">Due Today</p>
                                </div>
                            </div>

                            {/* High Priority */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "highPriority"
                                        ? "bg-indigo-100/80 border-indigo-300 dark:bg-indigo-900/30 ring-2 ring-indigo-300/30"
                                        : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-indigo-200"
                                )}
                                onClick={() => onQuickFilterChange?.("highPriority")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-indigo-500/10 mb-1">
                                        <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                    </div>
                                    <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 leading-none">{displayMetrics.highPriorityCount}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">High Priority</p>
                                </div>
                            </div>

                            {/* Overdue */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "overdue"
                                        ? "bg-red-100/80 border-red-300 dark:bg-red-900/30 ring-2 ring-red-300/30"
                                        : displayMetrics.overdueCount > 0 ? "bg-red-50/50 border-red-200" : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-red-200"
                                )}
                                onClick={() => onQuickFilterChange?.("overdue")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className={cn("p-1.5 rounded-lg mb-1", displayMetrics.overdueCount > 0 ? "bg-red-500/10" : "bg-gray-500/10")}>
                                        <AlertTriangle className={cn("w-4 h-4", displayMetrics.overdueCount > 0 ? "text-red-600 dark:text-red-400" : "text-gray-400")} />
                                    </div>
                                    <p className={cn("text-2xl font-black leading-none", displayMetrics.overdueCount > 0 ? "text-red-600 dark:text-red-400" : "text-gray-400")}>{displayMetrics.overdueCount}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">Overdue</p>
                                </div>
                            </div>
                        </div>

                        {/* 2. OPERATIONAL GROUP (Task Pipeline) - Indigo Accents */}
                        <div className="flex flex-[1.5] items-center gap-2 p-1.5 rounded-2xl bg-indigo-50/20 dark:bg-indigo-950/10 border border-indigo-200/40 dark:border-indigo-900/30">
                            {/* In Progress */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "inProgress" ? "bg-blue-100/80 border-blue-300 dark:bg-blue-900/30 ring-2 ring-blue-300/30" : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-blue-200"
                                )}
                                onClick={() => onQuickFilterChange?.("inProgress")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-blue-500/10 mb-1">
                                        <Zap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                    </div>
                                    <p className="text-2xl font-black text-blue-600 dark:text-blue-400 leading-none">{displayMetrics.inProgress}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">In Progress</p>
                                </div>
                            </div>

                            {/* Not Started */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "notStarted" ? "bg-yellow-100/80 border-yellow-300 dark:bg-yellow-900/30 ring-2 ring-yellow-300/30" : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-yellow-200"
                                )}
                                onClick={() => onQuickFilterChange?.("notStarted")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-yellow-500/10 mb-1">
                                        <Clock className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />
                                    </div>
                                    <p className="text-2xl font-black text-yellow-600 dark:text-yellow-400 leading-none">{displayMetrics.notStarted}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">Not Started</p>
                                </div>
                            </div>

                            {/* On Hold */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "onHold" ? "bg-purple-100/80 border-purple-300 dark:bg-purple-900/30 ring-2 ring-purple-300/30" : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-purple-200"
                                )}
                                onClick={() => onQuickFilterChange?.("onHold")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-purple-500/10 mb-1">
                                        <Timer className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                                    </div>
                                    <p className="text-2xl font-black text-purple-600 dark:text-purple-400 leading-none">{displayMetrics.onHold}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">On Hold</p>
                                </div>
                            </div>

                            {/* Extended Tasks */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "extended"
                                        ? "bg-pink-100/80 border-pink-300 dark:bg-pink-900/30 ring-2 ring-pink-300/30"
                                        : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-pink-200"
                                )}
                                onClick={() => onQuickFilterChange?.("extended")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-pink-500/10 mb-1">
                                        <Activity className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                                    </div>
                                    <p className="text-2xl font-black text-pink-600 dark:text-pink-400 leading-none">{displayMetrics.extendedCount}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">Extended</p>
                                </div>
                            </div>

                            {/* Completed */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02]",
                                    quickFilter === "completed" ? "bg-green-100/80 border-green-300 dark:bg-green-900/30 ring-2 ring-green-300/30" : "bg-white/60 dark:bg-gray-800/40 border-gray-100 dark:border-gray-700 hover:border-green-200"
                                )}
                                onClick={() => onQuickFilterChange?.("completed")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-green-500/10 mb-1">
                                        <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                                    </div>
                                    <p className="text-2xl font-black text-green-600 dark:text-green-400 leading-none">{displayMetrics.completed}</p>
                                    <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">Completed</p>
                                </div>
                            </div>

                            {/* Total Tasks - High Impact */}
                            <div
                                className={cn(
                                    "flex-1 p-2.5 rounded-xl border cursor-pointer transition-all duration-300 hover:scale-[1.02] bg-gradient-to-br from-indigo-500/10 to-blue-500/10 border-indigo-200 dark:border-indigo-800 shadow-sm",
                                    quickFilter === "all" ? "ring-2 ring-indigo-500/40 bg-indigo-100/40 dark:bg-indigo-900/30" : ""
                                )}
                                onClick={() => onQuickFilterChange?.("all")}
                            >
                                <div className="flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-indigo-500/20 mb-1">
                                        <Activity className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                    </div>
                                    <p className="text-2xl font-black text-gray-900 dark:text-white leading-none">{displayMetrics.total}</p>
                                    <p className="text-[9px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mt-1">Total Tasks</p>
                                </div>
                            </div>
                        </div>

                        {/* 3. HOUR DISTRIBUTION GROUP (Fullsized Metrics) - Dark/Theme Neutral */}
                        <div className="flex flex-[1.8] items-center gap-2 p-1.5 rounded-2xl bg-gray-50/30 dark:bg-white/5 border border-gray-200/40 dark:border-white/10 shadow-sm">
                            <div className="flex items-stretch justify-between gap-2 w-full">
                                {[
                                    { label: "Task", value: hourDistribution.taskHours, color: "blue", icon: Clock },
                                    { label: "Quality", value: hourDistribution.qcHours, color: "purple", icon: CheckCircle2 },
                                    { label: "Leave", value: hourDistribution.leaveHours, color: "amber", icon: Calendar },
                                    { label: "MGMT", value: hourDistribution.managementHours, color: "green", icon: Users },
                                    { label: "Training", value: hourDistribution.trainingHours, color: "cyan", icon: Zap },
                                    ...(currentUser?.userRole === 'Super' || currentUser?.userRole === 'Super Developer' ? [
                                        { label: "IT Support / Dev", value: hourDistribution.itHours || 0, color: "red", icon: Terminal }
                                    ] : [])
                                ].map((item, idx) => (
                                    <div key={idx} className="flex-1 p-2.5 rounded-xl border border-gray-100 dark:border-gray-800 bg-white/40 dark:bg-black/20 flex flex-col items-center justify-center text-center">
                                        <div className={cn("p-1.5 rounded-lg mb-1", `bg-${item.color}-500/10`)}>
                                            <item.icon className={cn("w-4 h-4", `text-${item.color}-500`)} />
                                        </div>
                                        <p className={cn("text-2xl font-black leading-none", `text-${item.color}-500`)}>{item.value}<span className="text-xs font-bold ml-0.5">h</span></p>
                                        <p className="text-[9px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mt-1">{item.label}</p>
                                    </div>
                                ))}

                                {/* Total Hours - High Impact */}
                                <div className="flex-1.2 p-2.5 rounded-xl border border-indigo-200/50 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-600 to-violet-600 shadow-md flex flex-col items-center justify-center text-center">
                                    <div className="p-1.5 rounded-lg bg-white/20 mb-1">
                                        <TrendingUp className="w-4 h-4 text-white" />
                                    </div>
                                    <p className="text-2xl font-black text-white leading-none">{hourDistribution.totalHours}<span className="text-xs font-bold ml-0.5">h</span></p>
                                    <p className="text-[9px] font-black text-indigo-100 uppercase tracking-widest mt-1">Total Hours</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* === Client Hours Breakdown Pills (Bottom Bar) === */}
                    {hourDistribution.clientHours && hourDistribution.clientHours.length > 0 && (
                        <div className="w-full flex items-center gap-3 pt-2.5 border-t border-gray-200/50 dark:border-white/10">
                            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10">
                                <Users className="w-3.5 h-3.5 text-gray-500" />
                                <span className="text-[10px] font-black text-gray-600 dark:text-gray-400 uppercase tracking-widest">Client Breakdown</span>
                            </div>

                            <div className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar scrollbar-hide pb-0.5">
                                {hourDistribution.clientHours.map((client, idx) => {
                                    const color = getClientColor(client.name, idx);
                                    const roundedTotal = Math.round(client.total * 10) / 10;
                                    return (
                                        <TooltipProvider key={client.name} delayDuration={150}>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <div
                                                        className={cn(
                                                            "flex items-center gap-2 px-3 py-1.5 rounded-full cursor-pointer transition-all duration-300 hover:scale-105 border shadow-sm",
                                                            clientFilter !== "all" && clientFilter !== client.name && "opacity-30 grayscale blur-[0.5px]"
                                                        )}
                                                        style={{
                                                            background: color.bg,
                                                            borderColor: clientFilter === client.name ? color.text : color.border,
                                                        }}
                                                        onClick={() => setClientFilter(clientFilter === client.name ? "all" : client.name)}
                                                    >
                                                        <span className="text-[10px] font-black" style={{ color: color.text }}>
                                                            {client.shortName}
                                                        </span>
                                                        <div className="w-px h-3 bg-black/10 dark:bg-white/10" />
                                                        <span className="text-[10px] font-black text-gray-700 dark:text-white/90">
                                                            {roundedTotal}h
                                                        </span>
                                                    </div>
                                                </TooltipTrigger>
                                                <TooltipContent side="top" className="p-3 rounded-xl border border-white/20 backdrop-blur-xl bg-white/90 dark:bg-gray-900/95 shadow-2xl">
                                                    <div className="space-y-2">
                                                        <div className="flex items-center justify-between gap-4 border-b border-gray-100 dark:border-white/10 pb-1">
                                                            <span className="font-black text-sm text-gray-900 dark:text-white">{client.name}</span>
                                                            <Badge variant="secondary" className="text-[10px] font-bold">{client.count || 0} Tasks</Badge>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                                                            <div className="flex items-center justify-between text-[11px]">
                                                                <span className="text-gray-500">Task Hours:</span>
                                                                <span className="font-bold text-blue-500">{client.task?.toFixed(1) || '0.0'}h</span>
                                                            </div>
                                                            <div className="flex items-center justify-between text-[11px]">
                                                                <span className="text-gray-500">QC Hours:</span>
                                                                <span className="font-bold text-purple-500">{client.qc?.toFixed(1) || '0.0'}h</span>
                                                            </div>
                                                            <div className="col-span-2 pt-1 mt-1 border-t border-gray-100 dark:border-white/10 flex items-center justify-between text-[12px]">
                                                                <span className="font-bold text-gray-700 dark:text-gray-300">Total:</span>
                                                                <span className="font-black text-indigo-600 dark:text-indigo-400">{roundedTotal}h</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* === ROW 2: ACTIONS === */}
            <div
                className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between py-1.5 px-3 rounded-xl flex-shrink-0"
                style={Object.keys(glassStyle).length > 0 ? glassStyle : {
                    background: isDark ? "rgba(30, 30, 40, 0.6)" : "rgba(255, 255, 255, 0.7)",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)",
                    border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)",
                }}
            >
                {/* Left: Task Count + Filters */}
                <div className="flex items-center gap-3 flex-1 w-full sm:w-auto">

                    {/* Task count */}
                    <Badge variant="secondary" className="hidden sm:flex gap-1">
                        {quickFilter === 'all' ? displayMetrics.total : (showCompletedTasks ? displayMetrics.completed : displayMetrics.active)} tasks
                        {/* Note: This logic might need slight alignment with `quickFilter`. If `quickFilter` drives `displayTasks`, then `displayTasks` length calculation is harder because it's nested departments. */}
                    </Badge>

                    {/* Date Filter */}
                    <div className="hidden sm:flex items-center gap-2">
                        <Select value={dateFilter} onValueChange={setDateFilter}>
                            <SelectTrigger className="w-[130px] h-9 bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600">
                                <SelectValue placeholder="Date" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Time</SelectItem>
                                <SelectItem value="today">Today</SelectItem>
                                <SelectItem value="last7days">Last 7 Days</SelectItem>
                                <SelectItem value="month">This Month</SelectItem>
                                <SelectItem value="lastMonth">Last Month</SelectItem>
                                <SelectItem value="quarter">This Quarter</SelectItem>
                                <SelectItem value="lastQuarter">Last Quarter</SelectItem>
                                <SelectItem value="year">This Year</SelectItem>
                                <SelectItem value="custom">Custom Range</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* Custom Date Range Inputs */}
                        {dateFilter === "custom" && (
                            <div className="flex items-center gap-2">
                                <input
                                    type="date"
                                    value={customDateRange.from ? format(customDateRange.from, "yyyy-MM-dd") : ""}
                                    onChange={(e) => setCustomDateRange(prev => ({ ...prev, from: e.target.value ? new Date(e.target.value) : null }))}
                                    className="h-9 px-2 text-sm rounded-md border bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600"
                                />
                                <span className="text-gray-500 text-sm">to</span>
                                <input
                                    type="date"
                                    value={customDateRange.to ? format(customDateRange.to, "yyyy-MM-dd") : ""}
                                    onChange={(e) => setCustomDateRange(prev => ({ ...prev, to: e.target.value ? new Date(e.target.value) : null }))}
                                    className="h-9 px-2 text-sm rounded-md border bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600"
                                />
                            </div>
                        )}
                    </div>

                    {/* Quick Filter Badge */}
                    {quickFilter !== "all" && (
                        <Badge variant="outline" className="capitalize gap-1">
                            {quickFilter === "dueToday" ? "Due Today" :
                                quickFilter === "highPriority" ? "High Priority" :
                                    quickFilter === "inProgress" ? "In Progress" :
                                        quickFilter === "notStarted" ? "Not Started" :
                                            quickFilter === "onHold" ? "On Hold" :
                                                quickFilter}
                            <button
                                onClick={() => onQuickFilterChange?.("all")}
                                className="ml-1 hover:text-destructive text-lg leading-none"
                            >
                                ×
                            </button>
                        </Badge>
                    )}

                    {/* Client Filter Badge */}
                    {clientFilter !== "all" && (
                        <Badge variant="outline" className="capitalize gap-1 border-indigo-300 text-indigo-600 bg-indigo-50 dark:bg-indigo-900/30 dark:border-indigo-600 dark:text-indigo-300">
                            Client: {(() => {
                                if (clientFilter === "TRAINING") return "TRAINING";
                                if (clientFilter === "MGMT") return "MGMT";
                                const found = hourDistribution?.clientHours?.find(c => c.name === clientFilter);
                                return found?.shortName || getClientShortName(clientFilter);
                            })()}
                            <button
                                onClick={() => setClientFilter("all")}
                                className="ml-1 hover:text-destructive text-lg leading-none"
                            >
                                ×
                            </button>
                        </Badge>
                    )}

                    {/* Dedicated Client Dropdown */}
                    <div className="hidden sm:flex items-center">
                        <Select value={clientFilter} onValueChange={setClientFilter}>
                            <SelectTrigger className="w-[140px] h-9 bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-xs">
                                <SelectValue placeholder="All Clients" />
                            </SelectTrigger>
                            <SelectContent className="max-h-[300px]">
                                <SelectItem value="all">All Clients</SelectItem>
                                <SelectItem value="TRAINING">Training</SelectItem>
                                <SelectItem value="MGMT">Management</SelectItem>
                                {(currentUser?.userRole === 'Super' || currentUser?.userRole === 'Super Developer') && (
                                    <SelectItem value="IT">IT Support / Development</SelectItem>
                                )}
                                {allClientsList.map((client) => (
                                    <SelectItem key={client} value={client}>
                                        {client}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* ✅ NEW: Tasks per Client Toggle */}
                    <div className="hidden sm:flex items-center space-x-2 border-l pl-3 ml-2 border-gray-300 dark:border-gray-600">
                        <Switch
                            id="group-by-client"
                            checked={groupByClient}
                            onCheckedChange={setGroupByClient}
                        />
                        <Label htmlFor="group-by-client" className="text-sm cursor-pointer whitespace-nowrap">
                            Per Client
                        </Label>
                    </div>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center gap-2">
                    {/* Live / Completed Toggle - Hide if using Cards? Or keep as alternative?
                        User didn't ask to remove them, but "All Tasks" card might conflict if these buttons force state.
                        Logic: Clicking these buttons should probably set `quickFilter` to 'all' (if Live) or 'completed'.
                        But the existing logic was `setShowCompletedTasks`.
                        Let's update them to use `onQuickFilterChange` for consistency if possible, or leave as is.
                        Ideally, "Live" button maps to default view (Active), and "Completed" to Completed.
                        If "All Tasks" is selected, both or neither should be active?
                        Let's keep them functional but maybe visually reflect `quickFilter`.
                     */}
                    <div className="flex gap-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                        <Button
                            variant={showCompletedTasks === false ? "default" : "ghost"}
                            size="sm"
                            onClick={() => setShowCompletedTasks(false)}
                            className={cn(
                                "h-8 text-xs px-3",
                                showCompletedTasks === false
                                    ? "bg-blue-600 text-white hover:bg-blue-700"
                                    : "text-muted-foreground"
                            )}
                        >
                            Live ({displayMetrics.active})
                        </Button>
                        <Button
                            variant={showCompletedTasks === 'both' ? "default" : "ghost"}
                            size="sm"
                            onClick={() => {
                                setShowCompletedTasks('both');
                                onQuickFilterChange?.('all');
                            }}
                            className={cn(
                                "h-8 text-xs px-3",
                                showCompletedTasks === 'both'
                                    ? "bg-indigo-600 text-white hover:bg-indigo-700"
                                    : "text-muted-foreground"
                            )}
                        >
                            Both
                        </Button>
                        <Button
                            variant={showCompletedTasks === true ? "default" : "ghost"}
                            size="sm"
                            onClick={() => setShowCompletedTasks(true)}
                            className={cn(
                                "h-8 text-xs px-3",
                                showCompletedTasks === true
                                    ? "bg-green-600 text-white hover:bg-green-700"
                                    : "text-muted-foreground"
                            )}
                        >
                            Completed ({displayMetrics.completed})
                        </Button>
                    </div>

                    {/* View Mode Toggle */}
                    <div className="flex gap-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant={viewMode === "list" ? "default" : "ghost"}
                                        size="sm"
                                        onClick={() => setViewMode("list")}
                                        className={cn(
                                            "h-8 w-8 p-0",
                                            viewMode === "list"
                                                ? "bg-primary text-primary-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <LayoutList className="w-4 h-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>List View</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant={viewMode === "consolidated" ? "default" : "ghost"}
                                        size="sm"
                                        onClick={() => setViewMode("consolidated")}
                                        className={cn(
                                            "h-8 w-8 p-0",
                                            viewMode === "consolidated"
                                                ? "bg-primary text-primary-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <Rows3 className="w-4 h-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Consolidated View</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant={viewMode === "timeline" ? "default" : "ghost"}
                                        size="sm"
                                        onClick={() => setViewMode("timeline")}
                                        className={cn(
                                            "h-8 w-8 p-0",
                                            viewMode === "timeline"
                                                ? "bg-primary text-primary-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <CalendarClock className="w-4 h-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Gantt Timeline</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant={viewMode === "employee" ? "default" : "ghost"}
                                        size="sm"
                                        onClick={() => setViewMode("employee")}
                                        className={cn(
                                            "h-8 w-8 p-0",
                                            viewMode === "employee"
                                                ? "bg-primary text-primary-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <Users className="w-4 h-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Employee View</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                        {/* Live Sync Indicator */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className={cn(
                                        "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors",
                                        isConnected
                                            ? "bg-green-500/10 text-green-600 border-green-500/20"
                                            : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                                    )}>
                                        <span className="relative flex h-2 w-2">
                                            {isConnected && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>}
                                            <span className={cn(
                                                "relative inline-flex rounded-full h-2 w-2",
                                                isConnected ? "bg-green-500" : "bg-amber-500"
                                            )}></span>
                                        </span>
                                        <span className="hidden sm:inline">
                                            {isConnected ? "Live" : "Reconnecting..."}
                                        </span>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>{isConnected ? "Real-time sync active — updates appear instantly" : "Connection lost — attempting to reconnect..."}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* Manual Refresh */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={handleManualRefresh}
                                        disabled={loading}
                                        className={cn("h-9 w-9", loading && "animate-spin")}
                                    >
                                        <RefreshCw size={16} />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Refresh Tasks</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant={viewMode === "calendar" ? "default" : "ghost"}
                                        size="sm"
                                        onClick={() => setViewMode("calendar")}
                                        className={cn(
                                            "h-8 w-8 p-0",
                                            viewMode === "calendar"
                                                ? "bg-primary text-primary-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <Calendar className="w-4 h-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Calendar View</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant={viewMode === "activity" ? "default" : "ghost"}
                                        size="sm"
                                        onClick={() => setViewMode("activity")}
                                        className={cn(
                                            "h-8 w-8 p-0",
                                            viewMode === "activity"
                                                ? "bg-primary text-primary-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <Activity className="w-4 h-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Activity Feed</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>

                    {/* Refresh */}
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button variant="outline" size="icon" onClick={reLoad} disabled={loading} className="h-9 w-9">
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Refresh</TooltipContent>
                        </Tooltip>
                    </TooltipProvider>

                    {/* Add Task */}
                    {canAdd && (
                        <Button onClick={onAddTask} className="gap-2 h-9">
                            <Plus className="w-4 h-4" />
                            <span className="hidden sm:inline">Add Task</span>
                        </Button>
                    )}
                </div>
            </div>

            {/* === TASK LIST / TIMELINE === */}
            <div
                className="rounded-xl overflow-hidden flex-1 min-h-[420px] flex flex-col"
                style={Object.keys(glassStyle).length > 0 ? glassStyle : {
                    background: isDark ? "rgba(30, 30, 40, 0.6)" : "rgba(255, 255, 255, 0.7)",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)",
                    border: isDark ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(200, 200, 200, 0.3)",
                }}
            >
                {viewMode === "list" ? (
                    <TaskDataTable
                        data={displayTasks}
                        loading={loading}
                        reLoad={reLoad}
                        realTimeUserData={realTimeUserData}
                        setRealTimeUserData={setRealTimeUserData}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onComplete={onComplete}
                        onQuickClone={onQuickClone}
                        currentUser={currentUser}
                        permissions={permissions}
                        canEditCompleted={canEditCompleted}
                        quickFilter={quickFilter}
                        groupByClient={groupByClient}
                        onViewHistory={(task) => {
                            setHistoryTaskId(task._id);
                            setHistoryTaskName(task.project?.projectNumber || task.project?.projectName || 'Task');
                            setHistoryModalOpen(true);
                        }}
                        // Row click → Task Detail Drawer (rich read view)
                        onRowClick={setDetailTask}
                        // Shared search
                        searchTerm={searchTerm}
                        onSearchChange={onSearchChange}
                        // API Pagination
                        page={isCompletedView ? completedPage : activePage}
                        onPageChange={isCompletedView ? onCompletedPageChange : onActivePageChange}
                        limit={isCompletedView ? completedLimit : activeLimit}
                        onLimitChange={isCompletedView ? onCompletedLimitChange : onActiveLimitChange}
                        totalCount={isCompletedView ? completedTotalCount : activeTotalCount}
                        apiPagination={true}
                        fillHeight
                    />
                ) : viewMode === "consolidated" ? (
                    <TaskDataTable
                        data={displayTasks}
                        loading={loading}
                        reLoad={reLoad}
                        realTimeUserData={realTimeUserData}
                        setRealTimeUserData={setRealTimeUserData}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onComplete={onComplete}
                        onQuickClone={onQuickClone}
                        currentUser={currentUser}
                        permissions={permissions}
                        canEditCompleted={canEditCompleted}
                        quickFilter={quickFilter}
                        groupByClient={groupByClient}
                        onViewHistory={(task) => {
                            setHistoryTaskId(task._id);
                            setHistoryTaskName(task.project?.projectNumber || task.project?.projectName || 'Task');
                            setHistoryModalOpen(true);
                        }}
                        onRowClick={setDetailTask}
                        searchTerm={searchTerm}
                        onSearchChange={onSearchChange}
                        page={isCompletedView ? completedPage : activePage}
                        onPageChange={isCompletedView ? onCompletedPageChange : onActivePageChange}
                        limit={isCompletedView ? completedLimit : activeLimit}
                        onLimitChange={isCompletedView ? onCompletedLimitChange : onActiveLimitChange}
                        totalCount={isCompletedView ? completedTotalCount : activeTotalCount}
                        apiPagination={true}
                        fillHeight
                        compactMode={true}
                    />
                ) : viewMode === "employee" ? (
                    <EmployeeTaskView
                        tasks={[...flatTasks, ...flatCompletedTasks]}
                        loading={loading}
                        onEdit={onEdit}
                        currentUser={currentUser}
                    />
                ) : viewMode === "calendar" ? (
                    <TaskCalendarView
                        tasks={displayTasks}
                        loading={loading}
                        reLoad={reLoad}
                        onEdit={onEdit}
                        permissions={permissions}
                    />
                ) : viewMode === "activity" ? (
                    <TaskActivityFeed tasks={displayTasks} />
                ) : (
                    <TaskGanttView
                        tasks={showCompletedTasks === 'both' ? [...tasks, ...completedTasks] : showCompletedTasks ? completedTasks : tasks}
                        onEdit={onEdit}
                        onRowClick={setDetailTask}
                        clientFilter={clientFilter}
                        onClientFilterChange={setClientFilter}
                        allClientsList={allClientsList}
                        groupByClient={groupByClient}
                        onGroupByClientChange={setGroupByClient}
                        completedMode={showCompletedTasks}
                        currentUser={currentUser}
                        permissions={permissions}
                        canEditCompleted={canEditCompleted}
                        onDelete={onDelete}
                        onQuickClone={onQuickClone}
                        onViewHistory={(task) => {
                            setHistoryTaskId(task._id);
                            setHistoryTaskName(task.project?.projectNumber || task.project?.projectName || 'Task');
                            setHistoryModalOpen(true);
                        }}
                    />
                )}
            </div>

            {/* Task History Modal */}
            <TaskHistoryModal
                isOpen={historyModalOpen}
                onClose={() => setHistoryModalOpen(false)}
                taskId={historyTaskId}
                taskName={historyTaskName}
            />

            {/* Task Detail Drawer — rich employee-style read view */}
            <TaskDetailDrawer
                task={detailTask}
                isOpen={!!detailTask}
                onClose={() => setDetailTask(null)}
                currentUser={currentUser}
            />
        </div >
    );
}
