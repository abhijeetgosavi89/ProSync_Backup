"use client";

import { useMemo, useState } from "react";
import useCalculationSettings from "@/hooks/useCalculationSettings";
// import { useSelector } from "react-redux";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Tabs,
    TabsList,
    TabsTrigger
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";

import {
    TrendingUp,
    TrendingDown,
    AlertTriangle,
    CheckCircle2,
    Award,
    Target,
    BarChart3,
    Clock,
    Zap,
    Users,
} from "lucide-react";
import { subDays, isAfter, parseISO, startOfDay } from "date-fns";

/**
 * 📊 QualityDashboard - Comprehensive QC metrics and quality insights
 * Migrated to shadcn/ui and date-fns
 */
export default function QualityDashboard({ tasks = [], completedTasks = [], employees = [] }) {
    // const darkMode = useSelector((state) => state.user.darkMode);
    const [selectedPeriod, setSelectedPeriod] = useState("week");

    // Get dynamic calculation settings - MUST be before useMemo that uses these values
    const { qualityHubConfig, employeeConfig, gradesConfig } = useCalculationSettings();

    // Helper functions - Using dynamic settings (defined before useMemo uses them)
    function calculateQualityScore(qcRatio, errorRate, totalErrors) {
        let score = 100;
        if (qcRatio < qualityHubConfig.lowQCThreshold) score -= qualityHubConfig.lowQCPenalty;
        else if (qcRatio > qualityHubConfig.highQCThreshold) score -= qualityHubConfig.highQCPenalty;
        score -= errorRate * qualityHubConfig.errorRateMultiplier;
        score -= Math.min(totalErrors * qualityHubConfig.errorCountMultiplier, qualityHubConfig.errorCountMaxPenalty);
        return Math.max(0, Math.min(100, Math.round(score)));
    }

    function calculateEmployeeScore(emp) {
        let score = 100;
        const errorRate = emp.tasks > 0 ? (emp.errors / emp.tasks) * 100 : 0;
        const qcRatio = emp.hours > 0 ? (emp.qcHours / emp.hours) * 100 : 0;
        if (qcRatio < employeeConfig.lowQCThreshold && emp.hours > employeeConfig.minHoursForQCCheck) score -= employeeConfig.lowQCPenalty;
        score -= errorRate * employeeConfig.errorRateMultiplier;
        score -= emp.errors * employeeConfig.errorCountMultiplier;
        if (emp.tasks > employeeConfig.goodPerformanceMinTasks && emp.errors === 0) score += employeeConfig.goodPerformanceBonus;
        return Math.max(0, Math.min(100, Math.round(score)));
    }

    function getGrade(score) {
        if (score >= 90) return { letter: "A", color: "text-emerald-600", label: "Excellent" };
        if (score >= 80) return { letter: "B", color: "text-blue-600", label: "Good" };
        if (score >= 70) return { letter: "C", color: "text-yellow-600", label: "Average" };
        if (score >= 60) return { letter: "D", color: "text-orange-600", label: "Below Average" };
        return { letter: "F", color: "text-red-600", label: "Needs Improvement" };
    }

    // Calculate comprehensive quality metrics
    const metrics = useMemo(() => {
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap((t) => t.tasks || [t]) : [];
        const flatCompleted = Array.isArray(completedTasks)
            ? completedTasks.flatMap((t) => t.tasks || [t])
            : [];
        const allTasks = [...flatTasks, ...flatCompleted];

        // Period filter logic
        const today = startOfDay(new Date());
        let cutoffDate;

        switch (selectedPeriod) {
            case "week":
                cutoffDate = subDays(today, 7);
                break;
            case "month":
                cutoffDate = subDays(today, 30);
                break;
            case "quarter":
                cutoffDate = subDays(today, 90);
                break;
            default:
                cutoffDate = subDays(today, 7);
        }

        const filteredTasks = allTasks.filter(task => {
            // Prioritize dates that signify "activity" or "completion"
            const taskDateStr = task.deliveryDate || task.completedAt || task.updatedAt || task.createdAt;
            if (!taskDateStr) return false;
            return isAfter(new Date(taskDateStr), cutoffDate);
        });

        let totalHours = 0;
        let totalQCHours = 0;
        let totalErrors = 0;
        let tasksWithErrors = 0;
        const errorsByType = {};
        const employeeQuality = new Map();

        filteredTasks.forEach((task) => {
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    const empKey = emp._id || emp.initial;
                    if (!empKey) return;

                    if (!employeeQuality.has(empKey)) {
                        employeeQuality.set(empKey, {
                            id: empKey,
                            name: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.initial,
                            initial: emp.initial || "?",
                            color: emp.color || "#6366f1",
                            hours: 0,
                            qcHours: 0,
                            errors: 0,
                            tasks: 0,
                        });
                    }

                    const empData = employeeQuality.get(empKey);
                    empData.tasks++;

                    if (emp.workLogs && Array.isArray(emp.workLogs)) {
                        emp.workLogs.forEach((log) => {
                            const hours = parseFloat(log.hours) || 0;
                            const qcHours = parseFloat(log.qcHours) || 0;

                            totalHours += hours;
                            totalQCHours += qcHours;
                            empData.hours += hours;
                            empData.qcHours += qcHours;
                        });
                    }

                    // Error tracking
                    if (emp.employeeErrors && Array.isArray(emp.employeeErrors)) {
                        const errorCount = emp.employeeErrors.length;

                        // Count internal errors
                        if (errorCount > 0) {
                            tasksWithErrors++;
                            totalErrors += errorCount;
                            empData.errors += errorCount;

                            emp.employeeErrors.forEach((err) => {
                                const errorType = err.errorTypeId || err.errorCode || err.type || "Unknown";
                                errorsByType[errorType] = (errorsByType[errorType] || 0) + 1;
                            });
                        }
                    }
                });
            }
        });

        // Calculate quality scores
        const qcRatio = totalHours > 0 ? (totalQCHours / totalHours) * 100 : 0;
        const errorRate = filteredTasks.length > 0 ? (tasksWithErrors / filteredTasks.length) * 100 : 0;
        const overallScore = calculateQualityScore(qcRatio, errorRate, totalErrors);

        // Employee rankings
        const employeeRankings = Array.from(employeeQuality.values())
            .map((emp) => ({
                ...emp,
                qcRatio: emp.hours > 0 ? (emp.qcHours / emp.hours) * 100 : 0,
                errorRate: emp.tasks > 0 ? (emp.errors / emp.tasks) * 100 : 0,
                score: calculateEmployeeScore(emp),
            }))
            .sort((a, b) => b.score - a.score);

        // Top error types
        const topErrors = Object.entries(errorsByType)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([type, count]) => ({ type, count }));

        return {
            totalHours,
            totalQCHours,
            totalErrors,
            tasksWithErrors,
            totalTasks: filteredTasks.length,
            qcRatio,
            errorRate,
            overallScore,
            grade: getGrade(overallScore),
            employeeRankings,
            topErrors,
        };
    }, [tasks, completedTasks, selectedPeriod, qualityHubConfig, employeeConfig]);

    // KPI Card Component
    const KPICard = ({ title, value, subtitle, icon: Icon, color, trend, benchmark }) => (
        <Card className="hover:shadow-md transition-all">
            <CardContent className="p-4">
                <div className="flex items-start justify-between">
                    <div>
                        <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold">{title}</p>
                        <p className={`text-2xl font-bold mt-1 ${color}`}>{value}</p>
                        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
                        {benchmark && (
                            <p className="text-[10px] text-muted-foreground mt-1">
                                Target: {benchmark}
                            </p>
                        )}
                    </div>
                    <div className={`p-2.5 rounded-xl bg-opacity-10 ${color.replace("text-", "bg-")}`}>
                        <Icon size={20} className={color} />
                    </div>
                </div>
                {/* 
                {trend !== undefined && (
                    <div className={`flex items-center gap-1 mt-2 text-xs ${trend >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                        {trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                        <span>{trend >= 0 ? "+" : ""}{trend}% vs last period</span>
                    </div>
                )}
                */}
            </CardContent>
        </Card>
    );

    // Employee Quality Card
    const EmployeeQualityCard = ({ emp, rank }) => (
        <div className="flex items-center gap-3 p-3 bg-muted/40 rounded-lg border border-border/50 hover:bg-muted/60 transition-colors">
            <div className="text-sm font-bold text-muted-foreground w-6">#{rank}</div>
            <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm"
                style={{ backgroundColor: emp.color }}
            >
                {emp.initial}
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{emp.name}</p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{emp.tasks} tasks</span>
                    <span className="text-muted-foreground/40">•</span>
                    <span>{emp.hours.toFixed(1)}h</span>
                </div>
            </div>
            <div className="text-right">
                <div className={`text-lg font-bold ${emp.score >= 80 ? "text-emerald-600" : emp.score >= 60 ? "text-yellow-600" : "text-red-600"}`}>
                    {emp.score}
                </div>
                <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Score</div>
            </div>
            {emp.errors === 0 ? (
                <CheckCircle2 size={16} className="text-emerald-500" />
            ) : (
                <TooltipProvider>
                    <Tooltip delayDuration={300}>
                        <TooltipTrigger asChild>
                            <div className="flex items-center text-red-500 cursor-help">
                                <AlertTriangle size={16} />
                                <span className="text-xs ml-0.5 font-bold">{emp.errors}</span>
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p className="text-xs font-semibold">{emp.errors} error(s) recorded</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            )}
        </div>
    );

    // Error Type Bar
    const ErrorTypeBar = ({ type, count, maxCount }) => (
        <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground w-28 truncate" title={type}>{type}</span>
            <div className="flex-1 h-2.5 bg-secondary rounded-full overflow-hidden">
                <div
                    className="h-full bg-gradient-to-r from-red-400 to-red-600 rounded-full"
                    style={{ width: `${(count / maxCount) * 100}%` }}
                />
            </div>
            <span className="text-xs font-bold text-foreground w-6 text-right">{count}</span>
        </div>
    );

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header with Period Selector */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-600">
                        <Target size={24} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-foreground">Quality Dashboard</h2>
                        <p className="text-sm text-muted-foreground">QC Performance & Error Analytics</p>
                    </div>
                </div>
                <Tabs value={selectedPeriod} onValueChange={setSelectedPeriod} className="w-full md:w-auto">
                    <TabsList className="grid w-full grid-cols-3 md:w-[300px]">
                        <TabsTrigger value="week">7 Days</TabsTrigger>
                        <TabsTrigger value="month">30 Days</TabsTrigger>
                        <TabsTrigger value="quarter">90 Days</TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>

            {/* Overall Quality Score */}
            <Card className="border-2 border-indigo-100 dark:border-indigo-900 bg-gradient-to-br from-indigo-50/50 to-purple-50/50 dark:from-indigo-950/20 dark:to-purple-950/20 shadow-sm">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                        <div>
                            <h3 className="text-lg font-bold text-foreground">Overall Quality Score</h3>
                            <div className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium mt-1 ${metrics.overallScore >= 80 ? "bg-emerald-100 text-emerald-800" : "bg-yellow-100 text-yellow-800"
                                }`}>
                                {metrics.grade.label}
                            </div>
                            <p className="text-sm text-muted-foreground mt-2 max-w-sm">
                                Based on QC ratio, error frequency, and task completion quality over the last {selectedPeriod === 'week' ? '7' : selectedPeriod === 'month' ? '30' : '90'} days.
                            </p>
                        </div>
                        <div className="flex items-center gap-6">
                            <div className="text-center">
                                <div className={`text-5xl font-black ${metrics.grade.color}`}>
                                    {metrics.grade.letter}
                                </div>
                                <div className="text-xs font-bold text-muted-foreground uppercase tracking-wide mt-1">Grade</div>
                            </div>
                            <div className="w-24 h-24 md:w-32 md:h-32 relative">
                                <svg className="w-full h-full -rotate-90">
                                    <circle
                                        cx="50%"
                                        cy="50%"
                                        r="45%"
                                        fill="none"
                                        stroke="currentColor"
                                        className="text-muted/20"
                                        strokeWidth="10%"
                                    />
                                    <circle
                                        cx="50%"
                                        cy="50%"
                                        r="45%"
                                        fill="none"
                                        stroke={metrics.overallScore >= 80 ? "#10b981" : metrics.overallScore >= 60 ? "#eab308" : "#ef4444"}
                                        strokeWidth="10%"
                                        strokeDasharray={`${(metrics.overallScore / 100) * (2 * Math.PI * 45)} 1000`}
                                        strokeLinecap="round"
                                        style={{ transition: "all 1s ease-out" }}
                                    />
                                </svg>
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <span className="text-2xl md:text-3xl font-bold text-foreground">{metrics.overallScore}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* KPI Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KPICard
                    title="QC Ratio"
                    value={`${metrics.qcRatio.toFixed(1)}%`}
                    subtitle="QC hours / Total hours"
                    icon={BarChart3}
                    color="text-purple-600"
                    benchmark="10-20%"
                />
                <KPICard
                    title="Total QC Hours"
                    value={metrics.totalQCHours.toFixed(1)}
                    subtitle={`of ${metrics.totalHours.toFixed(1)} total hours`}
                    icon={Clock}
                    color="text-blue-600"
                />
                <KPICard
                    title="Error Count"
                    value={metrics.totalErrors}
                    subtitle={`${metrics.tasksWithErrors} tasks affected`}
                    icon={AlertTriangle}
                    color={metrics.totalErrors > 10 ? "text-red-600" : "text-orange-500"}
                />
                <KPICard
                    title="Error Rate"
                    value={`${metrics.errorRate.toFixed(1)}%`}
                    subtitle="Tasks with errors"
                    icon={Target}
                    color={metrics.errorRate > 20 ? "text-red-600" : "text-emerald-600"}
                    benchmark="<10%"
                />
            </div>

            {/* Two Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Employee Quality Rankings */}
                <Card className="h-full">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Award size={18} className="text-yellow-500" />
                                Employee Quality Leaders
                            </CardTitle>
                            <Badge variant="outline" className="font-normal">
                                Top {Math.min(5, metrics.employeeRankings.length)}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {metrics.employeeRankings.slice(0, 5).map((emp, idx) => (
                                <EmployeeQualityCard key={emp.id} emp={emp} rank={idx + 1} />
                            ))}
                            {metrics.employeeRankings.length === 0 && (
                                <div className="text-center py-8 text-muted-foreground">
                                    <Users className="mx-auto h-8 w-8 mb-2 opacity-20" />
                                    <p>No employee data for this period</p>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Top Error Types */}
                <Card className="h-full">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base flex items-center gap-2">
                                <AlertTriangle size={18} className="text-red-500" />
                                Most Common Errors
                            </CardTitle>
                            <Badge variant="secondary">
                                {metrics.totalErrors} Total
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {metrics.topErrors.map((err) => (
                                <ErrorTypeBar
                                    key={err.type}
                                    type={err.type}
                                    count={err.count}
                                    maxCount={metrics.topErrors[0]?.count || 1}
                                />
                            ))}
                            {metrics.topErrors.length === 0 && (
                                <div className="text-center py-8">
                                    <CheckCircle2 size={32} className="mx-auto text-emerald-500 mb-2 opacity-80" />
                                    <p className="text-sm font-medium text-foreground">No errors reported! 🎉</p>
                                    <p className="text-xs text-muted-foreground">Keep up the high quality standards.</p>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Quality Tips */}
            <Card className="bg-blue-50/50 border-blue-100 dark:bg-blue-900/10 dark:border-blue-900">
                <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                        <Zap size={20} className="text-blue-600 mt-0.5 flex-shrink-0" />
                        <div>
                            <h4 className="text-sm font-bold text-blue-900 dark:text-blue-300">Quality Insights & Recommendations</h4>
                            <ul className="mt-2 text-xs text-blue-800 dark:text-blue-400 space-y-1.5 list-disc pl-4">
                                {metrics.qcRatio < 5 && (
                                    <li>⚠️ <strong>Low QC Ratio ({metrics.qcRatio.toFixed(1)}%):</strong> Recommended to increase quality check time to at least 10-15% of total hours.</li>
                                )}
                                {metrics.qcRatio > 30 && (
                                    <li>💡 <strong>High QC Ratio ({metrics.qcRatio.toFixed(1)}%):</strong> This might indicate excessive rework. Review training for common error types.</li>
                                )}
                                {metrics.errorRate > 20 && (
                                    <li>🚨 <strong>High Error Rate ({metrics.errorRate.toFixed(1)}%):</strong> Over 20% of tasks have errors. Consider a team review of the top error types.</li>
                                )}
                                {metrics.overallScore >= 80 ? (
                                    <li>✅ <strong>Excellent Performance:</strong> The team is maintaining high quality standards. Consider rewarding top performers.</li>
                                ) : (
                                    <li>ℹ️ <strong>Improvement Opportunity:</strong> Focus on reducing "{metrics.topErrors[0]?.type || 'common'}" errors to boost the overall score.</li>
                                )}
                            </ul>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
