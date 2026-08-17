"use client";
import React, { useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useTasks, useCompletedTasks } from "@/app/hooks/useTaskData";
import { getPermissions } from "@/app/utilities/permissions";
import isAuth from "@/components/hooksandhoc/IsAuth";

// Existing Analytics Components
import QualityDashboard from "../taskScheduleV2/components/QualityDashboard";
import EmployeePerformanceCard from "../taskScheduleV2/components/EmployeePerformanceCard";
import ProjectInsightsDashboard from "../taskScheduleV2/components/ProjectInsightsDashboard";
import ErrorTrendAnalysis from "../taskScheduleV2/components/ErrorTrendAnalysis";
import ReportsDashboard from "../taskScheduleV2/components/ReportsDashboard";

// New Widgets
import {
    OrderTypeWidget,
    TaskKPICards,
    ErrorFrequencyWidget,
    QualityTrendsWidget,
    ClientWorkloadWidget,
    StatusPipelineWidget,
    EmployeeEfficiencyWidget,
    WeeklyTrendWidget,
    PriorityDistributionWidget,
    OverdueTasksWidget,
} from "../components/widgets";

import {
    BarChart3,
    Download,
    RefreshCw,
    Calendar,
    TrendingUp,
    Users,
    AlertTriangle,
    FileText,
    Target,
    Shield,
    ClipboardList,
} from "lucide-react";

