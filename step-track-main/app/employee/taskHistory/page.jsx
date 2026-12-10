"use client";

/**
 * TaskHistory - Full task history page with search, filters, and detailed view
 * 
 * Features:
 * - All tasks assigned to employee (view-only)
 * - Search by project name/client
 * - Filter by status, priority, date range
 * - Sort options
 * - Mini cards with expand to detail modal
 * - Professional design with animations
 */

import { PostCall } from "@/app/assets/apicall";
import isAuth from "@/components/hooksandhoc/IsAuth";
import { useEffect, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardBody,
    CardHeader,
    Button,
    Input,
    Select,
    SelectItem,
    Chip,
    Progress,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Spinner,
    Pagination,
} from "@heroui/react";
import {
    Search,
    Filter,
    ArrowLeft,
    Calendar,
    Clock,
    AlertCircle,
    CheckCircle,
    Users,
    FileText,
    Target,
    BarChart3,
    Activity,
    Timer,
    AlertTriangle,
    User,
    RefreshCw,
    MapPin,
    FolderOpen,
    Flag,
    Building,
    ExternalLink,
    Package,
    Zap,
    Shield,
    X,
    ChevronDown,
    SortAsc,
    SortDesc,
    TrendingUp,
} from "lucide-react";
import Link from "next/link";
import MiniTaskCard from "../components/MiniTaskCard";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { subDays } from "date-fns";
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
    PieChart,
    Pie,
    Cell,
} from "recharts";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

