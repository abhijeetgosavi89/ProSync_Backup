"use client";
import React, { useMemo, useState, useRef, useCallback, useEffect } from "react";
import {
    addDays,
    subDays,
    addWeeks,
    subWeeks,
    addMonths,
    subMonths,
    format,
    isSameDay,
    isToday,
    startOfDay,
    endOfDay,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    eachDayOfInterval,
    differenceInCalendarDays,
    isValid,
    isWithinInterval
} from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "@/lib/utils";
import { getISTStartOfToday } from "@/app/utilities/globalFunctions";
import { getTaskHighlight, TASK_HIGHLIGHTS, GANTT_STICKY_DEFAULT, TaskHighlightLegend } from "./taskHighlight";
import {
    Pencil,
    Calendar,
    CalendarDays,
    CalendarRange,
    Clock,
    ChevronLeft,
    ChevronRight,
    Target,
    Users,
    Search,
    User,
    Maximize2,
    Minimize2,
    SlidersHorizontal,
    Building2,
    Check,
    RotateCcw,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    X
} from "lucide-react";

// Status badge styling
const STATUS_STYLES = {
    "In Progress": {
        bg: "bg-blue-50 dark:bg-blue-950/40",
        text: "text-blue-600 dark:text-blue-400",
        border: "border-blue-200 dark:border-blue-800",
        dot: "bg-blue-500"
    },
    "Completed": {
        bg: "bg-emerald-50 dark:bg-emerald-950/40",
        text: "text-emerald-700 dark:text-emerald-300",
        border: "border-emerald-200 dark:border-emerald-800",
        dot: "bg-emerald-500"
    },
    "On Hold": {
        bg: "bg-amber-50 dark:bg-amber-950/40",
        text: "text-amber-700 dark:text-amber-300",
        border: "border-amber-200 dark:border-amber-800",
        dot: "bg-amber-500"
    },
    "Not Started": {
        bg: "bg-slate-50 dark:bg-slate-800/60",
        text: "text-slate-600 dark:text-slate-300",
        border: "border-slate-200 dark:border-slate-700",
        dot: "bg-slate-400"
    },
    "Delivered": {
        bg: "bg-purple-50 dark:bg-purple-950/40",
        text: "text-purple-700 dark:text-purple-300",
        border: "border-purple-200 dark:border-purple-800",
        dot: "bg-purple-500"
    }
};

