"use client";

import { useMemo, useState } from "react";
// import { useSelector } from "react-redux"; // Unused
import {
    Card,
    CardContent,
} from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";

import {
    Clock,
    Target,
    Zap,
    Star,
    Users,
} from "lucide-react";
import { isAfter, isWithinInterval, startOfWeek, endOfWeek, subWeeks, format, parseISO } from "date-fns";

/**
 * 👤 EmployeePerformanceCard - Individual employee performance metrics
 * Migrated to shadcn/ui and date-fns
 */
/**
 * `stats` (optional): precomputed numbers from GET /quality/employees — when given, the card shows
 * exactly the server's numbers (same as the Quality exports) instead of computing from `tasks`.
 */
export default function EmployeePerformanceCard({ employee, tasks = [], showDetailedView = false, stats = null }) {
    // const darkMode = useSelector((state) => state.user.darkMode);
    const [isModalOpen, setIsModalOpen] = useState(false);

    // Calculate performance metrics
    const performance = useMemo(() => {
        if (stats) return fromServerStats(stats);
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap((t) => t.tasks || [t]) : [];
        const empId = employee?._id || employee?.id;

        let tasksCompleted = 0;
        let tasksAssigned = 0;
        let totalHours = 0;
        let totalQCHours = 0;
        let totalErrors = 0;
        let onTimeDeliveries = 0;
        const dailyHours = {};
        const taskTypes = {};
        const weeklyData = [];
        const difficultyCounts = { Easy: 0, Moderate: 0, Complex: 0 };
        const roleTasksAndHours = {};

        flatTasks.forEach((task) => {
            if (task.employee && Array.isArray(task.employee)) {
                // Match by id only — two people can share initials. Initials only when there is no id at all.
                const empMatch = task.employee.find((e) => (empId ? String(e._id) === String(empId) : e.initial === employee?.initial));

                if (empMatch) {
                    // Check if total logged hours on this task is > 0
                    let taskHours = 0;
                    if (empMatch.workLogs && Array.isArray(empMatch.workLogs)) {
                        empMatch.workLogs.forEach((log) => {
                            taskHours += (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);
                        });
                    }

                    // Skip counting tasks with 0 hours spent/assigned
                    if (taskHours > 0) {
                        tasksAssigned++;

                        if (task.draftingStatus === "Completed" || task.draftingStatus === "Delivered" || task.isTaskDelivered) {
                            tasksCompleted++;
                            // Field names on tasks: dueDateByClient + taskDeliveryDate (completedAt as fallback).
                            const dueRaw = task.dueDateByClient || task.dueDate;
                            const deliveredRaw = task.taskDeliveryDate || task.completedAt || task.deliveryDate;
                            if (dueRaw && deliveredRaw) {
                                const due = new Date(dueRaw);
                                const delivered = new Date(deliveredRaw);
                                // delivered <= due means not after
                                if (!isAfter(delivered, due)) {
                                    onTimeDeliveries++;
                                }
                            }
                        }

                        // Difficulty Level
                        const difficulty = task.difficultyLevel || "Moderate";
                        if (difficultyCounts[difficulty] !== undefined) {
                            difficultyCounts[difficulty]++;
                        }

                        // Roles Count & Hours
                        const role = empMatch.workType || "Designer";
                        if (!roleTasksAndHours[role]) {
                            roleTasksAndHours[role] = { count: 0, hours: 0 };
                        }
                        roleTasksAndHours[role].count++;
                        roleTasksAndHours[role].hours += taskHours;
                    }

                    if (empMatch.workLogs && Array.isArray(empMatch.workLogs)) {
                        empMatch.workLogs.forEach((log) => {
                            const hours = parseFloat(log.hours) || 0;
                            const qcHours = parseFloat(log.qcHours) || 0;
                            totalHours += hours;
                            totalQCHours += qcHours;

                            // Handle date parsing safely
                            let logDateStr;
                            try {
                                const logDate = log.date ? new Date(log.date) : new Date();
                                logDateStr = format(logDate, "yyyy-MM-dd");
                            } catch (e) {
                                logDateStr = format(new Date(), "yyyy-MM-dd");
                            }

                            if (!dailyHours[logDateStr]) {
                                dailyHours[logDateStr] = { hours: 0, qcHours: 0 };
                            }
                            dailyHours[logDateStr].hours += hours;
                            dailyHours[logDateStr].qcHours += qcHours;
                        });
                    }

                    totalErrors += empMatch.employeeErrors?.length || 0;

                    const orderType = Array.isArray(task.orderType) ? task.orderType[0] : task.orderType;
                    if (orderType) {
                        taskTypes[orderType] = (taskTypes[orderType] || 0) + 1;
                    }
                }
            }
        });

        const completionRate = tasksAssigned > 0 ? (tasksCompleted / tasksAssigned) * 100 : 0;
        const errorRate = tasksAssigned > 0 ? (totalErrors / tasksAssigned) * 100 : 0;
        const qcRatio = totalHours > 0 ? (totalQCHours / totalHours) * 100 : 0;
        const avgHoursPerTask = tasksAssigned > 0 ? totalHours / tasksAssigned : 0;
        const onTimeRate = tasksCompleted > 0 ? (onTimeDeliveries / tasksCompleted) * 100 : 0;

        let score = 70;
        score += (completionRate - 50) * 0.2;
        score -= errorRate * 2;
        score += (onTimeRate - 50) * 0.1;
        if (totalHours > 40) score += 5;
        score = Math.max(0, Math.min(100, Math.round(score)));

        const badges = [];
        if (totalErrors === 0 && tasksAssigned > 3) badges.push({ icon: Star, label: "Zero Errors", color: "text-yellow-500" });
        if (onTimeRate >= 90 && tasksCompleted > 2) badges.push({ icon: Clock, label: "On Time", color: "text-green-500" });
        if (completionRate >= 90) badges.push({ icon: Target, label: "High Completion", color: "text-blue-500" });
        if (totalHours > 50) badges.push({ icon: Zap, label: "High Output", color: "text-purple-500" });

        const today = new Date();
        for (let w = 3; w >= 0; w--) {
            const weekDate = subWeeks(today, w);
            const weekStart = startOfWeek(weekDate);
            const weekEnd = endOfWeek(weekDate);

            let weekHours = 0;
            Object.entries(dailyHours).forEach(([dateStr, data]) => {
                const date = new Date(dateStr);
                if (isWithinInterval(date, { start: weekStart, end: weekEnd })) {
                    weekHours += data.hours + data.qcHours;
                }
            });
            weeklyData.push({
                week: format(weekStart, "MMM d"),
                hours: weekHours,
                qcHours: 0, // Unused but placeholder
            });
        }

        const roleCounts = Object.entries(roleTasksAndHours).map(([role, data]) => ({
            role,
            count: data.count,
            hours: data.hours,
        })).sort((a, b) => b.count - a.count);

        return {
            tasksAssigned,
            tasksCompleted,
            totalHours,
            totalQCHours,
            totalErrors,
            completionRate,
            errorRate,
            qcRatio,
            avgHoursPerTask,
            onTimeRate,
            score,
            badges,
            taskTypes: Object.entries(taskTypes).map(([type, count]) => ({ type, count })),
            weeklyData,
            difficultyCounts,
            roleCounts,
        };
    }, [employee, tasks, stats]);

    const getScoreColor = (score) => {
        if (score >= 80) return "text-emerald-600";
        if (score >= 60) return "text-blue-600";
        if (score >= 40) return "text-yellow-600";
        return "text-red-600";
    };

    const WeeklyBar = ({ data, maxHours }) => (
        <div className="flex items-end gap-1 h-12">
            {data.map((week, idx) => (
                <TooltipProvider key={idx}>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className="flex-1 flex flex-col items-center gap-0.5 group cursor-help">
                                <div
                                    className="w-full bg-gradient-to-t from-blue-500 to-blue-400 rounded-t transition-all group-hover:from-blue-600 group-hover:to-blue-500"
                                    style={{ height: `${Math.max((week.hours / Math.max(maxHours, 20)) * 100, 10)}%` }}
                                />
                                <span className="text-[8px] text-muted-foreground">{week.week.split(" ")[0]}</span>
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{week.week}: {week.hours.toFixed(1)}h</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            ))}
        </div>
    );

    if (!employee) return null;

    return (
        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogTrigger asChild>
                <Card className="hover:shadow-lg transition-shadow cursor-pointer border-l-4" style={{ borderLeftColor: employee.color || "#6366f1" }}>
                    <CardContent className="p-4">
                        {/* Header */}
                        <div className="flex items-start gap-3 mb-3">
                            <div
                                className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-md"
                                style={{ backgroundColor: employee.color || "#6366f1" }}
                            >
                                {employee.initial || "?"}
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className="text-sm font-semibold text-foreground truncate">
                                    {employee.name || `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.initial}
                                </h3>
                                <p className="text-xs text-muted-foreground">{employee.designation || "Team Member"}</p>
                                <div className="flex gap-1 mt-1">
                                    {performance.badges.slice(0, 2).map((badge, idx) => (
                                        <TooltipProvider key={idx}>
                                            <Tooltip>
                                                <TooltipTrigger>
                                                    <badge.icon size={14} className={badge.color} />
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>{badge.label}</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    ))}
                                </div>
                            </div>
                            <div className="text-center">
                                <div className={`text-2xl font-bold ${getScoreColor(performance.score)}`}>
                                    {performance.score}
                                </div>
                                <div className="text-[10px] text-muted-foreground">Score</div>
                            </div>
                        </div>

                        {/* Stats Grid */}
                        <div className="grid grid-cols-3 gap-2 mb-3">
                            <div className="text-center p-2 bg-secondary/50 rounded-lg">
                                <div className="text-lg font-bold text-foreground">{performance.tasksCompleted}</div>
                                <div className="text-[10px] text-muted-foreground">Completed</div>
                            </div>
                            <div className="text-center p-2 bg-secondary/50 rounded-lg">
                                <div className="text-lg font-bold text-blue-600">{performance.totalHours.toFixed(0)}h</div>
                                <div className="text-[10px] text-muted-foreground">Hours</div>
                            </div>
                            <div className="text-center p-2 bg-secondary/50 rounded-lg">
                                <div className={`text-lg font-bold ${performance.totalErrors === 0 ? "text-emerald-600" : "text-red-600"}`}>
                                    {performance.totalErrors}
                                </div>
                                <div className="text-[10px] text-muted-foreground">Errors</div>
                            </div>
                        </div>

                        {/* Roles & Difficulty Breakdown */}
                        <div className="grid grid-cols-2 gap-2 mb-3 text-[10px]">
                            <div className="p-2 bg-secondary/30 rounded-lg border border-border/50">
                                <div className="font-semibold text-muted-foreground mb-1 flex items-center gap-1">
                                    <Users size={10} className="text-indigo-500" />
                                    Roles Count
                                </div>
                                <div className="space-y-0.5 max-h-[60px] overflow-y-auto pr-1">
                                    {performance.roleCounts.map(({ role, count }) => (
                                        <div key={role} className="flex justify-between text-foreground">
                                            <span className="truncate max-w-[65px]" title={role}>{role}</span>
                                            <span className="font-semibold bg-indigo-500/10 text-indigo-500 px-1 rounded text-[9px]">{count}</span>
                                        </div>
                                    ))}
                                    {performance.roleCounts.length === 0 && (
                                        <div className="text-muted-foreground text-[9px]">No tasks</div>
                                    )}
                                </div>
                            </div>
                            <div className="p-2 bg-secondary/30 rounded-lg border border-border/50">
                                <div className="font-semibold text-muted-foreground mb-1 flex items-center gap-1">
                                    <Target size={10} className="text-amber-500" />
                                    Difficulty
                                </div>
                                <div className="space-y-0.5">
                                    <div className="flex justify-between text-foreground">
                                        <span>Easy</span>
                                        <span className="font-semibold bg-green-500/10 text-green-500 px-1 rounded text-[9px]">{performance.difficultyCounts.Easy}</span>
                                    </div>
                                    <div className="flex justify-between text-foreground">
                                        <span>Moderate</span>
                                        <span className="font-semibold bg-amber-500/10 text-amber-500 px-1 rounded text-[9px]">{performance.difficultyCounts.Moderate}</span>
                                    </div>
                                    <div className="flex justify-between text-foreground">
                                        <span>Complex</span>
                                        <span className="font-semibold bg-red-500/10 text-red-500 px-1 rounded text-[9px]">{performance.difficultyCounts.Complex}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Weekly Hours Chart */}
                        <div className="bg-secondary/20 rounded-lg p-2">
                            <div className="text-[10px] text-muted-foreground mb-1">Weekly Activity</div>
                            <WeeklyBar
                                data={performance.weeklyData}
                                maxHours={Math.max(...performance.weeklyData.map((w) => w.hours), 20)}
                            />
                        </div>
                    </CardContent>
                </Card>
            </DialogTrigger>

            <DialogContent className="max-w-2xl">
                <DialogHeader className="flex-row items-center gap-3 space-y-0">
                    <div
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                        style={{ backgroundColor: employee.color || "#6366f1" }}
                    >
                        {employee.initial}
                    </div>
                    <div>
                        <DialogTitle className="text-lg font-semibold">
                            {employee.name || `${employee.firstName || ""} ${employee.lastName || ""}`.trim()}
                        </DialogTitle>
                        <p className="text-sm text-muted-foreground">{employee.designation || "Team Member"}</p>
                    </div>
                </DialogHeader>

                <div className="pb-6">
                    {/* Detailed Stats */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-center border border-blue-100 dark:border-blue-900">
                            <div className="text-2xl font-bold text-blue-600">{performance.completionRate.toFixed(0)}%</div>
                            <div className="text-xs text-muted-foreground">Completion Rate</div>
                        </div>
                        <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl text-center border border-emerald-100 dark:border-emerald-900">
                            <div className="text-2xl font-bold text-emerald-600">{performance.onTimeRate.toFixed(0)}%</div>
                            <div className="text-xs text-muted-foreground">On-Time Rate</div>
                        </div>
                        <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-xl text-center border border-purple-100 dark:border-purple-900">
                            <div className="text-2xl font-bold text-purple-600">{performance.qcRatio.toFixed(1)}%</div>
                            <div className="text-xs text-muted-foreground">QC Ratio</div>
                        </div>
                        <div className="p-4 bg-orange-50 dark:bg-orange-900/20 rounded-xl text-center border border-orange-100 dark:border-orange-900">
                            <div className="text-2xl font-bold text-orange-600">{performance.avgHoursPerTask.toFixed(1)}h</div>
                            <div className="text-xs text-muted-foreground">Avg per Task</div>
                        </div>
                    </div>

                    {/* Roles & Difficulty Details */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                        {/* Roles breakdown */}
                        <div className="p-4 bg-secondary/20 rounded-xl border">
                            <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                                <Users size={16} className="text-indigo-500" />
                                Roles Breakdown
                            </h4>
                            <div className="space-y-3">
                                {performance.roleCounts.map(({ role, count, hours }) => (
                                    <div key={role} className="flex items-center justify-between">
                                        <span className="text-sm font-medium text-foreground">{role}</span>
                                        <div className="flex items-center gap-2">
                                            <Badge variant="secondary" className="text-xs">
                                                {count} {count === 1 ? 'task' : 'tasks'}
                                            </Badge>
                                            <Badge variant="outline" className="text-xs border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400">
                                                {hours.toFixed(1)}h
                                            </Badge>
                                        </div>
                                    </div>
                                ))}
                                {performance.roleCounts.length === 0 && (
                                    <p className="text-xs text-muted-foreground text-center py-4">No tasks worked in any roles</p>
                                )}
                            </div>
                        </div>

                        {/* Difficulty breakdown */}
                        <div className="p-4 bg-secondary/20 rounded-xl border">
                            <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                                <Target size={16} className="text-amber-500" />
                                Difficulty Distribution
                            </h4>
                            <div className="space-y-3">
                                {['Easy', 'Moderate', 'Complex'].map((diff) => {
                                    const count = performance.difficultyCounts[diff] || 0;
                                    const total = performance.tasksAssigned || 1;
                                    const percentage = (count / total) * 100;
                                    const barColor = diff === 'Easy' ? 'bg-emerald-500' : diff === 'Moderate' ? 'bg-amber-500' : 'bg-rose-500';
                                    const badgeColor = diff === 'Easy' ? 'bg-emerald-500/10 text-emerald-600' : diff === 'Moderate' ? 'bg-amber-500/10 text-amber-600' : 'bg-rose-500/10 text-rose-600';
                                    
                                    return (
                                        <div key={diff} className="space-y-1">
                                            <div className="flex items-center justify-between text-sm">
                                                <span className="font-medium text-foreground">{diff}</span>
                                                <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${badgeColor}`}>
                                                    {count} {count === 1 ? 'task' : 'tasks'}
                                                </span>
                                            </div>
                                            <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                                                <div className={`h-full ${barColor}`} style={{ width: `${percentage}%` }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Task Type Breakdown */}
                    {performance.taskTypes.length > 0 && (
                        <div className="mb-4">
                            <h4 className="text-sm font-semibold text-foreground mb-2">Task Types</h4>
                            <div className="flex flex-wrap gap-2">
                                {performance.taskTypes.map(({ type, count }) => (
                                    <Badge key={type} variant="secondary">
                                        {type}: {count}
                                    </Badge>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Badges */}
                    {performance.badges.length > 0 && (
                        <div>
                            <h4 className="text-sm font-semibold text-foreground mb-2">Achievements</h4>
                            <div className="flex flex-wrap gap-2">
                                {performance.badges.map((badge, idx) => (
                                    <Badge key={idx} variant="outline" className="gap-1 pl-1">
                                        <badge.icon size={12} className={badge.color} />
                                        {badge.label}
                                    </Badge>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** Server stats → the shape this card renders (badges use the same rules as the local calculation). */
function fromServerStats(s) {
    const tasksAssigned = s.tasksWorked || 0;
    const totalHours = s.totalHours || 0;
    const completionRate = s.completionRate ?? 0;
    const onTimeRate = s.onTimeRate ?? 0;
    const badges = [];
    if ((s.errors || 0) === 0 && tasksAssigned > 3) badges.push({ icon: Star, label: "Zero Errors", color: "text-yellow-500" });
    if ((s.onTimeRate ?? 0) >= 90 && (s.tasksCompleted || 0) > 2) badges.push({ icon: Clock, label: "On Time", color: "text-green-500" });
    if (completionRate >= 90) badges.push({ icon: Target, label: "High Completion", color: "text-blue-500" });
    if (totalHours > 50) badges.push({ icon: Zap, label: "High Output", color: "text-purple-500" });
    return {
        tasksAssigned,
        tasksCompleted: s.tasksCompleted || 0,
        totalHours,
        totalQCHours: s.qcHours || 0,
        totalErrors: s.errors || 0,
        completionRate,
        errorRate: tasksAssigned ? ((s.errors || 0) / tasksAssigned) * 100 : 0,
        qcRatio: totalHours ? ((s.qcHours || 0) / totalHours) * 100 : 0,
        avgHoursPerTask: s.avgHoursPerTask || 0,
        onTimeRate,
        score: s.score || 0,
        badges,
        taskTypes: (s.orderTypes || []).map((o) => ({ type: o.name, count: o.count })),
        weeklyData: (s.weekly || []).slice(-6).map((w) => ({ week: format(new Date(w.week), "MMM d"), hours: w.hours, qcHours: 0 })),
        difficultyCounts: s.difficulty || { Easy: 0, Moderate: 0, Complex: 0 },
        roleCounts: s.roles || [],
    };
}
