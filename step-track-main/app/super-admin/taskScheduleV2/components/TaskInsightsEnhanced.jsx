"use client";

import React, { useMemo } from "react";
import useCalculationSettings from "@/hooks/useCalculationSettings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import {
    Clock,
    CheckCircle2,
    Timer,
    AlertTriangle,
    TrendingUp,
    TrendingDown,
    Users,
    Zap,
    Calendar,
    Target,
    Award,
    AlertCircle,
} from "lucide-react";
import { differenceInCalendarDays, startOfDay, format, min } from "date-fns";
import { cn } from "@/lib/utils";

/**
 * Enhanced Task Insights Panel - Advanced Metrics with Best Practices
 * Displays comprehensive task analytics with actionable insights
 */
export default function TaskInsightsEnhanced({
    employees = [],
    draftingHours = 0,
    qcHours = 0,
    draftingStatus,
    dueDateByClient,
    priority,
    difficultyLevel,
    assignedDate,
    isITProject = false,
}) {
    // Get dynamic calculation settings
    const { efficiencyConfig, taskQualityConfig, thresholdsConfig, gradesConfig } = useCalculationSettings();

    // Calculate all insights
    const insights = useMemo(() => {
        // Core Hours Metrics
        const taskHours = parseFloat(draftingHours) || 0;
        const qcHrs = isITProject ? 0 : (parseFloat(qcHours) || 0);
        const totalHours = taskHours + qcHrs;
        const qcRatio = totalHours > 0 ? Math.round((qcHrs / totalHours) * 100) : 0;

        // Team Metrics
        const teamSize = employees.length;
        const avgHoursPerPerson = teamSize > 0 ? (totalHours / teamSize).toFixed(1) : 0;

        // Error Metrics
        const totalErrors = isITProject ? 0 : employees.reduce((sum, emp) => sum + (emp.employeeErrors?.length || 0), 0);
        const errorDensity = totalHours > 0 ? (totalErrors / totalHours).toFixed(2) : 0;

        // Time Tracking
        const workDates = employees.flatMap((emp) =>
            emp.workLogs?.map((log) => new Date(log.date)) || []
        );
        const earliestDate = workDates.length > 0 ? min(workDates) : assignedDate ? new Date(assignedDate) : new Date();
        const daysWorked = differenceInCalendarDays(new Date(), earliestDate) + 1;
        const velocity = daysWorked > 0 ? (totalHours / daysWorked).toFixed(1) : 0;

        // Deadline Analysis
        let deadlineStatus = null;
        if (dueDateByClient) {
            const isCompleted = draftingStatus === "Completed" || draftingStatus === "Delivered";
            const daysLeft = differenceInCalendarDays(new Date(dueDateByClient), startOfDay(new Date()));

            // If completed, never overdue. If not completed, use normal logic
            const isOverdue = !isCompleted && daysLeft < 0;

            // For completed tasks, we can show "Completed" status or just suppress overdue
            // The request was "Ensure Overdue logic only applies to non-completed tasks"

            deadlineStatus = {
                daysLeft: Math.abs(daysLeft),
                isOverdue,
                isDueToday: !isCompleted && daysLeft === 0,
                isDueSoon: !isCompleted && daysLeft > 0 && daysLeft <= 2,
                color: isCompleted ? "text-green-500" : isOverdue ? "text-red-500" : daysLeft === 0 ? "text-orange-500" : daysLeft <= 2 ? "text-yellow-500" : "text-green-500",
                bgColor: isCompleted ? "bg-green-50 dark:bg-green-900/20" : isOverdue ? "bg-red-50 dark:bg-red-900/20" : daysLeft === 0 ? "bg-orange-50 dark:bg-orange-900/20" : daysLeft <= 2 ? "bg-yellow-50 dark:bg-yellow-900/20" : "bg-green-50 dark:bg-green-900/20",
            };
        }

        // Progress Calculation
        let progressPercent = 0;
        switch (draftingStatus) {
            case "Not Started": progressPercent = 0; break;
            case "In Progress": progressPercent = 50; break;
            case "On Hold": progressPercent = 25; break;
            case "Delivered":
            case "Completed": progressPercent = 100; break;
            default: progressPercent = 30;
        }

        // Time vs Work Progress
        let timeElapsedPercent = 0;
        let isBehindSchedule = false;
        if (dueDateByClient && assignedDate) {
            const totalDuration = differenceInCalendarDays(new Date(dueDateByClient), new Date(assignedDate));
            const elapsed = differenceInCalendarDays(new Date(), new Date(assignedDate));
            timeElapsedPercent = totalDuration > 0 ? Math.min(Math.round((elapsed / totalDuration) * 100), 100) : 0;
            isBehindSchedule = progressPercent < (timeElapsedPercent - 20);
        }

        // Efficiency Score (0-100) - Using dynamic settings
        let efficiencyScore = 100;
        if (avgHoursPerPerson > efficiencyConfig.overworkThreshold) efficiencyScore -= efficiencyConfig.overworkPenalty;
        if (qcRatio < efficiencyConfig.lowQCThreshold) efficiencyScore -= efficiencyConfig.lowQCPenalty;
        if (deadlineStatus?.isOverdue) efficiencyScore -= efficiencyConfig.overduePenalty;
        if (errorDensity > efficiencyConfig.errorDensityThreshold) efficiencyScore -= efficiencyConfig.errorDensityPenalty;
        if (teamSize === 0) efficiencyScore -= efficiencyConfig.noTeamPenalty;
        efficiencyScore = Math.max(0, Math.min(100, efficiencyScore));

        // Quality Score - Using dynamic settings
        let qualityScore = 100;
        qualityScore -= Math.min(errorDensity * taskQualityConfig.errorPenaltyMultiplier, taskQualityConfig.errorPenaltyMax);
        qualityScore += Math.min(qcRatio * taskQualityConfig.qcBonusMultiplier, taskQualityConfig.qcBonusMax);
        qualityScore = Math.max(0, Math.min(100, qualityScore));

        // Quality Grade
        const getGrade = (score) => {
            if (score >= 90) return { grade: "A+", color: "text-emerald-600", bg: "bg-emerald-50 dark:bg-emerald-900/20" };
            if (score >= 80) return { grade: "A", color: "text-green-600", bg: "bg-green-50 dark:bg-green-900/20" };
            if (score >= 70) return { grade: "B", color: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-900/20" };
            if (score >= 60) return { grade: "C", color: "text-yellow-600", bg: "bg-yellow-50 dark:bg-yellow-900/20" };
            if (score >= 50) return { grade: "D", color: "text-orange-600", bg: "bg-orange-50 dark:bg-orange-900/20" };
            return { grade: "F", color: "text-red-600", bg: "bg-red-50 dark:bg-red-900/20" };
        };

        const qualityGrade = getGrade(qualityScore);
        const efficiencyGrade = getGrade(efficiencyScore);

        // Smart Suggestions
        const suggestions = [];
        if (teamSize === 0) {
            suggestions.push({ type: "error", icon: AlertCircle, text: "No team assigned", priority: 1 });
        }
        if (!isITProject && qcRatio < 20 && taskHours > 8) {
            suggestions.push({ type: "warning", icon: AlertTriangle, text: "QC coverage low - add QC review", priority: 2 });
        }
        if (deadlineStatus?.isOverdue) {
            suggestions.push({ type: "error", icon: Calendar, text: `${deadlineStatus.daysLeft} days overdue`, priority: 1 });
        } else if (deadlineStatus?.isDueToday) {
            suggestions.push({ type: "warning", icon: Clock, text: "Due today!", priority: 2 });
        } else if (deadlineStatus?.isDueSoon) {
            suggestions.push({ type: "info", icon: Clock, text: `Due in ${deadlineStatus.daysLeft} days`, priority: 3 });
        }
        if (isBehindSchedule) {
            suggestions.push({ type: "warning", icon: TrendingDown, text: "Behind schedule", priority: 2 });
        }
        if (!isITProject && errorDensity > 0.5) {
            suggestions.push({ type: "warning", icon: AlertTriangle, text: "High error rate", priority: 2 });
        }
        if (avgHoursPerPerson > 9) {
            suggestions.push({ type: "warning", icon: Users, text: "Team overworked", priority: 3 });
        }

        return {
            taskHours,
            qcHrs,
            totalHours,
            qcRatio,
            teamSize,
            avgHoursPerPerson,
            totalErrors,
            errorDensity,
            daysWorked,
            velocity,
            deadlineStatus,
            progressPercent,
            timeElapsedPercent,
            isBehindSchedule,
            efficiencyScore,
            qualityScore,
            qualityGrade,
            efficiencyGrade,
            suggestions: suggestions.sort((a, b) => a.priority - b.priority).slice(0, 3),
        };
    }, [employees, draftingHours, qcHours, draftingStatus, dueDateByClient, priority, difficultyLevel, assignedDate, efficiencyConfig, taskQualityConfig]);

    // Get QC Ratio color
    const getQCColor = () => {
        if (insights.qcRatio < 15) return "text-red-500";
        if (insights.qcRatio < 25) return "text-yellow-500";
        return "text-green-500";
    };

    return (
        <Card className="h-full bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-blue-950 border border-blue-100 dark:border-blue-800">
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                        <TrendingUp className="text-blue-500" size={18} />
                        Task Insights
                    </CardTitle>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger>
                                <Badge variant="outline" className={insights.efficiencyGrade.bg}>
                                    <span className={insights.efficiencyGrade.color}>
                                        {insights.efficiencyGrade.grade}
                                    </span>
                                </Badge>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Efficiency Score: {insights.efficiencyScore}%</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
            </CardHeader>

            <CardContent className="space-y-4 pb-4">
                {/* Core Metrics Grid - Perfectly Aligned 2x2 */}
                <div className="grid grid-cols-2 gap-3">
                    <TooltipProvider>
                        {/* Task Hours */}
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-shadow cursor-help min-h-[80px] flex flex-col justify-between">
                                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                        <Clock size={14} className="text-blue-500" />
                                        <span>Task Hours</span>
                                    </div>
                                    <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                                        {insights.taskHours}
                                    </div>
                                </div>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Task Hours (Drafting/Design work)</p>
                            </TooltipContent>
                        </Tooltip>

                        {/* QC Hours */}
                        {!isITProject && (
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-shadow cursor-help min-h-[80px] flex flex-col justify-between">
                                        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            <CheckCircle2 size={14} className="text-indigo-500" />
                                            <span>QC Hours</span>
                                        </div>
                                        <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                                            {insights.qcHrs}
                                        </div>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Quality Control Hours</p>
                                </TooltipContent>
                            </Tooltip>
                        )}

                        {/* Total Hours */}
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-shadow cursor-help min-h-[80px] flex flex-col justify-between">
                                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                        <Timer size={14} className="text-purple-500" />
                                        <span>Total Hours</span>
                                    </div>
                                    <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1">
                                        {insights.totalHours}
                                    </div>
                                </div>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>{isITProject ? "Total Hours" : "Total Hours (Task + QC)"}</p>
                            </TooltipContent>
                        </Tooltip>

                        {/* QC Ratio */}
                        {!isITProject && (
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-shadow cursor-help min-h-[80px] flex flex-col justify-between">
                                        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            <Award size={14} className="text-emerald-500" />
                                            <span>QC Ratio</span>
                                        </div>
                                        <div className={`text-2xl font-bold mt-1 ${getQCColor()}`}>
                                            {insights.qcRatio}%
                                        </div>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>QC Coverage Percentage</p>
                                </TooltipContent>
                            </Tooltip>
                        )}
                    </TooltipProvider>
                </div>

                <Separator />

                {/* Enhanced Metrics - Structured for Professional Alignment */}
                <div className="grid grid-cols-[1fr_auto] items-center gap-y-3 px-1">
                    {/* Velocity */}
                    <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
                        <div className="w-5 flex justify-center text-blue-500/80">
                            <Zap size={14} />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider">Velocity</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-baseline gap-1">
                        {insights.velocity}
                        <span className="text-[10px] font-medium text-slate-400">hrs/day</span>
                    </div>

                    {/* Team Size */}
                    <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
                        <div className="w-5 flex justify-center text-indigo-500/80">
                            <Users size={14} />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider">Team</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-baseline gap-1">
                        {insights.teamSize}
                        <span className="text-[10px] font-medium text-slate-400">members</span>
                    </div>

                    {/* Avg Hours per Person */}
                    <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
                        <div className="w-5 flex justify-center text-emerald-500/80">
                            <Target size={14} />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider">Avg/Person</span>
                    </div>
                    <div className={cn(
                        "text-sm font-bold flex items-baseline gap-1",
                        parseFloat(insights.avgHoursPerPerson) > 9 ? "text-red-500" : "text-emerald-600"
                    )}>
                        {insights.avgHoursPerPerson}
                        <span className="text-[10px] font-medium opacity-70">hrs</span>
                    </div>

                    {/* Error Density */}
                    {insights.totalErrors > 0 && (
                        <>
                            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
                                <div className="w-5 flex justify-center text-orange-500/80">
                                    <AlertTriangle size={14} />
                                </div>
                                <span className="text-[11px] font-bold uppercase tracking-wider">Errors</span>
                            </div>
                            <div className={cn(
                                "text-sm font-bold flex items-baseline gap-1",
                                insights.totalErrors > 3 ? "text-red-500" : "text-orange-600"
                            )}>
                                {insights.totalErrors}
                                <span className="text-[10px] font-medium opacity-70">({insights.errorDensity}/hr)</span>
                            </div>
                        </>
                    )}
                </div>

                {/* Deadline Status */}
                {insights.deadlineStatus && (
                    <>
                        <Separator />
                        <div className={`rounded-lg p-2.5 ${insights.deadlineStatus.bgColor}`}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-xs text-gray-500">
                                    <Calendar size={12} />
                                    <span>Deadline</span>
                                </div>
                                <span className={`text-sm font-semibold ${insights.deadlineStatus.color}`}>
                                    {insights.deadlineStatus.isOverdue
                                        ? `${insights.deadlineStatus.daysLeft} days overdue`
                                        : insights.deadlineStatus.isDueToday
                                            ? "Due today!"
                                            : `${insights.deadlineStatus.daysLeft} days left`}
                                </span>
                            </div>
                        </div>
                    </>
                )}

                {/* Progress vs Time */}
                {insights.timeElapsedPercent > 0 && (
                    <>
                        <Separator />
                        <div className="space-y-2">
                            <div className="text-xs font-medium text-gray-500">Progress vs Time</div>
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-gray-500">Work Progress</span>
                                    <span className="font-medium">{insights.progressPercent}%</span>
                                </div>
                                <Progress value={insights.progressPercent} className="h-1.5" />
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-gray-500">Time Elapsed</span>
                                    <span className="font-medium">{insights.timeElapsedPercent}%</span>
                                </div>
                                <Progress value={insights.timeElapsedPercent} className="h-1.5 bg-gray-200" />
                                {insights.isBehindSchedule && (
                                    <div className="flex items-center gap-1 text-xs text-orange-600 mt-1">
                                        <TrendingDown size={12} />
                                        <span>Behind schedule</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </>
                )}

                {/* Quality Score */}
                {!isITProject && (
                    <>
                        <Separator />
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className={`rounded-lg p-2.5 ${insights.qualityGrade.bg} cursor-help`}>
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs text-gray-500">Quality Score</span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-medium">{insights.qualityScore}%</span>
                                                <Badge variant="outline" className={`${insights.qualityGrade.color} border-0 px-2`}>
                                                    {insights.qualityGrade.grade}
                                                </Badge>
                                            </div>
                                        </div>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Based on error rate and QC coverage</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </>
                )}

                {/* Smart Suggestions */}
                {insights.suggestions.length > 0 && (
                    <>
                        <Separator />
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-1">
                                <AlertCircle size={12} className="text-amber-500" />
                                <span>Suggestions</span>
                            </div>
                            {insights.suggestions.map((sug, idx) => (
                                <div
                                    key={idx}
                                    className={`text-xs px-2 py-1.5 rounded flex items-center gap-1.5 ${sug.type === "error"
                                        ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300"
                                        : sug.type === "warning"
                                            ? "bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300"
                                            : "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300"
                                        }`}
                                >
                                    <sug.icon size={12} />
                                    <span>{sug.text}</span>
                                </div>
                            ))}
                        </div>
                    </>
                )}

                {/* Status Badges */}
                <Separator />
                <div className="flex flex-wrap gap-1.5">
                    {draftingStatus && (
                        <Badge variant="outline" size="sm">
                            {draftingStatus}
                        </Badge>
                    )}
                    {priority && (
                        <Badge
                            variant="outline"
                            size="sm"
                            className={priority === "High" || priority === "Urgent" ? "border-red-300 text-red-700" : ""}
                        >
                            {priority}
                        </Badge>
                    )}
                    {difficultyLevel && (
                        <Badge
                            variant="outline"
                            size="sm"
                            className={difficultyLevel === "Complex" ? "border-orange-300 text-orange-700" : ""}
                        >
                            {difficultyLevel}
                        </Badge>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