// Priority badge styling
const PRIORITY_STYLES = {
    "Urgent": { bg: "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800" },
    "High": { bg: "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800" },
    "Medium": { bg: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800" },
    "Normal": { bg: "bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-800/60" },
    "Low": { bg: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800" },
};

// Definition of all toggleable columns
const ALL_COLUMNS = [
    { id: "edit", label: "# (Action)", width: 40, defaultVisible: true },
    { id: "project", label: "Project", width: 210, defaultVisible: true },
    { id: "type", label: "Type", width: 80, defaultVisible: true },
    { id: "priority", label: "Priority", width: 80, defaultVisible: true },
    { id: "status", label: "Status", width: 95, defaultVisible: true },
    { id: "orderType", label: "Order Type", width: 110, defaultVisible: true },
    { id: "timeline", label: "Timeline", width: 115, defaultVisible: true },
    { id: "coordinators", label: "Coordinators", width: 125, defaultVisible: true },
    { id: "hours", label: "Hours", width: 80, defaultVisible: true },
    { id: "employee", label: "Employee", width: 185, defaultVisible: true },
];

const TaskGanttView = ({
    tasks = [],
    onEdit,
    onRowClick,
    clientFilter = "all",
    onClientFilterChange,
    allClientsList = [],
    groupByClient = false,
    onGroupByClientChange,
    currentUser,
    permissions,
}) => {
    // View mode: 'month' (default), 'week', 'day'
    const [viewMode, setViewMode] = useState("month");
    const [currentDate, setCurrentDate] = useState(new Date());

    // Search and Grouping
    const [localClientFilter, setLocalClientFilter] = useState(clientFilter);
    const [localGroupByClient, setLocalGroupByClient] = useState(groupByClient);
    const [searchQuery, setSearchQuery] = useState("");

    // Live update flash state for Gantt rows
    const [flashingTaskId, setFlashingTaskId] = useState(null);

    useEffect(() => {
        const handleLiveUpdate = (e) => {
            const taskId = e.detail?.data?._id;
            if (taskId && e.detail?.eventType !== 'task_deleted') {
                setFlashingTaskId(String(taskId));
                setTimeout(() => {
                    setFlashingTaskId(null);
                }, 2000);
            }
        };
        window.addEventListener('task-live-update', handleLiveUpdate);
        return () => window.removeEventListener('task-live-update', handleLiveUpdate);
    }, []);

    // Column Chooser state with localStorage persistence
    const [visibleColumns, setVisibleColumns] = useState({
        edit: true,
        project: true,
        type: true,
        priority: true,
        status: true,
        orderType: true,
        timeline: true,
        coordinators: true,
        hours: true,
        employee: true,
    });

    useEffect(() => {
        try {
            const saved = localStorage.getItem("prosync_gantt_columns_v1");
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && typeof parsed === "object") {
                    setVisibleColumns(prev => ({ ...prev, ...parsed }));
                }
            }
        } catch (e) {
            // Ignore storage read error
        }
    }, []);

    const toggleColumn = (colId) => {
        setVisibleColumns(prev => {
            const updated = { ...prev, [colId]: !prev[colId] };
            try {
                localStorage.setItem("prosync_gantt_columns_v1", JSON.stringify(updated));
            } catch (e) {}
            return updated;
        });
    };

    const resetColumnsToDefault = () => {
        const defaults = {
            edit: true,
            project: true,
            type: true,
            priority: true,
            status: true,
            orderType: true,
            timeline: true,
            coordinators: true,
            hours: true,
            employee: true,
        };
        setVisibleColumns(defaults);
        try {
            localStorage.setItem("prosync_gantt_columns_v1", JSON.stringify(defaults));
        } catch (e) {}
    };

    const showAllColumns = () => {
        const allOn = {};
        ALL_COLUMNS.forEach(c => { allOn[c.id] = true; });
        setVisibleColumns(allOn);
        try {
            localStorage.setItem("prosync_gantt_columns_v1", JSON.stringify(allOn));
        } catch (e) {}
    };

    // Calculate dynamic sticky left offsets for all visible columns
    const columnOffsets = useMemo(() => {
        const offsets = {};
        let currentLeft = 0;
        let lastId = null;
        let firstId = null;

        ALL_COLUMNS.forEach(col => {
            if (visibleColumns[col.id]) {
                offsets[col.id] = currentLeft;
                currentLeft += col.width;
                if (!firstId) firstId = col.id;
                lastId = col.id;
            }
        });

        return {
            offsets,
            totalFrozenWidth: currentLeft,
            lastVisibleId: lastId,
            firstVisibleId: firstId,
            visibleCount: Object.values(visibleColumns).filter(Boolean).length
        };
    }, [visibleColumns]);

    // UI state
    const [columnChooserOpen, setColumnChooserOpen] = useState(false);
    const [density, setDensity] = useState(() => {
        if (typeof window !== "undefined") {
            return localStorage.getItem("prosync_gantt_density") || "compact";
        }
        return "compact";
    });
    const handleToggleDensity = useCallback(() => {
        setDensity(prev => {
            const next = prev === "compact" ? "comfortable" : "compact";
            try {
                localStorage.setItem("prosync_gantt_density", next);
            } catch (e) {}
            return next;
        });
    }, []);
    const [hoveredRowId, setHoveredRowId] = useState(null);

    // Sort state: key ('project' | 'type' | 'priority' | 'status' | 'orderType' | 'timeline' | 'coordinators' | 'hours' | 'employee') | null
    // direction: 'asc' | 'desc' | null
    const [sortConfig, setSortConfig] = useState({ key: null, direction: null });

    const handleSort = useCallback((columnKey) => {
        setSortConfig(prev => {
            if (prev.key !== columnKey) {
                return { key: columnKey, direction: "asc" };
            }
            if (prev.direction === "asc") {
                return { key: columnKey, direction: "desc" };
            }
            return { key: null, direction: null };
        });
    }, []);

    const renderSortIcon = useCallback((columnKey) => {
        const isSorted = sortConfig.key === columnKey;
        if (isSorted && sortConfig.direction === "asc") {
            return <ArrowUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
        }
        if (isSorted && sortConfig.direction === "desc") {
            return <ArrowDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
        }
        return <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />;
    }, [sortConfig]);

    // Dynamic header height measurement for sticky client header positioning
    const theadRef = useRef(null);
    const [theadHeight, setTheadHeight] = useState(48);

    useEffect(() => {
        if (!theadRef.current) return;
        const measure = () => {
            const h = theadRef.current?.getBoundingClientRect().height;
            if (h && h > 0) {
                setTheadHeight(Math.round(h));
            }
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(theadRef.current);
        return () => ro.disconnect();
    }, []);

    // Keep local client filter synchronized with parent prop
    const effectiveClientFilter = clientFilter !== undefined ? clientFilter : localClientFilter;
    const effectiveGroupByClient = groupByClient !== undefined ? groupByClient : localGroupByClient;

    const handleGroupByClientChange = (val) => {
        setLocalGroupByClient(val);
        onGroupByClientChange?.(val);
    };

    // Calculate active date interval based on view mode
    const dateRange = useMemo(() => {
        if (viewMode === "day") {
            const start = startOfDay(currentDate);
            const end = endOfDay(currentDate);
            return { start, end, days: [start] };
        } else if (viewMode === "week") {
            const start = startOfWeek(currentDate, { weekStartsOn: 0 }); // Sunday start
            const end = endOfWeek(currentDate, { weekStartsOn: 0 });
            return { start, end, days: eachDayOfInterval({ start, end }) };
        } else {
            // "month" view
            const start = startOfMonth(currentDate);
            const end = endOfMonth(currentDate);
            return { start, end, days: eachDayOfInterval({ start, end }) };
        }
    }, [currentDate, viewMode]);

    // Navigation handlers
    const navigatePrev = () => {
        if (viewMode === "day") {
            setCurrentDate(prev => subDays(prev, 1));
        } else if (viewMode === "week") {
            setCurrentDate(prev => subWeeks(prev, 1));
        } else {
            setCurrentDate(prev => subMonths(prev, 1));
        }
    };

    const navigateNext = () => {
        if (viewMode === "day") {
            setCurrentDate(prev => addDays(prev, 1));
        } else if (viewMode === "week") {
            setCurrentDate(prev => addWeeks(prev, 1));
        } else {
            setCurrentDate(prev => addMonths(prev, 1));
        }
    };

    const goToToday = () => {
        setCurrentDate(new Date());
    };

    // Extract flat list of raw tasks
    const flatTasks = useMemo(() => {
        if (!tasks) return [];
        return Array.isArray(tasks) ? tasks.flatMap(t => t.tasks ? t.tasks : t) : [];
    }, [tasks]);

    // Categorization helpers
    // Same "today" as the List view so row colours match exactly.
    const todayIST = useMemo(() => getISTStartOfToday(), []);

    const isTaskTraining = useCallback((t) => {
        const pType = (t.project?.projectType || "").toLowerCase();
        const sType = (t.scheduleType || "").toLowerCase();
        const num = (t.project?.projectNumber || "").toUpperCase();
        return pType === "training" || sType === "training" || num.startsWith("TRAIN-");
    }, []);

    const isTaskManagement = useCallback((t) => {
        if (isTaskTraining(t)) return false;
        const pType = (t.project?.projectType || "").toLowerCase();
        const sType = (t.scheduleType || "").toLowerCase();
        return pType === "management" || pType === "general" || sType === "management";
    }, [isTaskTraining]);

    const isTaskIT = useCallback((t) => {
        const pType = (t.project?.projectType || "").toLowerCase();
        const sType = (t.scheduleType || "").toLowerCase();
        const num = (t.project?.projectNumber || "").toUpperCase();
        return pType === "it" || sType === "it" || num.startsWith("IT-") || t.isITTask === true || t.project?.isITProject === true;
    }, []);

    // Accurate Client Name Extractor
    const getTaskClientName = useCallback((task) => {
        if (!task) return "";
        if (isTaskTraining(task)) return "TRAINING";
        if (isTaskIT(task)) return "IT";
        if (isTaskManagement(task)) return "MGMT";
        return (
            task.project?.clientName ||
            task.clientName ||
            task.project?.client?.name ||
            ""
        ).trim();
    }, [isTaskTraining, isTaskIT, isTaskManagement]);

    // Apply Client Filter and Search Query
    const filteredTasks = useMemo(() => {
        return flatTasks.filter(task => {
            // 1. Client Filter ("Per Client" filter accurate matching)
            if (effectiveClientFilter !== "all") {
                const cName = getTaskClientName(task);
                const isTrain = isTaskTraining(task);
                const isMgmt = isTaskManagement(task);
                const isIt = isTaskIT(task);

                if (effectiveClientFilter === "TRAINING") {
                    if (!isTrain) return false;
                } else if (effectiveClientFilter === "MGMT") {
                    if (!isMgmt) return false;
                } else if (effectiveClientFilter === "IT") {
                    if (!isIt) return false;
                } else {
                    if (isTrain || isMgmt || isIt) return false;
                    if (cName.toLowerCase() !== effectiveClientFilter.trim().toLowerCase()) {
                        return false;
                    }
                }
            }

            // 2. Search Query
            if (searchQuery && searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const pName = (task.project?.projectName || "").toLowerCase();
                const pNum = (task.project?.projectNumber || "").toLowerCase();
                const cName = getTaskClientName(task).toLowerCase();
                const oType = Array.isArray(task.orderType)
                    ? task.orderType.join(" ").toLowerCase()
                    : String(task.orderType || "").toLowerCase();
                const empNames = (task.employee || []).map(e => (e.name || "").toLowerCase()).join(" ");

                const matches = pName.includes(q) || pNum.includes(q) || cName.includes(q) || oType.includes(q) || empNames.includes(q);
                if (!matches) return false;
            }

            return true;
        });
    }, [
        flatTasks,
        effectiveClientFilter,
        searchQuery,
        getTaskClientName,
        isTaskTraining,
        isTaskManagement,
        isTaskIT
    ]);

    // Build flattened table rows: EACH EMPLOYEE GETS A SEPARATE ROW
    // If effectiveGroupByClient is active, tasks are grouped under client headers!
    const tableData = useMemo(() => {
        let tasksToProcess = [...filteredTasks];

        // Priority weighting map for sort
        const priorityWeights = { urgent: 4, high: 3, normal: 2, medium: 2, low: 1 };

        const compareTasks = (a, b) => {
            if (!sortConfig.key || !sortConfig.direction) return 0;
            const dir = sortConfig.direction === "asc" ? 1 : -1;

            switch (sortConfig.key) {
                case "project": {
                    const nameA = (a.project?.projectName || a.projectName || a.project?.projectNumber || "").toLowerCase();
                    const nameB = (b.project?.projectName || b.projectName || b.project?.projectNumber || "").toLowerCase();
                    return nameA.localeCompare(nameB) * dir;
                }
                case "type": {
                    const tA = (a.project?.projectType || a.scheduleType || "").toLowerCase();
                    const tB = (b.project?.projectType || b.scheduleType || "").toLowerCase();
                    return tA.localeCompare(tB) * dir;
                }
                case "priority": {
                    const wA = priorityWeights[(a.priority || "normal").toLowerCase()] || 0;
                    const wB = priorityWeights[(b.priority || "normal").toLowerCase()] || 0;
                    return (wA - wB) * dir;
                }
                case "status": {
                    const sA = (a.status || "").toLowerCase();
                    const sB = (b.status || "").toLowerCase();
                    return sA.localeCompare(sB) * dir;
                }
                case "orderType": {
                    const otA = (Array.isArray(a.orderType) ? a.orderType.join(" ") : String(a.orderType || "")).toLowerCase();
                    const otB = (Array.isArray(b.orderType) ? b.orderType.join(" ") : String(b.orderType || "")).toLowerCase();
                    return otA.localeCompare(otB) * dir;
                }
                case "timeline": {
                    const dateA = a.dueDateByClient ? new Date(a.dueDateByClient).getTime() : a.dueDate ? new Date(a.dueDate).getTime() : 0;
                    const dateB = b.dueDateByClient ? new Date(b.dueDateByClient).getTime() : b.dueDate ? new Date(b.dueDate).getTime() : 0;
                    return (dateA - dateB) * dir;
                }
                case "coordinators": {
                    const cA = (a.coordinators || []).map(c => c.name || "").join(" ").toLowerCase();
                    const cB = (b.coordinators || []).map(c => c.name || "").join(" ").toLowerCase();
                    return cA.localeCompare(cB) * dir;
                }
                case "hours": {
                    const hA = (parseFloat(a.draftingHours) || 0) + (parseFloat(a.qcHours) || 0);
                    const hB = (parseFloat(b.draftingHours) || 0) + (parseFloat(b.qcHours) || 0);
                    return (hA - hB) * dir;
                }
                case "employee": {
                    const empA = (a.employee?.[0]?.name || "").toLowerCase();
                    const empB = (b.employee?.[0]?.name || "").toLowerCase();
                    return empA.localeCompare(empB) * dir;
                }
                default:
                    return 0;
            }
        };

        // Sort tasks: if grouping by client, group by client first then sort within each group
        if (effectiveGroupByClient) {
            tasksToProcess.sort((a, b) => {
                const cA = getTaskClientName(a);
                const cB = getTaskClientName(b);
                if (cA !== cB) return cA.localeCompare(cB);
                if (sortConfig.key && sortConfig.direction) {
                    const cmp = compareTasks(a, b);
                    if (cmp !== 0) return cmp;
                }
                return (a.project?.projectName || "").localeCompare(b.project?.projectName || "");
            });
        } else if (sortConfig.key && sortConfig.direction) {
            tasksToProcess.sort(compareTasks);
        }

        const items = [];
        let currentClient = null;

        tasksToProcess.forEach(task => {
            const clientName = getTaskClientName(task) || "Other Projects";
            const employees = task.employee || [];

            const dueDate = task.dueDateByClient ? new Date(task.dueDateByClient) : task.dueDate ? new Date(task.dueDate) : null;
            const assignedDate = task.assignedDate ? new Date(task.assignedDate) : null;
            const originalDueDate = task.originalDueDate ? new Date(task.originalDueDate) : null;
            const totalHours = (parseFloat(task.draftingHours) || 0) + (parseFloat(task.qcHours) || 0);

            // Group Header if "Per Client" is ON
            if (effectiveGroupByClient && clientName !== currentClient) {
                items.push({
                    type: "clientHeader",
                    id: `client_header_${clientName}`,
                    clientName
                });
                currentClient = clientName;
            }

            if (employees.length === 0) {
                items.push({
                    type: "row",
                    rowId: `${task._id || Math.random()}_unassigned`,
                    task,
                    employee: null,
                    employeeIndex: 0,
                    employeeCount: 1,
                    isFirstEmployee: true,
                    dueDate,
                    assignedDate,
                    originalDueDate,
                    totalHours,
                    clientName
                });
            } else {
                employees.forEach((emp, empIdx) => {
                    items.push({
                        type: "row",
                        rowId: `${task._id || Math.random()}_${emp._id || empIdx}`,
                        task,
                        employee: emp,
                        employeeIndex: empIdx,
                        employeeCount: employees.length,
                        isFirstEmployee: empIdx === 0,
                        dueDate,
                        assignedDate,
                        originalDueDate,
                        totalHours,
                        clientName
                    });
                });
            }
        });

        return items;
    }, [filteredTasks, effectiveGroupByClient, getTaskClientName, sortConfig]);

    // Extract only standard task rows from tableData
    const taskRowsOnly = useMemo(() => {
        return tableData.filter(item => item.type === "row");
    }, [tableData]);

    // Group rows by client for multi-tbody sticky header architecture
    const clientSections = useMemo(() => {
        if (!effectiveGroupByClient) {
            return [{
                clientName: null,
                tasksCount: 0,
                totalHours: 0,
                rows: tableData.filter(item => item.type === "row")
            }];
        }

        const sections = [];
        let currentSection = null;

        tableData.forEach(item => {
            if (item.type === "clientHeader") {
                currentSection = {
                    clientName: item.clientName,
                    rows: []
                };
                sections.push(currentSection);
            } else if (item.type === "row") {
                if (!currentSection) {
                    currentSection = {
                        clientName: item.clientName || "Other Projects",
                        rows: []
                    };
                    sections.push(currentSection);
                }
                currentSection.rows.push(item);
            }
        });

        return sections.map(sec => {
            const uniqueTaskIds = new Set(sec.rows.map(r => r.task?._id).filter(Boolean));
            const totalHours = Math.round(
                sec.rows
                    .filter(r => r.isFirstEmployee)
                    .reduce((sum, r) => sum + (r.totalHours || 0), 0) * 10
            ) / 10;

            return {
                ...sec,
                tasksCount: uniqueTaskIds.size,
                totalHours
            };
        });
    }, [tableData, effectiveGroupByClient]);

    // Extract hours for a specific employee row on a specific day
    const getRowHoursForDay = useCallback((row, day) => {
        const { task, employee } = row;
        if (!day) return { hours: 0, qcHours: 0, total: 0, hasLogs: false };

        let totalH = 0;
        let totalQcH = 0;
        let hasLogs = false;

        if (employee) {
            // Check employee's specific workLogs
            const workLogs = employee.workLogs || [];
            if (Array.isArray(workLogs) && workLogs.length > 0) {
                workLogs.forEach(log => {
                    if (!log || !log.date) return;
                    const logDate = new Date(log.date);
                    if (isValid(logDate) && isSameDay(logDate, day)) {
                        totalH += parseFloat(log.hours) || 0;
                        totalQcH += parseFloat(log.qcHours) || 0;
                        hasLogs = true;
                    }
                });
            }

            // Also check actualHourLogs if matching employee
            const actualLogs = task.actualHourLogs || [];
            if (Array.isArray(actualLogs) && actualLogs.length > 0) {
                actualLogs.forEach(log => {
                    if (!log || !log.date) return;
                    const logDate = new Date(log.date);
                    const matchesEmp = String(log.loggedBy) === String(employee._id) || log.loggedByName === employee.name;
                    if (matchesEmp && isValid(logDate) && isSameDay(logDate, day)) {
                        totalH += parseFloat(log.hours) || 0;
                        hasLogs = true;
                    }
                });
            }
        } else {
            // Unassigned task: check if any work logs exist on task for this day
            const actualLogs = task.actualHourLogs || [];
            if (Array.isArray(actualLogs) && actualLogs.length > 0) {
                actualLogs.forEach(log => {
                    if (!log || !log.date) return;
                    const logDate = new Date(log.date);
                    if (isValid(logDate) && isSameDay(logDate, day)) {
                        totalH += parseFloat(log.hours) || 0;
                        hasLogs = true;
                    }
                });
            }
        }

        return {
            hours: totalH,
            qcHours: totalQcH,
            total: Math.round((totalH + totalQcH) * 10) / 10,
            hasLogs
        };
    }, []);

    // Calculate Daily Totals for the bottom summary row across all visible rows
    const dailyTotals = useMemo(() => {
        return dateRange.days.map(day => {
            let sum = 0;
            taskRowsOnly.forEach(row => {
                const info = getRowHoursForDay(row, day);
                sum += info.total;
            });
            return Math.round(sum * 10) / 10;
        });
    }, [dateRange.days, taskRowsOnly, getRowHoursForDay]);

    // Total hours in current view
    const totalHoursInView = useMemo(() => {
        return Math.round(dailyTotals.reduce((a, b) => a + b, 0) * 10) / 10;
    }, [dailyTotals]);

    // Tasks that have at least one day booked in current view
    const bookedTasksCount = useMemo(() => {
        const taskBookedSet = new Set();
        taskRowsOnly.forEach(row => {
            dateRange.days.forEach(day => {
                const info = getRowHoursForDay(row, day);
                if (info.total > 0 && row.task?._id) {
                    taskBookedSet.add(String(row.task._id));
                }
            });
        });
        return taskBookedSet.size;
    }, [taskRowsOnly, dateRange.days, getRowHoursForDay]);

    // Format period title
    const periodTitle = useMemo(() => {
        if (viewMode === "day") {
            return format(currentDate, "EEEE, MMMM d, yyyy");
        } else if (viewMode === "week") {
            return `${format(dateRange.start, "MMM d")} - ${format(dateRange.end, "MMM d, yyyy")}`;
        } else {
            return format(currentDate, "MMMM yyyy");
        }
    }, [currentDate, viewMode, dateRange]);

    // Row density styling
    const rowHeightClass = density === "compact" ? "h-10 py-1" : "h-14 py-2";

    // Day column width
    const dayColWidthClass = viewMode === "month" ? "min-w-[46px] w-[46px]" : viewMode === "week" ? "min-w-[100px] w-[100px]" : "min-w-[140px] w-[140px]";

    return (
        <div className="w-full flex flex-col gap-1 flex-1 min-h-0 h-full overflow-hidden">
            {/* Top Toolbar (Clean Single-Row Layout without redundant filter row) */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2.5 py-1.5 px-3 rounded-xl bg-white/90 dark:bg-gray-900/90 backdrop-blur-md border border-border shadow-xs flex-shrink-0">
                {/* Left: Navigation & Period */}
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 border border-border/50">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={navigatePrev}
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title="Previous Period"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <span className="text-xs font-black px-2.5 text-foreground select-none min-w-[125px] text-center">
                            {periodTitle}
                        </span>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={navigateNext}
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title="Next Period"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={goToToday}
                        className="h-8 text-xs font-semibold px-3 bg-background border-border hover:bg-muted"
                    >
                        Today
                    </Button>

                    {/* Booked Tasks Badge */}
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                        <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                        <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                            {bookedTasksCount} of {filteredTasks.length} booked
                        </span>
                    </div>

                    {/* "Per Client" Grouping Switch */}
                    <div className="flex items-center gap-2 pl-2 border-l border-border">
                        <Switch
                            id="gantt-per-client"
                            checked={effectiveGroupByClient}
                            onCheckedChange={handleGroupByClientChange}
                        />
                        <Label htmlFor="gantt-per-client" className="text-xs font-semibold cursor-pointer select-none">
                            Per Client
                        </Label>
                    </div>

                    {/* Active Sort Indicator */}
                    {sortConfig.key && (
                        <div className="flex items-center gap-1.5 pl-2 border-l border-border">
                            <button
                                onClick={() => setSortConfig({ key: null, direction: null })}
                                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900 transition-colors cursor-pointer shadow-xs"
                                title="Click to clear sorting"
                            >
                                <span>Sorted: <strong className="capitalize">{sortConfig.key}</strong> ({sortConfig.direction === "asc" ? "↑ Asc" : "↓ Desc"})</span>
                                <X className="w-3 h-3 text-blue-600 dark:text-blue-400 opacity-70 hover:opacity-100" />
                            </button>
                        </div>
                    )}
                </div>

                {/* Right: Search, Column Chooser, Views & Density */}
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Search Input */}
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            placeholder="Search project, employee..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 pl-8 pr-3 text-xs w-[190px] bg-background border-border"
                        />
                    </div>

                    {/* View Mode Switcher (Day / Week / Month) */}
                    <div className="flex items-center gap-0.5 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg border border-border/50">
                        <Button
                            variant={viewMode === "day" ? "default" : "ghost"}
                            size="sm"
                            onClick={() => setViewMode("day")}
                            className={cn(
                                "h-7 px-2.5 text-xs font-semibold gap-1",
                                viewMode === "day"
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Clock className="w-3.5 h-3.5" />
                            Day
                        </Button>
                        <Button
                            variant={viewMode === "week" ? "default" : "ghost"}
                            size="sm"
                            onClick={() => setViewMode("week")}
                            className={cn(
                                "h-7 px-2.5 text-xs font-semibold gap-1",
                                viewMode === "week"
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <CalendarDays className="w-3.5 h-3.5" />
                            Week
                        </Button>
                        <Button
                            variant={viewMode === "month" ? "default" : "ghost"}
                            size="sm"
                            onClick={() => setViewMode("month")}
                            className={cn(
                                "h-7 px-2.5 text-xs font-semibold gap-1",
                                viewMode === "month"
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Calendar className="w-3.5 h-3.5" />
                            Month
                        </Button>
                    </div>

                    {/* ✅ COLUMN CHOOSER POPOVER */}
                    <Popover open={columnChooserOpen} onOpenChange={setColumnChooserOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs font-semibold gap-1.5 px-2.5 bg-background border-border"
                                title="Customize Columns"
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
                                <span>Columns</span>
                                <Badge variant="secondary" className="h-4 px-1 text-[10px] ml-0.5">
                                    {columnOffsets.visibleCount}
                                </Badge>
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-56 p-3 space-y-2.5" align="end">
                            <div className="flex items-center justify-between border-b border-border pb-2">
                                <span className="text-xs font-black text-foreground">Visible Columns</span>
                                <div className="flex items-center gap-1">
                                    <Button
                                        variant="ghost"
                                        size="xs"
                                        onClick={showAllColumns}
                                        className="h-6 px-1.5 text-[10px] font-bold text-indigo-600 hover:text-indigo-700"
                                    >
                                        All
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="xs"
                                        onClick={resetColumnsToDefault}
                                        className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                                        title="Reset Defaults"
                                    >
                                        <RotateCcw className="w-2.5 h-2.5" />
                                    </Button>
                                </div>
                            </div>

                            <div className="flex flex-col gap-1 max-h-[280px] overflow-y-auto pr-1">
                                {ALL_COLUMNS.map(col => {
                                    const isChecked = !!visibleColumns[col.id];
                                    return (
                                        <label
                                            key={col.id}
                                            className="flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-muted/50 cursor-pointer text-xs font-medium select-none transition-colors"
                                        >
                                            <span className={cn(isChecked ? "text-foreground font-bold" : "text-muted-foreground")}>
                                                {col.label}
                                            </span>
                                            <Checkbox
                                                checked={isChecked}
                                                onCheckedChange={() => toggleColumn(col.id)}
                                                className="h-4 w-4"
                                            />
                                        </label>
                                    );
                                })}
                            </div>
                        </PopoverContent>
                    </Popover>

                    {/* Density Toggle */}
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleToggleDensity}
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        title={density === "compact" ? "Switch to Comfortable Mode" : "Switch to Compact Mode"}
                    >
                        {density === "compact" ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                    </Button>
                </div>
            </div>

            {/* Main Unified Table Container with Dynamic Frozen Columns */}
            <div className="w-full border rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-border shadow-md flex-1 min-h-0 flex flex-col">
                <div className="w-full overflow-auto flex-1 min-h-0 relative">
                    <table className="border-separate border-spacing-0 w-full text-left">
                        {/* Table Header with Dynamic Sticky Left Columns */}
                        <thead ref={theadRef}>
                            <tr className="border-b bg-gray-100 dark:bg-gray-800">
                                {/* FROZEN 1: Row / Edit */}
                                {visibleColumns.edit && (
                                    <th
                                        style={{ left: columnOffsets.offsets.edit }}
                                        className={cn(
                                            "sticky top-0 z-40 w-10 min-w-[40px] max-w-[40px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center",
                                            "edit" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                    >
                                        <span className="text-[10px] font-bold text-muted-foreground uppercase">#</span>
                                    </th>
                                )}

                                {/* FROZEN 2: Project Column */}
                                {visibleColumns.project && (
                                    <th
                                        style={{ left: columnOffsets.offsets.project }}
                                        onClick={() => handleSort("project")}
                                        className={cn(
                                            "sticky top-0 z-40 w-52 min-w-[210px] max-w-[210px] p-2.5 bg-gray-100 dark:bg-gray-800 border-b border-r border-border cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "project" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Project"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "project" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Project
                                            </span>
                                            <div className="flex items-center gap-1">
                                                {renderSortIcon("project")}
                                                {searchQuery && (
                                                    <span className="w-2 h-2 rounded-full bg-blue-500" title="Search Filter Active" />
                                                )}
                                            </div>
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 3: Type Column Header */}
                                {visibleColumns.type && (
                                    <th
                                        style={{ left: columnOffsets.offsets.type }}
                                        onClick={() => handleSort("type")}
                                        className={cn(
                                            "sticky top-0 z-40 w-20 min-w-[80px] max-w-[80px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "type" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Type"
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "type" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Type
                                            </span>
                                            {renderSortIcon("type")}
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 4: Priority Column Header */}
                                {visibleColumns.priority && (
                                    <th
                                        style={{ left: columnOffsets.offsets.priority }}
                                        onClick={() => handleSort("priority")}
                                        className={cn(
                                            "sticky top-0 z-40 w-20 min-w-[80px] max-w-[80px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "priority" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Priority (Urgent → Low)"
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "priority" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Priority
                                            </span>
                                            {renderSortIcon("priority")}
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 5: Status Column Header */}
                                {visibleColumns.status && (
                                    <th
                                        style={{ left: columnOffsets.offsets.status }}
                                        onClick={() => handleSort("status")}
                                        className={cn(
                                            "sticky top-0 z-40 w-24 min-w-[95px] max-w-[95px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "status" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Status"
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "status" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Status
                                            </span>
                                            {renderSortIcon("status")}
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 6: Order Type Column Header */}
                                {visibleColumns.orderType && (
                                    <th
                                        style={{ left: columnOffsets.offsets.orderType }}
                                        onClick={() => handleSort("orderType")}
                                        className={cn(
                                            "sticky top-0 z-40 w-28 min-w-[110px] max-w-[110px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "orderType" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Order Type"
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "orderType" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Order Type
                                            </span>
                                            {renderSortIcon("orderType")}
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 7: Timeline Column Header */}
                                {visibleColumns.timeline && (
                                    <th
                                        style={{ left: columnOffsets.offsets.timeline }}
                                        onClick={() => handleSort("timeline")}
                                        className={cn(
                                            "sticky top-0 z-40 w-28 min-w-[115px] max-w-[115px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "timeline" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Due Date"
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "timeline" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Timeline
                                            </span>
                                            {renderSortIcon("timeline")}
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 8: Coordinators Column Header */}
                                {visibleColumns.coordinators && (
                                    <th
                                        style={{ left: columnOffsets.offsets.coordinators }}
                                        onClick={() => handleSort("coordinators")}
                                        className={cn(
                                            "sticky top-0 z-40 w-32 min-w-[125px] max-w-[125px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "coordinators" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Coordinator"
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "coordinators" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Coordinators
                                            </span>
                                            {renderSortIcon("coordinators")}
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 9: Task Hours Column Header */}
                                {visibleColumns.hours && (
                                    <th
                                        style={{ left: columnOffsets.offsets.hours }}
                                        onClick={() => handleSort("hours")}
                                        className={cn(
                                            "sticky top-0 z-40 w-20 min-w-[80px] max-w-[80px] p-2 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "hours" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Hours"
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "hours" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Hours
                                            </span>
                                            {renderSortIcon("hours")}
                                        </div>
                                    </th>
                                )}

                                {/* FROZEN 10: EMPLOYEE (Centered Alignment) */}
                                {visibleColumns.employee && (
                                    <th
                                        style={{ left: columnOffsets.offsets.employee }}
                                        onClick={() => handleSort("employee")}
                                        className={cn(
                                            "sticky top-0 z-40 w-48 min-w-[185px] max-w-[185px] p-2.5 bg-gray-100 dark:bg-gray-800 border-b border-r border-border text-center cursor-pointer select-none hover:bg-gray-200/70 dark:hover:bg-gray-700/70 transition-colors group",
                                            "employee" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                        )}
                                        title="Click to sort by Employee"
                                    >
                                        <div className="flex items-center justify-center gap-1.5">
                                            <span className={cn(
                                                "text-[11px] font-bold uppercase tracking-wider transition-colors",
                                                sortConfig.key === "employee" ? "text-blue-600 dark:text-blue-400 font-extrabold" : "text-muted-foreground group-hover:text-foreground"
                                            )}>
                                                Employee
                                            </span>
                                            {renderSortIcon("employee")}
                                        </div>
                                    </th>
                                )}

                                {/* TIMELINE GRID DATE HEADERS */}
                                {dateRange.days.map((day, dIdx) => {
                                    const isDayToday = isToday(day);
                                    const isWeekend = day.getDay() === 0 || day.getDay() === 6;

                                    return (
                                        <th
                                            key={dIdx}
                                            className={cn(
                                                "sticky top-0 z-30 p-2 text-center border-b border-r border-border transition-colors",
                                                dayColWidthClass,
                                                isDayToday
                                                    ? "bg-blue-100 dark:bg-blue-950 border-x-2 border-blue-500"
                                                    : isWeekend
                                                        ? "bg-slate-200 dark:bg-slate-800"
                                                        : "bg-gray-50 dark:bg-gray-900"
                                            )}
                                        >
                                            <div className="flex flex-col items-center justify-center">
                                                {/* SLEEK TODAY BADGE (Replaced old red flag) */}
                                                {isDayToday && (
                                                    <div className="flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-blue-600 text-white uppercase tracking-wider -mt-1 mb-0.5 shadow-xs">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping shrink-0" />
                                                        Today
                                                    </div>
                                                )}
                                                <span className={cn(
                                                    "text-[10px] font-bold uppercase tracking-wider",
                                                    isDayToday ? "text-blue-600 dark:text-blue-400 font-black" : "text-muted-foreground"
                                                )}>
                                                    {format(day, "EEE")}
                                                </span>
                                                <span className={cn(
                                                    "text-sm font-black leading-tight",
                                                    isDayToday ? "text-blue-600 dark:text-blue-300" : "text-foreground"
                                                )}>
                                                    {format(day, "d")}
                                                </span>
                                            </div>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>

                        {/* Table Body (Grouped by Client with Multi-Tbody Native Sticky Headers) */}
                        {taskRowsOnly.length === 0 ? (
                            <tbody className="divide-y divide-border">
                                <tr>
                                    <td colSpan={columnOffsets.visibleCount + dateRange.days.length} className="text-center py-16 text-muted-foreground">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <CalendarRange className="w-10 h-10 opacity-40 text-muted-foreground" />
                                            <p className="font-semibold text-sm">No tasks found for the selected filters</p>
                                            <p className="text-xs text-muted-foreground">Try adjusting search or changing date range</p>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        ) : (
                            clientSections.map((section, sIdx) => {
                                const hasClientHeader = Boolean(effectiveGroupByClient && section.clientName);
                                return (
                                    <tbody key={section.clientName || `section_${sIdx}`} className="divide-y divide-border">
                                        {hasClientHeader && (
                                            <tr className="border-y border-indigo-200 dark:border-indigo-800">
                                                {/* FROZEN CLIENT HEADER CELLS: Individual sticky cells matching each visible column */}
                                                {ALL_COLUMNS.map(col => {
                                                    if (!visibleColumns[col.id]) return null;
                                                    const isLast = col.id === columnOffsets.lastVisibleId;
                                                    const leftOffset = columnOffsets.offsets[col.id];

                                                    return (
                                                        <td
                                                            key={col.id}
                                                            style={{
                                                                top: `${theadHeight}px`,
                                                                left: leftOffset,
                                                                width: col.width,
                                                                minWidth: col.width,
                                                                maxWidth: col.width
                                                            }}
                                                            className={cn(
                                                                "sticky z-35 py-2 px-2.5 bg-indigo-50 dark:bg-indigo-950 border-b border-indigo-200 dark:border-indigo-800 transition-colors",
                                                                isLast && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]",
                                                                !isLast && "border-r border-indigo-100/50 dark:border-indigo-900/30"
                                                            )}
                                                        >
                                                            {col.id === "edit" && (
                                                                <div className="flex items-center justify-center">
                                                                    <span className="p-1 rounded-md bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 shadow-xs">
                                                                        <Building2 className="w-3.5 h-3.5" />
                                                                    </span>
                                                                </div>
                                                            )}
                                                            {col.id === "project" && (
                                                                <div className="flex items-center gap-1.5 min-w-0 overflow-visible relative">
                                                                    <span
                                                                        className="text-xs font-black text-indigo-950 dark:text-indigo-100 whitespace-nowrap tracking-wide"
                                                                        title={section.clientName}
                                                                    >
                                                                        {section.clientName}
                                                                    </span>
                                                                    {!visibleColumns.employee && (
                                                                        <Badge variant="secondary" className="text-[10px] font-bold px-1.5 py-0 h-4 shrink-0 bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shadow-xs">
                                                                            {section.tasksCount} {section.tasksCount === 1 ? "task" : "tasks"}
                                                                        </Badge>
                                                                    )}
                                                                </div>
                                                            )}
                                                            {col.id === "hours" && section.totalHours > 0 && (
                                                                <div className="flex items-center justify-center">
                                                                    <Badge variant="outline" className="text-[10px] font-bold px-1.5 py-0 h-4 bg-white dark:bg-gray-900 text-muted-foreground border-indigo-200 dark:border-indigo-800">
                                                                        {section.totalHours}h
                                                                    </Badge>
                                                                </div>
                                                            )}
                                                            {col.id === "employee" && (
                                                                <div className="flex items-center justify-center">
                                                                    <Badge variant="secondary" className="text-[10px] font-bold px-1.5 py-0 h-4 bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shadow-xs">
                                                                        {section.tasksCount} {section.tasksCount === 1 ? "task" : "tasks"}
                                                                    </Badge>
                                                                </div>
                                                            )}
                                                        </td>
                                                    );
                                                })}

                                                {/* TIMELINE CLIENT HEADER CELL: Stays pinned at top: theadHeight, but with z-10 so it slides UNDER frozen cells during horizontal scroll */}
                                                <td
                                                    colSpan={dateRange.days.length}
                                                    style={{
                                                        top: `${theadHeight}px`
                                                    }}
                                                    className="sticky z-10 py-2 px-3 bg-indigo-50/40 dark:bg-indigo-950/20 border-b border-indigo-200/50 dark:border-indigo-800/40"
                                                >
                                                    <div className="h-4" />
                                                </td>
                                            </tr>
                                        )}

                                        {/* Task Rows inside this client section */}
                                        {section.rows.map((row) => {
                                            const {
                                                rowId,
                                                task,
                                                employee,
                                                isFirstEmployee,
                                                dueDate,
                                                assignedDate,
                                                totalHours
                                            } = row;

                                    const isRowHovered = hoveredRowId === rowId;
                                    const statusStyle = STATUS_STYLES[task.draftingStatus] || STATUS_STYLES["Not Started"];
                                    const priorityStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES["Normal"];
                                    // Row colour — same rules as the List view (overdue, on hold, extended, due today, not started).
                                    const hl = TASK_HIGHLIGHTS[getTaskHighlight(task, todayIST)] || null;
                                    const stickyBg = hl ? hl.sticky : GANTT_STICKY_DEFAULT;

                                    // Extract order type badges
                                    const orderTypes = Array.isArray(task.orderType)
                                        ? task.orderType
                                        : task.project?.orderType
                                            ? (Array.isArray(task.project.orderType) ? task.project.orderType : [task.project.orderType])
                                            : [task.orderType || "General"];

                                    return (
                                        <tr
                                            key={rowId}
                                            className={cn(
                                                "transition-colors group",
                                                isRowHovered ? "bg-indigo-50/40 dark:bg-indigo-950/20" : "hover:bg-muted/30",
                                                flashingTaskId === String(task?._id) && "ring-2 ring-green-400 bg-green-50/80 dark:bg-green-900/40 transition-all duration-500"
                                            )}
                                            onMouseEnter={() => setHoveredRowId(rowId)}
                                            onMouseLeave={() => setHoveredRowId(null)}
                                        >
                                            {/* FROZEN 1: Edit Pencil */}
                                            {visibleColumns.edit && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.edit }}
                                                    className={cn(
                                                        "sticky z-20 w-10 min-w-[40px] max-w-[40px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "edit" === columnOffsets.firstVisibleId && hl.edge,
                                                        "edit" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="h-7 w-7 text-blue-600 hover:bg-blue-100/60 dark:hover:bg-blue-900/40"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            onEdit?.(task);
                                                                        }}
                                                                    >
                                                                        <Pencil className="h-3.5 w-3.5" />
                                                                    </Button>
                                                                </TooltipTrigger>
                                                                <TooltipContent>Edit Task</TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    ) : (
                                                        <span className="text-[11px] text-gray-300 dark:text-gray-600">↳</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 2: Project Info */}
                                            {visibleColumns.project && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.project }}
                                                    className={cn(
                                                        "sticky z-20 w-52 min-w-[210px] max-w-[210px] p-2.5 transition-colors border-b border-r border-border",
                                                        rowHeightClass,
                                                        stickyBg,
                                                        hl && "project" === columnOffsets.firstVisibleId && hl.edge,
                                                        "project" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <div className="flex flex-col min-w-0">
                                                            <span
                                                                className="text-xs font-black text-foreground truncate cursor-pointer hover:text-blue-600 transition-colors"
                                                                title={task.project?.projectName || "Task"}
                                                                onClick={() => onRowClick?.(task)}
                                                            >
                                                                {task.project?.projectName || "No Project Name"}
                                                            </span>
                                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                                <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 truncate">
                                                                    {task.project?.projectNumber || "N/A"}
                                                                </span>
                                                                <span className="text-[10px] text-muted-foreground truncate">
                                                                    • {getTaskClientName(task) || "Unknown"}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-1 pl-2">
                                                            <span className="text-muted-foreground/50 text-xs">└</span>
                                                            <span className="text-[10px] font-medium text-muted-foreground truncate">
                                                                {task.project?.projectNumber}
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 3: Type */}
                                            {visibleColumns.type && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.type }}
                                                    className={cn(
                                                        "sticky z-20 w-20 min-w-[80px] max-w-[80px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "type" === columnOffsets.firstVisibleId && hl.edge,
                                                        "type" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        task.taskType === "Revision" || (task.revisionNumber && task.revisionNumber > 0) ? (
                                                            <div className="flex flex-col items-center">
                                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300">
                                                                    Rev{task.revisionNumber || 1}
                                                                </span>
                                                                <span className="text-[9px] text-red-600 dark:text-red-400 font-medium truncate max-w-[75px]">
                                                                    {task.revisionCategory || "RWK by CO"}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-border bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                                                                New
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600 text-xs">-</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 4: Priority */}
                                            {visibleColumns.priority && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.priority }}
                                                    className={cn(
                                                        "sticky z-20 w-20 min-w-[80px] max-w-[80px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "priority" === columnOffsets.firstVisibleId && hl.edge,
                                                        "priority" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold border", priorityStyle.bg)}>
                                                            {task.priority || "Normal"}
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600 text-xs">-</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 5: Status */}
                                            {visibleColumns.status && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.status }}
                                                    className={cn(
                                                        "sticky z-20 w-24 min-w-[95px] max-w-[95px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "status" === columnOffsets.firstVisibleId && hl.edge,
                                                        "status" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold border inline-block whitespace-nowrap", statusStyle.bg, statusStyle.text, statusStyle.border)}>
                                                            {task.draftingStatus || "In Progress"}
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600 text-xs">-</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 6: Order Type */}
                                            {visibleColumns.orderType && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.orderType }}
                                                    className={cn(
                                                        "sticky z-20 w-28 min-w-[110px] max-w-[110px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "orderType" === columnOffsets.firstVisibleId && hl.edge,
                                                        "orderType" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <div className="flex flex-wrap gap-1 justify-center">
                                                            {orderTypes.slice(0, 1).map((ot, i) => (
                                                                <span
                                                                    key={i}
                                                                    className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50/80 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 truncate max-w-[100px]"
                                                                    title={ot}
                                                                >
                                                                    {ot}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600 text-xs">-</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 7: Timeline */}
                                            {visibleColumns.timeline && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.timeline }}
                                                    className={cn(
                                                        "sticky z-20 w-28 min-w-[115px] max-w-[115px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "timeline" === columnOffsets.firstVisibleId && hl.edge,
                                                        "timeline" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <div className="flex flex-col text-[10px] leading-tight">
                                                            <div className="flex items-center justify-between text-muted-foreground">
                                                                <span>Assign:</span>
                                                                <span className="font-semibold text-foreground">
                                                                    {assignedDate && isValid(assignedDate) ? format(assignedDate, "MMM dd") : "N/A"}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center justify-between mt-0.5">
                                                                <span className="text-muted-foreground">Due:</span>
                                                                <span className={cn(
                                                                    "font-bold",
                                                                    dueDate && isValid(dueDate) && differenceInCalendarDays(dueDate, new Date()) < 0 && task.draftingStatus !== "Completed"
                                                                        ? "text-red-600 dark:text-red-400"
                                                                        : "text-amber-600 dark:text-amber-400"
                                                                )}>
                                                                    {dueDate && isValid(dueDate) ? format(dueDate, "MMM dd") : "N/A"}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600 text-xs">-</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 8: Coordinators */}
                                            {visibleColumns.coordinators && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.coordinators }}
                                                    className={cn(
                                                        "sticky z-20 w-32 min-w-[125px] max-w-[125px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "coordinators" === columnOffsets.firstVisibleId && hl.edge,
                                                        "coordinators" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <span className="text-[11px] font-medium text-gray-700 dark:text-gray-300 truncate block max-w-[115px]" title={(task.coordinatorsList || []).join(", ") || "-"}>
                                                            {(task.coordinatorsList && task.coordinatorsList.length > 0)
                                                                ? task.coordinatorsList.join(", ")
                                                                : "-"}
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600 text-xs">-</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 9: Task Hours (WITH HOVER SHOWING DRAFTING & QC HOURS) */}
                                            {visibleColumns.hours && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.hours }}
                                                    className={cn(
                                                        "sticky z-20 w-20 min-w-[80px] max-w-[80px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "hours" === columnOffsets.firstVisibleId && hl.edge,
                                                        "hours" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {isFirstEmployee ? (
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <div className="flex items-center justify-center gap-1 cursor-pointer">
                                                                        <span className="px-1.5 py-0.5 rounded text-[11px] font-black bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200">
                                                                            {totalHours}h
                                                                        </span>
                                                                        <span className="text-green-500 font-bold text-xs">✔</span>
                                                                    </div>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="top" className="p-2.5 text-xs bg-popover border border-border shadow-md rounded-lg space-y-1.5 min-w-[150px]">
                                                                    <div className="font-black text-foreground border-b border-border pb-1">
                                                                        Hours Breakdown
                                                                    </div>
                                                                    <div className="flex items-center justify-between gap-4 text-muted-foreground">
                                                                        <span>Drafting Hrs:</span>
                                                                        <span className="font-bold text-foreground">{task.draftingHours || 0}h</span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between gap-4 text-muted-foreground">
                                                                        <span>QC Hrs:</span>
                                                                        <span className="font-bold text-foreground">{task.qcHours || 0}h</span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between gap-4 pt-1 border-t border-border font-black text-indigo-600 dark:text-indigo-400">
                                                                        <span>Total:</span>
                                                                        <span>{totalHours}h</span>
                                                                    </div>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600 text-xs">-</span>
                                                    )}
                                                </td>
                                            )}

                                            {/* FROZEN 10: EMPLOYEE (CENTER ALIGNED) */}
                                            {visibleColumns.employee && (
                                                <td
                                                    style={{ left: columnOffsets.offsets.employee }}
                                                    className={cn(
                                                        "sticky z-20 w-48 min-w-[185px] max-w-[185px] p-2 transition-colors border-b border-r border-border text-center",
                                                        stickyBg,
                                                        hl && "employee" === columnOffsets.firstVisibleId && hl.edge,
                                                        "employee" === columnOffsets.lastVisibleId && "border-r-2 border-border shadow-[5px_0_12px_-3px_rgba(0,0,0,0.18)]"
                                                    )}
                                                >
                                                    {employee ? (
                                                        <div className="flex items-center justify-center gap-2 min-w-0">
                                                            <div
                                                                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-black shrink-0 shadow-xs ring-1 ring-white dark:ring-gray-800"
                                                                style={{ backgroundColor: employee.color || "#6366F1" }}
                                                            >
                                                                {employee.initial || employee.name?.charAt(0) || "U"}
                                                            </div>
                                                            <div className="flex flex-col min-w-0 text-left">
                                                                <span className="text-xs font-bold text-foreground truncate max-w-[120px]" title={employee.name}>
                                                                    {employee.name || "Employee"}
                                                                </span>
                                                                <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                                                                    {employee.workType || "Designer"}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs italic text-muted-foreground/60">
                                                            unassigned
                                                        </span>
                                                    )}
                                                </td>
                                            )}

                                            {/* TIMELINE GRID CELLS */}
                                            {dateRange.days.map((day, dIdx) => {
                                                const dayHours = getRowHoursForDay(row, day);
                                                const isDayToday = isToday(day);
                                                const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                                                const isTaskDueDay = dueDate && isValid(dueDate) && isSameDay(dueDate, day);

                                                return (
                                                    <td
                                                        key={dIdx}
                                                        className={cn(
                                                            "p-1 text-center border-b border-r border-border transition-colors relative",
                                                            dayColWidthClass,
                                                            hl && hl.cell,
                                                            isDayToday && "bg-blue-50/40 dark:bg-blue-900/10 border-x-2 border-blue-500",
                                                            isWeekend && !isDayToday && "bg-muted/10 dark:bg-gray-800/10",
                                                            isTaskDueDay && "border-t-2 border-t-rose-400 dark:border-t-rose-500"
                                                        )}
                                                    >
                                                        {/* SLEEK DUE DATE MILESTONE INDICATOR */}
                                                        {isTaskDueDay && (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <div className="absolute top-1 right-1 z-10">
                                                                            <span className="relative flex h-2 w-2 items-center justify-center">
                                                                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                                                                <span className="relative inline-flex rounded-full h-2 w-2 bg-gradient-to-r from-rose-500 to-amber-500 shadow-xs ring-1 ring-white dark:ring-gray-900"></span>
                                                                            </span>
                                                                        </div>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent side="top" className="text-xs font-semibold">
                                                                        🎯 Milestone: Due Date ({format(dueDate, "MMM dd, yyyy")})
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        )}

                                                        {/* Hours Badge if Logged for this Employee on this Day */}
                                                        {dayHours.total > 0 ? (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <div className="inline-flex items-center justify-center px-2 py-1 rounded-md text-xs font-black shadow-xs cursor-default transition-transform hover:scale-105 bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700">
                                                                            {dayHours.total}
                                                                        </div>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent side="top" className="p-2 text-xs space-y-1">
                                                                        <div className="font-bold text-foreground">
                                                                            {employee ? employee.name : "Task"}
                                                                        </div>
                                                                        <div className="text-muted-foreground">
                                                                            {format(day, "EEE, MMM d, yyyy")}
                                                                        </div>
                                                                        <div className="border-t border-border pt-1 flex gap-2">
                                                                            <span>Drafting: <b>{dayHours.hours}h</b></span>
                                                                            {dayHours.qcHours > 0 && (
                                                                                <span>QC: <b>{dayHours.qcHours}h</b></span>
                                                                            )}
                                                                        </div>
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        ) : isTaskDueDay ? (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 cursor-default">
                                                                            ◈ Due
                                                                        </span>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent side="top" className="text-xs">
                                                                        Due Date: {format(dueDate, "MMM dd, yyyy")}
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        ) : (
                                                            <span className="text-gray-300 dark:text-gray-700 text-xs select-none">
                                                                ·
                                                            </span>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        );
                    })
                )}

                        {/* STICKY FOOTER: DAILY TOTAL (BOOKED) */}
                        <tfoot>
                            <tr className="border-t-2 border-border shadow-md">
                                {/* Left Frozen Columns Colspan Footer */}
                                {columnOffsets.visibleCount > 0 && (
                                    <td
                                        colSpan={columnOffsets.visibleCount}
                                        style={{ width: columnOffsets.totalFrozenWidth }}
                                        className="sticky bottom-0 left-0 z-40 p-2.5 bg-gray-100 dark:bg-gray-800 border-t-2 border-b border-r-2 border-border shadow-[5px_-4px_10px_-2px_rgba(0,0,0,0.12)]"
                                    >
                                        <div className="flex items-center justify-between px-2">
                                            <div className="flex items-center gap-2">
                                                <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                                <span className="font-black text-xs uppercase tracking-wider text-gray-900 dark:text-gray-100">
                                                    DAILY TOTAL (BOOKED)
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs text-muted-foreground font-medium">In view:</span>
                                                <Badge variant="outline" className="font-black text-xs text-indigo-700 dark:text-indigo-300 bg-white dark:bg-gray-900 border-indigo-200 dark:border-indigo-800">
                                                    {totalHoursInView}h
                                                </Badge>
                                            </div>
                                        </div>
                                    </td>
                                )}

                                {/* Timeline Grid Footer Cells: Sum per day across all tasks */}
                                {dateRange.days.map((day, dIdx) => {
                                    const totalForDay = dailyTotals[dIdx] || 0;
                                    const isDayToday = isToday(day);

                                    return (
                                        <td
                                            key={dIdx}
                                            className={cn(
                                                "sticky bottom-0 z-30 p-1.5 text-center border-t-2 border-b border-r border-border bg-gray-100 dark:bg-gray-800 shadow-[0_-4px_6px_-2px_rgba(0,0,0,0.08)]",
                                                dayColWidthClass,
                                                isDayToday && "border-x-2 border-blue-500 bg-blue-100 dark:bg-blue-950"
                                            )}
                                        >
                                            {totalForDay > 0 ? (
                                                <span className="inline-block px-1.5 py-0.5 rounded font-black text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800">
                                                    {totalForDay}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-gray-400 dark:text-gray-600 font-medium select-none">
                                                    -
                                                </span>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        </tfoot>
                    </table>
                </div>

                {/* Bottom Status Bar */}
                <div className="w-full flex items-center justify-between py-1.5 px-4 bg-muted/50 dark:bg-gray-800/60 border-t border-border text-xs text-muted-foreground flex-wrap gap-2 flex-shrink-0 select-none">
                    <div className="flex items-center gap-3">
                        <span>{filteredTasks.length} tasks</span>
                        <span>•</span>
                        <span>{taskRowsOnly.length} assignments</span>
                        <span>•</span>
                        <span className="font-semibold text-foreground">{totalHoursInView} hrs in view</span>
                    </div>

                    {/* Legend — row colours match the List view */}
                    <div className="flex items-center gap-4 flex-wrap">
                        <TaskHighlightLegend />
                        <span className="h-3 w-px bg-border" aria-hidden />
                        <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                            <span>In Progress</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                            <span>Completed</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                            </span>
                            <span>Due Date Milestone</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TaskGanttView;
