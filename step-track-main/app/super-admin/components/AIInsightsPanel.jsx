"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useSelector } from "react-redux";
import useCalculationSettings from "@/hooks/useCalculationSettings";
import {
    Card,
    CardBody,
    CardHeader,
    Progress,
    Chip,
    Tooltip,
    Button,
    Tabs,
    Tab,
    Avatar,
    Divider,
} from "@heroui/react";
import {
    BarChart3,
    TrendingUp,
    TrendingDown,
    AlertTriangle,
    CheckCircle,
    Users,
    Clock,
    Target,
    Zap,
    Brain,
    RefreshCw,
    AlertCircle,
    Calendar,
    Award,
    ShieldCheck,
    Activity,
    Lightbulb,
    ArrowUpRight,
    ArrowDownRight,
    Sparkles,
} from "lucide-react";
import moment from "moment";

/**
 * 🧠 AIInsightsPanel - AI-powered dashboard insights and recommendations
 * Provides intelligent analysis of task data, employee performance, and trends
 */
export default function AIInsightsPanel({
    tasks = [],
    completedTasks = [],
    employees = [],
    errors = [],
    attendance = [],
    dateRange = 30,
}) {
    const [activeTab, setActiveTab] = useState("overview");
    const [isAnalyzing, setIsAnalyzing] = useState(false);

    // Get dynamic calculation settings
    const { healthConfig } = useCalculationSettings();

    // Flatten tasks for analysis
    const allTasks = useMemo(() => {
        const active = tasks.flatMap(dept => dept.tasks || []);
        const completed = completedTasks.flatMap(dept => dept.tasks || []);
        return [...active, ...completed];
    }, [tasks, completedTasks]);

    // === CALCULATE COMPREHENSIVE METRICS ===
    const metrics = useMemo(() => {
        const now = moment();
        const activeTasks = tasks.flatMap(dept => dept.tasks || []);
        const completedTaskList = completedTasks.flatMap(dept => dept.tasks || []);

        // Task metrics
        const totalTasks = allTasks.length;
        const inProgress = activeTasks.filter(t => t.draftingStatus === "In Progress").length;
        const pending = activeTasks.filter(t => t.draftingStatus === "Pending" || t.draftingStatus === "Not Started").length;
        const overdue = activeTasks.filter(t => {
            if (!(t.revisedDueDate || t.dueDateByClient)) return false;
            return moment((t.revisedDueDate || t.dueDateByClient)).isBefore(now, "day");
        }).length;
        const dueSoon = activeTasks.filter(t => {
            if (!(t.revisedDueDate || t.dueDateByClient)) return false;
            const daysLeft = moment((t.revisedDueDate || t.dueDateByClient)).diff(now, "days");
            return daysLeft >= 0 && daysLeft <= 3;
        }).length;

        // Completion rate (last 30 days)
        const recentCompleted = completedTaskList.filter(t =>
            moment(t.updatedAt || t.createdAt).isAfter(now.clone().subtract(30, "days"))
        ).length;

        // Hours analysis
        let totalDraftingHours = 0;
        let totalQCHours = 0;
        let totalErrors = 0;

        allTasks.forEach(task => {
            totalDraftingHours += parseFloat(task.draftingHours) || 0;
            totalQCHours += parseFloat(task.qcHours) || 0;
            totalErrors += parseInt(task.totalErrorCount) || 0;


        });

        // QC Ratio
        const qcRatio = totalDraftingHours > 0
            ? ((totalQCHours / totalDraftingHours) * 100).toFixed(1)
            : 0;

        // Error rate per task
        const errorRate = totalTasks > 0
            ? (totalErrors / totalTasks).toFixed(2)
            : 0;

        // Priority distribution
        const highPriority = activeTasks.filter(t => t.priority === "High" || t.priority === "Urgent").length;
        const mediumPriority = activeTasks.filter(t => t.priority === "Medium").length;
        const lowPriority = activeTasks.filter(t => t.priority === "Low").length;

        return {
            totalTasks,
            activeTasks: activeTasks.length,
            completedTasks: completedTaskList.length,
            inProgress,
            pending,
            overdue,
            dueSoon,
            recentCompleted,
            totalDraftingHours: totalDraftingHours.toFixed(1),
            totalQCHours: totalQCHours.toFixed(1),
            qcRatio: parseFloat(qcRatio),
            totalErrors,
            errorRate: parseFloat(errorRate),
            highPriority,
            mediumPriority,
            lowPriority,
            completionRate: totalTasks > 0
                ? ((completedTaskList.length / totalTasks) * 100).toFixed(1)
                : 0,
        };
    }, [allTasks, tasks, completedTasks]);

    // === AI INSIGHTS GENERATION ===
    const aiInsights = useMemo(() => {
        const insights = [];

        // 🔴 Critical Issues
        if (metrics.overdue > 0) {
            insights.push({
                type: "critical",
                icon: <AlertTriangle className="text-red-500" size={20} />,
                title: `${metrics.overdue} Overdue Task${metrics.overdue > 1 ? 's' : ''}`,
                description: "Immediate attention required. These tasks are past their due date.",
                action: "Review overdue tasks and reassign priority or resources.",
                impact: "high",
            });
        }

        if (metrics.errorRate > 1.5) {
            insights.push({
                type: "critical",
                icon: <ShieldCheck className="text-red-500" size={20} />,
                title: "High Error Rate Detected",
                description: `Average ${metrics.errorRate} errors per task. Quality control needs improvement.`,
                action: "Implement additional QC checks or training for team members.",
                impact: "high",
            });
        }

        // 🟡 Warnings
        if (metrics.dueSoon >= 3) {
            insights.push({
                type: "warning",
                icon: <Clock className="text-yellow-500" size={20} />,
                title: `${metrics.dueSoon} Tasks Due Soon`,
                description: "Multiple tasks are due within the next 3 days.",
                action: "Prioritize these tasks and ensure adequate resources are allocated.",
                impact: "medium",
            });
        }

        if (metrics.qcRatio < 10 && metrics.totalDraftingHours > 50) {
            insights.push({
                type: "warning",
                icon: <AlertCircle className="text-yellow-500" size={20} />,
                title: "Low QC Coverage",
                description: `Only ${metrics.qcRatio}% of drafting time spent on QC.`,
                action: "Consider increasing QC hours allocation to improve quality.",
                impact: "medium",
            });
        }

        if (metrics.highPriority > metrics.activeTasks * 0.5 && metrics.activeTasks > 5) {
            insights.push({
                type: "warning",
                icon: <Target className="text-yellow-500" size={20} />,
                title: "Priority Inflation",
                description: `${((metrics.highPriority / metrics.activeTasks) * 100).toFixed(0)}% of tasks marked as High/Urgent.`,
                action: "Review and recalibrate task priorities for better focus.",
                impact: "medium",
            });
        }

        // 🟢 Positive Insights
        if (parseFloat(metrics.completionRate) >= 70) {
            insights.push({
                type: "success",
                icon: <CheckCircle className="text-green-500" size={20} />,
                title: "Strong Completion Rate",
                description: `${metrics.completionRate}% of all tasks completed.`,
                action: "Maintain current workflow and consider sharing best practices.",
                impact: "positive",
            });
        }

        if (metrics.overdue === 0 && metrics.activeTasks > 0) {
            insights.push({
                type: "success",
                icon: <Award className="text-green-500" size={20} />,
                title: "No Overdue Tasks",
                description: "All active tasks are on schedule.",
                action: "Great job! Keep maintaining this momentum.",
                impact: "positive",
            });
        }

        if (metrics.qcRatio >= 20) {
            insights.push({
                type: "success",
                icon: <ShieldCheck className="text-green-500" size={20} />,
                title: "Excellent QC Coverage",
                description: `${metrics.qcRatio}% QC ratio indicates strong quality focus.`,
                action: "Continue prioritizing quality checks.",
                impact: "positive",
            });
        }

        // 💡 Recommendations
        insights.push({
            type: "recommendation",
            icon: <Lightbulb className="text-blue-500" size={20} />,
            title: "Workload Balance",
            description: `${metrics.inProgress} in progress, ${metrics.pending} pending.`,
            action: metrics.pending > metrics.inProgress * 2
                ? "Start more pending tasks to improve throughput."
                : "Current workload balance looks healthy.",
            impact: "info",
        });

        if (metrics.totalErrors > 10) {
            insights.push({
                type: "recommendation",
                icon: <Brain className="text-purple-500" size={20} />,
                title: "Error Pattern Analysis",
                description: `${metrics.totalErrors} total errors detected across tasks.`,
                action: "Analyze common error types and implement targeted training.",
                impact: "info",
            });
        }

        return insights;
    }, [metrics]);

    // === TREND CALCULATIONS ===
    const trends = useMemo(() => {
        // Simplified trend analysis based on current data
        const completionTrend = metrics.recentCompleted >= 5 ? "up" : "stable";
        const errorTrend = metrics.errorRate > 1 ? "up" : "down";
        const productivityTrend = parseFloat(metrics.totalDraftingHours) > 100 ? "up" : "stable";

        return {
            completion: { direction: completionTrend, value: metrics.recentCompleted },
            errors: { direction: errorTrend, value: metrics.totalErrors },
            productivity: { direction: productivityTrend, value: metrics.totalDraftingHours },
        };
    }, [metrics]);

    // === KPI SCORE CALCULATION (Using Dynamic Settings) ===
    const overallScore = useMemo(() => {
        let score = 100;

        // Overdue penalty - uses dynamic settings
        if (metrics.overdue > 0) {
            const overduePenalty = Math.min(healthConfig.overdueMax, metrics.overdue * healthConfig.overduePerTask);
            score -= overduePenalty;
        }

        // Error threshold penalty - uses dynamic settings
        if (metrics.totalErrors > healthConfig.errorThreshold) {
            score -= healthConfig.errorPenalty;
        }

        // Low completion penalty - uses dynamic settings
        if (parseFloat(metrics.completionRate) < healthConfig.lowCompletionThreshold) {
            score -= healthConfig.lowCompletionPenalty;
        }

        return Math.max(0, Math.min(100, score));
    }, [metrics, healthConfig]);

    const getScoreGrade = (score) => {
        if (score >= 90) return { grade: "A+", color: "success", label: "Excellent" };
        if (score >= 80) return { grade: "A", color: "success", label: "Great" };
        if (score >= 70) return { grade: "B", color: "primary", label: "Good" };
        if (score >= 60) return { grade: "C", color: "warning", label: "Fair" };
        return { grade: "D", color: "danger", label: "Needs Improvement" };
    };

    const scoreInfo = getScoreGrade(overallScore);

    return (
        <div className="flex flex-col gap-4">
            {/* === HEADER WITH OVERALL SCORE === */}
            <Card className="bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600">
                <CardBody className="py-4">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                        <div className="flex items-center gap-4">
                            <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                                <Brain className="text-white" size={32} />
                            </div>
                            <div className="text-white">
                                <h2 className="text-2xl font-bold flex items-center gap-2">
                                    AI-Powered Insights
                                    <Sparkles size={20} className="text-yellow-300" />
                                </h2>
                                <p className="text-white/80 text-sm">
                                    Real-time analysis of your project metrics
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-6">
                            <div className="text-center">
                                <div className="text-4xl font-black text-white">{overallScore}</div>
                                <div className="flex items-center gap-1 text-white/80 text-sm">
                                    <span>Health Score</span>
                                    <Chip size="sm" color={scoreInfo.color} variant="flat">
                                        {scoreInfo.grade}
                                    </Chip>
                                </div>
                            </div>
                            <Button
                                size="sm"
                                variant="flat"
                                className="bg-white/20 text-white"
                                startContent={<RefreshCw size={14} />}
                                isLoading={isAnalyzing}
                                onPress={() => {
                                    setIsAnalyzing(true);
                                    setTimeout(() => setIsAnalyzing(false), 1000);
                                }}
                            >
                                Refresh
                            </Button>
                        </div>
                    </div>
                </CardBody>
            </Card>

            {/* === QUICK STATS ROW === */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                <QuickStatCard
                    title="Active Tasks"
                    value={metrics.activeTasks}
                    icon={<Activity size={18} />}
                    color="blue"
                />
                <QuickStatCard
                    title="Completed"
                    value={metrics.completedTasks}
                    icon={<CheckCircle size={18} />}
                    color="green"
                    trend={trends.completion.direction}
                />
                <QuickStatCard
                    title="Overdue"
                    value={metrics.overdue}
                    icon={<AlertTriangle size={18} />}
                    color="red"
                    alert={metrics.overdue > 0}
                />
                <QuickStatCard
                    title="Due Soon"
                    value={metrics.dueSoon}
                    icon={<Clock size={18} />}
                    color="yellow"
                />
                <QuickStatCard
                    title="Total Hours"
                    value={metrics.totalDraftingHours}
                    icon={<Clock size={18} />}
                    color="purple"
                    suffix="h"
                />
                <QuickStatCard
                    title="Errors"
                    value={metrics.totalErrors}
                    icon={<AlertCircle size={18} />}
                    color="orange"
                    trend={trends.errors.direction === "up" ? "down" : "up"}
                />
            </div>

            {/* === TABBED SECTIONS === */}
            <Card>
                <CardBody className="p-0">
                    <Tabs
                        selectedKey={activeTab}
                        onSelectionChange={setActiveTab}
                        variant="underlined"
                        classNames={{
                            tabList: "px-4 pt-2",
                            panel: "p-4",
                        }}
                    >
                        <Tab
                            key="overview"
                            title={
                                <div className="flex items-center gap-2">
                                    <BarChart3 size={16} />
                                    <span>Overview</span>
                                </div>
                            }
                        >
                            <OverviewTab metrics={metrics} scoreInfo={scoreInfo} />
                        </Tab>

                        <Tab
                            key="insights"
                            title={
                                <div className="flex items-center gap-2">
                                    <Brain size={16} />
                                    <span>AI Insights</span>
                                    {aiInsights.filter(i => i.type === "critical").length > 0 && (
                                        <Chip size="sm" color="danger" variant="flat">
                                            {aiInsights.filter(i => i.type === "critical").length}
                                        </Chip>
                                    )}
                                </div>
                            }
                        >
                            <InsightsTab insights={aiInsights} />
                        </Tab>

                        <Tab
                            key="performance"
                            title={
                                <div className="flex items-center gap-2">
                                    <Users size={16} />
                                    <span>Performance</span>
                                </div>
                            }
                        >
                            <PerformanceTab tasks={allTasks} metrics={metrics} />
                        </Tab>

                        <Tab
                            key="quality"
                            title={
                                <div className="flex items-center gap-2">
                                    <ShieldCheck size={16} />
                                    <span>Quality</span>
                                </div>
                            }
                        >
                            <QualityTab metrics={metrics} tasks={allTasks} />
                        </Tab>
                    </Tabs>
                </CardBody>
            </Card>
        </div>
    );
}

// === QUICK STAT CARD ===
function QuickStatCard({ title, value, icon, color, trend, alert, suffix = "" }) {
    const colorClasses = {
        blue: {
            bg: "bg-blue-500/10",
            border: "border-blue-500/20",
            text: "text-blue-500",
            iconBg: "bg-blue-500/20"
        },
        green: {
            bg: "bg-green-500/10",
            border: "border-green-500/20",
            text: "text-green-500",
            iconBg: "bg-green-500/20"
        },
        red: {
            bg: "bg-red-500/10",
            border: "border-red-500/20",
            text: "text-red-500",
            iconBg: "bg-red-500/20"
        },
        yellow: {
            bg: "bg-yellow-500/10",
            border: "border-yellow-500/20",
            text: "text-yellow-500",
            iconBg: "bg-yellow-500/20"
        },
        purple: {
            bg: "bg-purple-500/10",
            border: "border-purple-500/20",
            text: "text-purple-500",
            iconBg: "bg-purple-500/20"
        },
        orange: {
            bg: "bg-orange-500/10",
            border: "border-orange-500/20",
            text: "text-orange-500",
            iconBg: "bg-orange-500/20"
        },
    };

    const styles = colorClasses[color] || colorClasses.blue;

    return (
        <div className={`
            relative overflow-hidden rounded-xl p-4
            backdrop-blur-md transition-all duration-300
            ${styles.bg} border ${styles.border}
            hover:shadow-lg hover:scale-[1.02]
            ${alert ? "animate-pulse ring-1 ring-red-500/50" : ""}
        `}>
            {/* Glass shine effect */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />

            <div className="relative z-10">
                <div className="flex items-center justify-between mb-2">
                    <div className={`p-2 rounded-lg ${styles.iconBg} ${styles.text}`}>
                        {icon}
                    </div>
                    {trend && (
                        <div className={`flex items-center text-xs font-medium px-1.5 py-0.5 rounded-full bg-white/10 ${trend === "up" ? "text-green-400" : "text-red-400"}`}>
                            {trend === "up" ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                        </div>
                    )}
                </div>

                <div className="space-y-0.5">
                    <p className="text-2xl font-bold text-foreground">{value}{suffix}</p>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide opacity-80">{title}</p>
                </div>
            </div>
        </div>
    );
}

// === OVERVIEW TAB ===
function OverviewTab({ metrics, scoreInfo }) {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left Column - Metrics */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                    <Target size={18} />
                    Key Metrics
                </h3>

                <div className="space-y-3">
                    <MetricBar
                        label="Completion Rate"
                        value={parseFloat(metrics.completionRate)}
                        max={100}
                        color="success"
                        suffix="%"
                    />
                    <MetricBar
                        label="QC Coverage"
                        value={metrics.qcRatio}
                        max={30}
                        color="primary"
                        suffix="%"
                    />
                    <MetricBar
                        label="On-Time Delivery"
                        value={metrics.overdue === 0 ? 100 : Math.max(0, 100 - (metrics.overdue * 10))}
                        max={100}
                        color={metrics.overdue > 0 ? "warning" : "success"}
                        suffix="%"
                    />
                    <MetricBar
                        label="Quality Score"
                        value={Math.max(0, 100 - (metrics.errorRate * 20))}
                        max={100}
                        color={metrics.errorRate > 2 ? "danger" : "success"}
                        suffix=""
                    />
                </div>
            </div>

            {/* Right Column - Distribution */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                    <BarChart3 size={18} />
                    Task Distribution
                </h3>

                <div className="grid grid-cols-2 gap-3">
                    <MiniCard
                        title="In Progress"
                        value={metrics.inProgress}
                        color="blue"
                        percent={(metrics.inProgress / Math.max(1, metrics.activeTasks) * 100).toFixed(0)}
                    />
                    <MiniCard
                        title="Pending"
                        value={metrics.pending}
                        color="yellow"
                        percent={(metrics.pending / Math.max(1, metrics.activeTasks) * 100).toFixed(0)}
                    />
                    <MiniCard
                        title="High Priority"
                        value={metrics.highPriority}
                        color="red"
                        percent={(metrics.highPriority / Math.max(1, metrics.activeTasks) * 100).toFixed(0)}
                    />
                    <MiniCard
                        title="Low Priority"
                        value={metrics.lowPriority}
                        color="green"
                        percent={(metrics.lowPriority / Math.max(1, metrics.activeTasks) * 100).toFixed(0)}
                    />
                </div>

                <Divider />

                <div className="flex justify-between items-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                    <div>
                        <p className="text-sm text-gray-500">Total Drafting Hours</p>
                        <p className="text-xl font-bold">{metrics.totalDraftingHours}h</p>
                    </div>
                    <div className="text-right">
                        <p className="text-sm text-gray-500">Total QC Hours</p>
                        <p className="text-xl font-bold text-purple-600">{metrics.totalQCHours}h</p>
                    </div>
                </div>
            </div>
        </div>
    );
}

// === INSIGHTS TAB ===
function InsightsTab({ insights }) {
    const criticalInsights = insights.filter(i => i.type === "critical");
    const warningInsights = insights.filter(i => i.type === "warning");
    const positiveInsights = insights.filter(i => i.type === "success");
    const recommendations = insights.filter(i => i.type === "recommendation");

    return (
        <div className="space-y-6">
            {criticalInsights.length > 0 && (
                <InsightSection
                    title="🚨 Critical Issues"
                    items={criticalInsights}
                    bgClass="bg-red-50 dark:bg-red-900/20"
                />
            )}

            {warningInsights.length > 0 && (
                <InsightSection
                    title="⚠️ Warnings"
                    items={warningInsights}
                    bgClass="bg-yellow-50 dark:bg-yellow-900/20"
                />
            )}

            {positiveInsights.length > 0 && (
                <InsightSection
                    title="✅ Positive Trends"
                    items={positiveInsights}
                    bgClass="bg-green-50 dark:bg-green-900/20"
                />
            )}

            {recommendations.length > 0 && (
                <InsightSection
                    title="💡 Recommendations"
                    items={recommendations}
                    bgClass="bg-blue-50 dark:bg-blue-900/20"
                />
            )}
        </div>
    );
}

function InsightSection({ title, items, bgClass }) {
    return (
        <div className={`p-4 rounded-xl ${bgClass}`}>
            <h4 className="text-sm font-semibold mb-3">{title}</h4>
            <div className="space-y-2">
                {items.map((item, i) => (
                    <div key={i} className="bg-white dark:bg-gray-800 p-3 rounded-lg shadow-sm">
                        <div className="flex items-start gap-3">
                            {item.icon}
                            <div className="flex-1">
                                <p className="font-medium text-sm">{item.title}</p>
                                <p className="text-xs text-gray-500 mt-1">{item.description}</p>
                                <p className="text-xs text-blue-600 mt-2 flex items-center gap-1">
                                    <Zap size={12} />
                                    {item.action}
                                </p>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// === PERFORMANCE TAB ===
function PerformanceTab({ tasks, metrics }) {
    // Calculate employee performance from tasks
    const employeeStats = useMemo(() => {
        const stats = {};

        tasks.forEach(task => {
            (task.employee || []).forEach(emp => {
                if (!stats[emp._id]) {
                    stats[emp._id] = {
                        id: emp._id,
                        name: emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || "Unknown",
                        color: emp.color || "#6B7280",
                        initial: emp.initial || emp.firstName?.charAt(0) || "?",
                        tasksWorked: 0,
                        totalHours: 0,
                        qcHours: 0,
                        errors: 0,
                    };
                }

                stats[emp._id].tasksWorked += 1;

                (emp.workLogs || []).forEach(log => {
                    stats[emp._id].totalHours += parseFloat(log.hours) || 0;
                    stats[emp._id].qcHours += parseFloat(log.qcHours) || 0;
                });

                stats[emp._id].errors += (emp.employeeErrors || []).length;
            });
        });

        return Object.values(stats)
            .sort((a, b) => b.totalHours - a.totalHours)
            .slice(0, 10);
    }, [tasks]);

    return (
        <div className="space-y-4">
            <h3 className="text-lg font-semibold flex items-center gap-2">
                <Users size={18} />
                Top Contributors (by Hours)
            </h3>

            {employeeStats.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                    No employee data available
                </div>
            ) : (
                <div className="space-y-2">
                    {employeeStats.map((emp, i) => (
                        <div
                            key={emp.id}
                            className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
                        >
                            <span className="text-gray-400 font-mono w-6">#{i + 1}</span>
                            <Avatar
                                size="sm"
                                name={emp.initial}
                                style={{ backgroundColor: emp.color }}
                            />
                            <div className="flex-1">
                                <p className="font-medium text-sm">{emp.name}</p>
                                <p className="text-xs text-gray-500">
                                    {emp.tasksWorked} tasks • {emp.totalHours.toFixed(1)}h logged
                                </p>
                            </div>
                            <div className="flex items-center gap-4 text-sm">
                                <Tooltip content="QC Hours">
                                    <Chip size="sm" variant="flat" color="secondary">
                                        {emp.qcHours.toFixed(1)}h QC
                                    </Chip>
                                </Tooltip>
                                <Tooltip content="Errors">
                                    <Chip
                                        size="sm"
                                        variant="flat"
                                        color={emp.errors > 0 ? "danger" : "success"}
                                    >
                                        {emp.errors} err
                                    </Chip>
                                </Tooltip>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// === QUALITY TAB ===
function QualityTab({ metrics, tasks }) {
    // Calculate error distribution by type
    const errorsByType = useMemo(() => {
        const counts = {};

        tasks.forEach(task => {
            (task.employee || []).forEach(emp => {
                (emp.employeeErrors || []).forEach(err => {
                    const type = err.errorType || "Other";
                    counts[type] = (counts[type] || 0) + 1;
                });
            });
        });

        return Object.entries(counts)
            .map(([type, count]) => ({ type, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);
    }, [tasks]);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Quality Metrics */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                    <ShieldCheck size={18} />
                    Quality Metrics
                </h3>

                <div className="space-y-3">
                    <MetricBar
                        label="QC Ratio"
                        value={metrics.qcRatio}
                        max={30}
                        color={metrics.qcRatio >= 20 ? "success" : metrics.qcRatio >= 10 ? "warning" : "danger"}
                        suffix="%"
                    />
                    <MetricBar
                        label="Error Rate (per task)"
                        value={metrics.errorRate}
                        max={5}
                        color={metrics.errorRate < 1 ? "success" : metrics.errorRate < 2 ? "warning" : "danger"}
                        suffix=""
                    />
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4">
                    <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg text-center">
                        <p className="text-2xl font-bold text-purple-600">{metrics.totalQCHours}h</p>
                        <p className="text-xs text-gray-500">Total QC Hours</p>
                    </div>
                    <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-lg text-center">
                        <p className="text-2xl font-bold text-red-600">{metrics.totalErrors}</p>
                        <p className="text-xs text-gray-500">Total Errors</p>
                    </div>
                </div>
            </div>

            {/* Error Distribution */}
            <div className="space-y-4">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                    <AlertCircle size={18} />
                    Top Error Types
                </h3>

                {errorsByType.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 bg-green-50 dark:bg-green-900/20 rounded-lg">
                        <CheckCircle className="mx-auto mb-2 text-green-500" size={32} />
                        <p>No errors recorded! 🎉</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {errorsByType.map((err, i) => (
                            <div
                                key={err.type}
                                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xs font-bold">
                                        {i + 1}
                                    </span>
                                    <span className="font-medium text-sm">{err.type}</span>
                                </div>
                                <Chip size="sm" color="danger" variant="flat">
                                    {err.count}
                                </Chip>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

// === HELPER COMPONENTS ===
function MetricBar({ label, value, max, color, suffix }) {
    const percent = Math.min(100, (value / max) * 100);

    return (
        <div>
            <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-600 dark:text-gray-400">{label}</span>
                <span className="font-semibold">{value}{suffix}</span>
            </div>
            <Progress aria-label={label} value={percent} color={color} size="sm" />
        </div>
    );
}

function MiniCard({ title, value, color, percent }) {
    const colorClasses = {
        blue: "border-l-blue-500",
        green: "border-l-green-500",
        red: "border-l-red-500",
        yellow: "border-l-yellow-500",
    };

    return (
        <div className={`p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border-l-4 ${colorClasses[color]}`}>
            <p className="text-xl font-bold">{value}</p>
            <p className="text-xs text-gray-500">{title}</p>
            <p className="text-xs text-gray-400 mt-1">{percent}%</p>
        </div>
    );
}