function AnalyticsPage() {
    const user = useSelector((state) => state.user.user);
    const [dateRange, setDateRange] = useState("7");
    const [activeTab, setActiveTab] = useState("overview");

    // Fetch data
    const { data: tasksData, isLoading: tasksLoading, refetch } = useTasks();
    const { data: completedTasksData, isLoading: completedLoading } = useCompletedTasks();

    const loading = tasksLoading || completedLoading;

    // Process tasks
    const liveTasks = tasksData || [];
    const allTasks = useMemo(() => {
        const tasks = [];
        liveTasks.forEach((dept) => {
            if (dept.tasks) tasks.push(...dept.tasks);
        });
        return tasks;
    }, [liveTasks]);

    const completedTasks = useMemo(() => {
        const tasks = [];
        if (completedTasksData) {
            completedTasksData.forEach((dept) => {
                if (dept.tasks) tasks.push(...dept.tasks);
            });
        }
        return tasks;
    }, [completedTasksData]);

    // Calculate summary stats
    const stats = useMemo(() => {
        const active = allTasks.length;
        const completed = completedTasks.length;
        const total = active + completed;

        let totalHours = 0;
        let errorCount = 0;
        let overdueCount = 0;
        const now = new Date();

        allTasks.forEach((task) => {
            if (task.employee) {
                task.employee.forEach((emp) => {
                    if (emp.workLogs) {
                        emp.workLogs.forEach((log) => {
                            totalHours += parseFloat(log.hours) || 0;
                        });
                    }
                    errorCount += emp.employeeErrors?.length || 0;
                });
            }
            if (task.dueDate && new Date(task.dueDate) < now && task.draftingStatus !== "Completed") {
                overdueCount++;
            }
        });

        return {
            active,
            completed,
            total,
            totalHours: totalHours.toFixed(1),
            errorCount,
            overdueCount,
            completionRate: total > 0 ? ((completed / total) * 100).toFixed(1) : 0,
        };
    }, [allTasks, completedTasks]);

    return (
        <div className="p-4 lg:p-6 space-y-6 max-w-[1800px] mx-auto">
            {/* Page Header */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 dark:from-indigo-900/20 dark:via-purple-900/20 dark:to-pink-900/20 p-6 rounded-2xl border">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
                        <BarChart3 className="w-8 h-8" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            Analytics & Reports
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Comprehensive insights and performance metrics
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {/* Date Range Selector */}
                    <Select value={dateRange} onValueChange={setDateRange}>
                        <SelectTrigger className="w-[140px]">
                            <Calendar className="w-4 h-4 mr-2" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="7">Last 7 Days</SelectItem>
                            <SelectItem value="30">Last 30 Days</SelectItem>
                            <SelectItem value="90">Last 90 Days</SelectItem>
                            <SelectItem value="365">Last Year</SelectItem>
                        </SelectContent>
                    </Select>

                    <Button variant="outline" onClick={() => refetch()}>
                        <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>

                    <Button variant="outline">
                        <Download className="w-4 h-4 mr-2" />
                        Export
                    </Button>
                </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase">Active Tasks</p>
                                <p className="text-2xl font-bold text-blue-700 dark:text-blue-300">{stats.active}</p>
                            </div>
                            <FileText className="w-8 h-8 text-blue-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30 border-green-200 dark:border-green-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-green-600 dark:text-green-400 uppercase">Completed</p>
                                <p className="text-2xl font-bold text-green-700 dark:text-green-300">{stats.completed}</p>
                            </div>
                            <Target className="w-8 h-8 text-green-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30 border-purple-200 dark:border-purple-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-purple-600 dark:text-purple-400 uppercase">Total Hours</p>
                                <p className="text-2xl font-bold text-purple-700 dark:text-purple-300">{stats.totalHours}</p>
                            </div>
                            <TrendingUp className="w-8 h-8 text-purple-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase">Completion</p>
                                <p className="text-2xl font-bold text-amber-700 dark:text-amber-300">{stats.completionRate}%</p>
                            </div>
                            <Shield className="w-8 h-8 text-amber-500/30" />
                        </div>
                    </CardContent>
                </Card>

                <Card className={`bg-gradient-to-br ${stats.overdueCount > 0 ? "from-red-50 to-rose-50 dark:from-red-950/30 dark:to-rose-950/30 border-red-200 dark:border-red-800" : "from-gray-50 to-slate-50 dark:from-gray-950/30 border-gray-200 dark:border-gray-800"}`}>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-xs font-medium uppercase ${stats.overdueCount > 0 ? "text-red-600 dark:text-red-400" : "text-gray-600 dark:text-gray-400"}`}>Overdue</p>
                                <p className={`text-2xl font-bold ${stats.overdueCount > 0 ? "text-red-700 dark:text-red-300" : "text-gray-700 dark:text-gray-300"}`}>{stats.overdueCount}</p>
                            </div>
                            <AlertTriangle className={`w-8 h-8 ${stats.overdueCount > 0 ? "text-red-500/30" : "text-gray-500/30"}`} />
                        </div>
                    </CardContent>
                </Card>

                <Card className={`bg-gradient-to-br ${stats.errorCount > 0 ? "from-rose-50 to-pink-50 dark:from-rose-950/30 dark:to-pink-950/30 border-rose-200 dark:border-rose-800" : "from-green-50 dark:from-green-950/30 border-green-200 dark:border-green-800"}`}>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-xs font-medium uppercase ${stats.errorCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-green-600 dark:text-green-400"}`}>Errors</p>
                                <p className={`text-2xl font-bold ${stats.errorCount > 0 ? "text-rose-700 dark:text-rose-300" : "text-green-700 dark:text-green-300"}`}>{stats.errorCount}</p>
                            </div>
                            <Users className={`w-8 h-8 ${stats.errorCount > 0 ? "text-rose-500/30" : "text-green-500/30"}`} />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Main Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="grid w-full grid-cols-3 md:grid-cols-6 lg:w-auto lg:inline-grid gap-1 h-auto p-1">
                    <TabsTrigger value="overview" className="gap-2">
                        <BarChart3 className="w-4 h-4" />
                        Overview
                    </TabsTrigger>
                    <TabsTrigger value="quality" className="gap-2">
                        <Shield className="w-4 h-4" />
                        Quality
                    </TabsTrigger>
                    <TabsTrigger value="employees" className="gap-2">
                        <Users className="w-4 h-4" />
                        Employees
                    </TabsTrigger>
                    <TabsTrigger value="projects" className="gap-2">
                        <FileText className="w-4 h-4" />
                        Projects
                    </TabsTrigger>
                    <TabsTrigger value="errors" className="gap-2">
                        <AlertTriangle className="w-4 h-4" />
                        Errors
                    </TabsTrigger>
                    <TabsTrigger value="reports" className="gap-2">
                        <ClipboardList className="w-4 h-4" />
                        Reports
                    </TabsTrigger>
                </TabsList>

                {/* Overview Tab */}
                <TabsContent value="overview" className="space-y-6 mt-6">
                    {loading ? (
                        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-4">
                            {[1, 2, 3, 4].map((i) => (
                                <Skeleton key={i} className="h-[300px] rounded-lg" />
                            ))}
                        </div>
                    ) : (
                        <>
                            {/* Row 1: Distribution Charts */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <OrderTypeWidget tasks={allTasks} />
                                <StatusPipelineWidget tasks={allTasks} />
                                <PriorityDistributionWidget tasks={allTasks} />
                                <OverdueTasksWidget tasks={allTasks} />
                            </div>

                            {/* Row 2: Trend Charts */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <WeeklyTrendWidget tasks={allTasks} completedTasks={completedTasks} />
                                <ClientWorkloadWidget tasks={allTasks} />
                            </div>

                            {/* Row 3: Performance */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                <EmployeeEfficiencyWidget tasks={allTasks} />
                                <div className="lg:col-span-2">
                                    <QualityTrendsWidget tasks={allTasks} errors={[]} />
                                </div>
                            </div>
                        </>
                    )}
                </TabsContent>

                {/* Quality Tab */}
                <TabsContent value="quality" className="mt-6">
                    <QualityDashboard />
                </TabsContent>

                {/* Employees Tab */}
                <TabsContent value="employees" className="mt-6">
                    <EmployeePerformanceCard />
                </TabsContent>

                {/* Projects Tab */}
                <TabsContent value="projects" className="mt-6">
                    <ProjectInsightsDashboard />
                </TabsContent>

                {/* Errors Tab */}
                <TabsContent value="errors" className="mt-6">
                    <ErrorTrendAnalysis />
                </TabsContent>

                {/* Reports Tab */}
                <TabsContent value="reports" className="mt-6">
                    <ReportsDashboard
                        tasks={liveTasks}
                        completedTasks={completedTasksData || []}
                        onRefresh={refetch}
                        loading={loading}
                    />
                </TabsContent>
            </Tabs>
        </div>
    );
}

export default isAuth(AnalyticsPage, ["admin", "super", "super developer"]);
