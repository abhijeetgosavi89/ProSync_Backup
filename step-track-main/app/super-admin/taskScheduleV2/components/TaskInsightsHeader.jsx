"use client";

import React, { useMemo, useState } from "react";
// shadcn/ui imports
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import {
    TrendingUp,
    TrendingDown,
    AlertCircle,
    CheckCircle2,
    Clock,
    Users,
    Zap,
    Target,
    BarChart3,
    AlertTriangle,
    Calendar,
    Activity,
    Award,
    Flame,
    Timer,
    FileCheck,
    ChevronDown,
    ChevronUp,
    RefreshCw,
} from "lucide-react";
import { differenceInCalendarDays, startOfDay, startOfWeek, isAfter } from "date-fns";

/**
 * 🎯 TaskInsightsHeader - Modern KPI Dashboard with Smart Insights
 * Migrated to shadcn/ui
 */
export default function TaskInsightsHeader({
    tasks = [],
    completedTasks = [],
    onRefresh,
    loading = false,
}) {
    const [isExpanded, setIsExpanded] = useState(true);
    const [showAlerts, setShowAlerts] = useState(true);

    // === CALCULATE METRICS ===
    const metrics = useMemo(() => {
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap((t) => t.tasks || [t]) : [];
        const flatCompleted = Array.isArray(completedTasks) ? completedTasks.flatMap((t) => t.tasks || [t]) : [];
        const allTasks = [...flatTasks, ...flatCompleted];

        let totalHours = 0;
        let totalQCHours = 0;
        let totalErrors = 0;
        let overdueCount = 0;
        let dueToday = 0;
        let dueSoon = 0;
        let highPriority = 0;
        const teamMembers = new Set();
        const statusCounts = { "In Progress": 0, "Pending": 0, "Not Started": 0, "Completed": 0, "On Hold": 0 };
        const projectBreakdown = {};

        flatTasks.forEach((task) => {
            // Team & hours
            (task.employee || []).forEach((emp) => {
                teamMembers.add(emp._id);
                (emp.workLogs || []).forEach((log) => {
                    totalHours += parseFloat(log.hours) || 0;
                    totalQCHours += parseFloat(log.qcHours) || 0;
                });
                totalErrors += (emp.employeeErrors || []).length;
            });

            // Due date analysis
            const dueDate = (task.revisedDueDate || task.dueDateByClient) || task.dueDate;
            if (dueDate) {
                const days = differenceInCalendarDays(new Date(dueDate), startOfDay(new Date()));
                if (days < 0) overdueCount++;
                else if (days === 0) dueToday++;
                else if (days <= 3) dueSoon++;
            }

            // Status & priority
            const status = task.draftingStatus || "Unknown";
            if (statusCounts[status] !== undefined) statusCounts[status]++;
            if (task.priority === "High") highPriority++;

            // Project breakdown
            const projectName = task.project?.projectName || "Unassigned";
            if (!projectBreakdown[projectName]) {
                projectBreakdown[projectName] = { count: 0, hours: 0, errors: 0 };
            }
            projectBreakdown[projectName].count++;
        });

        flatCompleted.forEach(() => {
            statusCounts["Completed"]++;
        });

        const activeCount = flatTasks.length;
        const completedCount = flatCompleted.length;
        const totalCount = activeCount + completedCount;
        const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

        // Health Score (0-100)
        let healthScore = 100;
        healthScore -= overdueCount * 10;
        healthScore -= highPriority * 3;
        healthScore -= Math.min(totalErrors * 2, 20);
        healthScore = Math.max(0, Math.min(100, healthScore));

        // Quality Score
        const qualityScore = totalCount > 0
            ? Math.round(100 - (totalErrors / Math.max(totalCount, 1)) * 100)
            : 100;

        // Velocity (tasks completed per day this week)
        const weekStart = startOfWeek(new Date());
        const completedThisWeek = flatCompleted.filter(t =>
            isAfter(new Date(t.updatedAt), weekStart)
        ).length;
        const daysElapsed = differenceInCalendarDays(new Date(), weekStart) || 1;
        const velocity = (completedThisWeek / daysElapsed).toFixed(1);

        return {
            activeCount,
            completedCount,
            totalCount,
            completionRate,
            totalHours: totalHours.toFixed(1),
            totalQCHours: totalQCHours.toFixed(1),
            totalErrors,
            overdueCount,
            dueToday,
            dueSoon,
            highPriority,
            teamSize: teamMembers.size,
            statusCounts,
            healthScore,
            qualityScore,
            velocity,
            avgHoursPerTask: activeCount > 0 ? (totalHours / activeCount).toFixed(1) : 0,
            projectBreakdown: Object.entries(projectBreakdown).slice(0, 5),
        };
    }, [tasks, completedTasks]);

    // === ALERTS ===
    const alerts = useMemo(() => {
        const items = [];
        if (metrics.overdueCount > 0) {
            items.push({ type: "destructive", icon: AlertCircle, text: `${metrics.overdueCount} overdue tasks`, priority: 1 });
        }
        if (metrics.dueToday > 0) {
            items.push({ type: "warning", icon: Clock, text: `${metrics.dueToday} due today`, priority: 2 });
        }
        if (metrics.dueSoon > 0) {
            items.push({ type: "info", icon: Calendar, text: `${metrics.dueSoon} due in 3 days`, priority: 3 });
        }
        if (metrics.highPriority > 0) {
            items.push({ type: "warning", icon: Flame, text: `${metrics.highPriority} high priority tasks`, priority: 4 });
        }
        if (metrics.totalErrors > 5) {
            items.push({ type: "destructive", icon: AlertTriangle, text: `${metrics.totalErrors} total errors`, priority: 5 });
        }
        return items.sort((a, b) => a.priority - b.priority);
    }, [metrics]);

    // === GRADE CALCULATION ===
    const getGrade = (score) => {
        if (score >= 90) return { grade: "A+", color: "text-green-500", bg: "bg-green-100 dark:bg-green-900/30" };
        if (score >= 80) return { grade: "A", color: "text-green-500", bg: "bg-green-100 dark:bg-green-900/30" };
        if (score >= 70) return { grade: "B", color: "text-blue-500", bg: "bg-blue-100 dark:bg-blue-900/30" };
        if (score >= 60) return { grade: "C", color: "text-yellow-500", bg: "bg-yellow-100 dark:bg-yellow-900/30" };
        if (score >= 50) return { grade: "D", color: "text-orange-500", bg: "bg-orange-100 dark:bg-orange-900/30" };
        return { grade: "F", color: "text-red-500", bg: "bg-red-100 dark:bg-red-900/30" };
    };

    const healthGrade = getGrade(metrics.healthScore);
    const qualityGrade = getGrade(metrics.qualityScore);

    return (
        <div className="space-y-4 mb-6">
            {/* Main Header with Toggle */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl shadow-lg">
                        <Activity className="text-white" size={24} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white">Task Insights</h2>
                        <p className="text-sm text-muted-foreground">Real-time performance metrics</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={onRefresh}
                        className="gap-2"
                        disabled={loading}
                    >
                        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                        Refresh
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="gap-2"
                    >
                        {isExpanded ? (
                            <>Collapse <ChevronUp size={14} /></>
                        ) : (
                            <>Expand <ChevronDown size={14} /></>
                        )}
                    </Button>
                </div>
            </div>

            {isExpanded && (
                <>
                    {/* Primary Metrics Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        {/* Health Score */}
                        <Card className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-0">
                            <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs text-white/70 uppercase tracking-wider">Health</p>
                                        <p className="text-3xl font-bold">{metrics.healthScore}</p>
                                    </div>
                                    <div className={`px-2 py-1 rounded-lg ${healthGrade.bg}`}>
                                        <span className={`text-lg font-bold ${healthGrade.color}`}>{healthGrade.grade}</span>
                                    </div>
                                </div>
                                <Progress
                                    value={metrics.healthScore}
                                    className="mt-2 h-1 bg-white/20"
                                // indicatorClassName="bg-white" // shadcn Progress uses css var or class on indicator, usually controlled via theme
                                />
                            </CardContent>
                        </Card>

                        {/* Active Tasks */}
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                                        <Target className="text-blue-600 dark:text-blue-400" size={18} />
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Active</p>
                                        <p className="text-2xl font-bold text-foreground">{metrics.activeCount}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Completed */}
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
                                        <CheckCircle2 className="text-green-600 dark:text-green-400" size={18} />
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Completed</p>
                                        <p className="text-2xl font-bold text-foreground">{metrics.completedCount}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Hours */}
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
                                        <Timer className="text-purple-600 dark:text-purple-400" size={18} />
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Hours</p>
                                        <p className="text-2xl font-bold text-foreground">{metrics.totalHours}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Team */}
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg">
                                        <Users className="text-orange-600 dark:text-orange-400" size={18} />
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Team</p>
                                        <p className="text-2xl font-bold text-foreground">{metrics.teamSize}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Velocity */}
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg">
                                        <Zap className="text-indigo-600 dark:text-indigo-400" size={18} />
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Velocity</p>
                                        <p className="text-2xl font-bold text-foreground">{metrics.velocity}/d</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Secondary Row: Alerts & Status Breakdown */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        {/* Alerts Section */}
                        <Card className="lg:col-span-1">
                            <CardContent className="p-4">
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="text-sm font-semibold flex items-center gap-2">
                                        <AlertCircle size={14} className="text-orange-500" />
                                        Alerts
                                    </h3>
                                    <Badge variant={alerts.length > 0 ? "outline" : "secondary"} className={alerts.length > 0 ? "text-orange-600 border-orange-200 bg-orange-50" : "bg-green-100 text-green-700 hover:bg-green-200"}>
                                        {alerts.length}
                                    </Badge>
                                </div>
                                {alerts.length > 0 ? (
                                    <div className="space-y-2">
                                        {alerts.slice(0, 4).map((alert, idx) => (
                                            <div
                                                key={idx}
                                                className={`flex items-center gap-2 p-2 rounded-lg ${alert.type === "destructive" ? "bg-red-50 dark:bg-red-900/20" :
                                                    alert.type === "warning" ? "bg-yellow-50 dark:bg-yellow-900/20" :
                                                        "bg-blue-50 dark:bg-blue-900/20"
                                                    }`}
                                            >
                                                <alert.icon size={14} className={
                                                    alert.type === "destructive" ? "text-red-500" :
                                                        alert.type === "warning" ? "text-yellow-500" : "text-blue-500"
                                                } />
                                                <span className="text-xs">{alert.text}</span>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                                        <CheckCircle2 size={16} className="text-green-500" />
                                        <span className="text-sm text-green-700 dark:text-green-300">All clear! No urgent items.</span>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Status Distribution */}
                        <Card className="lg:col-span-1">
                            <CardContent className="p-4">
                                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                    <BarChart3 size={14} className="text-blue-500" />
                                    Status Distribution
                                </h3>
                                <div className="space-y-2">
                                    {Object.entries(metrics.statusCounts)
                                        .filter(([_, count]) => count > 0)
                                        .map(([status, count]) => {
                                            const colors = {
                                                "In Progress": { bg: "bg-blue-500", light: "bg-blue-100", text: "text-blue-700" },
                                                "Pending": { bg: "bg-yellow-500", light: "bg-yellow-100", text: "text-yellow-700" },
                                                "Completed": { bg: "bg-green-500", light: "bg-green-100", text: "text-green-700" },
                                                "On Hold": { bg: "bg-gray-500", light: "bg-gray-100", text: "text-gray-700" },
                                                "Not Started": { bg: "bg-purple-500", light: "bg-purple-100", text: "text-purple-700" },
                                            };
                                            const color = colors[status] || colors["Pending"];
                                            const percentage = metrics.totalCount > 0
                                                ? Math.round((count / metrics.totalCount) * 100) : 0;
                                            return (
                                                <div key={status} className="flex items-center gap-2">
                                                    <div className={`w-2 h-2 rounded-full ${color.bg}`} />
                                                    <span className="text-xs flex-1 truncate">{status}</span>
                                                    <span className="text-xs text-muted-foreground">{count}</span>
                                                    <div className="w-16 h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                                        <div className={`h-full ${color.bg}`} style={{ width: `${percentage}%` }} />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Quality & Performance */}
                        <Card className="lg:col-span-1">
                            <CardContent className="p-4">
                                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                    <Award size={14} className="text-yellow-500" />
                                    Performance
                                </h3>
                                <div className="grid grid-cols-2 gap-3">
                                    <TooltipProvider>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className={`p-3 rounded-lg ${qualityGrade.bg} text-center cursor-help`}>
                                                    <p className="text-xs text-muted-foreground">Quality</p>
                                                    <p className={`text-xl font-bold ${qualityGrade.color}`}>{metrics.qualityScore}%</p>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p>Quality Score based on error rate</p>
                                            </TooltipContent>
                                        </Tooltip>

                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-center cursor-help">
                                                    <p className="text-xs text-muted-foreground">Complete</p>
                                                    <p className="text-xl font-bold text-blue-600">{metrics.completionRate}%</p>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p>Completion rate of all tasks</p>
                                            </TooltipContent>
                                        </Tooltip>

                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-900/30 text-center cursor-help">
                                                    <p className="text-xs text-muted-foreground">Avg Hours</p>
                                                    <p className="text-xl font-bold text-purple-600">{metrics.avgHoursPerTask}</p>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p>Average hours spent per task</p>
                                            </TooltipContent>
                                        </Tooltip>

                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-900/30 text-center cursor-help">
                                                    <p className="text-xs text-muted-foreground">QC Hours</p>
                                                    <p className="text-xl font-bold text-teal-600">{metrics.totalQCHours}</p>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p>Total QC hours logged</p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </>
            )}
        </div>
    );
}
