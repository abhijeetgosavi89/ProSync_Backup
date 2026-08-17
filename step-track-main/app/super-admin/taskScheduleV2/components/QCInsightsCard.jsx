"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
    Card,
    CardHeader,
    CardContent,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
    TrendingUp,
    TrendingDown,
    Users,
    AlertTriangle,
    CheckCircle2,
    BarChart3,
    PieChart,
    Target,
    Zap,
    Award,
    Loader2,
} from "lucide-react";
import {
    PieChart as RechartsPieChart,
    Pie,
    Cell,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    LabelList,
} from "recharts";
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
    ChartLegend,
    ChartLegendContent,
} from "@/components/ui/chart";
import { GetCall } from "@/app/assets/apicall";

const CHART_COLORS = [
    "hsl(var(--chart-1))",
    "hsl(var(--chart-2))",
    "hsl(var(--chart-3))",
    "hsl(var(--chart-4))",
    "hsl(var(--chart-5))",
];

export default function QCInsightsCard({ className = "" }) {
    const [loading, setLoading] = useState(true);
    const [insights, setInsights] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        fetchInsights();
    }, []);

    const fetchInsights = async () => {
        setLoading(true);
        try {
            const response = await GetCall("tasks/insights");
            if (response?.success) {
                setInsights(response.insights);
            } else {
                setError("Failed to load insights");
            }
        } catch (err) {
            console.error("Error fetching insights:", err);
            setError("Error loading insights");
        } finally {
            setLoading(false);
        }
    };

    // Chart Configs
    const statusConfig = {
        pending: { label: "Pending", color: "hsl(var(--chart-1))" },
        in_review: { label: "In Review", color: "hsl(var(--chart-2))" },
        errors_found: { label: "Errors Found", color: "hsl(var(--destructive))" },
        rectification_pending: { label: "Rectification", color: "hsl(var(--chart-4))" },
        cleared: { label: "Cleared", color: "hsl(var(--success))" },
    };

    const employeeConfig = {
        total: { label: "Total Errors", color: "hsl(var(--destructive))" },
        verified: { label: "Verified", color: "hsl(var(--success))" },
    };

    // Prepare pie chart data
    const pieData = useMemo(() => {
        if (!insights?.byQcStatus) return [];
        return Object.entries(insights.byQcStatus)
            .map(([status, count]) => ({
                status: status,
                count: count,
                fill: statusConfig[status]?.color || "hsl(var(--muted))",
            }))
            .filter((d) => d.count > 0);
    }, [insights]);

    // Prepare bar chart data for errors by employee
    const barData = useMemo(() => {
        if (!insights?.errorsByEmployee) return [];
        return Object.entries(insights.errorsByEmployee)
            .map(([id, data]) => ({
                name: data.name?.slice(0, 10) || "Unknown",
                total: data.total,
                verified: data.verified,
                rectified: data.rectified,
            }))
            .sort((a, b) => b.total - a.total)
            .slice(0, 6);
    }, [insights]);

    // Calculate performance metrics
    const metrics = useMemo(() => {
        if (!insights) return null;

        const totalErrors = insights.totalErrors || 0;
        let totalRectified = 0,
            totalVerified = 0;
        Object.values(insights.errorsByEmployee || {}).forEach((emp) => {
            totalRectified += emp.rectified || 0;
            totalVerified += emp.verified || 0;
        });

        const rectificationRate =
            totalErrors > 0 ? (totalRectified / totalErrors) * 100 : 0;
        const verificationRate =
            totalRectified > 0 ? (totalVerified / totalRectified) * 100 : 0;
        const clearanceRate =
            insights.totalTasks > 0
                ? ((insights.byQcStatus?.cleared || 0) / insights.totalTasks) * 100
                : 0;

        return {
            rectificationRate: rectificationRate.toFixed(1),
            verificationRate: verificationRate.toFixed(1),
            clearanceRate: clearanceRate.toFixed(1),
            avgErrors: insights.avgErrorsPerTask || 0,
        };
    }, [insights]);

    if (loading) {
        return (
            <Card className={className}>
                <CardContent className="flex flex-col items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="mt-4 text-sm text-muted-foreground">Loading QC Insights...</p>
                </CardContent>
            </Card>
        );
    }

    if (error) {
        return (
            <Card className={className}>
                <CardContent className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                    <AlertTriangle className="h-10 w-10 mb-2 opacity-50" />
                    <p>{error}</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className={`${className} overflow-hidden`}>
            {/* Header */}
            <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="p-2 rounded-md bg-chart-1/10 text-chart-1">
                            <BarChart3 className="w-5 h-5" />
                        </div>
                        <div>
                            <CardTitle className="text-lg">QC Insights</CardTitle>
                            <CardDescription>
                                {insights?.totalTasks || 0} tasks analyzed
                            </CardDescription>
                        </div>
                    </div>
                </div>
            </CardHeader>
            <Separator />
            <CardContent className="pt-6 space-y-8">
                {/* Key Metrics Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <MetricCard
                        icon={Target}
                        label="Clearance Rate"
                        value={`${metrics?.clearanceRate}%`}
                        color="text-emerald-600 dark:text-emerald-400"
                        bg="bg-emerald-100/50 dark:bg-emerald-900/20"
                        trend={parseFloat(metrics?.clearanceRate) > 70 ? "up" : "down"}
                    />
                    <MetricCard
                        icon={Zap}
                        label="Rectification Rate"
                        value={`${metrics?.rectificationRate}%`}
                        color="text-blue-600 dark:text-blue-400"
                        bg="bg-blue-100/50 dark:bg-blue-900/20"
                        trend={parseFloat(metrics?.rectificationRate) > 80 ? "up" : "down"}
                    />
                    <MetricCard
                        icon={CheckCircle2}
                        label="Verification Rate"
                        value={`${metrics?.verificationRate}%`}
                        color="text-purple-600 dark:text-purple-400"
                        bg="bg-purple-100/50 dark:bg-purple-900/20"
                        trend={parseFloat(metrics?.verificationRate) > 90 ? "up" : "down"}
                    />
                    <MetricCard
                        icon={AlertTriangle}
                        label="Avg Errors/Task"
                        value={metrics?.avgErrors}
                        color="text-amber-600 dark:text-amber-400"
                        bg="bg-amber-100/50 dark:bg-amber-900/20"
                        trend={parseFloat(metrics?.avgErrors) < 2 ? "up" : "down"}
                    />
                </div>

                {/* Charts Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Status Distribution */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2">
                            <PieChart className="w-4 h-4 text-muted-foreground" />
                            <h4 className="text-sm font-semibold">Status Distribution</h4>
                        </div>
                        <ChartContainer config={statusConfig} className="h-[200px]">
                            <RechartsPieChart>
                                <Pie
                                    data={pieData}
                                    dataKey="count"
                                    nameKey="status"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={50}
                                    outerRadius={80}
                                    paddingAngle={2}
                                />
                                <ChartTooltip
                                    cursor={false}
                                    content={<ChartTooltipContent hideLabel />}
                                />
                                <ChartLegend content={<ChartLegendContent />} />
                            </RechartsPieChart>
                        </ChartContainer>
                    </div>

                    {/* Errors by Employee */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-muted-foreground" />
                            <h4 className="text-sm font-semibold">Errors by Employee</h4>
                        </div>
                        <ChartContainer config={employeeConfig} className="h-[200px]">
                            <BarChart
                                data={barData}
                                layout="vertical"
                                margin={{ left: 0, right: 30, top: 0, bottom: 0 }}
                                barSize={20}
                            >
                                <XAxis type="number" hide />
                                <YAxis
                                    dataKey="name"
                                    type="category"
                                    width={70}
                                    tick={{ fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <ChartTooltip
                                    cursor={{ fill: "transparent" }}
                                    content={<ChartTooltipContent indicator="line" />}
                                />
                                <Bar
                                    dataKey="total"
                                    fill="var(--color-total)"
                                    radius={[0, 4, 4, 0]}
                                    stackId="a"
                                >
                                    <LabelList
                                        dataKey="total"
                                        position="right"
                                        className="fill-foreground text-[10px]"
                                    />
                                </Bar>
                            </BarChart>
                        </ChartContainer>
                    </div>
                </div>

                {/* Assignments Chips */}
                {insights?.tasksByWorkType &&
                    Object.keys(insights.tasksByWorkType).length > 0 && (
                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <Award className="w-4 h-4 text-muted-foreground" />
                                <h4 className="text-sm font-semibold">Assignments by Role</h4>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {Object.entries(insights.tasksByWorkType).map(
                                    ([role, count], idx) => (
                                        <Badge
                                            key={role}
                                            variant="secondary"
                                            className="px-2 py-1 text-xs font-normal"
                                        >
                                            <span className="font-semibold mr-1">{role}:</span>
                                            {count}
                                        </Badge>
                                    )
                                )}
                            </div>
                        </div>
                    )}
            </CardContent>
        </Card>
    );
}

function MetricCard({ icon: Icon, label, value, color, bg, trend }) {
    return (
        <div
            className={`flex flex-col items-center justify-center p-4 rounded-xl transition-all hover:scale-105 ${bg} ${color}`}
        >
            <div className="relative">
                <Icon className="w-6 h-6 mb-2 opacity-80" />
                {trend && (
                    <div
                        className={`absolute -top-1 -right-3 ${trend === "up" ? "text-emerald-500" : "text-rose-500"
                            }`}
                    >
                        {trend === "up" ? (
                            <TrendingUp className="w-3 h-3" />
                        ) : (
                            <TrendingDown className="w-3 h-3" />
                        )}
                    </div>
                )}
            </div>
            <p className="text-xl font-bold">{value}</p>
            <p className="text-[10px] opacity-70 uppercase tracking-wider">{label}</p>
        </div>
    );
}

