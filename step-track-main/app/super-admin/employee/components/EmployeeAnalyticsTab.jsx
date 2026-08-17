"use client";
import React, { useState, useMemo, useEffect } from "react";
import { useSelector } from "react-redux";
import { PostCall, GetCall } from "@/app/assets/apicall";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    Area,
    AreaChart,
    Legend,
} from "recharts";
import {
    Users,
    Clock,
    TrendingUp,
    TrendingDown,
    Activity,
    Award,
    AlertTriangle,
    CheckCircle2,
    Calendar as CalendarIcon,
    Download,
    RefreshCw,
    Target,
    Zap,
    Star,
    Timer,
    BarChart3,
    ArrowUpRight,
    ArrowDownRight,
    Search,
    Trophy,
    Medal,
} from "lucide-react";
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, isWithinInterval, differenceInCalendarDays } from "date-fns";
import { cn } from "@/lib/utils";

// Color palette for charts
const CHART_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#06b6d4", "#84cc16"];

/**
 * 📊 EmployeeAnalyticsTab - Comprehensive Employee Analytics Dashboard
 * Shows attendance, productivity, performance metrics with date range filtering
 */
export default function EmployeeAnalyticsTab() {
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(true);
    const [employees, setEmployees] = useState([]);
    const [tasks, setTasks] = useState([]);
    const [dateRange, setDateRange] = useState("week"); // today, week, month, year, custom
    const [customDateRange, setCustomDateRange] = useState({ from: null, to: null });
    const [selectedEmployee, setSelectedEmployee] = useState("all");
    const [showAllPerformers, setShowAllPerformers] = useState(true);
    const [rankingSearch, setRankingSearch] = useState("");

    // Roles to track
    const ROLES = ["Designer", "Record Owner", "Task Leader", "QC Member", "QC+Task Leader", "QC+Record Owner", "Record Owner+Task Leader"];

    const [backendMetrics, setBackendMetrics] = useState(null);

    // Fetch data on mount and date range change
    useEffect(() => {
        fetchData();
    }, [dateRange, customDateRange]);

    const fetchData = async () => {
        setLoading(true);
        try {
            // 1. Fetch backend-aggregated workforce metrics (Accurate)
            const workforceRes = await PostCall(
                "analytics/workforce", 
                { dateRange, customRange: customDateRange }, 
                user?.token
            );
            
            if (workforceRes?.status === 200) {
                setBackendMetrics(workforceRes.data?.data);
            }

            // 2. Fetch employees for metadata
            const empRes = await PostCall("user/get-all-user-v2", { page: 1, limit: 100, filter: "active" }, user?.token);
            if (empRes?.status === 200) {
                setEmployees(empRes.data?.users || []);
            }

            // 3. Fetch recent tasks for granular breakdowns (Distributions/Performers)
            const [taskRes, completedRes] = await Promise.all([
                GetCall("task", { limit: 1000 }, user?.token),
                GetCall("completed-live-task", { limit: 1000 }, user?.token)
            ]);

            let allTasks = [];
            if (taskRes?.status === 200) {
                const liveTasks = taskRes.data?.tasks || taskRes.data || [];
                allTasks = [...allTasks, ...(Array.isArray(liveTasks) ? liveTasks : [liveTasks])];
            }
            if (completedRes?.status === 200) {
                const completedTasks = completedRes.data?.tasks || completedRes.data || [];
                allTasks = [...allTasks, ...(Array.isArray(completedTasks) ? completedTasks : [completedTasks])];
            }
            setTasks(allTasks);
        } catch (error) {
            console.error("Error fetching analytics data:", error);
        } finally {
            setLoading(false);
        }
    };

    // Get date range bounds
    const getDateBounds = () => {
        const now = new Date();
        switch (dateRange) {
            case "today":
                return { start: new Date(now.setHours(0, 0, 0, 0)), end: new Date() };
            case "week":
                return { start: startOfWeek(now), end: endOfWeek(now) };
            case "month":
                return { start: startOfMonth(now), end: endOfMonth(now) };
            case "year":
                return { start: startOfYear(now), end: endOfYear(now) };
            case "custom":
                return { start: customDateRange.from, end: customDateRange.to || new Date() };
            case "all":
                return { start: new Date(0), end: new Date() };
            default:
                return { start: subDays(now, 7), end: now };
        }
    };

    // Calculate comprehensive metrics
    const metrics = useMemo(() => {
        const { start, end } = getDateBounds();
        if (!start || !end) return null;

        const employeeStats = {};
        let totalHours = 0;
        let totalQcHours = 0;
        let totalTasks = 0;
        let completedTasks = 0;
        let totalErrors = 0;
        const dailyHours = {};
        const departmentStats = {};
        const taskTypeStats = {};
        const orderTypeStats = {};

        // Initialize employee stats
        employees.forEach((emp) => {
            employeeStats[emp._id] = {
                name: `${emp.firstName} ${emp.lastName}`,
                initials: emp.initials,
                department: emp.department,
                color: emp.color,
                hoursWorked: 0,
                qcHours: 0,
                tasksCompleted: 0,
                tasksAssigned: 0,
                errors: 0,
                loginDays: 0,
                lastLogin: emp.lastLoginAt,
                dailyHours: {},
                roleHours: ROLES.reduce((acc, role) => ({ ...acc, [role]: 0 }), {}),
            };
        });

        // Process tasks and worklogs
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap(t => t.tasks || [t]) : [];

        flatTasks.forEach((task) => {
            const taskAssignedDate = new Date(task.assignedDate || task.createdAt);
            const isTaskInPeriod = taskAssignedDate && start && end && isWithinInterval(taskAssignedDate, { start, end });

            // 1. Task Counts & Metadata (Based on Assignment Date)
            if (isTaskInPeriod) {
                totalTasks++;
                if (task.draftingStatus === "Completed") {
                    completedTasks++;
                }

                // Task Type Stats
                const tType = task.taskType || "Unspecified";
                if (!taskTypeStats[tType]) taskTypeStats[tType] = 0;
                taskTypeStats[tType]++;

                // Order Type Stats
                let oTypes = [];
                if (Array.isArray(task.orderType)) oTypes = task.orderType;
                else if (typeof task.orderType === 'string') oTypes = [task.orderType];

                oTypes.forEach(type => {
                    const t = type || "Unspecified";
                    if (!orderTypeStats[t]) orderTypeStats[t] = 0;
                    orderTypeStats[t]++;
                });

                // Assignees & Task Completion
                (task.employee || []).forEach((emp) => {
                    const empId = emp._id || emp.id;
                    if (employeeStats[empId]) {
                        employeeStats[empId].tasksAssigned++;
                        if (task.draftingStatus === "Completed") {
                            employeeStats[empId].tasksCompleted++;
                        }
                    }
                });
            }

            // 2. Work Logs (Based on Log Date - INDEPENDENT of Task Date)
            (task.employee || []).forEach((emp) => {
                const empId = emp._id || emp.id;
                if (!employeeStats[empId]) return;

                (emp.workLogs || []).forEach((log) => {
                    const logDate = new Date(log.date);
                    if (logDate && start && end && isWithinInterval(logDate, { start, end })) {
                        const hours = parseFloat(log.hours) || 0;
                        const qcHrs = parseFloat(log.qcHours) || 0;

                        totalHours += hours;
                        totalQcHours += qcHrs;

                        employeeStats[empId].hoursWorked += hours;
                        employeeStats[empId].qcHours += qcHrs;

                        // Role Breakdown
                        const role = emp.workType || "Designer";
                        if (employeeStats[empId].roleHours[role] !== undefined) {
                            employeeStats[empId].roleHours[role] += hours;
                        } else {
                            // Handle unexpected roles
                            employeeStats[empId].roleHours[role] = (employeeStats[empId].roleHours[role] || 0) + hours;
                        }

                        // Daily breakdown
                        const dateKey = format(logDate, "yyyy-MM-dd");
                        dailyHours[dateKey] = (dailyHours[dateKey] || 0) + hours;
                        employeeStats[empId].dailyHours[dateKey] = (employeeStats[empId].dailyHours[dateKey] || 0) + hours;

                        // Department Stats Aggregation (by hours)
                        if (!departmentStats[employeeStats[empId].department]) {
                            departmentStats[employeeStats[empId].department] = { hours: 0 };
                        }
                        departmentStats[employeeStats[empId].department].hours += hours;
                    }
                });

                // 3. Errors (Based on Error Date)
                (emp.employeeErrors || []).forEach((err) => {
                    // Fix: Use addedAt or fallback to createdAt
                    const errDate = new Date(err.addedAt || err.createdAt);
                    if (errDate && start && end && isWithinInterval(errDate, { start, end })) {
                        totalErrors++;
                        employeeStats[empId].errors++;
                    }
                });
            });
        });

        // Calculate login days for each employee
        employees.forEach((emp) => {
            if (emp.lastLoginAt) {
                const loginDate = new Date(emp.lastLoginAt);
                if (loginDate && start && end && isWithinInterval(loginDate, { start, end })) {
                    employeeStats[emp._id].loginDays = 1;
                }
            }
        });

        // Top performers (by hours worked + tasks completed as tie breaker)
        const allPerformers = Object.entries(employeeStats)
            .map(([id, data]) => ({ id, ...data }))
            .filter(emp => {
                if (!rankingSearch) return true;
                const searchLower = rankingSearch.toLowerCase();
                return emp.name.toLowerCase().includes(searchLower) ||
                    (emp.department && emp.department.toLowerCase().includes(searchLower));
            })
            .sort((a, b) => b.hoursWorked - a.hoursWorked || b.tasksCompleted - a.tasksCompleted);

        const topPerformers = showAllPerformers ? allPerformers : allPerformers.slice(0, 10);

        // Calculate averages (Local Fallbacks)
        const activeEmployees = Object.values(employeeStats).filter(e => e.hoursWorked > 0).length;
        const completionRate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

        // Combine with Backend Metrics (Single Source of Truth for Totals/Trend)
        const finalTotalHours = backendMetrics?.summary?.totalHours ?? totalHours;
        const finalActiveWorkers = backendMetrics?.summary?.uniqueActiveWorkers ?? activeEmployees;
        const finalTotalTasks = backendMetrics?.summary?.totalTasks ?? totalTasks;
        const finalCompletedTasks = backendMetrics?.summary?.completedTasks ?? completedTasks;
        const finalTotalErrors = backendMetrics?.summary?.totalErrors ?? totalErrors;

        // Use Backend Trend if available, otherwise use local
        let chartData = [];
        const sourceData = backendMetrics?.dailyTrend || [];
        const sourceMap = sourceData.reduce((acc, t) => ({ ...acc, [t.date]: t.hours }), {});

        // Generate Continuous Daily Chart Data (Always include all days)
        let chartStart = start;
        let chartEnd = end;
        
        if (dateRange === "all" && sourceData.length > 0) {
            chartStart = new Date(sourceData[0].date);
        }

        if (chartStart && chartEnd && chartStart <= chartEnd) {
            const diffDays = differenceInCalendarDays(chartEnd, chartStart);
            
            if (diffDays <= 365) {
                // Daily points for short ranges
                const curr = new Date(chartStart);
                while (curr <= chartEnd) {
                    const dStr = format(curr, "yyyy-MM-dd");
                    chartData.push({
                        date: format(curr, "MMM dd"),
                        fullDate: dStr,
                        hours: Math.round((sourceMap[dStr] || 0) * 10) / 10
                    });
                    curr.setDate(curr.getDate() + 1);
                    if (chartData.length > 500) break;
                }
            } else {
                // Aggregate by Month for very long ranges
                const curr = new Date(chartStart);
                curr.setDate(1); 
                while (curr <= chartEnd) {
                    const mStr = format(curr, "yyyy-MM");
                    let monthTotal = 0;
                    Object.entries(sourceMap).forEach(([d, h]) => {
                        if (d.startsWith(mStr)) monthTotal += h;
                    });
                    
                    chartData.push({
                        date: format(curr, "MMM yyyy"),
                        fullDate: mStr,
                        hours: Math.round(monthTotal * 10) / 10
                    });
                    curr.setMonth(curr.getMonth() + 1);
                }
            }
        }
        // Format charts data (Keep these as they are granular)
        const departmentBreakdown = Object.entries(departmentStats)
            .map(([name, data]) => ({ name: name || "Unknown", value: Math.round(data.hours * 10) / 10 }))
            .filter((d) => d.value > 0);

        const taskTypeBreakdown = Object.entries(taskTypeStats)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);

        const orderTypeBreakdown = Object.entries(orderTypeStats)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);

        // Averages
        const avgHoursPerEmployee = activeEmployees > 0 ? totalHours / activeEmployees : 0;
        const avgProductivity = activeEmployees > 0 ? (completedTasks / activeEmployees) : 0;

        return {
            totalEmployees: employees.length,
            activeEmployees: finalActiveWorkers,
            totalHours: Math.round(finalTotalHours * 10) / 10,
            totalQcHours: Math.round(totalQcHours * 10) / 10,
            totalTasks: finalTotalTasks,
            completedTasks: finalCompletedTasks,
            totalErrors: finalTotalErrors,
            avgHoursPerEmployee: backendMetrics?.summary?.avgHoursPerEmp ?? Math.round(avgHoursPerEmployee * 10) / 10,
            completionRate: backendMetrics?.summary?.completionRate ?? Math.round(completionRate),
            avgProductivity: Math.round(avgProductivity * 10) / 10,
            topPerformers,
            dailyHoursChart: chartData,
            departmentBreakdown,
            taskTypeBreakdown,
            orderTypeBreakdown,
            employeeStats,
        };
    }, [employees, tasks, dateRange, customDateRange, showAllPerformers, rankingSearch, backendMetrics]);

    // Export to Excel
    const handleExport = () => {
        if (!metrics) return;

        // Create CSV content
        const headers = ["Employee", "Department", "Hours Worked", "QC Hours", "Tasks Completed", "Tasks Assigned", "Errors"];
        const rows = metrics.topPerformers.map(emp => [
            emp.name,
            emp.department,
            emp.hoursWorked,
            emp.qcHours,
            emp.tasksCompleted,
            emp.tasksAssigned,
            emp.errors,
            ...ROLES.map(role => (emp.roleHours[role] || 0).toFixed(1))
        ]);

        const csvHeaders = [...headers, ...ROLES.map(r => `${r} Hours`)];
        const csv = [csvHeaders, ...rows].map(row => row.join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `employee-analytics-${format(new Date(), "yyyy-MM-dd")}.csv`;
        a.click();
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
            </div>
        );
    }

    return (
        <div className="space-y-6 p-4">
            {/* Header with Date Range Picker */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <BarChart3 className="w-6 h-6 text-blue-500" />
                        Employee Analytics
                    </h2>
                    <p className="text-sm text-muted-foreground">Attendance, productivity, and performance insights</p>
                </div>

                <div className="flex items-center gap-3">
                    {/* Date Range Selector */}
                    <Select value={dateRange} onValueChange={setDateRange}>
                        <SelectTrigger className="w-[160px]">
                            <CalendarIcon className="w-4 h-4 mr-2" />
                            <SelectValue placeholder="Date Range" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="today">Today</SelectItem>
                            <SelectItem value="week">This Week</SelectItem>
                            <SelectItem value="month">This Month</SelectItem>
                            <SelectItem value="year">This Year</SelectItem>
                            <SelectItem value="all">All Time</SelectItem>
                            <SelectItem value="custom">Custom Range</SelectItem>
                        </SelectContent>
                    </Select>

                    {/* Custom Date Range Picker */}
                    {dateRange === "custom" && (
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button variant="outline" className="w-[240px]">
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {customDateRange.from ? (
                                        customDateRange.to ? (
                                            <>
                                                {format(customDateRange.from, "LLL dd")} - {format(customDateRange.to, "LLL dd")}
                                            </>
                                        ) : (
                                            format(customDateRange.from, "LLL dd, y")
                                        )
                                    ) : (
                                        <span>Pick a date range</span>
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="end">
                                <Calendar
                                    mode="range"
                                    selected={customDateRange}
                                    onSelect={setCustomDateRange}
                                    initialFocus
                                />
                            </PopoverContent>
                        </Popover>
                    )}

                    <Button variant="outline" size="icon" onClick={fetchData}>
                        <RefreshCw className="w-4 h-4" />
                    </Button>

                    <Button onClick={handleExport} className="gap-2">
                        <Download className="w-4 h-4" />
                        Export
                    </Button>
                </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {/* Total Employees */}
                <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/50">
                                <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Employees</p>
                                <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{metrics?.totalEmployees || 0}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Active Today */}
                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30 border-green-200 dark:border-green-800">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/50">
                                <Activity className="w-5 h-5 text-green-600 dark:text-green-400" />
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground uppercase tracking-wider">Active Workers</p>
                                <p className="text-2xl font-bold text-green-600 dark:text-green-400">{metrics?.activeEmployees || 0}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Total Hours */}
                <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30 border-purple-200 dark:border-purple-800">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/50">
                                <Clock className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Hours</p>
                                <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">{metrics?.totalHours || 0}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Avg Hours/Employee */}
                <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/50">
                                <Timer className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground uppercase tracking-wider">Avg Hours/Emp</p>
                                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{metrics?.avgHoursPerEmployee || 0}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Completion Rate */}
                <Card className="bg-gradient-to-br from-teal-50 to-cyan-50 dark:from-teal-950/30 dark:to-cyan-950/30 border-teal-200 dark:border-teal-800">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-teal-100 dark:bg-teal-900/50">
                                <Target className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground uppercase tracking-wider">Completion</p>
                                <p className="text-2xl font-bold text-teal-600 dark:text-teal-400">{metrics?.completionRate || 0}%</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Total Errors */}
                <Card className={cn(
                    "border",
                    metrics?.totalErrors > 0
                        ? "bg-gradient-to-br from-red-50 to-rose-50 dark:from-red-950/30 dark:to-rose-950/30 border-red-200 dark:border-red-800"
                        : "bg-gradient-to-br from-gray-50 to-slate-50 dark:from-gray-950/30 dark:to-slate-950/30 border-gray-200 dark:border-gray-800"
                )}>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className={cn(
                                "p-2 rounded-lg",
                                metrics?.totalErrors > 0 ? "bg-red-100 dark:bg-red-900/50" : "bg-gray-100 dark:bg-gray-900/50"
                            )}>
                                <AlertTriangle className={cn(
                                    "w-5 h-5",
                                    metrics?.totalErrors > 0 ? "text-red-600 dark:text-red-400" : "text-gray-400"
                                )} />
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Errors</p>
                                <p className={cn(
                                    "text-2xl font-bold",
                                    metrics?.totalErrors > 0 ? "text-red-600 dark:text-red-400" : "text-gray-400"
                                )}>{metrics?.totalErrors || 0}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Daily Hours Trend - Full Width on Mobile, Half on Desktop */}
                <Card className="col-span-1 md:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <TrendingUp className="w-5 h-5 text-blue-500" />
                            Hours Trend
                        </CardTitle>
                        <CardDescription>Daily hours worked in selected period</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="h-[300px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={metrics?.dailyHoursChart || []}>
                                    <defs>
                                        <linearGradient id="hoursGradient" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                    <XAxis dataKey="date" className="text-xs" />
                                    <YAxis className="text-xs" />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: "var(--background)",
                                            border: "1px solid var(--border)",
                                            borderRadius: "8px",
                                        }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="hours"
                                        stroke="#3b82f6"
                                        strokeWidth={2}
                                        fillOpacity={1}
                                        fill="url(#hoursGradient)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>

                {/* Department Breakdown */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Users className="w-5 h-5 text-purple-500" />
                            By Department
                        </CardTitle>
                        <CardDescription>Hours distribution across departments</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="h-[250px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={metrics?.departmentBreakdown || []}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={2}
                                        dataKey="value"
                                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                    >
                                        {(metrics?.departmentBreakdown || []).map((entry, index) => (
                                            <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>

                {/* Task Type Breakdown */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Target className="w-5 h-5 text-indigo-500" />
                            By Task Type
                        </CardTitle>
                        <CardDescription>Distribution of tasks assigned</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="h-[250px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={metrics?.taskTypeBreakdown || []}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={0}
                                        outerRadius={80}
                                        paddingAngle={2}
                                        dataKey="value"
                                        label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`}
                                    >
                                        {(metrics?.taskTypeBreakdown || []).map((entry, index) => (
                                            <Cell key={entry.name} fill={CHART_COLORS[(index + 2) % CHART_COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>

                {/* Order Type Breakdown */}
                <Card className="col-span-1 md:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Activity className="w-5 h-5 text-orange-500" />
                            By Order Type
                        </CardTitle>
                        <CardDescription>Volume of tasks by order category</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="h-[250px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={metrics?.orderTypeBreakdown || []} layout="vertical">
                                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                                    <XAxis type="number" className="text-xs" />
                                    <YAxis type="category" dataKey="name" width={100} className="text-xs" />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: "var(--background)",
                                            border: "1px solid var(--border)",
                                        }}
                                    />
                                    <Bar dataKey="value" fill="#f97316" radius={[0, 4, 4, 0]} barSize={20} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Top Performers Table */}
            <Card>
                <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Trophy className="w-5 h-5 text-yellow-500" />
                            Employee Performance Ranking
                        </CardTitle>
                        <CardDescription>Employees ranked by hours worked and role distribution</CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search employees..."
                                className="pl-9 h-9"
                                value={rankingSearch}
                                onChange={(e) => setRankingSearch(e.target.value)}
                            />
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowAllPerformers(!showAllPerformers)}
                            className="text-blue-600 hover:text-blue-700 font-medium shrink-0"
                        >
                            {showAllPerformers ? "Show Top 10" : `View All (${Object.keys(metrics?.employeeStats || {}).length})`}
                            <ArrowUpRight className={cn("w-4 h-4 ml-1 transition-transform", showAllPerformers && "rotate-180")} />
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-0 sm:p-6">
                    <div className="relative max-h-[600px] overflow-auto border rounded-md mx-4 sm:mx-0">
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="border-b dark:border-gray-700 sticky top-0 bg-white dark:bg-slate-900 z-10">
                                    <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Rank</th>
                                    <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Employee</th>
                                    <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Department</th>
                                    <th className="text-right py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Hours</th>
                                    <th className="text-right py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Role Breakdown (Hrs)</th>
                                    <th className="text-right py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">QC Hours</th>
                                    <th className="text-right py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Tasks Done</th>
                                    <th className="text-right py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Errors</th>
                                    <th className="text-left py-3 px-4 text-xs font-semibold text-muted-foreground uppercase bg-muted/50 dark:bg-slate-800">Productivity</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y dark:divide-gray-800">
                                {(metrics?.topPerformers || []).map((emp, index) => {
                                    const productivity = emp.hoursWorked > 0 ? (emp.tasksCompleted / emp.hoursWorked * 10) : 0;
                                    return (
                                        <tr key={emp.id} className="border-b dark:border-gray-800 hover:bg-muted/50 transition-colors">
                                            <td className="py-3 px-4">
                                                <div className={cn(
                                                    "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shadow-sm",
                                                    index === 0 ? "bg-yellow-400 text-white dark:bg-yellow-600 scale-110 ring-2 ring-yellow-200" :
                                                        index === 1 ? "bg-slate-300 text-slate-800 dark:bg-slate-500 ring-2 ring-slate-100" :
                                                            index === 2 ? "bg-amber-600 text-white dark:bg-amber-700 ring-2 ring-amber-100" :
                                                                "bg-muted text-muted-foreground"
                                                )}>
                                                    {index === 0 ? <Medal className="w-4 h-4" /> : index + 1}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-3">
                                                    <div
                                                        className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                                                        style={{ backgroundColor: emp.color || "#6366f1" }}
                                                    >
                                                        {emp.initials || emp.name?.charAt(0)}
                                                    </div>
                                                    <span className="font-medium">{emp.name}</span>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-muted-foreground">{emp.department || "—"}</td>
                                            <td className="py-3 px-4 text-right font-semibold">
                                                <div className="flex flex-col items-end">
                                                    <span>{emp.hoursWorked.toFixed(1)}h</span>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex flex-wrap gap-1 justify-end max-w-[300px] ml-auto">
                                                    {ROLES.map(role => {
                                                        const hrs = emp.roleHours[role] || 0;
                                                        if (hrs === 0) return null;
                                                        return (
                                                            <div key={role} className="flex flex-col items-end">
                                                                <Badge variant="outline" className="text-[10px] py-0 px-1 border-blue-100 bg-blue-50/30 text-blue-700">
                                                                    {role}: {hrs.toFixed(1)}h
                                                                </Badge>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-right text-muted-foreground">{emp.qcHours.toFixed(1)}h</td>
                                            <td className="py-3 px-4 text-right">
                                                <Badge variant="secondary">{emp.tasksCompleted}/{emp.tasksAssigned}</Badge>
                                            </td>
                                            <td className="py-3 px-4 text-right">
                                                {emp.errors > 0 ? (
                                                    <Badge variant="destructive">{emp.errors}</Badge>
                                                ) : (
                                                    <Badge variant="outline" className="text-green-600 border-green-200">0</Badge>
                                                )}
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-2">
                                                    <Progress value={Math.min(productivity * 10, 100)} className="w-24 h-2" />
                                                    <span className="text-xs text-muted-foreground">{productivity.toFixed(1)}</span>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