function TaskHistory() {
    const user = useSelector((state) => state.user.user);
    const [allTasks, setAllTasks] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    // Filters
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [priorityFilter, setPriorityFilter] = useState("all");
    const [dateRangeFilter, setDateRangeFilter] = useState("all");
    const [sortBy, setSortBy] = useState("date_desc");

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 20;

    // Modal
    const [selectedTask, setSelectedTask] = useState(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [detailActiveTab, setDetailActiveTab] = useState("overview");
    const [timeLogUserFilter, setTimeLogUserFilter] = useState("all");
    const [errorUserFilter, setErrorUserFilter] = useState("all");

    // Collapsible Analytics Section
    const [showAnalytics, setShowAnalytics] = useState(false);

    // Calendar View
    const [viewMode, setViewMode] = useState("grid");          // "grid" | "calendar"
    const [calendarDate, setCalendarDate] = useState(new Date()); // anchors the displayed period
    const [calendarView, setCalendarView] = useState("month"); // "day" | "week" | "month" | "year"
    const [selectedCalendarDay, setSelectedCalendarDay] = useState(null); // "YYYY-MM-DD"
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

    useEffect(() => {
        fetchAllTasks();
    }, []);

    const fetchAllTasks = async () => {
        try {
            setIsLoading(true);
            setError(null);

            // Fetch all tasks for this user
            const res = await PostCall(
                "user-recent-tasks",
                { userId: user._id, limit: 1000 },
                user.token
            );

            if (res.status === 200) {
                setAllTasks(res.data.tasks || []);
            } else {
                setError("Failed to load tasks");
            }
        } catch (err) {
            console.error("Error fetching tasks:", err);
            setError("Failed to load tasks");
        } finally {
            setIsLoading(false);
        }
    };
    // Filter and sort tasks
    const filteredTasks = useMemo(() => {
        let result = [...allTasks];

        // Search filter
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter(task =>
                task.project?.projectName?.toLowerCase().includes(query) ||
                task.project?.clientName?.toLowerCase().includes(query) ||
                task.project?.projectNumber?.toLowerCase().includes(query)
            );
        }

        // Status filter
        if (statusFilter !== "all") {
            result = result.filter(task => task.draftingStatus === statusFilter);
        }

        // Priority filter
        if (priorityFilter !== "all") {
            result = result.filter(task => task.priority === priorityFilter);
        }

        // Date range filter
        if (dateRangeFilter !== "all") {
            const today = new Date();
            today.setHours(23, 59, 59, 999);
            
            result = result.filter(task => {
                if (!task.assignedDate) return false;
                const taskDate = new Date(task.assignedDate);
                
                if (dateRangeFilter === "week") {
                    const oneWeekAgo = new Date();
                    oneWeekAgo.setDate(today.getDate() - 7);
                    oneWeekAgo.setHours(0, 0, 0, 0);
                    return taskDate >= oneWeekAgo && taskDate <= today;
                }
                
                if (dateRangeFilter === "month") {
                    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
                    startOfMonth.setHours(0, 0, 0, 0);
                    return taskDate >= startOfMonth && taskDate <= today;
                }
                
                if (dateRangeFilter === "last_month") {
                    const startOfLastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                    startOfLastMonth.setHours(0, 0, 0, 0);
                    const endOfLastMonth = new Date(today.getFullYear(), today.getMonth(), 0);
                    endOfLastMonth.setHours(23, 59, 59, 999);
                    return taskDate >= startOfLastMonth && taskDate <= endOfLastMonth;
                }
                
                return true;
            });
        }

        // Sort
        result.sort((a, b) => {
            switch (sortBy) {
                case "date_desc":
                    return new Date(b.assignedDate) - new Date(a.assignedDate);
                case "date_asc":
                    return new Date(a.assignedDate) - new Date(b.assignedDate);
                case "priority":
                    const priorityOrder = { High: 0, Medium: 1, Low: 2 };
                    return (priorityOrder[a.priority] || 3) - (priorityOrder[b.priority] || 3);
                case "progress":
                    return (b.completionPercentage || 0) - (a.completionPercentage || 0);
                case "name":
                    return (a.project?.projectName || "").localeCompare(b.project?.projectName || "");
                default:
                    return 0;
            }
        });

        return result;
    }, [allTasks, searchQuery, statusFilter, priorityFilter, dateRangeFilter, sortBy]);

    // Pagination
    const totalPages = Math.ceil(filteredTasks.length / itemsPerPage);
    const paginatedTasks = filteredTasks.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    // Stats (reactive to filtered tasks)
    const stats = useMemo(() => ({
        total: filteredTasks.length,
        completed: filteredTasks.filter(t => t.draftingStatus === "Completed").length,
        inProgress: filteredTasks.filter(t => t.draftingStatus === "In Progress").length,
        overdue: filteredTasks.filter(t => t.isOverdue).length,
    }), [filteredTasks]);

    // Collapsible Analytics Calculations
    const analyticStats = useMemo(() => {
        let totalHours = 0;
        let totalQcHours = 0;
        let totalErrors = 0;
        let totalTasksWithErrors = 0;
        
        filteredTasks.forEach(task => {
            totalHours += task.userHours || 0;
            totalQcHours += task.userQcHours || 0;
            totalErrors += task.userErrorCount || 0;
            if (task.userErrorCount > 0) {
                totalTasksWithErrors += 1;
            }
        });
        
        const accuracy = totalHours > 0 
            ? Math.max(0, 100 - (totalErrors / totalHours) * 10).toFixed(1)
            : "100.0";
            
        return {
            totalHours: totalHours.toFixed(1),
            totalQcHours: totalQcHours.toFixed(1),
            totalErrors,
            accuracy,
            errorFreePercentage: filteredTasks.length > 0
                ? ((1 - totalTasksWithErrors / filteredTasks.length) * 100).toFixed(1)
                : "100.0"
        };
    }, [filteredTasks]);

    const aggregatedData = useMemo(() => {
        const groups = {};
        
        filteredTasks.forEach(task => {
            const member = task.teamMembers?.find(m => m._id?.toString() === user?._id?.toString());
            const logs = member?.workLogs || [];
            
            logs.forEach(log => {
                if (!log.date) return;
                const logDate = new Date(log.date);
                
                const today = new Date();
                if (dateRangeFilter === "week") {
                    const oneWeekAgo = new Date();
                    oneWeekAgo.setDate(today.getDate() - 7);
                    oneWeekAgo.setHours(0,0,0,0);
                    if (logDate < oneWeekAgo) return;
                } else if (dateRangeFilter === "month") {
                    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
                    if (logDate < startOfMonth) return;
                } else if (dateRangeFilter === "last_month") {
                    const startOfLastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                    const endOfLastMonth = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999);
                    if (logDate < startOfLastMonth || logDate > endOfLastMonth) return;
                }
                
                let key = "";
                if (dateRangeFilter === "week") {
                    key = logDate.toLocaleDateString("en-US", { weekday: "short" });
                } else if (dateRangeFilter === "month" || dateRangeFilter === "last_month") {
                    key = logDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                } else {
                    key = logDate.toLocaleDateString("en-US", { year: "numeric", month: "short" });
                }
                
                if (!groups[key]) {
                    groups[key] = { name: key, drafting: 0, qc: 0, total: 0, dateObj: logDate };
                }
                groups[key].drafting += parseFloat(log.hours) || 0;
                groups[key].qc += parseFloat(log.qcHours) || 0;
                groups[key].total += (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);
            });
        });
        
        return Object.values(groups).sort((a, b) => a.dateObj - b.dateObj);
    }, [filteredTasks, dateRangeFilter, user?._id]);

    const taskTypeData = useMemo(() => {
        const types = {};
        filteredTasks.forEach(task => {
            const type = task.taskType || "Other";
            const hours = task.userHours || 0;
            if (hours > 0) {
                if (!types[type]) {
                    types[type] = { name: type, value: 0 };
                }
                types[type].value += hours;
            }
        });
        return Object.values(types);
    }, [filteredTasks]);

    // Modal hours and errors breakdowns
    const allDailyLogs = useMemo(() => {
        if (!selectedTask?.teamMembers) return [];
        const logs = [];
        selectedTask.teamMembers.forEach(member => {
            const workLogs = member.workLogs || [];
            workLogs.forEach(log => {
                if ((parseFloat(log.hours) || 0) > 0 || (parseFloat(log.qcHours) || 0) > 0) {
                    logs.push({
                        date: new Date(log.date),
                        employeeId: member._id,
                        name: member.name,
                        initial: member.initial,
                        color: member.color,
                        role: member.workType,
                        hours: parseFloat(log.hours) || 0,
                        qcHours: parseFloat(log.qcHours) || 0,
                    });
                }
            });
        });
        return logs.sort((a, b) => b.date - a.date);
    }, [selectedTask]);

    const filteredDailyLogs = useMemo(() => {
        if (timeLogUserFilter === "all") return allDailyLogs;
        return allDailyLogs.filter(log => log.employeeId?.toString() === timeLogUserFilter.toString());
    }, [allDailyLogs, timeLogUserFilter]);

    const allTeamErrors = useMemo(() => {
        if (!selectedTask?.teamMembers) return [];
        const errorsList = [];
        selectedTask.teamMembers.forEach(member => {
            const memberErrors = member.errors || [];
            memberErrors.forEach(err => {
                errorsList.push({
                    ...err,
                    employeeId: member._id,
                    employeeName: member.name,
                    employeeColor: member.color,
                    employeeInitial: member.initial,
                    employeeRole: member.workType
                });
            });
        });
        return errorsList.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
    }, [selectedTask]);

    const filteredTeamErrors = useMemo(() => {
        if (errorUserFilter === "all") return allTeamErrors;
        return allTeamErrors.filter(err => err.employeeId?.toString() === errorUserFilter.toString());
    }, [allTeamErrors, errorUserFilter]);

    const handleViewDetails = (task) => {
        setSelectedTask(task);
        setDetailActiveTab("overview");
        setTimeLogUserFilter("all");
        setErrorUserFilter("all");
        setIsDetailOpen(true);
    };

    const clearFilters = () => {
        setSearchQuery("");
        setStatusFilter("all");
        setPriorityFilter("all");
        setDateRangeFilter("all");
        setSortBy("date_desc");
        setCurrentPage(1);
    };

    // ─── Calendar Data ──────────────────────────────────────────────────────
    // Build a day-keyed map: { "YYYY-MM-DD": [{ taskId, projectName, hours, qcHours, ... }] }
    const calendarData = useMemo(() => {
        const dayMap = {};
        allTasks.forEach(task => {
            const member = task.teamMembers?.find(m => m._id?.toString() === user?._id?.toString());
            if (!member) return;
            (member.workLogs || []).forEach(log => {
                if (!log.date) return;
                const h = parseFloat(log.hours) || 0;
                const q = parseFloat(log.qcHours) || 0;
                if (h === 0 && q === 0) return;
                const d = new Date(log.date);
                const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                if (!dayMap[key]) dayMap[key] = { entries: [], totalHours: 0, totalQcHours: 0 };
                dayMap[key].entries.push({
                    taskId: task._id,
                    projectName: task.project?.projectName,
                    projectNumber: task.project?.projectNumber,
                    clientName: task.project?.clientName,
                    taskType: task.taskType,
                    draftingStatus: task.draftingStatus,
                    priority: task.priority,
                    color: member.color,
                    hours: h,
                    qcHours: q,
                    totalHours: h + q,
                });
                dayMap[key].totalHours += h;
                dayMap[key].totalQcHours += q;
            });
        });
        return dayMap;
    }, [allTasks, user?._id]);

    // Navigate forward/backward in calendar
    const navigateCalendar = (dir) => {
        const d = new Date(calendarDate);
        if (calendarView === "day")   d.setDate(d.getDate() + dir);
        if (calendarView === "week")  d.setDate(d.getDate() + dir * 7);
        if (calendarView === "month") d.setMonth(d.getMonth() + dir);
        if (calendarView === "year")  d.setFullYear(d.getFullYear() + dir);
        setCalendarDate(d);
        setSelectedCalendarDay(null);
    };

    const goToToday = () => {
        setCalendarDate(new Date());
        setSelectedCalendarDay(null);
    };

    const handleDateSelect = (newDate) => {
        if (!newDate) return;
        setCalendarDate(newDate);
        setSelectedCalendarDay(null);
        setIsDatePickerOpen(false);
    };

    // Calendar period label
    const calendarTitle = useMemo(() => {
        if (calendarView === "day")
            return calendarDate.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
        if (calendarView === "week") {
            const ws = new Date(calendarDate);
            ws.setDate(ws.getDate() - ws.getDay());
            const we = new Date(ws);
            we.setDate(we.getDate() + 6);
            return `${ws.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${we.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
        }
        if (calendarView === "month")
            return calendarDate.toLocaleDateString("en-US", { year: "numeric", month: "long" });
        return String(calendarDate.getFullYear());
    }, [calendarDate, calendarView]);

    // Helper: colour intensity for heat-map cells
    const hoursToColor = (h) => {
        if (h === 0) return "";
        if (h <= 2)  return "bg-blue-100 dark:bg-blue-900/30";
        if (h <= 4)  return "bg-blue-200 dark:bg-blue-800/40";
        if (h <= 6)  return "bg-blue-300 dark:bg-blue-700/60";
        if (h <= 8)  return "bg-blue-400 dark:bg-blue-600/70";
        return "bg-blue-500 dark:bg-blue-500/80";
    };

    // Helper: format date object → "YYYY-MM-DD"
    const toKey = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    // Task Detail Modal (same comprehensive modal as dashboard)
    const TaskDetailModal = () => {
        if (!selectedTask) return null;

        const getPriorityColor = (priority) => {
            switch (priority) {
                case 'High': return 'danger';
                case 'Medium': return 'warning';
                case 'Low': return 'success';
                default: return 'default';
            }
        };

        const getStatusColor = (status) => {
            switch (status) {
                case 'Completed': return 'success';
                case 'In Progress': return 'primary';
                case 'Pending': return 'warning';
                case 'Not Started': return 'default';
                default: return 'default';
            }
        };

        const formatDate = (dateString) => {
            if (!dateString) return 'N/A';
            return new Date(dateString).toLocaleDateString('en-US', {
                weekday: 'short',
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });
        };

        return (
            <Modal
                isOpen={isDetailOpen}
                onClose={() => setIsDetailOpen(false)}
                size="5xl"
                scrollBehavior="inside"
                classNames={{
                    base: "bg-white dark:bg-gray-900",
                    header: "border-b border-gray-200 dark:border-gray-700",
                    body: "p-6",
                    footer: "border-t border-gray-200 dark:border-gray-700",
                }}
            >
                <ModalContent>
                    <ModalHeader className="flex flex-col gap-1">
                        <div className="flex items-center justify-between w-full">
                            <h3 className="text-xl font-bold">{selectedTask.project?.projectName}</h3>
                            <div className="flex gap-2">
                                <Chip
                                    color={getPriorityColor(selectedTask.priority)}
                                    variant="flat"
                                    startContent={<Flag className="h-3 w-3" />}
                                >
                                    {selectedTask.priority} Priority
                                </Chip>
                                <Chip
                                    color={getStatusColor(selectedTask.draftingStatus)}
                                    variant="flat"
                                >
                                    {selectedTask.draftingStatus}
                                </Chip>
                            </div>
                        </div>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                            {selectedTask.project?.projectNumber} • {selectedTask.project?.clientName}
                        </p>
                    </ModalHeader>
                    <ModalBody>
                        {/* Detail Modal Tabs */}
                        <div className="flex border-b border-gray-200 dark:border-gray-800 mb-6 gap-2">
                            <button
                                className={`px-4 py-2.5 font-semibold text-sm border-b-2 transition-all duration-200 flex items-center gap-2 ${
                                    detailActiveTab === "overview"
                                        ? "border-primary text-primary"
                                        : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                                }`}
                                onClick={() => setDetailActiveTab("overview")}
                            >
                                <FolderOpen className="h-4 w-4" />
                                Overview
                            </button>
                            <button
                                className={`px-4 py-2.5 font-semibold text-sm border-b-2 transition-all duration-200 flex items-center gap-2 ${
                                    detailActiveTab === "time_logs"
                                        ? "border-primary text-primary"
                                        : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                                }`}
                                onClick={() => setDetailActiveTab("time_logs")}
                            >
                                <Clock className="h-4 w-4" />
                                Time Log Breakdown
                            </button>
                            <button
                                className={`px-4 py-2.5 font-semibold text-sm border-b-2 transition-all duration-200 flex items-center gap-2 ${
                                    detailActiveTab === "errors"
                                        ? "border-primary text-primary"
                                        : "border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                                }`}
                                onClick={() => setDetailActiveTab("errors")}
                            >
                                <AlertTriangle className="h-4 w-4" />
                                Errors & Quality ({selectedTask.totalErrorCount || 0})
                            </button>
                        </div>

                        {detailActiveTab === "overview" && (
                            <div className="space-y-6">
                                {/* Progress Overview */}
                                <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/20 border-none shadow-sm">
                                    <CardBody className="p-4">
                                        <h4 className="font-semibold flex items-center gap-2 mb-4">
                                            <BarChart3 className="h-4 w-4" />
                                            Progress Overview
                                        </h4>
                                        <div className="space-y-4">
                                            <div>
                                                <div className="flex justify-between text-sm mb-2">
                                                    <span>Completion</span>
                                                    <span className="font-medium">{selectedTask.completionPercentage || 0}%</span>
                                                </div>
                                                <Progress
                                                    value={selectedTask.completionPercentage || 0}
                                                    color={selectedTask.completionPercentage === 100 ? "success" : "primary"}
                                                />
                                            </div>
                                            <div className="grid grid-cols-3 gap-4 text-center">
                                                <div className="p-3 bg-white/60 dark:bg-gray-800/50 rounded-lg">
                                                    <div className="text-2xl font-bold text-blue-600">{selectedTask.userHours || 0}</div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-400">Your Hours</div>
                                                </div>
                                                <div className="p-3 bg-white/60 dark:bg-gray-800/50 rounded-lg">
                                                    <div className="text-2xl font-bold text-green-600">{selectedTask.draftingHours || 0}</div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-400">Total Hours</div>
                                                </div>
                                                <div className="p-3 bg-white/60 dark:bg-gray-800/50 rounded-lg">
                                                    <div className="text-2xl font-bold text-purple-600">{selectedTask.totalTeamMembers || 0}</div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-400">Team Size</div>
                                                </div>
                                            </div>
                                        </div>
                                    </CardBody>
                                </Card>

                                {/* Project Information */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    <Card className="border-none shadow-sm">
                                        <CardBody className="p-4">
                                            <h4 className="font-semibold flex items-center gap-2 mb-4">
                                                <Building className="h-4 w-4" />
                                                Project Information
                                            </h4>
                                            <div className="space-y-3">
                                                <div className="flex items-center gap-3">
                                                    <FileText className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Project Number</p>
                                                        <p className="font-medium">{selectedTask.project?.projectNumber}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <Building className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Client</p>
                                                        <p className="font-medium">{selectedTask.project?.clientName}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <Target className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Task Type</p>
                                                        <p className="font-medium">{selectedTask.taskType}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <User className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Your Role</p>
                                                        <p className="font-medium">{selectedTask.userRole}</p>
                                                    </div>
                                                </div>
                                            </div>
                                        </CardBody>
                                    </Card>

                                    <Card className="border-none shadow-sm">
                                        <CardBody className="p-4">
                                            <h4 className="font-semibold flex items-center gap-2 mb-4">
                                                <Clock className="h-4 w-4" />
                                                Timeline
                                            </h4>
                                            <div className="space-y-3">
                                                <div className="flex items-center gap-3">
                                                    <Calendar className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Assigned Date</p>
                                                        <p className="font-medium">{formatDate(selectedTask.assignedDate)}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <AlertCircle className={`h-4 w-4 ${selectedTask.isOverdue ? 'text-red-500' : 'text-gray-400'}`} />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Due Date</p>
                                                        <p className={`font-medium ${selectedTask.isOverdue ? 'text-red-600' : ''}`}>
                                                            {formatDate((selectedTask.revisedDueDate || selectedTask.dueDateByClient))}
                                                            {selectedTask.isOverdue && ' (Overdue)'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <Timer className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Task Age</p>
                                                        <p className="font-medium">{selectedTask.taskAge} days</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <Shield className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                        <p className="text-xs text-gray-500">Quality Score</p>
                                                        <p className="font-medium">{selectedTask.qualityScore}</p>
                                                    </div>
                                                </div>
                                            </div>
                                        </CardBody>
                                    </Card>
                                </div>

                                {/* Quick Links */}
                                {(selectedTask.logSheetLink || selectedTask.networkSharePath) && (
                                    <Card className="border-none shadow-sm">
                                        <CardBody className="p-4">
                                            <h4 className="font-semibold flex items-center gap-2 mb-4">
                                                <ExternalLink className="h-4 w-4" />
                                                Quick Links
                                            </h4>
                                            <div className="flex flex-wrap gap-2">
                                                {selectedTask.logSheetLink && (
                                                    <Button
                                                        size="sm"
                                                        variant="flat"
                                                        color="primary"
                                                        startContent={<FileText className="h-3 w-3" />}
                                                        onClick={() => window.open(selectedTask.logSheetLink, '_blank')}
                                                    >
                                                        Log Sheet
                                                    </Button>
                                                )}

                                                {selectedTask.networkSharePath && (
                                                    <Button
                                                        size="sm"
                                                        variant="flat"
                                                        color="default"
                                                        startContent={<FolderOpen className="h-3 w-3" />}
                                                        onPress={async () => {
                                                            try {
                                                                const response = await fetch('http://localhost:8080/open-folder', {
                                                                    method: 'POST',
                                                                    headers: {
                                                                        'Content-Type': 'application/json',
                                                                        'Authorization': `Bearer ${localStorage.getItem('token')}`
                                                                    },
                                                                    body: JSON.stringify({ path: selectedTask.networkSharePath })
                                                                });
                                                                if (response.ok) {
                                                                    // Success feedback
                                                                } else {
                                                                    throw new Error('Failed to open');
                                                                }
                                                            } catch (error) {
                                                                console.error("Backend open failed", error);
                                                                navigator.clipboard.writeText(selectedTask.networkSharePath);
                                                                alert("Path copied to clipboard.");
                                                                if (selectedTask.networkSharePath.startsWith('http')) {
                                                                    window.open(selectedTask.networkSharePath, '_blank');
                                                                }
                                                            }
                                                        }}
                                                    >
                                                        Open Folder
                                                    </Button>
                                                )}
                                            </div>
                                        </CardBody>
                                    </Card>
                                )}

                                {/* Team Members */}
                                {selectedTask.teamMembers && selectedTask.teamMembers.length > 0 && (
                                    <Card className="border-none shadow-sm">
                                        <CardBody className="p-4">
                                            <h4 className="font-semibold flex items-center gap-2 mb-4">
                                                <Users className="h-4 w-4" />
                                                Team Members ({selectedTask.totalTeamMembers})
                                            </h4>
                                            <div className="flex flex-wrap gap-3">
                                                {selectedTask.teamMembers.map((member) => (
                                                    <div key={member._id} className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                        <div
                                                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-medium"
                                                            style={{ backgroundColor: member.color }}
                                                        >
                                                            {member.initial}
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-medium">{member.name}</p>
                                                            <p className="text-xs text-gray-500">{member.workType} • {member.totalHours}h</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </CardBody>
                                    </Card>
                                )}
                            </div>
                        )}

                        {detailActiveTab === "time_logs" && (
                            <div className="space-y-4">
                                <div className="flex justify-between items-center flex-wrap gap-4">
                                    <div>
                                        <h4 className="text-base font-semibold">Unified Task Time Track</h4>
                                        <p className="text-xs text-gray-500">Chronological list of all daily hours logged for this task.</p>
                                    </div>
                                    
                                    {/* Team Member Filter */}
                                    <Select
                                        placeholder="Filter by member"
                                        selectedKeys={[timeLogUserFilter]}
                                        onChange={(e) => setTimeLogUserFilter(e.target.value)}
                                        className="w-[200px]"
                                        size="sm"
                                        aria-label="Filter by team member"
                                    >
                                        <SelectItem key="all" value="all">All Team Members</SelectItem>
                                        {selectedTask.teamMembers?.map((member) => (
                                            <SelectItem key={member._id} value={member._id}>
                                                {member.name}
                                            </SelectItem>
                                        ))}
                                    </Select>
                                </div>
                                
                                {filteredDailyLogs.length > 0 ? (
                                    <div className="overflow-x-auto border border-gray-200 dark:border-gray-800 rounded-lg">
                                        <table className="w-full text-left border-collapse text-sm">
                                            <thead>
                                                <tr className="bg-gray-50 dark:bg-gray-850 text-gray-555 font-medium border-b border-gray-200 dark:border-gray-700">
                                                    <th className="p-3">Date</th>
                                                    <th className="p-3">Team Member</th>
                                                    <th className="p-3">Role</th>
                                                    <th className="p-3 text-center">Drafting Hours</th>
                                                    <th className="p-3 text-center">QC Hours</th>
                                                    <th className="p-3 text-center">Total Time</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                                                {filteredDailyLogs.map((log, idx) => (
                                                    <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                                                        <td className="p-3 font-medium">
                                                            {new Date(log.date).toLocaleDateString('en-US', {
                                                                year: 'numeric',
                                                                month: 'short',
                                                                day: 'numeric'
                                                            })}
                                                        </td>
                                                        <td className="p-3">
                                                            <div className="flex items-center gap-2">
                                                                <div 
                                                                    className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shadow-sm"
                                                                    style={{ backgroundColor: log.color }}
                                                                >
                                                                    {log.initial}
                                                                </div>
                                                                <span className="font-medium text-gray-800 dark:text-gray-200">{log.name}</span>
                                                            </div>
                                                        </td>
                                                        <td className="p-3">
                                                            <Chip size="sm" variant="flat" className="text-[10px] uppercase font-bold tracking-wider">
                                                                {log.role}
                                                            </Chip>
                                                        </td>
                                                        <td className="p-3 text-center text-blue-600 dark:text-blue-400 font-semibold">
                                                            {log.hours > 0 ? `${log.hours}h` : '—'}
                                                        </td>
                                                        <td className="p-3 text-center text-green-600 dark:text-green-400 font-semibold">
                                                            {log.qcHours > 0 ? `${log.qcHours}h` : '—'}
                                                        </td>
                                                        <td className="p-3 text-center font-bold text-gray-900 dark:text-white">
                                                            {(log.hours + log.qcHours).toFixed(1)}h
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="text-center py-12 bg-gray-50 dark:bg-gray-800/20 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                                        <Clock className="h-12 w-12 mx-auto mb-2 text-gray-400 opacity-50" />
                                        <p className="text-gray-500 font-medium text-sm">No time entries found</p>
                                        <p className="text-xs text-gray-400">There are no hours logged matching this filter</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {detailActiveTab === "errors" && (
                            <div className="space-y-6">
                                {/* Error Stats cards */}
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                    <div className="p-3 bg-orange-50 dark:bg-orange-950/20 rounded-xl text-center shadow-sm border border-orange-100 dark:border-orange-900/30">
                                        <div className="text-3xl font-bold text-orange-600 dark:text-orange-400">{selectedTask.userErrorCount || 0}</div>
                                        <div className="text-xs text-gray-605 dark:text-gray-400 uppercase tracking-wide mt-1">Your Errors</div>
                                    </div>
                                    <div className="p-3 bg-red-50 dark:bg-red-950/20 rounded-xl text-center shadow-sm border border-red-100 dark:border-red-900/30">
                                        <div className="text-3xl font-bold text-red-600 dark:text-red-400">{selectedTask.totalErrorCount || 0}</div>
                                        <div className="text-xs text-gray-605 dark:text-gray-400 uppercase tracking-wide mt-1">Team Total Errors</div>
                                    </div>
                                    <div className="p-3 bg-green-50 dark:bg-green-950/20 rounded-xl text-center shadow-sm border border-green-100 dark:border-green-900/30 col-span-2 md:col-span-1">
                                        <div className="text-2xl font-bold text-green-600 dark:text-green-400">{selectedTask.qualityScore || "Good"}</div>
                                        <div className="text-xs text-gray-605 dark:text-gray-400 uppercase tracking-wide mt-2">Quality Score</div>
                                    </div>
                                </div>
                                
                                {/* Detailed Error Reports */}
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center flex-wrap gap-4 border-b pb-2 border-gray-150 dark:border-gray-800">
                                        <div>
                                            <h4 className="text-base font-semibold">Detailed Quality Report</h4>
                                            <p className="text-xs text-gray-500">List of errors logged during review and their rectification status.</p>
                                        </div>
                                        
                                        {/* Member selection filter */}
                                        <Select
                                            placeholder="Filter by member"
                                            selectedKeys={[errorUserFilter]}
                                            onChange={(e) => setErrorUserFilter(e.target.value)}
                                            className="w-[200px]"
                                            size="sm"
                                            aria-label="Filter errors by member"
                                        >
                                            <SelectItem key="all" value="all">All Team Errors</SelectItem>
                                            {selectedTask.teamMembers?.map((member) => (
                                                <SelectItem key={member._id} value={member._id}>
                                                    {member.name}
                                                </SelectItem>
                                            ))}
                                        </Select>
                                    </div>
                                    
                                    {filteredTeamErrors.length > 0 ? (
                                        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                                            {filteredTeamErrors.map((error, idx) => (
                                                <div key={idx} className="p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm flex flex-col gap-3">
                                                    <div className="flex justify-between items-start gap-4 flex-wrap">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span
                                                                className="px-2.5 py-0.5 rounded text-xs text-white font-semibold"
                                                                style={{ backgroundColor: error.errorColor }}
                                                            >
                                                                {error.errorTypeId}
                                                            </span>
                                                            <div className="flex items-center gap-1">
                                                                <div 
                                                                    className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[9px] font-bold"
                                                                    style={{ backgroundColor: error.employeeColor }}
                                                                >
                                                                    {error.employeeInitial}
                                                                </div>
                                                                <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                                                                    {error.employeeName} ({error.employeeRole})
                                                                </span>
                                                            </div>
                                                        </div>
                                                        
                                                        <div className="flex items-center gap-2">
                                                            <Chip 
                                                                size="sm" 
                                                                variant="flat" 
                                                                color={error.rectified ? "success" : "danger"}
                                                                className="text-[10px] font-bold uppercase tracking-wider"
                                                            >
                                                                {error.rectified ? "✓ Rectified" : "✗ Pending"}
                                                            </Chip>
                                                            {error.addedAt && (
                                                                <span className="text-[10px] text-gray-400">
                                                                    {new Date(error.addedAt).toLocaleDateString()}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    
                                                    {error.description ? (
                                                        <div className="text-xs text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900/60 p-3 rounded-lg border border-gray-200 dark:border-gray-800">
                                                            {error.description}
                                                        </div>
                                                    ) : (
                                                        <p className="text-xs text-gray-400 italic">No description provided</p>
                                                    )}
                                                    
                                                    <div className="flex items-center justify-between text-[10px] text-gray-400 mt-1">
                                                        {error.addedBy && (
                                                            <span>Reported by: <span className="font-medium text-gray-600 dark:text-gray-300">{error.addedBy.firstName} {error.addedBy.lastName}</span></span>
                                                        )}
                                                        {error.rectified && error.rectifiedAt && (
                                                            <span>Rectified: <span className="font-medium text-gray-600 dark:text-gray-300">{new Date(error.rectifiedAt).toLocaleString()}</span></span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-12 bg-green-50/20 dark:bg-green-950/10 rounded-xl border border-dashed border-green-200 dark:border-green-900/30">
                                            <CheckCircle className="h-12 w-12 mx-auto mb-2 text-green-500 opacity-60" />
                                            <p className="text-green-600 dark:text-green-400 font-semibold text-sm">No errors reported</p>
                                            <p className="text-xs text-green-550 dark:text-green-500/80">Great job! No errors logged matching this filter.</p>
                                        </div>
                                    )}
                                </div>
                                
                                {/* QC Activity Log Timeline */}
                                {selectedTask.qcWorkflow?.history && selectedTask.qcWorkflow.history.length > 0 && (
                                    <div className="border-t pt-4 mt-4 dark:border-gray-800">
                                        <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                            <Activity className="w-4 h-4 text-primary" />
                                            QC Workflow Timeline
                                        </h4>
                                        <div className="relative pl-4 border-l-2 border-gray-200 dark:border-gray-700 space-y-4 max-h-48 overflow-y-auto pr-1">
                                            {selectedTask.qcWorkflow.history.map((log, idx) => (
                                                <div key={idx} className="relative">
                                                    <div className={`absolute -left-[21px] top-1 w-3 h-3 rounded-full border-2 border-white dark:border-gray-850 ${log.action === 'cleared' ? 'bg-green-500' :
                                                        log.action === 'error_added' ? 'bg-red-500' :
                                                        log.action === 'rectification_submitted' ? 'bg-blue-500' :
                                                        'bg-gray-400'
                                                    }`} />
                                                    <div>
                                                        <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                                                            {log.action.replace(/_/g, ' ').toUpperCase()}
                                                        </p>
                                                        <p className="text-[10px] text-gray-500">
                                                            by {log.performedByName || 'Unknown'} • {new Date(log.performedAt).toLocaleString()}
                                                        </p>
                                                        {log.notes && (
                                                            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 bg-gray-50 dark:bg-gray-800 p-2 rounded">
                                                                {log.notes}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setIsDetailOpen(false)}>
                            Close
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        );
    };

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6">
            {/* Header */}
            <div className="mb-6">
                <div className="flex items-center gap-4 mb-4">
                    <Link href={["admin", "super", "super developer", "super_developer"].includes(user?.role?.toLowerCase()) ? "/super-admin" : "/employee"}>
                        <Button variant="light" size="sm" startContent={<ArrowLeft className="h-4 w-4" />}>
                            Back to Dashboard
                        </Button>
                    </Link>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Task History</h1>
                        <p className="text-gray-600 dark:text-gray-400 mt-1">
                            View all tasks assigned to you (view-only)
                        </p>
                    </div>
                    <Button
                        color="primary"
                        variant="flat"
                        startContent={<BarChart3 className="h-4 w-4" />}
                        onPress={() => setShowAnalytics(!showAnalytics)}
                    >
                        {showAnalytics ? "Hide Analytics" : "Show Analytics"}
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950/50 dark:to-blue-900/30 border-none shadow-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">Total</p>
                                <p className="text-2xl font-bold text-blue-700 dark:text-blue-400">{stats.total}</p>
                            </div>
                            <FileText className="h-8 w-8 text-blue-500/40" />
                        </div>
                    </CardBody>
                </Card>
                <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950/50 dark:to-green-900/30 border-none shadow-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">Completed</p>
                                <p className="text-2xl font-bold text-green-700 dark:text-green-400">{stats.completed}</p>
                            </div>
                            <CheckCircle className="h-8 w-8 text-green-500/40" />
                        </div>
                    </CardBody>
                </Card>
                <Card className="bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-950/50 dark:to-amber-900/30 border-none shadow-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">In Progress</p>
                                <p className="text-2xl font-bold text-amber-700 dark:text-amber-400">{stats.inProgress}</p>
                            </div>
                            <Activity className="h-8 w-8 text-amber-500/40" />
                        </div>
                    </CardBody>
                </Card>
                <Card className="bg-gradient-to-br from-red-50 to-red-100 dark:from-red-950/50 dark:to-red-900/30 border-none shadow-sm">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">Overdue</p>
                                <p className="text-2xl font-bold text-red-700 dark:text-red-400">{stats.overdue}</p>
                            </div>
                            <AlertTriangle className="h-8 w-8 text-red-500/40" />
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* Collapsible Analytics Section */}
            {showAnalytics && (
                <Card className="mb-6 border-none shadow-sm bg-gradient-to-br from-white to-gray-50 dark:from-gray-900 dark:to-gray-850 p-4">
                    <CardHeader className="pb-2 flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <BarChart3 className="h-5 w-5 text-primary" />
                            <h3 className="font-bold text-lg">Performance Analytics</h3>
                        </div>
                        <Chip variant="flat" color="primary" size="sm">
                            {dateRangeFilter === "all" ? "All Time" : dateRangeFilter === "week" ? "Last 7 Days" : dateRangeFilter === "month" ? "This Month" : "Last Month"}
                        </Chip>
                    </CardHeader>
                    
                    <CardBody className="space-y-6">
                        {/* Analytical Stats Row */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <div className="bg-white dark:bg-gray-850 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800">
                                <p className="text-xs text-gray-500 uppercase tracking-wide">Total Hours Logged</p>
                                <p className="text-2xl font-bold text-primary mt-1">{analyticStats.totalHours}h</p>
                                {parseFloat(analyticStats.totalQcHours) > 0 && (
                                    <p className="text-[10px] text-gray-455 mt-0.5">Includes {analyticStats.totalQcHours}h QC</p>
                                )}
                            </div>
                            <div className="bg-white dark:bg-gray-850 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800">
                                <p className="text-xs text-gray-500 uppercase tracking-wide">Reported Errors</p>
                                <p className="text-2xl font-bold text-orange-600 mt-1">{analyticStats.totalErrors}</p>
                                <p className="text-[10px] text-gray-455 mt-0.5">Assigned to you</p>
                            </div>
                            <div className="bg-white dark:bg-gray-850 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800">
                                <p className="text-xs text-gray-500 uppercase tracking-wide">Quality Score</p>
                                <p className="text-2xl font-bold text-green-600 mt-1">{analyticStats.accuracy}%</p>
                                <p className="text-[10px] text-gray-455 mt-0.5">Hours-weighted score</p>
                            </div>
                            <div className="bg-white dark:bg-gray-850 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800">
                                <p className="text-xs text-gray-500 uppercase tracking-wide">Error-Free Tasks</p>
                                <p className="text-2xl font-bold text-purple-600 mt-1">{analyticStats.errorFreePercentage}%</p>
                                <p className="text-[10px] text-gray-455 mt-0.5">Out of {filteredTasks.length} tasks</p>
                            </div>
                        </div>
                        
                        {/* Charts Row */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            {/* Hours worked Trend */}
                            <div className="lg:col-span-2 bg-white dark:bg-gray-850 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 h-[280px]">
                                <h4 className="text-sm font-semibold mb-4 flex items-center gap-2">
                                    <Clock className="h-4 w-4 text-primary" />
                                    Hours Logged Over Time
                                </h4>
                                {aggregatedData.length > 0 ? (
                                    <div className="h-[210px] w-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <AreaChart data={aggregatedData}>
                                                <defs>
                                                    <linearGradient id="colorDrafting" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                                    </linearGradient>
                                                    <linearGradient id="colorQc" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                                    </linearGradient>
                                                </defs>
                                                <XAxis dataKey="name" stroke="#888888" fontSize={11} tickLine={false} />
                                                <YAxis stroke="#888888" fontSize={11} tickLine={false} />
                                                <Tooltip contentStyle={{ background: "rgba(30, 41, 59, 0.9)", border: "none", borderRadius: "8px", color: "#fff" }} />
                                                <Legend verticalAlign="top" height={36} iconType="circle" />
                                                <Area type="monotone" dataKey="drafting" name="Drafting Hours" stroke="#3b82f6" fillOpacity={1} fill="url(#colorDrafting)" />
                                                <Area type="monotone" dataKey="qc" name="QC Hours" stroke="#10b981" fillOpacity={1} fill="url(#colorQc)" />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    </div>
                                ) : (
                                    <div className="h-[210px] flex flex-col items-center justify-center text-gray-400">
                                        <Clock className="h-10 w-10 mb-2 opacity-30" />
                                        <p className="text-xs">No hours logged in this period</p>
                                    </div>
                                )}
                            </div>
                            
                            {/* Task Type Pie Chart */}
                            <div className="bg-white dark:bg-gray-850 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 h-[280px] flex flex-col">
                                <h4 className="text-sm font-semibold mb-4 flex items-center gap-2">
                                    <PieChart className="h-4 w-4 text-purple-500" />
                                    Task Type Distribution
                                </h4>
                                {taskTypeData.length > 0 ? (
                                    <div className="flex-1 flex items-center justify-between">
                                        <div className="w-[50%] h-[200px]">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <PieChart>
                                                    <Pie
                                                        data={taskTypeData}
                                                        cx="50%"
                                                        cy="50%"
                                                        innerRadius={45}
                                                        outerRadius={60}
                                                        paddingAngle={4}
                                                        dataKey="value"
                                                    >
                                                        {taskTypeData.map((entry, index) => (
                                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                        ))}
                                                    </Pie>
                                                    <Tooltip formatter={(value) => `${value.toFixed(1)}h`} />
                                                </PieChart>
                                            </ResponsiveContainer>
                                        </div>
                                        <div className="w-[50%] flex flex-col justify-center gap-1.5 overflow-y-auto max-h-[180px] pr-1">
                                            {taskTypeData.map((entry, index) => (
                                                <div key={entry.name} className="flex items-center gap-1.5 text-xs">
                                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                                                    <span className="truncate text-gray-655 dark:text-gray-300 w-20" title={entry.name}>{entry.name}</span>
                                                    <span className="font-semibold text-right flex-1">{entry.value.toFixed(1)}h</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                                        <PieChart className="h-10 w-10 mb-2 opacity-30" />
                                        <p className="text-xs">No tasks with hours in this period</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </CardBody>
                </Card>
            )}

            {/* Filters */}
            <Card className="mb-6 border-none shadow-sm">
                <CardBody className="p-4">
                    <div className="flex flex-wrap gap-4 items-center">
                        {/* Search */}
                        <div className="flex-1 min-w-[200px]">
                            <Input
                                placeholder="Search by project, client..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                startContent={<Search className="h-4 w-4 text-gray-400" />}
                                classNames={{
                                    inputWrapper: "bg-gray-50 dark:bg-gray-800",
                                }}
                            />
                        </div>

                        {/* Status Filter */}
                        <Select
                            placeholder="Status"
                            selectedKeys={[statusFilter]}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="w-[150px]"
                            size="sm"
                        >
                            <SelectItem key="all" value="all">All Status</SelectItem>
                            <SelectItem key="Completed" value="Completed">Completed</SelectItem>
                            <SelectItem key="In Progress" value="In Progress">In Progress</SelectItem>
                            <SelectItem key="Pending" value="Pending">Pending</SelectItem>
                            <SelectItem key="Not Started" value="Not Started">Not Started</SelectItem>
                        </Select>

                        {/* Date Range Filter */}
                        <Select
                            placeholder="Date Range"
                            selectedKeys={[dateRangeFilter]}
                            onChange={(e) => setDateRangeFilter(e.target.value)}
                            className="w-[150px]"
                            size="sm"
                        >
                            <SelectItem key="all" value="all">All Time</SelectItem>
                            <SelectItem key="week" value="week">Last 7 Days</SelectItem>
                            <SelectItem key="month" value="month">This Month</SelectItem>
                            <SelectItem key="last_month" value="last_month">Last Month</SelectItem>
                        </Select>

                        {/* Priority Filter */}
                        <Select
                            placeholder="Priority"
                            selectedKeys={[priorityFilter]}
                            onChange={(e) => setPriorityFilter(e.target.value)}
                            className="w-[150px]"
                            size="sm"
                        >
                            <SelectItem key="all" value="all">All Priority</SelectItem>
                            <SelectItem key="High" value="High">High</SelectItem>
                            <SelectItem key="Medium" value="Medium">Medium</SelectItem>
                            <SelectItem key="Low" value="Low">Low</SelectItem>
                        </Select>

                        {/* Sort */}
                        <Select
                            placeholder="Sort by"
                            selectedKeys={[sortBy]}
                            onChange={(e) => setSortBy(e.target.value)}
                            className="w-[150px]"
                            size="sm"
                        >
                            <SelectItem key="date_desc" value="date_desc">Newest First</SelectItem>
                            <SelectItem key="date_asc" value="date_asc">Oldest First</SelectItem>
                            <SelectItem key="priority" value="priority">Priority</SelectItem>
                            <SelectItem key="progress" value="progress">Progress</SelectItem>
                            <SelectItem key="name" value="name">Name A-Z</SelectItem>
                        </Select>

                        {/* Clear Filters */}
                        {(searchQuery || statusFilter !== "all" || priorityFilter !== "all" || dateRangeFilter !== "all") && (
                            <Button
                                size="sm"
                                variant="flat"
                                onClick={clearFilters}
                                startContent={<X className="h-3 w-3" />}
                            >
                                Clear
                            </Button>
                        )}

                        {/* Refresh */}
                        <Button
                            size="sm"
                            variant="flat"
                            onClick={fetchAllTasks}
                            isLoading={isLoading}
                            startContent={<RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />}
                        >
                            Refresh
                        </Button>
                    </div>
                </CardBody>
            </Card>

            {/* View Mode Toggle + Results Count */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                    {viewMode === "grid"
                        ? `Showing ${paginatedTasks.length} of ${filteredTasks.length} tasks`
                        : `Calendar — ${Object.keys(calendarData).length} days with logged hours`}
                </p>
                <div className="flex items-center gap-2">
                    {/* Grid / Calendar toggle */}
                    <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-1 gap-1">
                        <button
                            onClick={() => setViewMode("grid")}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                                viewMode === "grid"
                                    ? "bg-white dark:bg-gray-700 shadow-sm text-primary"
                                    : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                            }`}
                        >
                            <SortAsc className="h-4 w-4" /> Grid
                        </button>
                        <button
                            onClick={() => setViewMode("calendar")}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                                viewMode === "calendar"
                                    ? "bg-white dark:bg-gray-700 shadow-sm text-primary"
                                    : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                            }`}
                        >
                            <Calendar className="h-4 w-4" /> Calendar
                        </button>
                    </div>
                </div>
            </div>

            {/* ── GRID VIEW ─────────────────────────────────────────── */}
            {viewMode === "grid" && (
                <>
                    {isLoading ? (
                        <div className="flex justify-center items-center h-64">
                            <Spinner size="lg" />
                            <p className="ml-4 text-gray-600 dark:text-gray-400">Loading your tasks...</p>
                        </div>
                    ) : error ? (
                        <Card className="bg-red-50 dark:bg-red-950/20 border-none">
                            <CardBody className="p-8 text-center">
                                <AlertCircle className="h-12 w-12 mx-auto mb-4 text-red-500" />
                                <p className="text-red-600 dark:text-red-400">{error}</p>
                                <Button size="sm" color="primary" variant="flat" className="mt-4" onClick={fetchAllTasks}>
                                    Try Again
                                </Button>
                            </CardBody>
                        </Card>
                    ) : paginatedTasks.length > 0 ? (
                        <>
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                                {paginatedTasks.map((task, index) => (
                                    <MiniTaskCard
                                        key={task._id || index}
                                        task={task}
                                        onViewDetails={handleViewDetails}
                                    />
                                ))}
                            </div>

                            {totalPages > 1 && (
                                <div className="flex justify-center mt-8">
                                    <Pagination
                                        total={totalPages}
                                        page={currentPage}
                                        onChange={setCurrentPage}
                                        showControls
                                        showShadow
                                        color="primary"
                                    />
                                </div>
                            )}
                        </>
                    ) : (
                        <Card className="bg-gray-50 dark:bg-gray-800/30 border-none">
                            <CardBody className="p-12 text-center">
                                <FileText className="h-16 w-16 mx-auto mb-4 text-gray-300 dark:text-gray-600" />
                                <p className="text-gray-600 dark:text-gray-400 font-medium">No tasks found</p>
                                <p className="text-sm text-gray-500 mt-1">
                                    {searchQuery || statusFilter !== "all" || priorityFilter !== "all" || dateRangeFilter !== "all"
                                        ? "Try adjusting your filters"
                                        : "No tasks have been assigned to you yet"}
                                </p>
                            </CardBody>
                        </Card>
                    )}
                </>
            )}

            {/* ── CALENDAR VIEW ─────────────────────────────────────── */}
            {viewMode === "calendar" && (
                <div className="space-y-4">
                    {/* Calendar header: navigation + view switcher */}
                    <Card className="border-none shadow-sm">
                        <CardBody className="p-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                {/* Prev / Title with Interactive Calendar Picker / Next / Today */}
                                <div className="flex items-center gap-1.5 sm:gap-2">
                                    <Button size="sm" variant="flat" isIconOnly onPress={() => navigateCalendar(-1)} title="Previous">
                                        <ChevronDown className="h-4 w-4 rotate-90" />
                                    </Button>

                                    {/* Date Picker Popover */}
                                    <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                        <PopoverTrigger asChild>
                                            <button
                                                type="button"
                                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg font-bold text-sm sm:text-base hover:bg-gray-100 dark:hover:bg-gray-800 transition-all border border-transparent hover:border-gray-200 dark:hover:border-gray-700 min-w-[180px] sm:min-w-[220px] justify-center text-gray-900 dark:text-gray-100 group shadow-xs cursor-pointer"
                                                title="Click to open calendar and choose a date"
                                            >
                                                <Calendar className="h-4 w-4 text-primary shrink-0 transition-transform group-hover:scale-110" />
                                                <span>{calendarTitle}</span>
                                                <ChevronDown className="h-3.5 w-3.5 text-gray-400 group-hover:text-primary transition-colors ml-0.5" />
                                            </button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl rounded-2xl overflow-hidden" align="center">
                                            <div className="p-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                                                    <Calendar className="h-3.5 w-3.5 text-primary" />
                                                    Select Date
                                                </span>
                                                <div className="flex items-center gap-1">
                                                    <Button
                                                        size="sm"
                                                        variant="flat"
                                                        className="h-7 px-2.5 text-xs font-semibold"
                                                        onPress={() => handleDateSelect(new Date())}
                                                    >
                                                        Today
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="flat"
                                                        className="h-7 px-2.5 text-xs font-semibold"
                                                        onPress={() => handleDateSelect(subDays(new Date(), 1))}
                                                    >
                                                        Yesterday
                                                    </Button>
                                                </div>
                                            </div>

                                            <div className="p-2 flex justify-center">
                                                <CalendarPicker
                                                    mode="single"
                                                    selected={calendarDate}
                                                    onSelect={(date) => date && handleDateSelect(date)}
                                                    initialFocus
                                                />
                                            </div>

                                            <div className="px-4 py-2.5 bg-gray-50/50 dark:bg-gray-800/30 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
                                                <span className="text-xs text-gray-500 font-medium">Or enter date:</span>
                                                <input
                                                    type="date"
                                                    value={toKey(calendarDate)}
                                                    onChange={(e) => {
                                                        if (e.target.value) {
                                                            const [y, m, d] = e.target.value.split('-').map(Number);
                                                            handleDateSelect(new Date(y, m - 1, d));
                                                        }
                                                    }}
                                                    className="text-xs px-2.5 py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 outline-none focus:ring-1 focus:ring-primary shadow-xs cursor-pointer"
                                                />
                                            </div>
                                        </PopoverContent>
                                    </Popover>

                                    <Button size="sm" variant="flat" isIconOnly onPress={() => navigateCalendar(1)} title="Next">
                                        <ChevronDown className="h-4 w-4 -rotate-90" />
                                    </Button>
                                    <Button size="sm" variant="flat" onPress={goToToday} className="ml-1 sm:ml-2">Today</Button>
                                </div>

                                {/* Day / Week / Month / Year */}
                                <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-1 gap-1">
                                    {["day", "week", "month", "year"].map(v => (
                                        <button
                                            key={v}
                                            onClick={() => { setCalendarView(v); setSelectedCalendarDay(null); }}
                                            className={`px-3 py-1.5 rounded-md text-xs font-semibold uppercase tracking-wide transition-all ${
                                                calendarView === v
                                                    ? "bg-white dark:bg-gray-700 shadow-sm text-primary"
                                                    : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                                            }`}
                                        >
                                            {v}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </CardBody>
                    </Card>

                    {/* ── MONTH VIEW ── */}
                    {calendarView === "month" && (() => {
                        const y = calendarDate.getFullYear(), m = calendarDate.getMonth();
                        const firstDay = new Date(y, m, 1);
                        const startOffset = firstDay.getDay(); // 0=Sun
                        const daysInMonth = new Date(y, m + 1, 0).getDate();
                        const todayKey = toKey(new Date());

                        // Build 6-row × 7-col grid
                        const cells = [];
                        for (let i = 0; i < startOffset; i++) {
                            const d = new Date(y, m, 1 - (startOffset - i));
                            cells.push({ date: d, key: toKey(d), thisMonth: false });
                        }
                        for (let d = 1; d <= daysInMonth; d++) {
                            const date = new Date(y, m, d);
                            cells.push({ date, key: toKey(date), thisMonth: true });
                        }
                        while (cells.length % 7 !== 0) {
                            const d = new Date(y, m + 1, cells.length - daysInMonth - startOffset + 1);
                            cells.push({ date: d, key: toKey(d), thisMonth: false });
                        }

                        return (
                            <Card className="border-none shadow-sm overflow-hidden">
                                {/* Day-of-week header */}
                                <div className="grid grid-cols-7 bg-gray-50 dark:bg-gray-850 border-b border-gray-200 dark:border-gray-800">
                                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => (
                                        <div key={d} className="py-2 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">{d}</div>
                                    ))}
                                </div>
                                {/* Date grid */}
                                <div className="grid grid-cols-7">
                                    {cells.map((cell, idx) => {
                                        const dayData = calendarData[cell.key];
                                        const totalH = dayData?.totalHours || 0;
                                        const isToday = cell.key === todayKey;
                                        const isSelected = cell.key === selectedCalendarDay;
                                        return (
                                            <div
                                                key={idx}
                                                onClick={() => setSelectedCalendarDay(isSelected ? null : cell.key)}
                                                className={`min-h-[90px] p-1.5 border-b border-r border-gray-100 dark:border-gray-800 cursor-pointer transition-all
                                                    ${!cell.thisMonth ? "bg-gray-50/50 dark:bg-gray-900/30" : ""}
                                                    ${isSelected ? "ring-2 ring-inset ring-primary bg-blue-50/50 dark:bg-blue-950/20" : "hover:bg-gray-50 dark:hover:bg-gray-800/30"}
                                                `}
                                            >
                                                {/* Day number */}
                                                <div className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full mb-1
                                                    ${isToday ? "bg-primary text-white" : cell.thisMonth ? "text-gray-700 dark:text-gray-300" : "text-gray-400"}
                                                `}>
                                                    {cell.date.getDate()}
                                                </div>

                                                {/* Hours bar */}
                                                {totalH > 0 && (
                                                    <div className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md mb-1 text-blue-700 dark:text-blue-300 ${hoursToColor(totalH)}`}>
                                                        {totalH.toFixed(1)}h
                                                    </div>
                                                )}

                                                {/* Task chips (max 2) */}
                                                {dayData?.entries.slice(0, 2).map((e, i) => (
                                                    <div
                                                        key={i}
                                                        className="text-[9px] leading-tight px-1 py-0.5 rounded mb-0.5 text-white truncate font-medium"
                                                        style={{ backgroundColor: e.color || "#3b82f6" }}
                                                        title={`${e.projectName} — ${e.totalHours}h`}
                                                    >
                                                        {e.projectName}
                                                    </div>
                                                ))}
                                                {(dayData?.entries.length || 0) > 2 && (
                                                    <div className="text-[9px] text-gray-400">+{dayData.entries.length - 2} more</div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </Card>
                        );
                    })()}

                    {/* ── WEEK VIEW ── */}
                    {calendarView === "week" && (() => {
                        const ws = new Date(calendarDate);
                        ws.setDate(ws.getDate() - ws.getDay());
                        const days = Array.from({ length: 7 }, (_, i) => {
                            const d = new Date(ws);
                            d.setDate(d.getDate() + i);
                            return { date: d, key: toKey(d) };
                        });
                        const todayKey = toKey(new Date());

                        return (
                            <Card className="border-none shadow-sm overflow-hidden">
                                <div className="grid grid-cols-7">
                                    {days.map(({ date, key }) => {
                                        const dayData = calendarData[key];
                                        const isToday = key === todayKey;
                                        const isSelected = key === selectedCalendarDay;
                                        return (
                                            <div
                                                key={key}
                                                className={`border-r border-gray-100 dark:border-gray-800 last:border-r-0 ${isSelected ? "bg-blue-50/60 dark:bg-blue-950/20" : ""}`}
                                            >
                                                {/* Header */}
                                                <div
                                                    className={`p-2 text-center border-b border-gray-100 dark:border-gray-800 cursor-pointer ${isToday ? "bg-primary/10" : "bg-gray-50 dark:bg-gray-850"}`}
                                                    onClick={() => setSelectedCalendarDay(isSelected ? null : key)}
                                                >
                                                    <p className="text-[10px] font-semibold text-gray-500 uppercase">
                                                        {date.toLocaleDateString("en-US", { weekday: "short" })}
                                                    </p>
                                                    <div className={`text-base font-bold mx-auto w-8 h-8 flex items-center justify-center rounded-full
                                                        ${isToday ? "bg-primary text-white" : "text-gray-700 dark:text-gray-200"}`}>
                                                        {date.getDate()}
                                                    </div>
                                                    {dayData && (
                                                        <div className="text-[10px] font-semibold text-primary mt-0.5">{dayData.totalHours.toFixed(1)}h</div>
                                                    )}
                                                </div>

                                                {/* Task list */}
                                                <div className="p-1.5 space-y-1 min-h-[120px]">
                                                    {dayData?.entries.map((e, i) => (
                                                        <div
                                                            key={i}
                                                            className="text-[10px] p-1.5 rounded-lg text-white leading-tight cursor-pointer"
                                                            style={{ backgroundColor: e.color || "#3b82f6" }}
                                                            onClick={() => setSelectedCalendarDay(key)}
                                                        >
                                                            <div className="font-semibold truncate">{e.projectName}</div>
                                                            <div className="opacity-80">{e.totalHours}h</div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </Card>
                        );
                    })()}

                    {/* ── DAY VIEW ── */}
                    {calendarView === "day" && (() => {
                        const key = toKey(calendarDate);
                        const dayData = calendarData[key];
                        const isToday = key === toKey(new Date());

                        return (
                            <Card className="border-none shadow-sm">
                                <CardHeader className={`pb-2 ${isToday ? "bg-primary/5" : ""}`}>
                                    <div className="flex flex-wrap items-center justify-between w-full gap-3">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center text-white font-bold shadow-md ${isToday ? "bg-primary" : "bg-gray-500"}`}>
                                                <span className="text-xs uppercase">{calendarDate.toLocaleDateString("en-US", { month: "short" })}</span>
                                                <span className="text-xl leading-none">{calendarDate.getDate()}</span>
                                            </div>
                                            <div>
                                                <p className="font-bold text-base">{calendarDate.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
                                                {dayData ? (
                                                    <p className="text-sm text-primary font-semibold">
                                                        {dayData.totalHours.toFixed(1)}h drafting + {dayData.totalQcHours.toFixed(1)}h QC ({dayData.entries.length} task{dayData.entries.length > 1 ? 's' : ''})
                                                    </p>
                                                ) : (
                                                    <p className="text-xs text-gray-500">No hours logged on this day</p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Quick Choose Day Button */}
                                        <Popover>
                                            <PopoverTrigger asChild>
                                                <Button size="sm" variant="flat" color="primary" className="font-semibold gap-1.5 shadow-xs">
                                                    <Calendar className="h-4 w-4" />
                                                    Choose Day
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl rounded-2xl overflow-hidden" align="end">
                                                <div className="p-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex items-center justify-between gap-2">
                                                    <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                                                        <Calendar className="h-3.5 w-3.5 text-primary" />
                                                        Select Date
                                                    </span>
                                                    <div className="flex items-center gap-1">
                                                        <Button
                                                            size="sm"
                                                            variant="flat"
                                                            className="h-7 px-2.5 text-xs font-semibold"
                                                            onPress={() => handleDateSelect(new Date())}
                                                        >
                                                            Today
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="flat"
                                                            className="h-7 px-2.5 text-xs font-semibold"
                                                            onPress={() => handleDateSelect(subDays(new Date(), 1))}
                                                        >
                                                            Yesterday
                                                        </Button>
                                                    </div>
                                                </div>

                                                <div className="p-2 flex justify-center">
                                                    <CalendarPicker
                                                        mode="single"
                                                        selected={calendarDate}
                                                        onSelect={(date) => date && handleDateSelect(date)}
                                                        initialFocus
                                                    />
                                                </div>

                                                <div className="px-4 py-2.5 bg-gray-50/50 dark:bg-gray-800/30 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
                                                    <span className="text-xs text-gray-500 font-medium">Or enter date:</span>
                                                    <input
                                                        type="date"
                                                        value={toKey(calendarDate)}
                                                        onChange={(e) => {
                                                            if (e.target.value) {
                                                                const [y, m, d] = e.target.value.split('-').map(Number);
                                                                handleDateSelect(new Date(y, m - 1, d));
                                                            }
                                                        }}
                                                        className="text-xs px-2.5 py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 outline-none focus:ring-1 focus:ring-primary shadow-xs cursor-pointer"
                                                    />
                                                </div>
                                            </PopoverContent>
                                        </Popover>
                                    </div>
                                </CardHeader>
                                <CardBody className="pt-0">
                                    {dayData?.entries.length > 0 ? (
                                        <div className="space-y-3">
                                            {dayData.entries.map((e, i) => (
                                                <div key={i} className="flex items-start gap-4 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-800">
                                                    <div className="w-3 h-3 rounded-full mt-1 shrink-0" style={{ backgroundColor: e.color }} />
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2 mb-1">
                                                            <span className="font-semibold text-sm">{e.projectName}</span>
                                                            <Chip size="sm" variant="flat" color={e.priority === "High" ? "danger" : e.priority === "Medium" ? "warning" : "success"}>
                                                                {e.priority}
                                                            </Chip>
                                                            <Chip size="sm" variant="flat">{e.draftingStatus}</Chip>
                                                        </div>
                                                        <p className="text-xs text-gray-500">{e.projectNumber} • {e.clientName}</p>
                                                        <p className="text-xs text-gray-400 mt-0.5">Type: {e.taskType}</p>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <p className="text-lg font-bold text-primary">{e.totalHours.toFixed(1)}h</p>
                                                        {e.qcHours > 0 && <p className="text-[10px] text-green-600">{e.qcHours}h QC</p>}
                                                        {e.hours > 0 && <p className="text-[10px] text-blue-600">{e.hours}h Draft</p>}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-12 text-gray-400">
                                            <Calendar className="h-10 w-10 mx-auto mb-2 opacity-30" />
                                            <p className="text-sm font-medium">No hours logged on this day</p>
                                        </div>
                                    )}
                                </CardBody>
                            </Card>
                        );
                    })()}

                    {/* ── YEAR VIEW ── */}
                    {calendarView === "year" && (() => {
                        const year = calendarDate.getFullYear();
                        const todayKey = toKey(new Date());
                        const months = Array.from({ length: 12 }, (_, mi) => {
                            const firstDay = new Date(year, mi, 1);
                            const daysInMonth = new Date(year, mi + 1, 0).getDate();
                            const startOffset = firstDay.getDay();
                            const cells = [];
                            for (let i = 0; i < startOffset; i++) cells.push(null);
                            for (let d = 1; d <= daysInMonth; d++) {
                                const date = new Date(year, mi, d);
                                cells.push({ date, key: toKey(date) });
                            }
                            return { monthName: firstDay.toLocaleDateString("en-US", { month: "short" }), cells };
                        });

                        return (
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                {months.map(({ monthName, cells }, mi) => (
                                    <Card
                                        key={mi}
                                        className="border border-gray-100 dark:border-gray-800 shadow-sm cursor-pointer hover:border-primary transition-all"
                                        isPressable
                                        onPress={() => {
                                            setCalendarDate(new Date(year, mi, 1));
                                            setCalendarView("month");
                                        }}
                                    >
                                        <CardBody className="p-3">
                                            <p className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-wide">{monthName}</p>
                                            {/* Mini 7-col grid */}
                                            <div className="grid grid-cols-7 gap-px">
                                                {["S","M","T","W","T","F","S"].map((d, i) => (
                                                    <div key={i} className="text-center text-[8px] text-gray-400 pb-0.5">{d}</div>
                                                ))}
                                                {cells.map((cell, i) => {
                                                    if (!cell) return <div key={i} />;
                                                    const dayData = calendarData[cell.key];
                                                    const h = dayData?.totalHours || 0;
                                                    const isToday = cell.key === todayKey;
                                                    return (
                                                        <div
                                                            key={i}
                                                            title={h > 0 ? `${cell.date.getDate()} — ${h.toFixed(1)}h` : undefined}
                                                            className={`w-full aspect-square rounded-sm flex items-center justify-center text-[8px] font-medium transition-all
                                                                ${isToday ? "ring-1 ring-primary" : ""}
                                                                ${h > 0 ? hoursToColor(h) + " text-blue-900 dark:text-blue-100" : "text-gray-300 dark:text-gray-600"}
                                                            `}
                                                        >
                                                            {cell.date.getDate()}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                            {/* Month total */}
                                            {(() => {
                                                const mTotal = cells.reduce((sum, c) => sum + (c ? (calendarData[c.key]?.totalHours || 0) : 0), 0);
                                                return mTotal > 0 ? (
                                                    <p className="text-[10px] font-semibold text-primary mt-2 text-right">{mTotal.toFixed(1)}h total</p>
                                                ) : null;
                                            })()}
                                        </CardBody>
                                    </Card>
                                ))}
                            </div>
                        );
                    })()}

                    {/* ── DAY DETAIL PANEL (Month & Week views) ── */}
                    {selectedCalendarDay && calendarView !== "day" && calendarView !== "year" && (() => {
                        const dayData = calendarData[selectedCalendarDay];
                        const selectedDate = new Date(selectedCalendarDay + "T00:00:00");
                        return (
                            <Card className="border border-primary/30 shadow-md bg-blue-50/30 dark:bg-blue-950/10">
                                <CardHeader className="pb-2 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-primary flex flex-col items-center justify-center text-white">
                                            <span className="text-[9px] uppercase">{selectedDate.toLocaleDateString("en-US", { month: "short" })}</span>
                                            <span className="text-sm font-bold leading-none">{selectedDate.getDate()}</span>
                                        </div>
                                        <div>
                                            <p className="font-bold">{selectedDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
                                            {dayData ? (
                                                <p className="text-xs text-primary font-medium">
                                                    {dayData.totalHours.toFixed(1)}h total · {dayData.entries.length} task{dayData.entries.length !== 1 ? "s" : ""}
                                                </p>
                                            ) : (
                                                <p className="text-xs text-gray-400">No hours logged</p>
                                            )}
                                        </div>
                                    </div>
                                    <button onClick={() => setSelectedCalendarDay(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
                                        <X className="h-4 w-4" />
                                    </button>
                                </CardHeader>
                                <CardBody className="pt-0">
                                    {dayData?.entries.length > 0 ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {dayData.entries.map((e, i) => (
                                                <div key={i} className="bg-white dark:bg-gray-800 p-3 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                                                    <div className="flex items-start justify-between gap-2 mb-2">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: e.color }} />
                                                            <span className="font-semibold text-sm truncate">{e.projectName}</span>
                                                        </div>
                                                        <span className="text-lg font-bold text-primary shrink-0">{e.totalHours.toFixed(1)}h</span>
                                                    </div>
                                                    <p className="text-[10px] text-gray-500 mb-2">{e.projectNumber} • {e.clientName}</p>
                                                    <div className="flex flex-wrap gap-1.5 mb-2">
                                                        <Chip size="sm" variant="flat" color={e.priority === "High" ? "danger" : e.priority === "Medium" ? "warning" : "success"} className="text-[10px]">
                                                            {e.priority}
                                                        </Chip>
                                                        <Chip size="sm" variant="flat" className="text-[10px]">{e.taskType}</Chip>
                                                    </div>
                                                    {(e.hours > 0 || e.qcHours > 0) && (
                                                        <div className="flex gap-3 text-[10px] font-medium border-t border-gray-100 dark:border-gray-700 pt-2 mt-1">
                                                            {e.hours > 0 && <span className="text-blue-600">✏ {e.hours}h Draft</span>}
                                                            {e.qcHours > 0 && <span className="text-green-600">✔ {e.qcHours}h QC</span>}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-8 text-gray-400">
                                            <Calendar className="h-8 w-8 mx-auto mb-2 opacity-30" />
                                            <p className="text-sm">No hours logged on this day</p>
                                        </div>
                                    )}
                                </CardBody>
                            </Card>
                        );
                    })()}
                </div>
            )}

            {/* Task Detail Modal */}
            <TaskDetailModal />

        </div>
    );
}

export default isAuth(TaskHistory, ["employee", "admin", "super", "super developer", "super_developer", "manager", "coordinator"]);
