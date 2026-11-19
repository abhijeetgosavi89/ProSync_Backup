"use client";
import React, { useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import { GetCall } from "@/app/assets/apicall";
import { format, parseISO, subDays, startOfMonth, endOfMonth, differenceInDays } from "date-fns";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    AlertCircle,
    CheckCircle,
    Clock,
    TrendingUp,
    TrendingDown,
    Package,
    Target,
    BarChart3,
    Users,
    Calendar,
    Timer,
    Star,
} from "lucide-react";
import { errorInRange } from "@/app/utils/errorPeriod";

/**
 * 📊 ClientAnalyticsTab - Comprehensive Client Performance Analytics
 * Shows:
 * - Total error count by client
 * - Task delivery statistics
 * - Average hours per task
 * - On-time delivery rate
 * - Task type distribution
 * - Performance trends
 */
export default function ClientAnalyticsTab({ clientId, clientName }) {
    const user = useSelector((state) => state.user.user);
    const [dateRange, setDateRange] = useState("30"); // days

    // Fetch tasks for this client
    const { data: tasksData, isLoading } = useQuery({
        queryKey: ["clientTasks", clientId, dateRange],
        queryFn: async () => {
            // Fetch all tasks and filter by client
            const res = await GetCall("task", "", user?.token);
            if (res.status === 200) {
                const allTasks = res.data?.tasks || res.data || [];
                // Flatten if nested by department
                const flatTasks = Array.isArray(allTasks)
                    ? allTasks.flatMap((t) => t.tasks || [t])
                    : [];
                // Filter by client
                return flatTasks.filter((t) => t.project?.clientId === clientId);
            }
            throw new Error("Failed to fetch tasks");
        },
        enabled: !!user?.token && !!clientId,
        staleTime: 2 * 60 * 1000, // 2 minutes
    });

    // Calculate analytics
    const analytics = useMemo(() => {
        const tasks = tasksData || [];
        const now = new Date();
        const rangeStart = subDays(now, parseInt(dateRange));

        // Filter tasks within date range
        const filteredTasks = tasks.filter((t) => {
            const assigned = t.assignedDate ? parseISO(t.assignedDate) : null;
            return assigned && assigned >= rangeStart;
        });

        // === CORE METRICS ===

        // Total tasks
        const totalTasks = filteredTasks.length;

        // Completed tasks
        const completedTasks = filteredTasks.filter(
            (t) => t.draftingStatus === "Completed"
        );
        const completedCount = completedTasks.length;

        // Delivered tasks
        const deliveredTasks = filteredTasks.filter(
            (t) => t.isTaskDelivered === true
        );
        const deliveredCount = deliveredTasks.length;

        // In Progress
        const inProgressCount = filteredTasks.filter(
            (t) => t.draftingStatus === "In Progress"
        ).length;

        // === ERROR ANALYSIS ===
        let totalErrors = 0;
        let tasksWithErrors = 0;
        const errorsByType = {};

        // Errors by the shared period rule (the period the task ended: delivery → completion → date marked),
        // over every task of the client — not only tasks assigned in the range.
        tasks.forEach((task) => {
            let taskErrors = 0;
            (task.employee || []).forEach((emp) => {
                (emp.employeeErrors || []).forEach((err) => {
                    if (!errorInRange(task, err, rangeStart, now)) return;
                    taskErrors++;
                    const type = err.errorTypeId || "Unknown";
                    errorsByType[type] = (errorsByType[type] || 0) + 1;
                });
            });
            totalErrors += taskErrors;
            if (taskErrors > 0) tasksWithErrors++;
        });

        const errorRate = totalTasks > 0 ? (tasksWithErrors / totalTasks) * 100 : 0;
        const avgErrorsPerTask = totalTasks > 0 ? totalErrors / totalTasks : 0;

        // === HOURS ANALYSIS ===
        let totalDraftingHours = 0;
        let totalQcHours = 0;

        filteredTasks.forEach((task) => {
            totalDraftingHours += task.draftingHours || 0;
            totalQcHours += task.qcHours || 0;
        });

        const avgHoursPerTask = totalTasks > 0
            ? (totalDraftingHours + totalQcHours) / totalTasks
            : 0;

        // === DELIVERY ANALYSIS ===
        let onTimeDeliveries = 0;
        let lateDeliveries = 0;

        completedTasks.forEach((task) => {
            const dueDate = task.dueDateByClient ? parseISO(task.dueDateByClient) : null;
            const deliveryDate = task.taskDeliveryDate ? parseISO(task.taskDeliveryDate) : null;

            if (dueDate && deliveryDate) {
                if (deliveryDate <= dueDate) {
                    onTimeDeliveries++;
                } else {
                    lateDeliveries++;
                }
            } else if (dueDate && !deliveryDate && task.draftingStatus === "Completed") {
                // Completed but no delivery date - check if past due
                if (now > dueDate) {
                    lateDeliveries++;
                }
            }
        });

        const onTimeRate = completedCount > 0
            ? (onTimeDeliveries / completedCount) * 100
            : 100;

        // === TASK TYPE DISTRIBUTION ===
        const taskTypeDistribution = {};
        filteredTasks.forEach((task) => {
            const type = task.taskType || "Unknown";
            taskTypeDistribution[type] = (taskTypeDistribution[type] || 0) + 1;
        });

        // === ORDER TYPE DISTRIBUTION ===
        const orderTypeDistribution = {};
        filteredTasks.forEach((task) => {
            (task.orderType || []).forEach((ot) => {
                orderTypeDistribution[ot] = (orderTypeDistribution[ot] || 0) + 1;
            });
        });

        // === PRIORITY DISTRIBUTION ===
        const priorityDistribution = {};
        filteredTasks.forEach((task) => {
            const priority = task.priority || "Moderate";
            priorityDistribution[priority] = (priorityDistribution[priority] || 0) + 1;
        });

        // === TEAM MEMBERS ===
        const teamMembers = new Set();
        filteredTasks.forEach((task) => {
            (task.employee || []).forEach((emp) => {
                if (emp._id) teamMembers.add(emp._id);
            });
        });

        // === AVERAGE TURNAROUND TIME ===
        let totalTurnaroundDays = 0;
        let turnaroundCount = 0;

        completedTasks.forEach((task) => {
            const assigned = task.assignedDate ? parseISO(task.assignedDate) : null;
            const delivery = task.taskDeliveryDate ? parseISO(task.taskDeliveryDate) : null;

            if (assigned && delivery) {
                const days = differenceInDays(delivery, assigned);
                if (days >= 0) {
                    totalTurnaroundDays += days;
                    turnaroundCount++;
                }
            }
        });

        const avgTurnaround = turnaroundCount > 0
            ? totalTurnaroundDays / turnaroundCount
            : 0;

        return {
            totalTasks,
            completedCount,
            deliveredCount,
            inProgressCount,
            totalErrors,
            tasksWithErrors,
            errorRate,
            avgErrorsPerTask,
            totalDraftingHours,
            totalQcHours,
            avgHoursPerTask,
            onTimeDeliveries,
            lateDeliveries,
            onTimeRate,
            taskTypeDistribution,
            orderTypeDistribution,
            priorityDistribution,
            teamMembersCount: teamMembers.size,
            avgTurnaround,
        };
    }, [tasksData, dateRange]);

    if (isLoading) {
        return (
            <div className="space-y-4 p-4">
                <Skeleton className="h-8 w-48" />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-28" />
                    ))}
                </div>
            </div>
        );
    }

    return (
        <ScrollArea className="h-[600px]">
            <div className="p-4 space-y-6">
                {/* Header with Date Range Selector */}
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            <BarChart3 className="w-5 h-5 text-primary" />
                            Client Analytics: {clientName || "Unknown Client"}
                        </h2>
                        <p className="text-sm text-muted-foreground mt-1">
                            Performance insights and metrics
                        </p>
                    </div>
                    <Select value={dateRange} onValueChange={setDateRange}>
                        <SelectTrigger className="w-[140px]">
                            <SelectValue placeholder="Date Range" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="7">Last 7 Days</SelectItem>
                            <SelectItem value="30">Last 30 Days</SelectItem>
                            <SelectItem value="90">Last 90 Days</SelectItem>
                            <SelectItem value="365">Last Year</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {/* Key Metrics Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Total Tasks */}
                    <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800">
                        <CardContent className="pt-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase">
                                        Total Tasks
                                    </p>
                                    <p className="text-2xl font-bold text-blue-800 dark:text-blue-200">
                                        {analytics.totalTasks}
                                    </p>
                                    <p className="text-xs text-blue-600/70">
                                        {analytics.completedCount} completed
                                    </p>
                                </div>
                                <div className="p-3 bg-blue-100 dark:bg-blue-900/50 rounded-full">
                                    <Package className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Deliveries */}
                    <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30 border-green-200 dark:border-green-800">
                        <CardContent className="pt-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-green-600 dark:text-green-400 uppercase">
                                        Deliveries
                                    </p>
                                    <p className="text-2xl font-bold text-green-800 dark:text-green-200">
                                        {analytics.deliveredCount}
                                    </p>
                                    <p className="text-xs text-green-600/70">
                                        {analytics.onTimeRate.toFixed(0)}% on-time
                                    </p>
                                </div>
                                <div className="p-3 bg-green-100 dark:bg-green-900/50 rounded-full">
                                    <CheckCircle className="w-6 h-6 text-green-600 dark:text-green-400" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Error Count */}
                    <Card className={`bg-gradient-to-br ${analytics.totalErrors > 0 ? 'from-red-50 to-orange-50 dark:from-red-950/30 dark:to-orange-950/30 border-red-200 dark:border-red-800' : 'from-green-50 to-teal-50 dark:from-green-950/30 dark:to-teal-950/30 border-green-200 dark:border-green-800'}`}>
                        <CardContent className="pt-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className={`text-xs font-medium uppercase ${analytics.totalErrors > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
                                        Total Errors
                                    </p>
                                    <p className={`text-2xl font-bold ${analytics.totalErrors > 0 ? 'text-red-800 dark:text-red-200' : 'text-green-800 dark:text-green-200'}`}>
                                        {analytics.totalErrors}
                                    </p>
                                    <p className={`text-xs ${analytics.totalErrors > 0 ? 'text-red-600/70' : 'text-green-600/70'}`}>
                                        {analytics.errorRate.toFixed(1)}% error rate
                                    </p>
                                </div>
                                <div className={`p-3 rounded-full ${analytics.totalErrors > 0 ? 'bg-red-100 dark:bg-red-900/50' : 'bg-green-100 dark:bg-green-900/50'}`}>
                                    <AlertCircle className={`w-6 h-6 ${analytics.totalErrors > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`} />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Avg Turnaround */}
                    <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30 border-purple-200 dark:border-purple-800">
                        <CardContent className="pt-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-purple-600 dark:text-purple-400 uppercase">
                                        Avg Turnaround
                                    </p>
                                    <p className="text-2xl font-bold text-purple-800 dark:text-purple-200">
                                        {analytics.avgTurnaround.toFixed(1)} days
                                    </p>
                                    <p className="text-xs text-purple-600/70">
                                        {analytics.avgHoursPerTask.toFixed(1)}h avg per task
                                    </p>
                                </div>
                                <div className="p-3 bg-purple-100 dark:bg-purple-900/50 rounded-full">
                                    <Timer className="w-6 h-6 text-purple-600 dark:text-purple-400" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Secondary Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Hours Breakdown */}
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Clock className="w-4 h-4" />
                                Hours Breakdown
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">Drafting Hours</span>
                                    <Badge variant="secondary">{analytics.totalDraftingHours.toFixed(1)}h</Badge>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">QC Hours</span>
                                    <Badge variant="secondary">{analytics.totalQcHours.toFixed(1)}h</Badge>
                                </div>
                                <div className="flex items-center justify-between border-t pt-2">
                                    <span className="text-sm font-medium">Total Hours</span>
                                    <Badge>{(analytics.totalDraftingHours + analytics.totalQcHours).toFixed(1)}h</Badge>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Task Type Distribution */}
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Target className="w-4 h-4" />
                                Task Types
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-2">
                                {Object.entries(analytics.taskTypeDistribution)
                                    .sort((a, b) => b[1] - a[1])
                                    .slice(0, 4)
                                    .map(([type, count]) => (
                                        <div key={type} className="flex items-center justify-between">
                                            <span className="text-sm text-muted-foreground">{type}</span>
                                            <Badge variant="outline">{count}</Badge>
                                        </div>
                                    ))}
                                {Object.keys(analytics.taskTypeDistribution).length === 0 && (
                                    <p className="text-sm text-muted-foreground">No data</p>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Team & Priority */}
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Users className="w-4 h-4" />
                                Team & Priority
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">Team Members</span>
                                    <Badge variant="secondary">{analytics.teamMembersCount}</Badge>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">High Priority</span>
                                    <Badge variant="destructive">
                                        {analytics.priorityDistribution["High"] || 0}
                                    </Badge>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">In Progress</span>
                                    <Badge variant="secondary">{analytics.inProgressCount}</Badge>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Quality & Delivery Stats */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Delivery Performance */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <Calendar className="w-4 h-4" />
                                Delivery Performance
                            </CardTitle>
                            <CardDescription>On-time vs. late deliveries</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-center gap-8">
                                <div className="flex-1 text-center">
                                    <div className="text-3xl font-bold text-green-600">
                                        {analytics.onTimeDeliveries}
                                    </div>
                                    <p className="text-sm text-muted-foreground">On-Time</p>
                                </div>
                                <div className="w-px h-12 bg-border" />
                                <div className="flex-1 text-center">
                                    <div className="text-3xl font-bold text-red-600">
                                        {analytics.lateDeliveries}
                                    </div>
                                    <p className="text-sm text-muted-foreground">Late</p>
                                </div>
                                <div className="w-px h-12 bg-border" />
                                <div className="flex-1 text-center">
                                    <div className={`text-3xl font-bold ${analytics.onTimeRate >= 90 ? 'text-green-600' : analytics.onTimeRate >= 70 ? 'text-yellow-600' : 'text-red-600'}`}>
                                        {analytics.onTimeRate.toFixed(0)}%
                                    </div>
                                    <p className="text-sm text-muted-foreground">On-Time Rate</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Error Insights */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                                <AlertCircle className="w-4 h-4" />
                                Error Insights
                            </CardTitle>
                            <CardDescription>Quality control metrics</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-center gap-8">
                                <div className="flex-1 text-center">
                                    <div className="text-3xl font-bold">{analytics.totalErrors}</div>
                                    <p className="text-sm text-muted-foreground">Total Errors</p>
                                </div>
                                <div className="w-px h-12 bg-border" />
                                <div className="flex-1 text-center">
                                    <div className="text-3xl font-bold">{analytics.tasksWithErrors}</div>
                                    <p className="text-sm text-muted-foreground">Tasks w/ Errors</p>
                                </div>
                                <div className="w-px h-12 bg-border" />
                                <div className="flex-1 text-center">
                                    <div className={`text-3xl font-bold ${analytics.avgErrorsPerTask <= 0.5 ? 'text-green-600' : analytics.avgErrorsPerTask <= 2 ? 'text-yellow-600' : 'text-red-600'}`}>
                                        {analytics.avgErrorsPerTask.toFixed(2)}
                                    </div>
                                    <p className="text-sm text-muted-foreground">Avg per Task</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </ScrollArea>
    );
}
