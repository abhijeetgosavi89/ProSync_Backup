"use client";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import { PostCall } from "@/app/assets/apicall";
import { format } from "date-fns";
import { toast } from "sonner";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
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
    BarChart3,
    Timer,
    Download,
    Building2,
    AlertTriangle,
    Award,
    RefreshCw,
} from "lucide-react";

/**
 * 📊 All Clients Analytics Dashboard
 * 
 * Uses dedicated backend API with MongoDB aggregation
 * for efficient database-level calculations
 */
export default function ClientAnalyticsPage() {
    const user = useSelector((state) => state.user.user);
    const [dateRange, setDateRange] = useState("90");

    // Fetch analytics from dedicated backend API
    const { data: analyticsData, isLoading, error, refetch } = useQuery({
        queryKey: ["allClientsAnalytics", dateRange],
        queryFn: async () => {
            const res = await PostCall(
                "analytics/clients",
                { days: parseInt(dateRange) },
                user?.token
            );
            if (res.status === 200 && res.data?.success) {
                return res.data.data;
            }
            throw new Error(res.data?.message || "Failed to fetch analytics");
        },
        enabled: !!user?.token,
        staleTime: 2 * 60 * 1000,
    });

    // Safe access to data
    const analytics = analyticsData || {
        totalClients: 0,
        totalTasks: 0,
        totalCompleted: 0,
        totalErrors: 0,
        totalHours: 0,
        overallCompletionRate: 0,
        overallOnTimeRate: 100,
        avgErrorsPerTask: 0,
        avgHoursPerTask: 0,
        clientList: [],
        topPerformers: [],
        needsAttention: [],
    };

    // Export to CSV
    const handleExportCSV = () => {
        const rows = [
            ["All Clients Analytics Report"],
            ["Generated", format(new Date(), "yyyy-MM-dd HH:mm")],
            ["Date Range", `Last ${dateRange} days`],
            [],
            ["=== OVERALL SUMMARY ==="],
            ["Total Clients with Tasks", analytics.totalClients],
            ["Total Tasks", analytics.totalTasks],
            ["Total Completed", analytics.totalCompleted],
            ["Completion Rate (%)", analytics.overallCompletionRate],
            ["Total Errors", analytics.totalErrors],
            ["Avg Errors/Task", analytics.avgErrorsPerTask],
            ["Total Hours", analytics.totalHours],
            ["Avg Hours/Task", analytics.avgHoursPerTask],
            ["On-Time Rate (%)", analytics.overallOnTimeRate],
            [],
            ["=== CLIENT BREAKDOWN ==="],
            ["Client", "Tasks", "Completed", "In Progress", "Errors", "Error Rate", "Hours", "On-Time %", "Performance Score"],
            ...analytics.clientList.map(c => [
                c.name,
                c.tasks,
                c.completed,
                c.inProgress,
                c.errors,
                c.errorRate,
                c.hours,
                c.onTimeRate,
                c.performanceScore,
            ]),
        ];

        const csv = rows.map(r => r.join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `all-clients-analytics-${format(new Date(), "yyyy-MM-dd")}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Report exported to CSV");
    };

    return (
        <div className="container mx-auto p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <BarChart3 className="w-6 h-6 text-primary" />
                        All Clients Analytics
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Performance comparison across all clients
                    </p>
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
                    <Button variant="outline" size="sm" onClick={() => refetch()}>
                        <RefreshCw className="w-4 h-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleExportCSV}>
                        <Download className="w-4 h-4 mr-2" />
                        Export CSV
                    </Button>
                </div>
            </div>

            {isLoading ? (
                <div className="space-y-4">
                    <div className="grid grid-cols-4 gap-4">
                        {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-28" />)}
                    </div>
                    <Skeleton className="h-64" />
                </div>
            ) : error ? (
                <div className="flex items-center justify-center py-12">
                    <div className="text-center text-red-500">
                        <AlertCircle className="w-12 h-12 mx-auto mb-2" />
                        <p>Failed to load analytics</p>
                        <p className="text-sm mt-1">{error.message}</p>
                        <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
                            Try Again
                        </Button>
                    </div>
                </div>
            ) : (
                <>
                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30">
                            <CardContent className="pt-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-blue-600 uppercase">Total Tasks</p>
                                        <p className="text-2xl font-bold text-blue-800 dark:text-blue-200">
                                            {analytics.totalTasks}
                                        </p>
                                        <p className="text-xs text-blue-600/70">
                                            {analytics.totalClients} active clients
                                        </p>
                                    </div>
                                    <Package className="w-8 h-8 text-blue-400" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30">
                            <CardContent className="pt-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-green-600 uppercase">Completion Rate</p>
                                        <p className="text-2xl font-bold text-green-800 dark:text-green-200">
                                            {analytics.overallCompletionRate.toFixed(0)}%
                                        </p>
                                        <p className="text-xs text-green-600/70">
                                            {analytics.totalCompleted} completed
                                        </p>
                                    </div>
                                    <CheckCircle className="w-8 h-8 text-green-400" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className={`bg-gradient-to-br ${analytics.avgErrorsPerTask <= 0.5 ? 'from-green-50 to-emerald-50 dark:from-green-950/30' : analytics.avgErrorsPerTask <= 2 ? 'from-yellow-50 to-amber-50 dark:from-yellow-950/30' : 'from-red-50 to-orange-50 dark:from-red-950/30'}`}>
                            <CardContent className="pt-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium uppercase">Total Errors</p>
                                        <p className="text-2xl font-bold">
                                            {analytics.totalErrors}
                                        </p>
                                        <p className="text-xs opacity-70">
                                            {analytics.avgErrorsPerTask} avg/task
                                        </p>
                                    </div>
                                    <AlertCircle className={`w-8 h-8 ${analytics.avgErrorsPerTask <= 0.5 ? 'text-green-400' : analytics.avgErrorsPerTask <= 2 ? 'text-yellow-400' : 'text-red-400'}`} />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30">
                            <CardContent className="pt-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-purple-600 uppercase">Total Hours</p>
                                        <p className="text-2xl font-bold text-purple-800 dark:text-purple-200">
                                            {analytics.totalHours.toFixed(0)}h
                                        </p>
                                        <p className="text-xs text-purple-600/70">
                                            {analytics.avgHoursPerTask}h avg/task
                                        </p>
                                    </div>
                                    <Timer className="w-8 h-8 text-purple-400" />
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Top/Bottom Sections */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Top Performers */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm flex items-center gap-2">
                                    <Award className="w-4 h-4 text-green-500" />
                                    Top Performers
                                </CardTitle>
                                <CardDescription>Best performance scores (min 3 tasks)</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {analytics.topPerformers.length > 0 ? (
                                    <div className="space-y-3">
                                        {analytics.topPerformers.map((client, i) => (
                                            <div key={i} className="flex items-center justify-between p-2 bg-green-50 dark:bg-green-950/20 rounded-lg">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-lg font-bold text-green-600">{i + 1}</span>
                                                    <div>
                                                        <p className="font-medium text-sm">{client.name}</p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {client.tasks} tasks | {client.onTimeRate}% on-time
                                                        </p>
                                                    </div>
                                                </div>
                                                <Badge variant="default">{client.performanceScore}</Badge>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-center text-muted-foreground py-4">No data yet (min 3 tasks required)</p>
                                )}
                            </CardContent>
                        </Card>

                        {/* Needs Attention */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm flex items-center gap-2">
                                    <AlertTriangle className="w-4 h-4 text-red-500" />
                                    Needs Attention
                                </CardTitle>
                                <CardDescription>High error rate or low on-time delivery</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {analytics.needsAttention.length > 0 ? (
                                    <div className="space-y-3">
                                        {analytics.needsAttention.map((client, i) => (
                                            <div key={i} className="flex items-center justify-between p-2 bg-red-50 dark:bg-red-950/20 rounded-lg">
                                                <div>
                                                    <p className="font-medium text-sm">{client.name}</p>
                                                    <div className="flex gap-2 mt-1">
                                                        {client.errors > 0 && (
                                                            <Badge variant="destructive" className="text-xs">
                                                                {client.errors} errors
                                                            </Badge>
                                                        )}
                                                        {client.overdue > 0 && (
                                                            <Badge variant="outline" className="text-xs text-orange-600">
                                                                {client.overdue} overdue
                                                            </Badge>
                                                        )}
                                                        {client.onTimeRate < 70 && (
                                                            <Badge variant="secondary" className="text-xs">
                                                                {client.onTimeRate}% on-time
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-center text-green-600 py-4">
                                        🎉 All clients performing well!
                                    </p>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    {/* Client Comparison Table */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-sm flex items-center gap-2">
                                <Building2 className="w-4 h-4" />
                                Client Comparison ({analytics.clientList.length} clients)
                            </CardTitle>
                            <CardDescription>All clients sorted by task count</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Client</TableHead>
                                            <TableHead className="text-center">Tasks</TableHead>
                                            <TableHead className="text-center">Completed</TableHead>
                                            <TableHead className="text-center">In Progress</TableHead>
                                            <TableHead className="text-center">Errors</TableHead>
                                            <TableHead className="text-center">Hours</TableHead>
                                            <TableHead className="text-center">On-Time %</TableHead>
                                            <TableHead className="text-center">Score</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {analytics.clientList.map((client, i) => (
                                            <TableRow key={i}>
                                                <TableCell className="font-medium">
                                                    <div className="flex items-center gap-2">
                                                        <Building2 className="w-4 h-4 text-muted-foreground" />
                                                        {client.name}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <Badge variant="secondary">{client.tasks}</Badge>
                                                </TableCell>
                                                <TableCell className="text-center text-green-600">
                                                    {client.completed}
                                                </TableCell>
                                                <TableCell className="text-center text-blue-600">
                                                    {client.inProgress}
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <Badge variant={client.errors > 0 ? "destructive" : "default"}>
                                                        {client.errors}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    {client.hours}h
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <span className={client.onTimeRate >= 80 ? 'text-green-600' : client.onTimeRate >= 60 ? 'text-yellow-600' : 'text-red-600'}>
                                                        {client.onTimeRate}%
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <Progress
                                                            value={client.performanceScore}
                                                            className="w-12 h-2"
                                                        />
                                                        <span className="text-xs font-medium w-6">
                                                            {client.performanceScore}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {analytics.clientList.length === 0 && (
                                            <TableRow>
                                                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                                                    No client data available for the selected period
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </>
            )}
        </div>
    );
}
