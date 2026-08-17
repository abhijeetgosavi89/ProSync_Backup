"use client";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { format } from "date-fns";
import { toast } from "sonner";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    AlertCircle,
    CheckCircle,
    Clock,
    Package,
    Target,
    BarChart3,
    Users,
    Timer,
    Download,
    AlertTriangle,
    Activity,
    Layers,
    Award,
    Loader2,
} from "lucide-react";

/**
 * 📊 ClientAnalyticsModal - Comprehensive Client Performance Analytics
 * 
 * Uses dedicated backend analytics API with MongoDB aggregation
 * for efficient database-level calculations.
 */
export default function ClientAnalyticsModal({ isOpen, onClose, client }) {
    const user = useSelector((state) => state.user.user);
    const [dateRange, setDateRange] = useState("90"); // days
    const [activeTab, setActiveTab] = useState("overview");

    // Fetch analytics from dedicated backend API
    const { data: analyticsData, isLoading, error } = useQuery({
        queryKey: ["clientAnalytics", client?._id, dateRange],
        queryFn: async () => {
            const res = await PostCall(
                `analytics/clients/${client._id}`,
                { days: parseInt(dateRange) },
                user?.token
            );
            if (res.status === 200 && res.data?.success) {
                return res.data.data;
            }
            throw new Error(res.data?.message || "Failed to fetch analytics");
        },
        enabled: !!user?.token && !!client?._id && isOpen,
        staleTime: 2 * 60 * 1000,
    });

    // Safe access to analytics data
    const analytics = analyticsData || {
        client: { name: client?.name },
        overview: { totalTasks: 0, completed: 0, inProgress: 0, pending: 0, completionRate: 0, onTimeRate: 100, overdue: 0 },
        quality: { totalErrors: 0, tasksWithErrors: 0, errorRate: 0, avgErrorsPerTask: 0 },
        hours: { drafting: 0, qc: 0, total: 0, avgPerTask: 0 },
        delivery: { onTime: 0, late: 0, onTimeRate: 100, overdue: 0 },
        statusBreakdown: [],
        taskTypeBreakdown: [],
        teamPerformance: [],
        monthlyTrends: []
    };

    // Calculate quality score from error rate
    const qualityScore = Math.max(0, 100 - (analytics.quality.avgErrorsPerTask * 10));

    // Export to CSV
    const handleExportCSV = () => {
        const rows = [
            ["Client Analytics Report", client?.name || "Unknown"],
            ["Generated", format(new Date(), "yyyy-MM-dd HH:mm")],
            ["Date Range", `Last ${dateRange} days`],
            [],
            ["=== OVERVIEW ==="],
            ["Total Tasks", analytics.overview.totalTasks],
            ["Completed", analytics.overview.completed],
            ["In Progress", analytics.overview.inProgress],
            ["Pending", analytics.overview.pending],
            ["Completion Rate (%)", analytics.overview.completionRate],
            [],
            ["=== QUALITY ==="],
            ["Total Errors", analytics.quality.totalErrors],
            ["Tasks with Errors", analytics.quality.tasksWithErrors],
            ["Error Rate", analytics.quality.errorRate],
            ["Avg Errors/Task", analytics.quality.avgErrorsPerTask],
            [],
            ["=== DELIVERY ==="],
            ["On-Time", analytics.delivery.onTime],
            ["Late", analytics.delivery.late],
            ["On-Time Rate (%)", analytics.delivery.onTimeRate],
            ["Currently Overdue", analytics.delivery.overdue],
            [],
            ["=== HOURS ==="],
            ["Drafting Hours", analytics.hours.drafting],
            ["QC Hours", analytics.hours.qc],
            ["Total Hours", analytics.hours.total],
            ["Avg Hours/Task", analytics.hours.avgPerTask],
            [],
            ["=== TEAM PERFORMANCE ==="],
            ["Employee", "Tasks", "Completed", "Hours", "Errors"],
            ...analytics.teamPerformance.map(m => [m.name, m.tasks, m.completed, m.hours, m.errors]),
            [],
            ["=== MONTHLY TRENDS ==="],
            ["Month", "Tasks", "Completed", "Errors", "Hours"],
            ...analytics.monthlyTrends.map(m => [m.month, m.tasks, m.completed, m.errors, m.hours]),
        ];

        const csv = rows.map(r => r.join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `client-analytics-${client?.name || "report"}-${format(new Date(), "yyyy-MM-dd")}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Report exported to CSV");
    };

    if (!client) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col min-h-0">
                <DialogHeader className="flex-none">
                    <DialogTitle className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <BarChart3 className="w-6 h-6 text-primary" />
                            <span>Client Analytics: {client?.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Select value={dateRange} onValueChange={setDateRange}>
                                <SelectTrigger className="w-[140px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="7">Last 7 Days</SelectItem>
                                    <SelectItem value="30">Last 30 Days</SelectItem>
                                    <SelectItem value="90">Last 90 Days</SelectItem>
                                    <SelectItem value="180">Last 6 Months</SelectItem>
                                    <SelectItem value="365">Last Year</SelectItem>
                                </SelectContent>
                            </Select>
                            <Button variant="outline" size="sm" onClick={handleExportCSV}>
                                <Download className="w-4 h-4 mr-2" />
                                Export CSV
                            </Button>
                        </div>
                    </DialogTitle>
                    <DialogDescription>
                        Comprehensive performance analytics and insights
                    </DialogDescription>
                </DialogHeader>

                {isLoading ? (
                    <div className="flex-1 p-6 space-y-4">
                        <Skeleton className="h-32 w-full" />
                        <div className="grid grid-cols-4 gap-4">
                            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
                        </div>
                    </div>
                ) : error ? (
                    <div className="flex-1 flex items-center justify-center">
                        <div className="text-center text-red-500">
                            <AlertCircle className="w-12 h-12 mx-auto mb-2" />
                            <p>Failed to load analytics</p>
                            <p className="text-sm mt-1">{error.message}</p>
                        </div>
                    </div>
                ) : (
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 overflow-hidden flex flex-col min-h-0">
                        <TabsList className="mx-4 flex-none">
                            <TabsTrigger value="overview">Overview</TabsTrigger>
                            <TabsTrigger value="quality">Quality</TabsTrigger>
                            <TabsTrigger value="delivery">Delivery</TabsTrigger>
                            <TabsTrigger value="team">Team</TabsTrigger>
                            <TabsTrigger value="trends">Trends</TabsTrigger>
                            <TabsTrigger value="history">History</TabsTrigger>
                        </TabsList>

                        {/* OVERVIEW TAB */}
                        <TabsContent value="overview" className="flex-1 mt-0 min-h-0 data-[state=active]:flex flex-col">
                            <ScrollArea className="h-full p-4">
                                <div className="space-y-4">
                                    {/* Key Metrics Grid */}
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        {/* Total Tasks */}
                                        <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30">
                                            <CardContent className="pt-4">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <p className="text-xs font-medium text-blue-600 uppercase">Total Tasks</p>
                                                        <p className="text-2xl font-bold text-blue-800 dark:text-blue-200">
                                                            {analytics.overview.totalTasks}
                                                        </p>
                                                        <p className="text-xs text-blue-600/70">
                                                            {analytics.overview.completed} completed
                                                        </p>
                                                    </div>
                                                    <Package className="w-8 h-8 text-blue-400" />
                                                </div>
                                            </CardContent>
                                        </Card>

                                        {/* Quality Score */}
                                        <Card className={`bg-gradient-to-br ${qualityScore >= 80 ? 'from-green-50 to-emerald-50 dark:from-green-950/30' : qualityScore >= 60 ? 'from-yellow-50 to-amber-50 dark:from-yellow-950/30' : 'from-red-50 to-orange-50 dark:from-red-950/30'}`}>
                                            <CardContent className="pt-4">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <p className="text-xs font-medium uppercase">Quality Score</p>
                                                        <p className="text-2xl font-bold">
                                                            {qualityScore.toFixed(0)}
                                                        </p>
                                                        <p className="text-xs opacity-70">
                                                            {analytics.quality.totalErrors} total errors
                                                        </p>
                                                    </div>
                                                    <Award className={`w-8 h-8 ${qualityScore >= 80 ? 'text-green-400' : qualityScore >= 60 ? 'text-yellow-400' : 'text-red-400'}`} />
                                                </div>
                                            </CardContent>
                                        </Card>

                                        {/* On-Time Rate */}
                                        <Card className={`bg-gradient-to-br ${analytics.overview.onTimeRate >= 80 ? 'from-green-50 to-emerald-50 dark:from-green-950/30' : analytics.overview.onTimeRate >= 60 ? 'from-yellow-50 to-amber-50 dark:from-yellow-950/30' : 'from-red-50 to-orange-50 dark:from-red-950/30'}`}>
                                            <CardContent className="pt-4">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <p className="text-xs font-medium uppercase">On-Time Rate</p>
                                                        <p className="text-2xl font-bold">
                                                            {analytics.overview.onTimeRate.toFixed(0)}%
                                                        </p>
                                                        <p className="text-xs opacity-70">
                                                            {analytics.overview.overdue} overdue
                                                        </p>
                                                    </div>
                                                    <Clock className={`w-8 h-8 ${analytics.overview.onTimeRate >= 80 ? 'text-green-400' : analytics.overview.onTimeRate >= 60 ? 'text-yellow-400' : 'text-red-400'}`} />
                                                </div>
                                            </CardContent>
                                        </Card>

                                        {/* Total Hours */}
                                        <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30">
                                            <CardContent className="pt-4">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <p className="text-xs font-medium text-purple-600 uppercase">Total Hours</p>
                                                        <p className="text-2xl font-bold text-purple-800 dark:text-purple-200">
                                                            {analytics.hours.total.toFixed(1)}h
                                                        </p>
                                                        <p className="text-xs text-purple-600/70">
                                                            {analytics.hours.avgPerTask.toFixed(1)}h avg/task
                                                        </p>
                                                    </div>
                                                    <Timer className="w-8 h-8 text-purple-400" />
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </div>

                                    {/* Secondary Stats */}
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        {/* Status Breakdown */}
                                        <Card>
                                            <CardHeader className="pb-2">
                                                <CardTitle className="text-sm flex items-center gap-2">
                                                    <Layers className="w-4 h-4" />
                                                    Status Breakdown
                                                </CardTitle>
                                            </CardHeader>
                                            <CardContent>
                                                <div className="space-y-2">
                                                    {analytics.statusBreakdown.length > 0 ? (
                                                        analytics.statusBreakdown.map((s, i) => (
                                                            <div key={i} className="flex justify-between items-center">
                                                                <span className="text-sm">{s.status}</span>
                                                                <Badge variant={s.status === "Completed" ? "default" : "secondary"}>
                                                                    {s.count}
                                                                </Badge>
                                                            </div>
                                                        ))
                                                    ) : (
                                                        <>
                                                            <div className="flex justify-between items-center">
                                                                <span className="text-sm">Completed</span>
                                                                <Badge variant="default">{analytics.overview.completed}</Badge>
                                                            </div>
                                                            <div className="flex justify-between items-center">
                                                                <span className="text-sm">In Progress</span>
                                                                <Badge variant="secondary">{analytics.overview.inProgress}</Badge>
                                                            </div>
                                                            <div className="flex justify-between items-center">
                                                                <span className="text-sm">Pending</span>
                                                                <Badge variant="outline">{analytics.overview.pending}</Badge>
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            </CardContent>
                                        </Card>

                                        {/* Task Types */}
                                        <Card>
                                            <CardHeader className="pb-2">
                                                <CardTitle className="text-sm flex items-center gap-2">
                                                    <Target className="w-4 h-4" />
                                                    Task Types
                                                </CardTitle>
                                            </CardHeader>
                                            <CardContent>
                                                <div className="space-y-2">
                                                    {analytics.taskTypeBreakdown.length > 0 ? (
                                                        analytics.taskTypeBreakdown
                                                            .slice(0, 4)
                                                            .map((t, i) => (
                                                                <div key={i} className="flex justify-between items-center">
                                                                    <span className="text-sm">{t.type}</span>
                                                                    <Badge variant="outline">{t.count}</Badge>
                                                                </div>
                                                            ))
                                                    ) : (
                                                        <p className="text-sm text-muted-foreground">No data</p>
                                                    )}
                                                </div>
                                            </CardContent>
                                        </Card>

                                        {/* Hours Breakdown */}
                                        <Card>
                                            <CardHeader className="pb-2">
                                                <CardTitle className="text-sm flex items-center gap-2">
                                                    <Activity className="w-4 h-4" />
                                                    Hours Breakdown
                                                </CardTitle>
                                            </CardHeader>
                                            <CardContent>
                                                <div className="space-y-3">
                                                    <div>
                                                        <div className="flex justify-between text-sm mb-1">
                                                            <span>Drafting</span>
                                                            <span>{analytics.hours.drafting.toFixed(1)}h</span>
                                                        </div>
                                                        <Progress value={(analytics.hours.drafting / (analytics.hours.total || 1)) * 100} className="h-2" />
                                                    </div>
                                                    <div>
                                                        <div className="flex justify-between text-sm mb-1">
                                                            <span>QC</span>
                                                            <span>{analytics.hours.qc.toFixed(1)}h</span>
                                                        </div>
                                                        <Progress value={(analytics.hours.qc / (analytics.hours.total || 1)) * 100} className="h-2 bg-purple-100" />
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </div>
                                </div>
                                <ScrollBar orientation="vertical" />
                            </ScrollArea>
                        </TabsContent>

                        {/* QUALITY TAB */}
                        <TabsContent value="quality" className="flex-1 mt-0 min-h-0 data-[state=active]:flex flex-col">
                            <ScrollArea className="h-full p-4">
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <Card>
                                            <CardContent className="pt-4 text-center">
                                                <p className="text-3xl font-bold text-red-600">{analytics.quality.totalErrors}</p>
                                                <p className="text-sm text-muted-foreground">Total Errors</p>
                                            </CardContent>
                                        </Card>
                                        <Card>
                                            <CardContent className="pt-4 text-center">
                                                <p className="text-3xl font-bold">{analytics.quality.tasksWithErrors}</p>
                                                <p className="text-sm text-muted-foreground">Tasks w/ Errors</p>
                                            </CardContent>
                                        </Card>
                                        <Card>
                                            <CardContent className="pt-4 text-center">
                                                <p className="text-3xl font-bold">{(analytics.quality.errorRate * 100).toFixed(1)}%</p>
                                                <p className="text-sm text-muted-foreground">Error Rate</p>
                                            </CardContent>
                                        </Card>
                                        <Card>
                                            <CardContent className="pt-4 text-center">
                                                <p className="text-3xl font-bold">{analytics.quality.avgErrorsPerTask.toFixed(2)}</p>
                                                <p className="text-sm text-muted-foreground">Avg per Task</p>
                                            </CardContent>
                                        </Card>
                                    </div>

                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-sm">Quality Score Breakdown</CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="flex items-center gap-4">
                                                <div className="flex-1">
                                                    <Progress value={qualityScore} className="h-4" />
                                                </div>
                                                <span className={`text-2xl font-bold ${qualityScore >= 80 ? 'text-green-600' : qualityScore >= 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                                                    {qualityScore.toFixed(0)}
                                                </span>
                                            </div>
                                            <p className="text-sm text-muted-foreground mt-2">
                                                Score based on average errors per task (higher is better)
                                            </p>
                                        </CardContent>
                                    </Card>
                                </div>
                                <ScrollBar orientation="vertical" />
                            </ScrollArea>
                        </TabsContent>

                        {/* DELIVERY TAB */}
                        <TabsContent value="delivery" className="flex-1 mt-0 min-h-0 data-[state=active]:flex flex-col">
                            <ScrollArea className="h-full p-4">
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <Card className="bg-green-50 dark:bg-green-950/30">
                                            <CardContent className="pt-4 text-center">
                                                <p className="text-3xl font-bold text-green-600">{analytics.delivery.onTime}</p>
                                                <p className="text-sm text-muted-foreground">On-Time</p>
                                            </CardContent>
                                        </Card>
                                        <Card className="bg-red-50 dark:bg-red-950/30">
                                            <CardContent className="pt-4 text-center">
                                                <p className="text-3xl font-bold text-red-600">{analytics.delivery.late}</p>
                                                <p className="text-sm text-muted-foreground">Late</p>
                                            </CardContent>
                                        </Card>
                                        <Card>
                                            <CardContent className="pt-4 text-center">
                                                <p className="text-3xl font-bold">{analytics.delivery.onTimeRate.toFixed(0)}%</p>
                                                <p className="text-sm text-muted-foreground">On-Time Rate</p>
                                            </CardContent>
                                        </Card>
                                        <Card className={analytics.delivery.overdue > 0 ? "bg-red-50 dark:bg-red-950/30" : ""}>
                                            <CardContent className="pt-4 text-center">
                                                <p className={`text-3xl font-bold ${analytics.delivery.overdue > 0 ? 'text-red-600' : 'text-green-600'}`}>
                                                    {analytics.delivery.overdue}
                                                </p>
                                                <p className="text-sm text-muted-foreground">Overdue</p>
                                            </CardContent>
                                        </Card>
                                    </div>

                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-sm">On-Time Delivery Rate</CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="flex items-center gap-4">
                                                <div className="flex-1">
                                                    <Progress value={analytics.delivery.onTimeRate} className="h-4" />
                                                </div>
                                                <span className={`text-2xl font-bold ${analytics.delivery.onTimeRate >= 80 ? 'text-green-600' : analytics.delivery.onTimeRate >= 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                                                    {analytics.delivery.onTimeRate.toFixed(0)}%
                                                </span>
                                            </div>
                                            <p className="text-sm text-muted-foreground mt-2">
                                                {analytics.delivery.onTime} on-time out of {analytics.overview.completed} completed tasks
                                            </p>
                                        </CardContent>
                                    </Card>
                                </div>
                                <ScrollBar orientation="vertical" />
                            </ScrollArea>
                        </TabsContent>

                        {/* TEAM TAB */}
                        <TabsContent value="team" className="flex-1 mt-0 min-h-0 data-[state=active]:flex flex-col">
                            <ScrollArea className="h-full p-4">
                                <div className="space-y-4">
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-sm flex items-center gap-2">
                                                <Users className="w-4 h-4" />
                                                Team Performance ({analytics.teamPerformance.length} members)
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            {analytics.teamPerformance.length > 0 ? (
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead>Employee</TableHead>
                                                            <TableHead className="text-center">Tasks</TableHead>
                                                            <TableHead className="text-center">Completed</TableHead>
                                                            <TableHead className="text-center">Hours</TableHead>
                                                            <TableHead className="text-center">Errors</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {analytics.teamPerformance.map((member, i) => (
                                                            <TableRow key={i}>
                                                                <TableCell className="font-medium">{member.name}</TableCell>
                                                                <TableCell className="text-center">{member.tasks}</TableCell>
                                                                <TableCell className="text-center text-green-600">{member.completed}</TableCell>
                                                                <TableCell className="text-center">{member.hours.toFixed(1)}h</TableCell>
                                                                <TableCell className="text-center">
                                                                    <Badge variant={member.errors > 0 ? "destructive" : "default"}>
                                                                        {member.errors}
                                                                    </Badge>
                                                                </TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            ) : (
                                                <p className="text-center text-muted-foreground py-4">No team data available</p>
                                            )}
                                        </CardContent>
                                    </Card>
                                </div>
                                <ScrollBar orientation="vertical" />
                            </ScrollArea>
                        </TabsContent>

                        {/* TRENDS TAB */}
                        <TabsContent value="trends" className="flex-1 mt-0 min-h-0 data-[state=active]:flex flex-col">
                            <ScrollArea className="h-full p-4">
                                <div className="space-y-4">
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-sm">Monthly Trends (Last 6 Months)</CardTitle>
                                            <CardDescription>Task volume, completion, and error trends</CardDescription>
                                        </CardHeader>
                                        <CardContent>
                                            {analytics.monthlyTrends.length > 0 ? (
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead>Month</TableHead>
                                                            <TableHead className="text-center">Tasks</TableHead>
                                                            <TableHead className="text-center">Completed</TableHead>
                                                            <TableHead className="text-center">Errors</TableHead>
                                                            <TableHead className="text-center">Hours</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {analytics.monthlyTrends.map((month, i) => (
                                                            <TableRow key={i}>
                                                                <TableCell className="font-medium">{month.month}</TableCell>
                                                                <TableCell className="text-center">{month.tasks}</TableCell>
                                                                <TableCell className="text-center text-green-600">{month.completed}</TableCell>
                                                                <TableCell className="text-center">
                                                                    <Badge variant={month.errors > 0 ? "destructive" : "secondary"}>
                                                                        {month.errors}
                                                                    </Badge>
                                                                </TableCell>
                                                                <TableCell className="text-center">{month.hours}h</TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            ) : (
                                                <p className="text-center text-muted-foreground py-4">No trend data available</p>
                                            )}
                                        </CardContent>
                                    </Card>
                                </div>
                                <ScrollBar orientation="vertical" />
                            </ScrollArea>
                        </TabsContent>

                        <TabsContent value="history" className="flex-1 mt-0 min-h-0 data-[state=active]:flex flex-col">
                            <ScrollArea className="h-full">
                                <ClientHistoryTab client={client} token={user?.token} />
                                <ScrollBar orientation="vertical" />
                            </ScrollArea>
                        </TabsContent>
                    </Tabs>
                )}
            </DialogContent>
        </Dialog>
    );
}

/**
            * 📜 ClientHistoryTab - Displays detailed audit logs/history for the client
            */
function ClientHistoryTab({ client, token }) {
    const [page, setPage] = useState(1);
    const [allLogs, setAllLogs] = useState([]);
    const [hasMore, setHasMore] = useState(false);
    const [total, setTotal] = useState(0);

    const { isLoading, isFetching, error } = useQuery({
        queryKey: ["clientHistory", client?._id, page],
        queryFn: async () => {
            const res = await GetCall(
                `audit-logs/client/${client._id}`,
                { page, limit: 10 },
                token
            );
            if (res.status === 200 && res.data?.success) {
                const newLogs = res.data.data.logs || [];
                const totalCount = res.data.data.pagination?.total || 0;

                setTotal(totalCount);

                setAllLogs(prev => {
                    if (page === 1) return newLogs;
                    const existingIds = new Set(prev.map(l => l._id));
                    const uniqueNewLogs = newLogs.filter(l => !existingIds.has(l._id));
                    return [...prev, ...uniqueNewLogs];
                });

                setHasMore(page * 10 < totalCount);
                return newLogs;
            }
            throw new Error(res.data?.message || "Failed to fetch history");
        },
        enabled: !!token && !!client?._id,
        keepPreviousData: true,
        staleTime: 5 * 60 * 1000,
    });

    // Helper to format complex values
    const formatChangeValue = (val) => {
        if (val === null || val === undefined) return "None";
        if (typeof val === "object") {
            try {
                // If it's a date-like object or has a specific identifier
                if (val.name) return val.name;
                if (val.firstName) return `${val.firstName} ${val.lastName || ""}`.trim();
                return JSON.stringify(val);
            } catch (e) {
                return "[Complex Object]";
            }
        }
        return String(val);
    };

    if (isLoading && page === 1) {
        return (
            <div className="space-y-4 p-4">
                {[1, 2, 3].map(i => (
                    <div key={i} className="flex gap-4">
                        <Skeleton className="w-12 h-12 rounded-full" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-4 w-1/4" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (error && page === 1) {
        return (
            <div className="text-center py-10 text-muted-foreground">
                <AlertCircle className="w-10 h-10 mx-auto mb-2 opacity-20" />
                <p>Failed to load audit history</p>
                <p className="text-xs mt-1">{error.message}</p>
            </div>
        );
    }

    if (allLogs.length === 0) {
        return (
            <div className="text-center py-10 text-muted-foreground">
                <History className="w-10 h-10 mx-auto mb-2 opacity-20" />
                <p>No audit history found for this client</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 pt-2 pb-10">
            <div className="relative border-l-2 border-muted ml-4 pl-8 space-y-8">
                {allLogs.map((log, index) => (
                    <div key={log._id || index} className="relative">
                        {/* Timeline Marker */}
                        <div className="absolute -left-[41px] bg-background p-1 rounded-full border-2 border-muted">
                            {log.action === 'CREATE' ? (
                                <Package className="w-4 h-4 text-blue-500" />
                            ) : log.action === 'DELETE' ? (
                                <AlertTriangle className="w-4 h-4 text-red-500" />
                            ) : (
                                <Activity className="w-4 h-4 text-primary" />
                            )}
                        </div>

                        {/* Log Item Card */}
                        <div className="space-y-1">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold text-sm">{log.userName}</span>
                                    <Badge variant="outline" className="text-[10px] uppercase h-5">
                                        {log.action}
                                    </Badge>
                                </div>
                                <span className="text-xs text-muted-foreground flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    {format(new Date(log.createdAt), "MMM dd, yyyy HH:mm")}
                                </span>
                            </div>

                            <p className="text-sm text-foreground/80">{log.actionDescription}</p>

                            {/* Changes Detail */}
                            {log.changes && log.changes.length > 0 && (
                                <div className="mt-3 bg-muted/30 rounded-lg p-3 border border-muted/50 overflow-hidden">
                                    <h4 className="text-[10px] font-bold text-muted-foreground uppercase mb-2 tracking-wider">Changes Made:</h4>
                                    <div className="grid grid-cols-1 gap-2">
                                        {log.changes.map((change, i) => (
                                            <div key={i} className="text-xs flex flex-wrap items-center gap-x-2 bg-background/50 p-2 rounded border border-muted/20">
                                                <span className="font-semibold text-primary">{change.fieldLabel || change.field}:</span>
                                                <span className="text-red-500/80 line-through truncate max-w-[200px]" title={formatChangeValue(change.previousValue)}>
                                                    {formatChangeValue(change.previousValue)}
                                                </span>
                                                <span className="text-muted-foreground">→</span>
                                                <span className="text-green-600 font-medium truncate max-w-[200px]" title={formatChangeValue(change.newValue)}>
                                                    {formatChangeValue(change.newValue)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {log.metadata?.reason && (
                                <div className="mt-2 text-xs italic text-muted-foreground">
                                    Reason: {log.metadata.reason}
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Load More Button or End Message */}
            <div className="flex flex-col items-center gap-2 mt-6">
                {hasMore ? (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPage(prev => prev + 1)}
                        disabled={isFetching}
                        className="w-full sm:w-auto text-primary underline"
                    >
                        {isFetching ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Loading...
                            </>
                        ) : (
                            "Load More Activity"
                        )}
                    </Button>
                ) : (
                    total > 0 && (
                        <p className="text-xs text-muted-foreground italic">
                            End of history ({total} records)
                        </p>
                    )
                )}
            </div>
        </div>
    );
}

import { History } from "lucide-react";
