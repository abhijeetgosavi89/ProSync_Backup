"use client";
import React, { useMemo, useState, useRef } from "react";
import { addDays, format, differenceInCalendarDays, startOfDay, eachDayOfInterval, startOfWeek, endOfWeek, addWeeks, subWeeks, isSameDay } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
    Calendar,
    CalendarDays,
    CalendarRange,
    Clock,
    AlertTriangle,
    CheckCircle2,
    Zap,
    Filter,
    ChevronLeft,
    ChevronRight,
    User,
    Building2,
    Timer,
    Flag,
    MoreHorizontal
} from "lucide-react";
import moment from "moment";

// Status configurations
const STATUS_CONFIG = {
    "Not Started": { color: "from-slate-500 to-slate-600", bg: "bg-slate-500/20", dot: "bg-slate-500" },
    "In Progress": { color: "from-blue-500 to-blue-600", bg: "bg-blue-500/20", dot: "bg-blue-500" },
    "On Hold": { color: "from-amber-500 to-amber-600", bg: "bg-amber-500/20", dot: "bg-amber-500" },
    "Completed": { color: "from-emerald-500 to-emerald-600", bg: "bg-emerald-500/20", dot: "bg-emerald-500" },
};

const PRIORITY_CONFIG = {
    "Urgent": { color: "ring-red-500", indicator: "bg-red-500" },
    "High": { color: "ring-orange-500", indicator: "bg-orange-500" },
    "Medium": { color: "ring-amber-400", indicator: "bg-amber-400" },
    "Low": { color: "ring-green-400", indicator: "bg-green-400" },
};

