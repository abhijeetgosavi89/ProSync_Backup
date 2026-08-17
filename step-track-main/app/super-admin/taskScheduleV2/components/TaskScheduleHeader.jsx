"use client";
import React, { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Search,
    Plus,
    RefreshCw,
    Filter,
    Clock,
    AlertTriangle,
    CheckCircle2,
    TrendingUp,
    Calendar,
    Zap,
} from "lucide-react";
import { format, differenceInDays, startOfDay } from "date-fns";

/**
 * TaskScheduleHeader - Enhanced header with quick stats and filters
 */
export default function TaskScheduleHeader({
    tasks = [],
    completedTasks = [],
    loading = false,
    searchTerm = "",
    onSearchChange,
    onAddTask,
    onRefresh,
    canAdd = true,
    activeTab = "Live",
    quickFilter = "all",
    onQuickFilterChange,
}) {
    // Calculate stats
    const stats = useMemo(() => {
        const now = startOfDay(new Date());
        let active = 0;
        let dueToday = 0;
        let overdue = 0;
        let inProgress = 0;
        let highPriority = 0;
        let totalHours = 0;

        tasks.forEach((dept) => {
            if (dept.tasks) {
                dept.tasks.forEach((task) => {
                    active++;

                    // Check due date
                    if (task.dueDate) {
                        const dueDate = new Date(task.dueDate);
                        const daysDiff = differenceInDays(dueDate, now);
                        if (daysDiff === 0) dueToday++;
                        else if (daysDiff < 0 && task.draftingStatus !== "Completed") overdue++;
                    }

                    // Status
                    if (task.draftingStatus === "In Progress") inProgress++;

                    // Priority
                    if (task.priority === "High" || task.priority === "Urgent") highPriority++;

                    // Hours
                    if (task.employee) {
                        task.employee.forEach((emp) => {
                            if (emp.workLogs) {
                                emp.workLogs.forEach((log) => {
                                    totalHours += parseFloat(log.hours) || 0;
                                });
                            }
                        });
                    }
                });
            }
        });

        // Completed count
        let completedCount = 0;
        completedTasks.forEach((dept) => {
            if (dept.tasks) completedCount += dept.tasks.length;
        });

        return {
            active,
            dueToday,
            overdue,
            inProgress,
            highPriority,
            completedCount,
            totalHours: totalHours.toFixed(1),
        };
    }, [tasks, completedTasks]);

    // Loading skeleton
    if (loading) {
        return (
            <div className="space-y-4">
                <div className="flex gap-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <Skeleton key={i} className="h-20 flex-1" />
                    ))}
                </div>
                <div className="flex gap-4">
                    <Skeleton className="h-10 w-64" />
                    <Skeleton className="h-10 w-32" />
                    <Skeleton className="h-10 w-24" />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* Quick Stats Row */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {/* Active */}
                <div
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${quickFilter === "all"
                            ? "bg-blue-50 border-blue-300 dark:bg-blue-950/30 dark:border-blue-700"
                            : "bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    onClick={() => onQuickFilterChange?.("all")}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Active Tasks</p>
                            <p className="text-xl font-bold text-gray-900 dark:text-white">{stats.active}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        </div>
                    </div>
                </div>

                {/* Due Today */}
                <div
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${quickFilter === "dueToday"
                            ? "bg-amber-50 border-amber-300 dark:bg-amber-950/30 dark:border-amber-700"
                            : "bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    onClick={() => onQuickFilterChange?.("dueToday")}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Due Today</p>
                            <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{stats.dueToday}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/30">
                            <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                    </div>
                </div>

                {/* Overdue */}
                <div
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${quickFilter === "overdue"
                            ? "bg-red-50 border-red-300 dark:bg-red-950/30 dark:border-red-700"
                            : stats.overdue > 0
                                ? "bg-red-50/50 dark:bg-red-950/20"
                                : "bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    onClick={() => onQuickFilterChange?.("overdue")}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Overdue</p>
                            <p className={`text-xl font-bold ${stats.overdue > 0 ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"}`}>
                                {stats.overdue}
                            </p>
                        </div>
                        <div className={`p-2 rounded-lg ${stats.overdue > 0 ? "bg-red-100 dark:bg-red-900/30" : "bg-gray-100 dark:bg-gray-700"}`}>
                            <AlertTriangle className={`w-4 h-4 ${stats.overdue > 0 ? "text-red-600 dark:text-red-400" : "text-gray-400"}`} />
                        </div>
                    </div>
                    {stats.overdue > 0 && (
                        <div className="absolute top-1 right-1">
                            <span className="flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                            </span>
                        </div>
                    )}
                </div>

                {/* In Progress */}
                <div
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${quickFilter === "inProgress"
                            ? "bg-indigo-50 border-indigo-300 dark:bg-indigo-950/30 dark:border-indigo-700"
                            : "bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    onClick={() => onQuickFilterChange?.("inProgress")}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">In Progress</p>
                            <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400">{stats.inProgress}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/30">
                            <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        </div>
                    </div>
                </div>

                {/* High Priority */}
                <div
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${quickFilter === "highPriority"
                            ? "bg-purple-50 border-purple-300 dark:bg-purple-950/30 dark:border-purple-700"
                            : "bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    onClick={() => onQuickFilterChange?.("highPriority")}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">High Priority</p>
                            <p className="text-xl font-bold text-purple-600 dark:text-purple-400">{stats.highPriority}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30">
                            <TrendingUp className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        </div>
                    </div>
                </div>

                {/* Completed */}
                <div
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${quickFilter === "completed"
                            ? "bg-green-50 border-green-300 dark:bg-green-950/30 dark:border-green-700"
                            : "bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    onClick={() => onQuickFilterChange?.("completed")}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Completed</p>
                            <p className="text-xl font-bold text-green-600 dark:text-green-400">{stats.completedCount}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                            <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Search and Actions Row */}
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <div className="flex gap-2 flex-1 w-full sm:w-auto">
                    {/* Search */}
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                            placeholder="Search projects, clients, employees..."
                            value={searchTerm}
                            onChange={(e) => onSearchChange?.(e.target.value)}
                            className="pl-9"
                        />
                    </div>

                    {/* Quick Filter Clear */}
                    {quickFilter !== "all" && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onQuickFilterChange?.("all")}
                            className="text-xs"
                        >
                            Clear filter
                        </Button>
                    )}
                </div>

                <div className="flex gap-2">
                    {/* Refresh */}
                    <Button variant="outline" size="icon" onClick={onRefresh} title="Refresh">
                        <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                    </Button>

                    {/* Add Task */}
                    {canAdd && (
                        <Button onClick={onAddTask} className="gap-2">
                            <Plus className="w-4 h-4" />
                            Add Task
                        </Button>
                    )}
                </div>
            </div>

            {/* Active Filter Badge */}
            {quickFilter !== "all" && (
                <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-500">Filtering by:</span>
                    <Badge variant="secondary" className="capitalize">
                        {quickFilter === "dueToday" ? "Due Today" :
                            quickFilter === "highPriority" ? "High Priority" :
                                quickFilter === "inProgress" ? "In Progress" :
                                    quickFilter}
                    </Badge>
                </div>
            )}
        </div>
    );
}
