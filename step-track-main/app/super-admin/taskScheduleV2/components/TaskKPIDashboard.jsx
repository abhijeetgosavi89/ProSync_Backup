"use client";

import { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    TrendingUp,
    TrendingDown,
    Clock,
    Users,
    AlertTriangle,
    CheckCircle2,
    BarChart3,
    RefreshCw,
    Activity,
    AlertCircle,
    Calendar,
    Briefcase
} from "lucide-react";
import { format, differenceInDays, parseISO, isBefore, addDays } from "date-fns";
import { Bar, BarChart, CartesianGrid, XAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

/**
 * 🎯 TaskKPIDashboard - Real-time KPI metrics for task overview
 * 
 * Features:
 * - Animated counters
 * - Live data updates
 * - Trend indicators
 * - Recharts integration (shadcn/charts)
 * - Color-coded status
 */
export default function TaskKPIDashboard({
    tasks = [],
    completedTasks = [],
    loading = false,
    onRefresh,
    dateRange = "today"
}) {
    // const darkMode = useSelector((state) => state.user.darkMode); // Managed via Tailwind
    const [animatedValues, setAnimatedValues] = useState({});

    // === CALCULATE ALL METRICS ===
    const metrics = useMemo(() => {
        const allTasks = [...tasks];
        const completed = completedTasks.length || allTasks.filter(t => t.draftingStatus === "Completed").length;
        const total = allTasks.length + completed;

        // Calculate totals
        let totalHours = 0;
        let totalQCHours = 0;
        let totalErrors = 0;
        let overdueCount = 0;
        let urgentCount = 0;
        let dueThisWeek = 0;
        const teamMembers = new Set();
        const statusCounts = { "In Progress": 0, "Pending": 0, "Completed": completed, "On Hold": 0 };
        const priorityCounts = { "High": 0, "Normal": 0, "Low": 0 };
        const typeBreakdown = {};
        const dailyHours = {};

        const today = new Date();

        allTasks.forEach((task) => {
            // Hours calculation
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    if (emp._id) teamMembers.add(emp._id);
                    if (emp.workLogs && Array.isArray(emp.workLogs)) {
                        emp.workLogs.forEach((log) => {
                            if (!log.date) return;
                            const hours = parseFloat(log.hours) || 0;
                            const qcHours = parseFloat(log.qcHours) || 0;
                            totalHours += hours;
                            totalQCHours += qcHours;

                            // Daily breakdown
                            const dateKey = format(new Date(log.date), "yyyy-MM-dd");
                            if (!dailyHours[dateKey]) dailyHours[dateKey] = { hours: 0, qcHours: 0 };
                            dailyHours[dateKey].hours += hours;
                            dailyHours[dateKey].qcHours += qcHours;
                        });
                    }
                    totalErrors += emp.employeeErrors?.length || 0;
                });
            }

            // Overdue check
            const dueDateStr = (task.revisedDueDate || task.dueDateByClient) || task.dueDate;
            if (dueDateStr) {
                const dueDate = new Date(dueDateStr);
                const daysUntil = differenceInDays(dueDate, today);

                if (daysUntil < 0) overdueCount++;
                else if (daysUntil <= 2) urgentCount++;
                if (daysUntil >= 0 && daysUntil <= 7) dueThisWeek++;
            }

            // Status counting
            const status = task.draftingStatus || "Pending";
            if (statusCounts[status] !== undefined) {
                statusCounts[status]++;
            }

            // Priority counting
            const priority = task.priority || "Low";
            if (priorityCounts[priority] !== undefined) {
                priorityCounts[priority]++;
            }

            // Type breakdown
            const orderType = Array.isArray(task.orderType) ? task.orderType[0] : task.orderType;
            if (orderType) {
                typeBreakdown[orderType] = (typeBreakdown[orderType] || 0) + 1;
            }
        });

        // Work Type Breakdown (Hours)
        const workTypeHours = {};
        allTasks.forEach(task => {
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach(emp => {
                    const type = emp.workType || "Designer";
                    let hours = 0;
                    if (emp.workLogs && Array.isArray(emp.workLogs)) {
                        emp.workLogs.forEach(log => {
                            hours += parseFloat(log.hours) || 0;
                        });
                    }
                    workTypeHours[type] = (workTypeHours[type] || 0) + hours;
                });
            }
        });

        // Completion rate
        const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

        // Average hours per task
        const avgHoursPerTask = allTasks.length > 0 ? totalHours / allTasks.length : 0;

        // Team productivity (hours per team member)
        const teamProductivity = teamMembers.size > 0 ? totalHours / teamMembers.size : 0;

        // Risk score
        let riskScore = 0;
        if (overdueCount > 0) riskScore += overdueCount * 15;
        if (urgentCount > 0) riskScore += urgentCount * 10;
        if (totalErrors > 0) riskScore += totalErrors * 5;
        if (priorityCounts["High"] > 2) riskScore += 10;
        riskScore = Math.min(riskScore, 100);

        return {
            total,
            active: allTasks.length,
            completed,
            completionRate,
            totalHours: Math.round(totalHours * 10) / 10,
            totalQCHours: Math.round(totalQCHours * 10) / 10,
            avgHoursPerTask: Math.round(avgHoursPerTask * 10) / 10,
            teamSize: teamMembers.size,
            teamProductivity: Math.round(teamProductivity * 10) / 10,
            totalErrors,
            overdueCount,
            urgentCount,
            dueThisWeek,
            statusCounts,
            priorityCounts,
            typeBreakdown,
            riskScore,
            dailyHours,
            qcRatio: totalHours > 0 ? Math.round((totalQCHours / totalHours) * 100) : 0,
            workTypeHours,
        };
    }, [tasks, completedTasks]);

    // === ANIMATED NUMBER COUNTER ===
    useEffect(() => {
        const targets = {
            total: metrics.total,
            active: metrics.active,
            completed: metrics.completed,
            hours: metrics.totalHours,
            errors: metrics.totalErrors,
        };

        const steps = 20;
        let step = 0;

        const interval = setInterval(() => {
            step++;
            setAnimatedValues(prev => {
                const next = { ...prev };
                let changed = false;
                Object.keys(targets).forEach(key => {
                    const target = targets[key];
                    const current = prev[key] || 0;
                    const diff = target - current;

                    if (step >= steps) {
                        next[key] = target;
                        changed = true;
                    } else {
                        next[key] = Math.round(current + (diff / (steps - step + 1)));
                        changed = true;
                    }
                });
                return changed ? next : prev;
            });

            if (step >= steps) clearInterval(interval);
        }, 30);

        return () => clearInterval(interval);
    }, [metrics]);

    // === CHART DATA ===
    const priorityData = [
        { name: "High", value: metrics.priorityCounts.High, fill: "var(--color-high)" },
        { name: "Normal", value: metrics.priorityCounts.Normal, fill: "var(--color-normal)" },
        { name: "Low", value: metrics.priorityCounts.Low, fill: "var(--color-low)" },
    ];

    const priorityConfig = {
        high: { label: "High", color: "hsl(var(--destructive))" },
        normal: { label: "Normal", color: "hsl(var(--chart-4))" }, // Orange/Yellow
        low: { label: "Low", color: "hsl(var(--chart-2))" }, // Green
    };

    // === COMPONENT: KPI CARD ===
    const KPICard = ({ title, value, subtitle, icon: Icon, colorClass, trend, onClick }) => (
        <Card
            onClick={onClick}
            className={`border shadow-sm hover:shadow-md transition-all duration-300 ${onClick ? 'cursor-pointer' : ''}`}
        >
            <CardContent className="p-4">
                <div className="flex items-start justify-between">
                    <div className="flex-1">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-1">
                            {title}
                        </p>
                        <div className="flex items-baseline gap-2">
                            <span className={`text-2xl font-bold ${colorClass}`}>
                                {typeof value === "number" ? value.toLocaleString() : value}
                            </span>
                            {trend && (
                                <Badge
                                    variant="outline"
                                    className={`text-[10px] px-1 h-5 ${trend > 0 ? "text-emerald-600 border-emerald-200 bg-emerald-50" :
                                        trend < 0 ? "text-rose-600 border-rose-200 bg-rose-50" : ""
                                        }`}
                                >
                                    {trend > 0 ? <TrendingUp className="w-3 h-3 mr-0.5" /> : <TrendingDown className="w-3 h-3 mr-0.5" />}
                                    {Math.abs(trend)}%
                                </Badge>
                            )}
                        </div>
                        {subtitle && (
                            <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
                        )}
                    </div>
                    <div className={`p-2 rounded-xl bg-opacity-20 ${colorClass.replace("text-", "bg-").replace("600", "100").replace("500", "100")}`}>
                        <Icon className={colorClass} size={20} />
                    </div>
                </div>
            </CardContent>
        </Card>
    );

    // === COMPONENT: MINI PROGRESS ===
    const MiniProgress = ({ label, value, max, colorClass = "bg-primary" }) => (
        <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground w-20 truncate">{label}</span>
            <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                <div
                    className={`h-full rounded-full ${colorClass}`}
                    style={{ width: `${Math.min((value / max) * 100, 100)}%` }}
                />
            </div>
            <span className="text-xs font-medium w-6 text-right">{value}</span>
        </div>
    );

    return (
        <div className="space-y-4 mb-4">
            {/* Row 1: Main KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                <KPICard
                    title="Total Tasks"
                    value={animatedValues.total || 0}
                    subtitle={`${metrics.active} active`}
                    icon={BarChart3}
                    colorClass="text-blue-600"
                />

                <KPICard
                    title="Urgent Needs"
                    value={metrics.overdueCount + metrics.urgentCount}
                    subtitle={`${metrics.overdueCount} overdue`}
                    icon={AlertTriangle}
                    colorClass={metrics.overdueCount > 0 ? "text-red-600" : "text-orange-500"}
                />

                <KPICard
                    title="Completion Rate"
                    value={`${metrics.completionRate}%`}
                    subtitle={`${metrics.completed} completed`}
                    icon={CheckCircle2}
                    colorClass="text-emerald-600"
                />

                <KPICard
                    title="Completed"
                    value={metrics.completed}
                    subtitle="tasks finished"
                    icon={CheckCircle2} // Duplicate icon but distinctive metric
                    colorClass="text-green-600"
                />

                <KPICard
                    title="Total Hours"
                    value={metrics.totalHours}
                    subtitle={`${metrics.totalQCHours} QC hours`}
                    icon={Clock}
                    colorClass="text-purple-600"
                />

                <KPICard
                    title="Team Size"
                    value={metrics.teamSize}
                    subtitle={`${metrics.teamProductivity} hrs/person`}
                    icon={Users}
                    colorClass="text-indigo-600"
                />
            </div>

            {/* Row 2: Detailed Insights */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Status Breakdown */}
                <Card className="shadow-sm">
                    <CardHeader className="p-4 pb-2">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-semibold">Status Breakdown</CardTitle>
                            <Badge variant="secondary" className="text-[10px]">{metrics.total} total</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 pt-2 space-y-3">
                        <MiniProgress
                            label="In Progress"
                            value={metrics.statusCounts["In Progress"]}
                            max={Math.max(metrics.total, 1)}
                            colorClass="bg-blue-600"
                        />
                        <MiniProgress
                            label="Pending"
                            value={metrics.statusCounts["Pending"]}
                            max={Math.max(metrics.total, 1)}
                            colorClass="bg-yellow-500"
                        />
                        <MiniProgress
                            label="Completed"
                            value={metrics.statusCounts["Completed"]}
                            max={Math.max(metrics.total, 1)}
                            colorClass="bg-green-600"
                        />
                        <MiniProgress
                            label="On Hold"
                            value={metrics.statusCounts["On Hold"] || 0}
                            max={Math.max(metrics.total, 1)}
                            colorClass="bg-gray-400"
                        />
                    </CardContent>
                </Card>

                {/* Priority Distribution - Recharts */}
                <Card className="shadow-sm">
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-sm font-semibold">Priority Distribution</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        <div className="h-[140px] w-full items-center flex justify-center mt-2">
                            <ChartContainer config={priorityConfig} className="w-full h-full">
                                <BarChart data={priorityData} layout="horizontal" margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.1} />
                                    <XAxis
                                        dataKey="name"
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                                    />
                                    <YAxis
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                                    />
                                    <Tooltip content={<ChartTooltipContent />} cursor={{ fill: "transparent" }} />
                                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                                        {priorityData.map((entry, index) => (
                                            <Cell
                                                key={`cell-${index}`}
                                                fill={
                                                    entry.name === "High" ? "var(--color-high)" :
                                                        entry.name === "Normal" ? "var(--color-normal)" :
                                                            "var(--color-low)"
                                                }
                                            />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ChartContainer>
                        </div>
                    </CardContent>
                </Card>

                {/* Risk & Performance */}
                <Card className="shadow-sm">
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-sm font-semibold">Risk & Performance</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2 space-y-4">
                        {/* Risk Score */}
                        <div>
                            <div className="flex justify-between text-xs mb-1.5">
                                <span className="text-muted-foreground">Risk Level</span>
                                <span className={
                                    metrics.riskScore > 60 ? "text-red-500 font-medium" :
                                        metrics.riskScore > 30 ? "text-yellow-500 font-medium" :
                                            "text-emerald-500 font-medium"
                                }>
                                    {metrics.riskScore > 60 ? "High" : metrics.riskScore > 30 ? "Medium" : "Low"}
                                </span>
                            </div>
                            <Progress
                                value={metrics.riskScore}
                                className="h-2"
                                indicatorClassName={
                                    metrics.riskScore > 60 ? "bg-red-500" :
                                        metrics.riskScore > 30 ? "bg-yellow-500" :
                                            "bg-emerald-500"
                                }
                            />
                        </div>

                        {/* QC Ratio */}
                        <div>
                            <div className="flex justify-between text-xs mb-1.5">
                                <span className="text-muted-foreground">QC Ratio</span>
                                <span className="font-medium text-purple-600">{metrics.qcRatio}%</span>
                            </div>
                            <Progress value={metrics.qcRatio} className="h-2" indicatorClassName="bg-purple-600" />
                        </div>

                        {/* Badges */}
                        <div className="flex gap-2 pt-1">
                            <div className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${metrics.totalErrors > 0 ? "bg-red-50 text-red-700 border-red-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}`}>
                                <AlertCircle size={12} />
                                <span>{metrics.totalErrors} Errors</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border bg-blue-50 text-blue-700 border-blue-200">
                                <Calendar size={12} />
                                <span>{metrics.dueThisWeek} Due This Week</span>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Row 3: Role Insights */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                {/* Role Distribution (Hours) */}
                <Card className="shadow-sm">
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-sm font-semibold">Role Distribution (Hours)</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        <div className="h-[200px] w-full mt-2">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={Object.entries(metrics.workTypeHours || {})
                                        .map(([name, value]) => ({ name, value }))
                                        .sort((a, b) => b.value - a.value)
                                        .slice(0, 8)} // Top 8 roles
                                    layout="vertical"
                                    margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
                                >
                                    <CartesianGrid horizontal={false} strokeDasharray="3 3" strokeOpacity={0.1} />
                                    <XAxis type="number" hide />
                                    <YAxis
                                        dataKey="name"
                                        type="category"
                                        width={100}
                                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                                        interval={0}
                                    />
                                    <Tooltip
                                        cursor={{ fill: "transparent" }}
                                        content={({ active, payload }) => {
                                            if (active && payload && payload.length) {
                                                return (
                                                    <div className="rounded-lg border bg-background p-2 shadow-sm">
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <div className="flex flex-col">
                                                                <span className="text-[0.70rem] uppercase text-muted-foreground">
                                                                    {payload[0].payload.name}
                                                                </span>
                                                                <span className="font-bold text-muted-foreground">
                                                                    {payload[0].value.toFixed(1)} hrs
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )
                                            }
                                            return null
                                        }}
                                    />
                                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
                                        {Object.entries(metrics.workTypeHours || {})
                                            .map(([name, value], index) => {
                                                const colors = ["#3B82F6", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"];
                                                return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                                            })
                                        }
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>

                {/* Additional KPI - e.g. Task Type Breakdown if needed */}
                <Card className="shadow-sm flex flex-col justify-center items-center p-6 text-muted-foreground text-sm border-dashed">
                    <p>More detailed role analytics available in Reports</p>
                </Card>
            </div>

            {/* Quick Insights Bar */}
            <Card className="shadow-sm border-border bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/10 dark:to-purple-900/10">
                <CardContent className="p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-4 text-xs md:text-sm">
                            <Activity className="text-blue-600" size={18} />
                            <span className="text-muted-foreground">
                                <strong className="text-foreground">{metrics.avgHoursPerTask}</strong> avg hrs/task
                            </span>
                            <span className="text-muted-foreground/30">|</span>
                            <span className="text-muted-foreground">
                                <strong className="text-foreground">{metrics.teamProductivity}</strong> hrs/person
                            </span>
                            <span className="text-muted-foreground/30">|</span>
                            <span className="text-muted-foreground">
                                <strong className="text-foreground">{Object.keys(metrics.typeBreakdown).length}</strong> task types
                            </span>
                        </div>
                        {onRefresh && (
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs gap-1 hover:bg-white/50 dark:hover:bg-black/50"
                                onClick={onRefresh}
                                disabled={loading}
                            >
                                <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
                                Refresh
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
