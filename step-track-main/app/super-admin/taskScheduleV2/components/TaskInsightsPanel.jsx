"use client";
import React, { useMemo } from "react";
import { Card, CardBody, Chip, Progress, Tooltip } from "@heroui/react";
import { differenceInCalendarDays, isBefore, startOfDay, min } from "date-fns";
import {
    MdPeople,
    MdAccessTime,
    MdWarning,
    MdCheckCircle,
    MdTrendingUp,
    MdError,
    MdCalendarToday,
    MdSpeed,
} from "react-icons/md";

/**
 * TaskInsightsPanel - Dynamic insights sidebar for task editing
 * Updates in real-time as task data changes
 */
export default function TaskInsightsPanel({
    employees = [],
    draftingStatus,
    dueDateByClient,
    taskDeliveryDate,
    difficultyLevel,
    priority,
    isTaskDelivered,
}) {
    // Calculate all insights from props
    const insights = useMemo(() => {
        // Total hours calculation
        const totalHours = employees.reduce((sum, emp) => {
            const empHours = emp.workLogs?.reduce((s, log) => s + (parseFloat(log.hours) || 0), 0) || 0;
            return sum + empHours;
        }, 0);

        // Total QC hours calculation
        const totalQCHours = employees.reduce((sum, emp) => {
            const empQCHours = emp.workLogs?.reduce((s, log) => s + (parseFloat(log.qcHours) || 0), 0) || 0;
            return sum + empQCHours;
        }, 0);

        // Team size
        const teamSize = employees.length;

        // Total errors
        const errorCount = employees.reduce((sum, emp) => {
            return sum + (emp.employeeErrors?.length || 0);
        }, 0);

        // Days to deadline
        const daysToDeadline = dueDateByClient
            ? differenceInCalendarDays(new Date(dueDateByClient), startOfDay(new Date()))
            : null;

        // Is overdue
        const isOverdue = dueDateByClient && isBefore(new Date(dueDateByClient), startOfDay(new Date()));

        // Days since assigned (approximate based on workLog dates)
        const workDates = employees.flatMap((emp) =>
            emp.workLogs?.map((log) => new Date(log.date)) || []
        );
        const earliestDate = workDates.length > 0
            ? min(workDates)
            : new Date();
        const daysWorked = differenceInCalendarDays(new Date(), earliestDate) + 1;

        // Average hours per employee
        const avgHoursPerEmployee = teamSize > 0 ? (totalHours / teamSize).toFixed(1) : 0;

        // Completion estimate (based on status)
        let completionPercent = 0;
        switch (draftingStatus) {
            case "Not Started":
                completionPercent = 0;
                break;
            case "In Progress":
                completionPercent = 50;
                break;
            case "On Hold":
                completionPercent = 25;
                break;
            case "Delivered":
            case "Completed":
                completionPercent = 100;
                break;
            default:
                completionPercent = 30;
        }

        // Risk score (0-100)
        let riskScore = 0;
        if (isOverdue) riskScore += 40;
        if (daysToDeadline !== null && daysToDeadline <= 3 && daysToDeadline > 0) riskScore += 20;
        if (priority === "Urgent" || priority === "High") riskScore += 15;
        if (errorCount > 3) riskScore += 15;
        if (teamSize === 0) riskScore += 30;
        riskScore = Math.min(100, riskScore);

        // Quick suggestions
        const suggestions = [];
        if (teamSize === 0) suggestions.push("Add team members to start work");
        if (totalHours === 0 && draftingStatus === "In Progress") {
            suggestions.push("No hours logged yet");
        }
        if (errorCount > 5) suggestions.push("High error count - review quality");
        if (isOverdue) suggestions.push("Task is overdue - update deadline or escalate");
        if (totalQCHours === 0 && totalHours > 10) {
            suggestions.push("Consider adding QC review");
        }

        return {
            totalHours,
            totalQCHours,
            teamSize,
            errorCount,
            daysToDeadline,
            isOverdue,
            daysWorked,
            avgHoursPerEmployee,
            completionPercent,
            riskScore,
            suggestions,
        };
    }, [employees, draftingStatus, dueDateByClient, priority]);

    // Get risk color
    const getRiskColor = (score) => {
        if (score >= 60) return "danger";
        if (score >= 30) return "warning";
        return "success";
    };

    // Get deadline color
    const getDeadlineColor = () => {
        if (insights.isOverdue) return "text-red-500";
        if (insights.daysToDeadline !== null && insights.daysToDeadline <= 3) return "text-orange-500";
        return "text-green-500";
    };

    return (
        <Card className="h-full bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-blue-950 border border-blue-100 dark:border-blue-800">
            <CardBody className="p-4 space-y-4">
                {/* Header */}
                <div className="flex items-center gap-2 border-b border-blue-200 dark:border-blue-700 pb-2">
                    <MdTrendingUp className="text-blue-500" size={20} />
                    <h3 className="font-semibold text-sm text-blue-700 dark:text-blue-300">
                        Task Insights
                    </h3>
                    <Chip
                        size="sm"
                        color={getRiskColor(insights.riskScore)}
                        variant="flat"
                        className="ml-auto"
                    >
                        Risk: {insights.riskScore}%
                    </Chip>
                </div>

                {/* Key Metrics Grid */}
                <div className="grid grid-cols-2 gap-3">
                    {/* Total Hours */}
                    <div className="bg-white dark:bg-slate-800 rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
                            <MdAccessTime size={14} />
                            <span>Draft Hours</span>
                        </div>
                        <div className="text-xl font-bold text-blue-600 dark:text-blue-400">
                            {insights.totalHours}
                        </div>
                    </div>

                    {/* QC Hours */}
                    <div className="bg-white dark:bg-slate-800 rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
                            <MdCheckCircle size={14} />
                            <span>QC Hours</span>
                        </div>
                        <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
                            {insights.totalQCHours}
                        </div>
                    </div>

                    {/* Team Size */}
                    <div className="bg-white dark:bg-slate-800 rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
                            <MdPeople size={14} />
                            <span>Team Size</span>
                        </div>
                        <div className="text-xl font-bold text-green-600 dark:text-green-400">
                            {insights.teamSize}
                        </div>
                    </div>

                    {/* Error Count */}
                    <div className="bg-white dark:bg-slate-800 rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
                            <MdError size={14} />
                            <span>Errors</span>
                        </div>
                        <div className={`text-xl font-bold ${insights.errorCount > 3 ? "text-red-500" : "text-gray-600 dark:text-gray-300"}`}>
                            {insights.errorCount}
                        </div>
                    </div>
                </div>

                {/* Deadline */}
                {dueDateByClient && (
                    <div className="bg-white dark:bg-slate-800 rounded-lg p-3 shadow-sm">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                                <MdCalendarToday size={14} />
                                <span>Deadline</span>
                            </div>
                            <span className={`text-sm font-semibold ${getDeadlineColor()}`}>
                                {insights.isOverdue
                                    ? `${Math.abs(insights.daysToDeadline)} days overdue`
                                    : insights.daysToDeadline === 0
                                        ? "Due today!"
                                        : `${insights.daysToDeadline} days left`}
                            </span>
                        </div>
                    </div>
                )}

                {/* Completion Progress */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500 dark:text-gray-400">Progress</span>
                        <span className="font-medium">{insights.completionPercent}%</span>
                    </div>
                    <Progress
                        value={insights.completionPercent}
                        color={insights.completionPercent >= 100 ? "success" : "primary"}
                        size="sm"
                        className="max-w-full"
                    />
                </div>

                {/* Efficiency Metrics */}
                <div className="bg-white dark:bg-slate-800 rounded-lg p-3 shadow-sm">
                    <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-2">
                        <MdSpeed size={14} />
                        <span>Efficiency</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                            <span className="text-gray-400">Avg hrs/person:</span>
                            <span className="ml-1 font-medium">{insights.avgHoursPerEmployee}</span>
                        </div>
                        <div>
                            <span className="text-gray-400">Days worked:</span>
                            <span className="ml-1 font-medium">{insights.daysWorked}</span>
                        </div>
                    </div>
                </div>

                {/* Suggestions */}
                {insights.suggestions.length > 0 && (
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                            <MdWarning size={14} className="text-amber-500" />
                            <span>Suggestions</span>
                        </div>
                        <div className="space-y-1">
                            {insights.suggestions.map((suggestion, idx) => (
                                <div
                                    key={idx}
                                    className="text-xs bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 px-2 py-1 rounded"
                                >
                                    💡 {suggestion}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Quick Status */}
                <div className="flex flex-wrap gap-1 pt-2 border-t border-blue-200 dark:border-blue-700">
                    <Chip size="sm" variant="flat" color="primary">
                        {draftingStatus || "Unknown"}
                    </Chip>
                    <Chip size="sm" variant="flat" color={priority === "Urgent" || priority === "High" ? "danger" : "default"}>
                        {priority || "Normal"}
                    </Chip>
                    <Chip size="sm" variant="flat" color={difficultyLevel === "Complex" ? "warning" : "default"}>
                        {difficultyLevel || "Moderate"}
                    </Chip>
                    {isTaskDelivered && (
                        <Chip size="sm" variant="flat" color="success">
                            ✓ Delivered
                        </Chip>
                    )}
                </div>
            </CardBody>
        </Card>
    );
}