const TaskGanttView = ({ tasks = [], onEdit }) => {
    const [viewMode, setViewMode] = useState("week"); // week, 2weeks, month
    const [currentDate, setCurrentDate] = useState(new Date());
    const [filterStatus, setFilterStatus] = useState("all");
    const [filterPriority, setFilterPriority] = useState("all");
    const [hoveredTask, setHoveredTask] = useState(null);
    const scrollContainerRef = useRef(null);

    // Calculate date range based on view mode
    const dateRange = useMemo(() => {
        const start = startOfWeek(currentDate, { weekStartsOn: 0 });
        let end;
        switch (viewMode) {
            case "2weeks":
                end = endOfWeek(addWeeks(currentDate, 1), { weekStartsOn: 0 });
                break;
            case "month":
                end = endOfWeek(addWeeks(currentDate, 3), { weekStartsOn: 0 });
                break;
            default: // week
                end = endOfWeek(currentDate, { weekStartsOn: 0 });
        }
        return { start, end, days: eachDayOfInterval({ start, end }) };
    }, [currentDate, viewMode]);

    // Flatten and transform tasks
    const ganttTasks = useMemo(() => {
        if (!tasks) return [];

        const flatTasks = Array.isArray(tasks) ? tasks.flatMap(t => t.tasks ? t.tasks : t) : [];

        return flatTasks
            .filter(task => {
                if (filterStatus !== "all" && task.draftingStatus !== filterStatus) return false;
                if (filterPriority !== "all" && task.priority !== filterPriority) return false;
                return true;
            })
            .map(task => {
                const start = task.assignedDate ? new Date(task.assignedDate) : new Date();
                let end = task.dueDateByClient || task.dueDate ? new Date(task.dueDateByClient || task.dueDate) : addDays(new Date(), 1);

                if (end <= start) {
                    end = addDays(start, 1);
                }

                const now = startOfDay(new Date());
                const daysLeft = differenceInCalendarDays(end, now);
                const isOverdue = daysLeft < 0 && task.draftingStatus !== "Completed";
                const totalDays = differenceInCalendarDays(end, start) || 1;
                const daysElapsed = differenceInCalendarDays(now, start);
                const progress = task.draftingStatus === "Completed" ? 100 :
                    task.draftingStatus === "In Progress" ? Math.min(Math.max((daysElapsed / totalDays) * 100, 15), 85) : 0;

                return {
                    ...task,
                    _start: start,
                    _end: end,
                    _isOverdue: isOverdue,
                    _daysLeft: daysLeft,
                    _progress: progress,
                    _totalDays: totalDays
                };
            })
            .sort((a, b) => a._start - b._start);
    }, [tasks, filterStatus, filterPriority]);

    // Stats
    const stats = useMemo(() => {
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap(t => t.tasks ? t.tasks : t) : [];
        const now = startOfDay(new Date());

        return {
            total: flatTasks.length,
            completed: flatTasks.filter(t => t.draftingStatus === "Completed").length,
            inProgress: flatTasks.filter(t => t.draftingStatus === "In Progress").length,
            overdue: flatTasks.filter(t => {
                const due = t.dueDateByClient || t.dueDate;
                if (!due) return false;
                return differenceInCalendarDays(new Date(due), now) < 0 && t.draftingStatus !== "Completed";
            }).length,
            totalHours: flatTasks.reduce((sum, t) => sum + (t.draftingHours || 0) + (t.qcHours || 0), 0),
        };
    }, [tasks]);

    const navigatePrev = () => {
        setCurrentDate(prev => subWeeks(prev, viewMode === "month" ? 4 : viewMode === "2weeks" ? 2 : 1));
    };

    const navigateNext = () => {
        setCurrentDate(prev => addWeeks(prev, viewMode === "month" ? 4 : viewMode === "2weeks" ? 2 : 1));
    };

    const goToToday = () => {
        setCurrentDate(new Date());
    };

    const cellWidth = viewMode === "month" ? 35 : viewMode === "2weeks" ? 50 : 70;

    // Calculate bar position and width
    const getBarStyle = (task) => {
        const { start: rangeStart, end: rangeEnd, days } = dateRange;
        const totalRangeDays = days.length;

        const taskStart = Math.max(0, differenceInCalendarDays(task._start, rangeStart));
        const taskEnd = Math.min(totalRangeDays, differenceInCalendarDays(task._end, rangeStart) + 1);

        if (taskEnd <= 0 || taskStart >= totalRangeDays) return null; // Task not in range

        const left = taskStart * cellWidth;
        const width = (taskEnd - taskStart) * cellWidth;

        return { left: `${left}px`, width: `${Math.max(width, Math.min(cellWidth, 60))}px` };
    };

    return (
        <Card className="border-0 shadow-none bg-transparent overflow-hidden">
            {/* Header */}
            <CardHeader className="bg-gradient-to-r from-background to-background/80 dark:from-slate-800/50 dark:to-slate-900/50 border-b border-border pb-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    {/* Title and Stats */}
                    <div className="flex items-center gap-4">
                        <CardTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                            <CalendarRange className="w-5 h-5 text-indigo-400" />
                            Project Timeline
                        </CardTitle>

                        {/* Quick Stats */}
                        <div className="hidden md:flex items-center gap-2">
                            <Badge variant="outline" className="gap-1 bg-muted dark:bg-slate-700/50 border-border text-muted-foreground">
                                <Clock className="w-3 h-3" />
                                {stats.total} tasks
                            </Badge>
                            <Badge variant="outline" className="gap-1 bg-blue-100 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300">
                                <Zap className="w-3 h-3" />
                                {stats.inProgress}
                            </Badge>
                            <Badge variant="outline" className="gap-1 bg-emerald-100 dark:bg-emerald-900/30 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                {stats.completed}
                            </Badge>
                            {stats.overdue > 0 && (
                                <Badge className="gap-1 bg-red-100 dark:bg-red-900/50 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 animate-pulse">
                                    <AlertTriangle className="w-3 h-3" />
                                    {stats.overdue}
                                </Badge>
                            )}
                            <Badge variant="outline" className="gap-1 bg-amber-100 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300">
                                <Timer className="w-3 h-3" />
                                {stats.totalHours}h
                            </Badge>
                        </div>
                    </div>

                    {/* Controls */}
                    <div className="flex flex-wrap items-center gap-2">
                        {/* Navigation */}
                        <div className="flex items-center gap-1 bg-muted dark:bg-slate-700/50 rounded-lg p-1">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={navigatePrev}
                                className="h-8 w-8 p-0 text-muted-foreground hover:bg-muted-foreground/20"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={goToToday}
                                className="h-8 px-3 text-xs text-muted-foreground hover:bg-muted-foreground/20"
                            >
                                Today
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={navigateNext}
                                className="h-8 w-8 p-0 text-muted-foreground hover:bg-muted-foreground/20"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>

                        {/* Status Filter */}
                        <Select value={filterStatus} onValueChange={setFilterStatus}>
                            <SelectTrigger className="w-[130px] h-9 bg-background dark:bg-slate-700/50 border-border text-foreground">
                                <Filter className="w-3 h-3 mr-2" />
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent className="bg-background dark:bg-slate-800 border-border">
                                <SelectItem value="all">All Status</SelectItem>
                                <SelectItem value="In Progress">In Progress</SelectItem>
                                <SelectItem value="Not Started">Not Started</SelectItem>
                                <SelectItem value="On Hold">On Hold</SelectItem>
                                <SelectItem value="Completed">Completed</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* View Mode Toggle */}
                        <div className="flex gap-1 bg-white border border-border dark:border-0 dark:bg-slate-700/50 p-1 rounded-lg">
                            {[
                                { value: "week", label: "Week", icon: Calendar },
                                { value: "2weeks", label: "2 Weeks", icon: CalendarDays },
                                { value: "month", label: "Month", icon: CalendarRange },
                            ].map(({ value, label, icon: Icon }) => (
                                <Button
                                    key={value}
                                    variant={viewMode === value ? "default" : "ghost"}
                                    size="sm"
                                    className={cn(
                                        "h-8 px-3 text-xs gap-1.5",
                                        viewMode === value
                                            ? "bg-indigo-600 text-white"
                                            : "text-muted-foreground hover:bg-muted"
                                    )}
                                    onClick={() => setViewMode(value)}
                                >
                                    <Icon className="w-3.5 h-3.5" />
                                    {label}
                                </Button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Date Range Display */}
                <div className="mt-3 text-sm text-muted-foreground">
                    {format(dateRange.start, "MMM dd, yyyy")} — {format(dateRange.end, "MMM dd, yyyy")}
                </div>
            </CardHeader>

            {/* Gantt Chart */}
            <CardContent className="p-0 bg-background dark:bg-slate-900/50">
                {ganttTasks.length > 0 ? (
                    <div className="flex">
                        {/* Left Panel - Task List */}
                        <div className="w-[280px] min-w-[280px] border-r border-border bg-white dark:bg-slate-800/50">
                            {/* Header */}
                            <div className="h-14 border-b border-border px-4 flex items-center bg-white dark:bg-slate-800/80">
                                <span className="font-semibold text-sm text-foreground">Task Details</span>
                            </div>

                            {/* Task Rows */}
                            <div className="divide-y divide-border">
                                {ganttTasks.map((task, idx) => {
                                    const statusConfig = STATUS_CONFIG[task.draftingStatus] || STATUS_CONFIG["Not Started"];
                                    const priorityConfig = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG["Medium"];

                                    return (
                                        <div
                                            key={task._id || idx}
                                            className={cn(
                                                "h-16 px-3 flex items-center gap-3 transition-all cursor-pointer",
                                                "hover:bg-muted",
                                                hoveredTask === task._id && "bg-muted"
                                            )}
                                            onMouseEnter={() => setHoveredTask(task._id)}
                                            onMouseLeave={() => setHoveredTask(null)}
                                            onClick={() => onEdit?.(task)}
                                        >
                                            {/* Priority Indicator */}
                                            <div className={cn("w-1 h-10 rounded-full", priorityConfig.indicator)} />

                                            {/* Task Info */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium text-sm text-foreground truncate">
                                                        {task.project?.projectNumber || "No Project"}
                                                    </span>
                                                    <span className={cn("w-2 h-2 rounded-full", statusConfig.dot)} />
                                                </div>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className="text-xs text-muted-foreground truncate max-w-[120px]">
                                                        {task.project?.clientName || "No Client"}
                                                    </span>
                                                    <span className="text-xs text-muted-foreground/50">•</span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {task._totalDays}d
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Overdue/Days Left */}
                                            {task._isOverdue ? (
                                                <Badge className="bg-red-900/50 text-red-300 border-red-700 text-xs">
                                                    {Math.abs(task._daysLeft)}d late
                                                </Badge>
                                            ) : task._daysLeft <= 2 && task._daysLeft >= 0 && task.draftingStatus !== "Completed" ? (
                                                <Badge className="bg-amber-900/50 text-amber-300 border-amber-700 text-xs">
                                                    {task._daysLeft}d left
                                                </Badge>
                                            ) : null}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Right Panel - Timeline */}
                        <div className="flex-1 overflow-x-auto" ref={scrollContainerRef}>
                            {/* Date Headers */}
                            <div className="h-14 border-b border-border flex bg-white dark:bg-slate-800/80 sticky top-0 z-10">
                                {dateRange.days.map((day, idx) => {
                                    const isToday = isSameDay(day, new Date());
                                    const isWeekend = day.getDay() === 0 || day.getDay() === 6;

                                    return (
                                        <div
                                            key={idx}
                                            className={cn(
                                                "flex-shrink-0 flex flex-col items-center justify-center border-r border-border",
                                                isWeekend && "bg-slate-50/50 dark:bg-slate-800/50",
                                                isToday && "bg-indigo-50 dark:bg-indigo-900/30"
                                            )}
                                            style={{ width: cellWidth }}
                                        >
                                            <span className={cn(
                                                "text-[10px] uppercase",
                                                isToday ? "text-indigo-600 dark:text-indigo-300" : "text-muted-foreground"
                                            )}>
                                                {format(day, "EEE")}
                                            </span>
                                            <span className={cn(
                                                "text-sm font-semibold",
                                                isToday ? "text-indigo-600 dark:text-indigo-300" : "text-foreground"
                                            )}>
                                                {format(day, "d")}
                                            </span>
                                            {isToday && (
                                                <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-0.5" />
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Task Bars */}
                            <div className="divide-y divide-border">
                                {ganttTasks.map((task, idx) => {
                                    const barStyle = getBarStyle(task);
                                    const statusConfig = STATUS_CONFIG[task.draftingStatus] || STATUS_CONFIG["Not Started"];
                                    const priorityConfig = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG["Medium"];

                                    return (
                                        <div
                                            key={task._id || idx}
                                            className={cn(
                                                "h-16 relative flex items-center",
                                                hoveredTask === task._id && "bg-muted/50 dark:bg-slate-700/20"
                                            )}
                                            style={{ minWidth: dateRange.days.length * cellWidth, width: dateRange.days.length * cellWidth }}
                                            onMouseEnter={() => setHoveredTask(task._id)}
                                            onMouseLeave={() => setHoveredTask(null)}
                                        >
                                            {/* Grid lines */}
                                            {dateRange.days.map((day, dayIdx) => {
                                                const isToday = isSameDay(day, new Date());
                                                const isWeekend = day.getDay() === 0 || day.getDay() === 6;

                                                return (
                                                    <div
                                                        key={dayIdx}
                                                        className={cn(
                                                            "absolute top-0 bottom-0 border-r border-border",
                                                            isWeekend && "bg-muted/30 dark:bg-slate-800/20",
                                                            isToday && "bg-indigo-50 dark:bg-indigo-900/10"
                                                        )}
                                                        style={{ left: dayIdx * cellWidth, width: cellWidth }}
                                                    >
                                                        {isToday && (
                                                            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-indigo-500/50" />
                                                        )}
                                                    </div>
                                                );
                                            })}

                                            {/* Task Bar */}
                                            {barStyle && (
                                                <TooltipProvider>
                                                    <Tooltip delayDuration={100}>
                                                        <TooltipTrigger asChild>
                                                            <div
                                                                className={cn(
                                                                    "absolute h-9 rounded-lg cursor-pointer transition-all z-10",
                                                                    "shadow-lg hover:shadow-xl hover:scale-[1.02]",
                                                                    `bg-gradient-to-r ${statusConfig.color}`,
                                                                    task._isOverdue && "ring-2 ring-red-500 ring-offset-1 ring-offset-slate-900"
                                                                )}
                                                                style={{
                                                                    left: barStyle.left,
                                                                    width: barStyle.width,
                                                                    minWidth: 60
                                                                }}
                                                                onClick={() => onEdit?.(task)}
                                                            >
                                                                {/* Progress indicator */}
                                                                <div
                                                                    className="absolute inset-0 bg-white/10 rounded-lg"
                                                                    style={{ width: `${task._progress}%` }}
                                                                />

                                                                {/* Bar content */}
                                                                <div className="relative h-full px-2 flex items-center gap-2 overflow-hidden">
                                                                    <div className={cn("w-2 h-2 rounded-full shrink-0", priorityConfig.indicator)} />
                                                                    <span className="text-xs font-medium text-white truncate">
                                                                        {task.project?.projectNumber || task.project?.projectName}
                                                                    </span>
                                                                    {task._isOverdue && (
                                                                        <AlertTriangle className="w-3 h-3 text-white shrink-0" />
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="top" className="bg-slate-800 border-slate-700 p-3 max-w-xs">
                                                            <div className="space-y-2">
                                                                <div className="font-semibold text-white">
                                                                    {task.project?.projectNumber}
                                                                </div>
                                                                <p className="text-xs text-slate-400">{task.project?.projectName}</p>
                                                                <div className="grid grid-cols-2 gap-2 text-xs">
                                                                    <div className="flex items-center gap-1 text-slate-400">
                                                                        <Building2 className="w-3 h-3" />
                                                                        {task.project?.clientName || "N/A"}
                                                                    </div>
                                                                    <div className="flex items-center gap-1 text-slate-400">
                                                                        <User className="w-3 h-3" />
                                                                        {task.employee?.length || 0} assigned
                                                                    </div>
                                                                    <div className="flex items-center gap-1 text-slate-400">
                                                                        <Calendar className="w-3 h-3" />
                                                                        {format(task._start, "MMM dd")} - {format(task._end, "MMM dd")}
                                                                    </div>
                                                                    <div className="flex items-center gap-1 text-slate-400">
                                                                        <Timer className="w-3 h-3" />
                                                                        {task.draftingHours || 0}h + {task.qcHours || 0}h QC
                                                                    </div>
                                                                </div>
                                                                <div className="flex items-center justify-between pt-1 border-t border-slate-700">
                                                                    <Badge className={statusConfig.bg + " text-xs"}>
                                                                        {task.draftingStatus}
                                                                    </Badge>
                                                                    {task._isOverdue ? (
                                                                        <span className="text-xs text-red-400">{Math.abs(task._daysLeft)} days overdue</span>
                                                                    ) : (
                                                                        <span className="text-xs text-slate-400">{task._daysLeft} days left</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-[350px] text-muted-foreground">
                        <CalendarRange className="w-12 h-12 mb-3 opacity-50" />
                        <p className="font-medium">No tasks available for timeline view</p>
                        <p className="text-xs mt-1">Try adjusting your filters</p>
                    </div>
                )}

                {/* Legend */}
                <div className="flex flex-wrap items-center gap-6 p-4 border-t border-border bg-white dark:bg-slate-800/30">
                    <span className="text-xs text-muted-foreground font-medium">Legend:</span>
                    {Object.entries(STATUS_CONFIG).map(([status, config]) => (
                        <div key={status} className="flex items-center gap-1.5">
                            <div className={cn("w-3 h-3 rounded-full", config.dot)} />
                            <span className="text-xs text-muted-foreground">{status}</span>
                        </div>
                    ))}
                    <div className="w-px h-4 bg-border" />
                    <span className="text-xs text-muted-foreground font-medium">Priority:</span>
                    {Object.entries(PRIORITY_CONFIG).map(([priority, config]) => (
                        <div key={priority} className="flex items-center gap-1.5">
                            <div className={cn("w-2 h-2 rounded-full", config.indicator)} />
                            <span className="text-xs text-muted-foreground">{priority}</span>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
};

export default TaskGanttView;
