"use client";

import { useMemo } from "react";
import { useSelector } from "react-redux";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Users, AlertTriangle, CalendarDays } from "lucide-react";
import { format, subDays, isSameDay, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

/**
 * 📊 WorkloadHeatmap - Visual heatmap of employee hours by day
 *
 * Shows:
 * - Employee names on Y-axis
 * - Days on X-axis (Last 7 days dynamic)
 * - Color intensity based on workload
 * - Migrated to shadcn/ui & date-fns
 */
export default function WorkloadHeatmap({ tasks = [], dateRange = 7 }) {
    // const darkMode = useSelector((state) => state.user.darkMode); // Managed via Tailwind dark mode classes

    // Calculate heatmap data
    const heatmapData = useMemo(() => {
        const flatTasks = Array.isArray(tasks)
            ? tasks.flatMap((t) => (t.tasks ? t.tasks : [t]))
            : [];

        // Generate date range (Today -> Past)
        const dates = [];
        const today = new Date();
        for (let i = 0; i < dateRange; i++) {
            // Reverse order: Dates usually read Left->Right as Past->Future, but original code was Today->Past?
            // Let's standardise: Left (Oldest) -> Right (Today) for time progression
            dates.unshift(subDays(today, i));
        }

        // Collect hours per employee per day
        const employeeHours = new Map();

        flatTasks.forEach((task) => {
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    if (!emp._id) return;

                    if (!employeeHours.has(emp._id)) {
                        employeeHours.set(emp._id, {
                            id: emp._id,
                            name: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.initial,
                            initial: emp.initial || "?",
                            color: emp.color || "#6366f1",
                            dailyHours: {}, // date string -> hours
                            totalHours: 0,
                            taskCount: 0,
                        });
                    }

                    const empData = employeeHours.get(emp._id);
                    empData.taskCount++;

                    if (emp.workLogs && Array.isArray(emp.workLogs)) {
                        emp.workLogs.forEach((log) => {
                            // Handle date safely
                            if (!log.date) return;
                            const logDate = format(new Date(log.date), "yyyy-MM-dd");

                            const hours = (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);

                            if (!empData.dailyHours[logDate]) {
                                empData.dailyHours[logDate] = 0;
                            }
                            empData.dailyHours[logDate] += hours;
                            empData.totalHours += hours;
                        });
                    }
                });
            }
        });

        // Convert to array and sort by total hours
        const employees = Array.from(employeeHours.values())
            .sort((a, b) => b.totalHours - a.totalHours)
            .slice(0, 10); // Top 10

        // Max hours for scaling
        let maxHours = 0;
        employees.forEach((emp) => {
            dates.forEach((d) => {
                const dStr = format(d, "yyyy-MM-dd");
                const h = emp.dailyHours[dStr] || 0;
                if (h > maxHours) maxHours = h;
            });
        });

        return { employees, dates, maxHours: Math.max(maxHours, 9) }; // Minimum scale of 9h
    }, [tasks, dateRange]);

    // Color Scale Function
    const getCellColor = (hours) => {
        if (hours === 0) return "bg-secondary/30"; // Empty
        if (hours <= 2) return "bg-emerald-200 dark:bg-emerald-900/60";
        if (hours <= 4.5) return "bg-emerald-300 dark:bg-emerald-800/80";
        if (hours <= 7) return "bg-emerald-400 dark:bg-emerald-600";
        if (hours <= 9) return "bg-emerald-500 dark:bg-emerald-500"; // Optimal (9h workday)
        if (hours <= 11) return "bg-yellow-400 dark:bg-yellow-500"; // Warning
        return "bg-red-500 dark:bg-red-600"; // Overload
    };

    const getCellIntensity = (hours) => {
        if (hours === 0) return "";
        // Just for opacity or fine-tuning if needed, but classes above handle it
        return "";
    };


    if (heatmapData.employees.length === 0) {
        return (
            <Card className="shadow-sm border-border/50">
                <CardContent className="p-8 text-center text-muted-foreground">
                    <Users className="mx-auto mb-3 h-10 w-10 opacity-20" />
                    <p className="text-sm font-medium">No active workload data found</p>
                    <p className="text-xs opacity-70">Assign tasks to employees to see the heatmap.</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="shadow-sm border-border/50 overflow-hidden">
            <CardHeader className="pb-2 border-b border-border/10 bg-muted/20">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-primary/10 rounded-full">
                            <CalendarDays className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                            <CardTitle className="text-base font-semibold">Team Workload</CardTitle>
                            <CardDescription className="text-xs">Daily hours distribution (Past {dateRange} days)</CardDescription>
                        </div>
                    </div>

                    {/* Legend */}
                    <div className="flex items-center gap-2 text-[10px] bg-background/50 p-1.5 rounded-md border border-border/50">
                        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-[2px] bg-secondary/30"></div><span className="text-muted-foreground">0h</span></div>
                        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-[2px] bg-emerald-300"></div><span className="text-muted-foreground">1-4.5h</span></div>
                        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500"></div><span className="text-muted-foreground">4.5-9h</span></div>
                        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-[2px] bg-yellow-400"></div><span className="text-muted-foreground">9-11h</span></div>
                        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-[2px] bg-red-500"></div><span className="text-muted-foreground">&gt;11h</span></div>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="p-0">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent border-border/50">
                                <TableHead className="w-[140px] pl-4 font-semibold text-xs uppercase tracking-wider">Employee</TableHead>
                                {heatmapData.dates.map((date) => (
                                    <TableHead key={date.toString()} className="text-center p-1 w-[50px]">
                                        <div className="flex flex-col items-center justify-center">
                                            <span className="text-[10px] font-bold text-foreground/80">{format(date, "EEE")}</span>
                                            <span className="text-[9px] font-normal text-muted-foreground">{format(date, "d")}</span>
                                        </div>
                                    </TableHead>
                                ))}
                                <TableHead className="text-center w-[80px] font-semibold text-xs uppercase tracking-wider">Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {heatmapData.employees.map((emp) => (
                                <TableRow key={emp.id} className="hover:bg-muted/30 border-border/40 group">
                                    <TableCell className="pl-4 py-2 font-medium">
                                        <div className="flex items-center gap-2.5">
                                            <div
                                                className="h-7 w-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold shadow-sm ring-2 ring-background transition-transform group-hover:scale-105"
                                                style={{ backgroundColor: emp.color }}
                                            >
                                                {emp.initial}
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-xs font-semibold truncate max-w-[90px] text-foreground/90">{emp.name}</span>
                                                <span className="text-[9px] text-muted-foreground">{emp.taskCount} tasks</span>
                                            </div>
                                        </div>
                                    </TableCell>

                                    {heatmapData.dates.map((date) => {
                                        const dateStr = format(date, "yyyy-MM-dd");
                                        const hours = emp.dailyHours[dateStr] || 0;
                                        const colorClass = getCellColor(hours);

                                        return (
                                            <TableCell key={dateStr} className="p-1 text-center">
                                                <TooltipProvider delayDuration={100}>
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <div className="flex items-center justify-center cursor-help">
                                                                <div
                                                                    className={cn(
                                                                        "w-8 h-8 rounded-md flex items-center justify-center text-[10px] font-bold transition-all duration-200 hover:scale-110 shadow-sm",
                                                                        colorClass,
                                                                        hours === 0 ? "text-transparent" : "text-white dark:text-black/80 shadow-sm border border-black/5 dark:border-white/10"
                                                                    )}
                                                                >
                                                                    {hours > 0 && hours.toFixed(0)}
                                                                </div>
                                                            </div>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="top" className="text-xs">
                                                            <div className="font-semibold mb-1">{emp.name}</div>
                                                            <div className="text-muted-foreground">{format(date, "MMM do, yyyy")}</div>
                                                            <div className="mt-1 pt-1 border-t border-border flex items-center gap-2">
                                                                <span className={cn(
                                                                    "w-1.5 h-1.5 rounded-full",
                                                                    hours > 9 ? "bg-red-500" : "bg-emerald-500"
                                                                )}></span>
                                                                <span className="font-bold">{hours.toFixed(1)} Hours</span>
                                                            </div>
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            </TableCell>
                                        );
                                    })}

                                    <TableCell className="p-2 text-center">
                                        <Badge
                                            variant="secondary"
                                            className={cn(
                                                "text-[10px] font-bold px-2 py-0.5 min-w-[3rem] justify-center",
                                                emp.totalHours > 40 && "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200 dark:border-red-900",
                                                emp.totalHours > 30 && emp.totalHours <= 40 && "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900"
                                            )}
                                        >
                                            {emp.totalHours.toFixed(0)}h
                                        </Badge>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    );
}
