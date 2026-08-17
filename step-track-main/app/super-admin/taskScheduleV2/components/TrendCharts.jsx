"use client";

import { useMemo } from "react";
import { useSelector } from "react-redux";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Clock, CheckCircle2 } from "lucide-react";
import { format, subDays, isSameDay, parseISO } from "date-fns";
import { Bar, BarChart, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

/**
 * 📈 TrendCharts - Visualization of task trends
 * 
 * Shows:
 * - Tasks completed per day
 * - Hours logged per day
 * - Comparison to previous period
 * - Migrated to shadcn/charts (Recharts)
 */
export default function TrendCharts({ tasks = [], completedTasks = [], days = 7 }) {
    // const darkMode = useSelector((state) => state.user.darkMode); // Managed via CSS variables

    // Calculate trend data
    const trendData = useMemo(() => {
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap((t) => t.tasks || [t]) : [];
        const flatCompleted = Array.isArray(completedTasks)
            ? completedTasks.flatMap((t) => t.tasks || [t])
            : [];
        const allTasks = [...flatTasks, ...flatCompleted];

        // Generate date range
        const dataMap = new Map();
        const today = new Date();

        // Initialize map
        for (let i = days - 1; i >= 0; i--) {
            const date = subDays(today, i);
            const dateStr = format(date, "yyyy-MM-dd");
            dataMap.set(dateStr, {
                date: dateStr,
                displayDate: format(date, "MMM dd"),
                day: format(date, "EEE"),
                hours: 0,
                qcHours: 0,
                completed: 0,
                created: 0
            });
        }

        allTasks.forEach((task) => {
            // Count created tasks
            if (task.createdAt) {
                const createdDate = format(new Date(task.createdAt), "yyyy-MM-dd");
                if (dataMap.has(createdDate)) {
                    dataMap.get(createdDate).created++;
                }
            }

            // Count completed tasks
            if (task.draftingStatus === "Completed" && task.updatedAt) {
                // Use updatedAt for completion date approximation if not explicitly stored as completedDate
                const completedDate = format(new Date(task.updatedAt), "yyyy-MM-dd");
                if (dataMap.has(completedDate)) {
                    dataMap.get(completedDate).completed++;
                }
            }

            // Sum hours
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    if (emp.workLogs && Array.isArray(emp.workLogs)) {
                        emp.workLogs.forEach((log) => {
                            if (!log.date) return;
                            const logDate = format(new Date(log.date), "yyyy-MM-dd");
                            if (dataMap.has(logDate)) {
                                const dayData = dataMap.get(logDate);
                                dayData.hours += parseFloat(log.hours) || 0;
                                dayData.qcHours += parseFloat(log.qcHours) || 0;
                            }
                        });
                    }
                });
            }
        });

        const chartData = Array.from(dataMap.values());

        // Calculate totals and trends
        const totalHours = chartData.reduce((sum, d) => sum + d.hours, 0);
        const totalQCHours = chartData.reduce((sum, d) => sum + d.qcHours, 0);
        const totalCompleted = chartData.reduce((sum, d) => sum + d.completed, 0);

        // Simple trend calculation (First half vs Second half)
        const midpoint = Math.floor(chartData.length / 2);
        const firstHalf = chartData.slice(0, midpoint);
        const secondHalf = chartData.slice(midpoint);

        const firstHalfHours = firstHalf.reduce((sum, d) => sum + d.hours, 0);
        const secondHalfHours = secondHalf.reduce((sum, d) => sum + d.hours, 0);

        const hoursTrend = firstHalfHours > 0
            ? Math.round(((secondHalfHours - firstHalfHours) / firstHalfHours) * 100)
            : (secondHalfHours > 0 ? 100 : 0);

        const firstHalfCompleted = firstHalf.reduce((sum, d) => sum + d.completed, 0);
        const secondHalfCompleted = secondHalf.reduce((sum, d) => sum + d.completed, 0);

        const completedTrend = firstHalfCompleted > 0
            ? Math.round(((secondHalfCompleted - firstHalfCompleted) / firstHalfCompleted) * 100)
            : (secondHalfCompleted > 0 ? 100 : 0);

        return {
            chartData,
            totalHours,
            totalQCHours,
            totalCompleted,
            hoursTrend,
            completedTrend,
        };
    }, [tasks, completedTasks, days]);

    // Chart Configuration
    const hoursConfig = {
        hours: {
            label: "Hours",
            color: "hsl(var(--chart-1))",
        },
        qcHours: {
            label: "QC Hours",
            color: "hsl(var(--chart-2))",
        },
    };

    const completedConfig = {
        completed: {
            label: "Completed",
            color: "hsl(var(--chart-3))", // Green usually
        },
    };

    // Trend Indicator Component
    const TrendIndicator = ({ trend }) => (
        <div className={`flex items-center gap-1 text-xs font-medium ${trend >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
            {trend > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            <span>{trend > 0 ? "+" : ""}{trend}%</span>
            <span className="text-muted-foreground font-normal ml-0.5">vs prev {Math.floor(days / 2)} days</span>
        </div>
    );

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Hours Trend - Area Chart */}
            <Card className="shadow-sm border-border/50">
                <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Clock className="h-4 w-4" />
                                <span>Hours Logged</span>
                            </div>
                            <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-bold tracking-tight">{trendData.totalHours.toFixed(1)}<span className="text-sm font-normal text-muted-foreground ml-1">h</span></span>
                            </div>
                        </div>
                        <div className="text-right">
                            <TrendIndicator trend={trendData.hoursTrend} />
                            <div className="text-xs text-muted-foreground mt-1">
                                {trendData.totalQCHours > 0 && <span className="text-chart-2">+{trendData.totalQCHours.toFixed(1)}h QC</span>}
                            </div>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                    <ChartContainer config={hoursConfig} className="h-[120px] w-full">
                        <AreaChart data={trendData.chartData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="fillHours" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--color-hours)" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="var(--color-hours)" stopOpacity={0.05} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.1} />
                            <Tooltip content={<ChartTooltipContent indicator="dot" />} cursor={{ fill: "transparent" }} />
                            <Area
                                type="monotone"
                                dataKey="hours"
                                stroke="var(--color-hours)"
                                fill="url(#fillHours)"
                                strokeWidth={2}
                                activeDot={{ r: 4, strokeWidth: 0 }}
                            />
                        </AreaChart>
                    </ChartContainer>
                </CardContent>
            </Card>

            {/* Tasks Completed Trend - Bar Chart */}
            <Card className="shadow-sm border-border/50">
                <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <CheckCircle2 className="h-4 w-4" />
                                <span>Tasks Completed</span>
                            </div>
                            <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-bold tracking-tight">{trendData.totalCompleted}</span>
                            </div>
                        </div>
                        <div className="text-right">
                            <TrendIndicator trend={trendData.completedTrend} />
                            <div className="text-xs text-muted-foreground mt-1">
                                Max {Math.max(...trendData.chartData.map(d => d.completed))} / day
                            </div>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                    <ChartContainer config={completedConfig} className="h-[120px] w-full">
                        <BarChart data={trendData.chartData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }} barSize={24}>
                            <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.1} />
                            <Tooltip content={<ChartTooltipContent indicator="line" />} cursor={{ fill: "var(--muted)", opacity: 0.2 }} />
                            <Bar
                                dataKey="completed"
                                fill="var(--color-completed)"
                                radius={[4, 4, 0, 0]}
                            />
                        </BarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
        </div>
    );
}
