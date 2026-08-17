"use client";
import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall } from "@/app/assets/apicall";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    ResponsiveContainer,
    ComposedChart,
    Line,
    ReferenceLine
} from "recharts";
import {
    Activity,
    RefreshCw,
    TrendingUp,
    TrendingDown,
    Minus,
    AlertTriangle,
    Info,
    UserPlus,
    UserMinus,
    UserCheck
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, subDays, startOfDay, isToday, parseISO, differenceInCalendarDays } from "date-fns";

export default function StaffingAnalysisWidget({ className = "" }) {
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(true);
    const [employees, setEmployees] = useState([]);
    const [tasks, setTasks] = useState([]);
    const [daysToShow, setDaysToShow] = useState(7);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            // Fetch all employees
            const empRes = await PostCall("user/get-all-user-v2", { page: 1, limit: 200, filter: "active" }, user?.token);
            if (empRes?.status === 200) {
                setEmployees(empRes.data?.users || []);
            }

            // Fetch tasks
            const taskRes = await GetCall("task", null, user?.token);
            if (taskRes?.status === 200) {
                setTasks(taskRes.data || []);
            }
        } catch (error) {
            console.error("Error fetching staffing data:", error);
        } finally {
            setLoading(false);
        }
    };

    // Calculate staffing metrics
    const analysis = useMemo(() => {
        if (!employees.length) return null;

        const STANDARD_HOURS = 9; // Hours per employee per day
        const today = startOfDay(new Date());
        const dailyData = [];

        // Analyze last N days
        for (let i = daysToShow - 1; i >= 0; i--) {
            const date = subDays(today, i);
            const dateStr = format(date, "yyyy-MM-dd");
            const displayDate = format(date, "EEE");

            // Count logins for this day
            let loggedInCount = 0;
            employees.forEach((emp) => {
                if (emp.lastLoginAt) {
                    const loginDate = startOfDay(new Date(emp.lastLoginAt));
                    if (loginDate.getTime() === date.getTime()) {
                        loggedInCount++;
                    }
                }
            });

            // Calculate capacity (logged in employees * standard hours)
            const totalCapacity = loggedInCount * STANDARD_HOURS;

            // Calculate assigned hours for this day from tasks
            let assignedHours = 0;
            const flatTasks = Array.isArray(tasks) ? tasks.flatMap(t => t.tasks || [t]) : [];

            flatTasks.forEach((task) => {
                (task.employee || []).forEach((emp) => {
                    (emp.workLogs || []).forEach((log) => {
                        if (log.date) {
                            const logDate = startOfDay(new Date(log.date));
                            if (logDate.getTime() === date.getTime()) {
                                assignedHours += parseFloat(log.hours) || 0;
                            }
                        }
                    });
                });
            });

            // Calculate utilization
            const utilization = totalCapacity > 0 ? (assignedHours / totalCapacity) * 100 : 0;

            // Determine staffing status
            let status = "balanced";
            if (utilization < 70) status = "overstaffed";
            else if (utilization > 100) status = "understaffed";

            dailyData.push({
                date: displayDate,
                fullDate: dateStr,
                loggedIn: loggedInCount,
                capacity: Math.round(totalCapacity * 10) / 10,
                assignedHours: Math.round(assignedHours * 10) / 10,
                utilization: Math.round(utilization),
                status,
            });
        }

        // Today's metrics
        const todayData = dailyData[dailyData.length - 1];

        // Weekly averages
        const avgLoggedIn = dailyData.reduce((sum, d) => sum + d.loggedIn, 0) / dailyData.length;
        const avgUtilization = dailyData.reduce((sum, d) => sum + d.utilization, 0) / dailyData.length;

        // Trend calculation
        const firstHalf = dailyData.slice(0, Math.floor(dailyData.length / 2));
        const secondHalf = dailyData.slice(Math.floor(dailyData.length / 2));
        const firstAvg = firstHalf.reduce((s, d) => s + d.utilization, 0) / firstHalf.length;
        const secondAvg = secondHalf.reduce((s, d) => s + d.utilization, 0) / secondHalf.length;
        const trend = secondAvg > firstAvg ? "up" : secondAvg < firstAvg ? "down" : "stable";

        // Count status days
        const statusCounts = { overstaffed: 0, balanced: 0, understaffed: 0 };
        dailyData.forEach(d => {
            if (d.status) statusCounts[d.status]++;
        });

        return {
            dailyData,
            todayData,
            avgLoggedIn: Math.round(avgLoggedIn * 10) / 10,
            avgUtilization: Math.round(avgUtilization),
            trend,
            statusCounts,
            totalEmployees: employees.length,
        };
    }, [employees, tasks, daysToShow]);

    if (loading) {
        return (
            <Card className={cn("glassmorphism-card", className)}>
                <CardContent className="flex items-center justify-center h-[340px]">
                    <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        );
    }

    if (!analysis) {
        return (
            <Card className={cn("glassmorphism-card", className)}>
                <CardContent className="flex items-center justify-center h-[340px] text-muted-foreground">
                    No staffing data available
                </CardContent>
            </Card>
        );
    }

    const getStatusColor = (status) => {
        const s = status?.toLowerCase() || "";
        if (s === "overstaffed") return "text-blue-600 dark:text-blue-400";
        if (s === "understaffed") return "text-red-600 dark:text-red-400";
        return "text-green-600 dark:text-green-400";
    };

    const getStatusBg = (status) => {
        const s = status?.toLowerCase() || "";
        if (s === "overstaffed") return "bg-blue-100 dark:bg-blue-900/30";
        if (s === "understaffed") return "bg-red-100 dark:bg-red-900/30";
        return "bg-green-100 dark:bg-green-900/30";
    };

    const getStatusIcon = (status) => {
        const s = status?.toLowerCase() || "";
        if (s === "overstaffed") return <UserPlus className="w-5 h-5" />;
        if (s === "understaffed") return <UserMinus className="w-5 h-5" />;
        return <UserCheck className="w-5 h-5" />;
    };

    const getStatusLabel = (status) => {
        const s = status?.toLowerCase() || "";
        if (s === "overstaffed") return "Overstaffed";
        if (s === "understaffed") return "Understaffed";
        return "Balanced";
    };

    return (
        <Card className={cn("glassmorphism-card", className)}>
            <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-indigo-500/10">
                            <Activity className="w-5 h-5 text-indigo-500" />
                        </div>
                        <div>
                            <CardTitle className="text-base font-semibold">Staffing Analysis</CardTitle>
                            <CardDescription className="text-xs">Capacity vs Demand</CardDescription>
                        </div>
                    </div>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-default-100" onClick={fetchData} aria-label="Refresh data">
                                    <RefreshCw className="w-4 h-4 text-default-500" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Refresh data</TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
            </CardHeader>

            <CardContent className="space-y-5">
                {/* Main Status Card */}
                <div className={cn("p-4 rounded-2xl border transition-all duration-300", getStatusBg(analysis.todayData?.status), "border-transparent bg-opacity-50 dark:bg-opacity-20")}>
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-sm font-medium opacity-80 mb-1">Today's Status</p>
                            <div className="flex items-center gap-2">
                                <h3 className={cn("text-2xl font-bold tracking-tight", getStatusColor(analysis.todayData?.status))}>
                                    {getStatusLabel(analysis.todayData?.status)}
                                </h3>
                            </div>
                        </div>
                        <div className={cn("p-2.5 rounded-xl bg-white/80 dark:bg-black/20 shadow-sm", getStatusColor(analysis.todayData?.status))}>
                            {getStatusIcon(analysis.todayData?.status)}
                        </div>
                    </div>

                    <div className="mt-4 flex items-center gap-6">
                        <div>
                            <p className="text-xs opacity-70">Logged In</p>
                            <p className="text-lg font-bold">{analysis.todayData?.loggedIn || 0}</p>
                        </div>
                        <div className="h-8 w-px bg-current opacity-20" />
                        <div>
                            <p className="text-xs opacity-70">Utilization</p>
                            <p className="text-lg font-bold">{analysis.todayData?.utilization || 0}%</p>
                        </div>
                    </div>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-default-50 border border-default-100">
                        <div className="flex items-center gap-2 mb-1">
                            <div className="w-2 h-2 rounded-full bg-blue-500" />
                            <p className="text-xs text-default-500 font-medium">Capacity</p>
                        </div>
                        <p className="text-xl font-bold text-foreground">{analysis.todayData?.capacity || 0}h</p>
                    </div>
                    <div className="p-3 rounded-xl bg-default-50 border border-default-100">
                        <div className="flex items-center gap-2 mb-1">
                            <div className="w-2 h-2 rounded-full bg-amber-500" />
                            <p className="text-xs text-default-500 font-medium">Assigned</p>
                        </div>
                        <p className="text-xl font-bold text-foreground">{analysis.todayData?.assignedHours || 0}h</p>
                    </div>
                </div>

                {/* Chart */}
                <div className="h-[180px] w-full mt-2">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={analysis.dailyData} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.1} vertical={false} />
                            <XAxis
                                dataKey="date"
                                tick={{ fontSize: 10, fill: '#888' }}
                                axisLine={false}
                                tickLine={false}
                                dy={10}
                            />
                            <YAxis
                                tick={{ fontSize: 10, fill: '#888' }}
                                axisLine={false}
                                tickLine={false}
                            />
                            <RechartsTooltip
                                contentStyle={{
                                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                                    borderRadius: '12px',
                                    border: 'none',
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                                    fontSize: '12px'
                                }}
                                cursor={{ fill: 'transparent' }}
                                formatter={(value, name) => {
                                    if (name === "loggedIn") return [value, "Logged In"];
                                    if (name === "utilization") return [`${value}%`, "Utilization"];
                                    return [value, name];
                                }}
                            />
                            <ReferenceLine y={analysis.todayData?.capacity || 0} stroke="#3b82f6" strokeDasharray="3 3" strokeOpacity={0.5} label={{ value: 'Cap', fontSize: 10, fill: '#3b82f6' }} />
                            <Bar
                                dataKey="assignedHours"
                                name="Assigned Hours"
                                fill="url(#colorAssigned)"
                                radius={[4, 4, 0, 0]}
                                barSize={24}
                            />
                            <defs>
                                <linearGradient id="colorAssigned" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8} />
                                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.3} />
                                </linearGradient>
                            </defs>
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>

                {/* Insights Footer */}
                {analysis.todayData?.status === "understaffed" && (
                    <div className="p-3 text-xs rounded-xl bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-300 border border-red-100 dark:border-red-900/30 flex gap-2">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                        <p>Team is overloaded. Consider reallocating tasks.</p>
                    </div>
                )}
                {analysis.todayData?.status === "overstaffed" && analysis.todayData?.utilization < 50 && (
                    <div className="p-3 text-xs rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-300 border border-blue-100 dark:border-blue-900/30 flex gap-2">
                        <Info className="w-4 h-4 flex-shrink-0" />
                        <p>High availability. Good time for training or backlog.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
