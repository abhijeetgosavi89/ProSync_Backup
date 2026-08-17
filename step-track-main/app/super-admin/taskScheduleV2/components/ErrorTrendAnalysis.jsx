"use client";

import { useMemo, useState } from "react";
// import { useSelector } from "react-redux";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
    Tabs,
    TabsList,
    TabsTrigger,
} from "@/components/ui/tabs";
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
    BarChart3,
    Calendar,
    Target,
    XCircle,
    AlertCircle,
} from "lucide-react";
import { format, subDays, startOfDay } from "date-fns";

/**
 * 📈 ErrorTrendAnalysis - Error trends and analysis over time
 * Migrated to shadcn/ui and date-fns
 */
export default function ErrorTrendAnalysis({ tasks = [], completedTasks = [], dateRange = 30 }) {
    // const darkMode = useSelector((state) => state.user.darkMode);
    const [selectedPeriod, setSelectedPeriod] = useState("month");

    // Calculate error analytics
    const analytics = useMemo(() => {
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap((t) => t.tasks || [t]) : [];
        const flatCompleted = Array.isArray(completedTasks)
            ? completedTasks.flatMap((t) => t.tasks || [t])
            : [];
        const allTasks = [...flatTasks, ...flatCompleted];

        const periodDays = selectedPeriod === "week" ? 7 : selectedPeriod === "month" ? 30 : 90;

        // Error tracking structures
        const errorsByType = {};
        const errorsByEmployee = {};
        const errorsByProject = {};
        const dailyErrors = {};
        let totalErrors = 0;
        let resolvedErrors = 0;
        let unresolvedErrors = 0;

        // Initialize date buckets
        const today = new Date();
        for (let i = 0; i < periodDays; i++) {
            const date = subDays(today, i);
            const dateStr = format(date, "yyyy-MM-dd");
            dailyErrors[dateStr] = 0;
        }

        // Process tasks
        allTasks.forEach((task) => {
            const playerName = task.project?.projectName || "Unknown";
            const projectId = task.project?._id || "unknown";
            const isCompleted = task.draftingStatus === "Completed";

            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    const empName = emp.name || emp.initial || "Unknown";
                    const empId = emp._id || emp.initial;

                    if (emp.employeeErrors && Array.isArray(emp.employeeErrors)) {
                        emp.employeeErrors.forEach((error) => {
                            totalErrors++;

                            if (isCompleted) {
                                resolvedErrors++;
                            } else {
                                unresolvedErrors++;
                            }

                            const errorType = error.errorTypeId || error.errorCode || error.type || "Unknown";
                            if (!errorsByType[errorType]) {
                                errorsByType[errorType] = { count: 0, resolved: 0, severity: error.severity || "medium" };
                            }
                            errorsByType[errorType].count++;
                            if (isCompleted) errorsByType[errorType].resolved++;

                            if (!errorsByEmployee[empId]) {
                                errorsByEmployee[empId] = {
                                    id: empId,
                                    name: empName,
                                    initial: emp.initial || "?",
                                    color: emp.color || "#6366f1",
                                    count: 0,
                                    resolved: 0,
                                };
                            }
                            errorsByEmployee[empId].count++;
                            if (isCompleted) errorsByEmployee[empId].resolved++;

                            if (!errorsByProject[projectId]) {
                                errorsByProject[projectId] = {
                                    id: projectId,
                                    name: playerName,
                                    count: 0,
                                };
                            }
                            errorsByProject[projectId].count++;

                            // Daily tracking using assigned date usually, or updated date.
                            // Assuming errors happened on `updatedAt` for simplicity if error date isn't explicit
                            // But usually errors are logged. If error object has date, use it.
                            let errorDateStr;
                            try {
                                const d = task.assignedDate ? new Date(task.assignedDate) : new Date();
                                errorDateStr = format(d, "yyyy-MM-dd");
                            } catch (e) {
                                errorDateStr = format(new Date(), "yyyy-MM-dd");
                            }

                            if (dailyErrors.hasOwnProperty(errorDateStr)) {
                                dailyErrors[errorDateStr]++;
                            }
                        });
                    }
                });
            }
        });

        const topErrorTypes = Object.entries(errorsByType)
            .map(([type, data]) => ({ type, ...data }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 7);

        const topOffendersEmployees = Object.values(errorsByEmployee)
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);

        const topOffendersProjects = Object.values(errorsByProject)
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);

        const dailyTrend = [];
        for (let i = 6; i >= 0; i--) {
            const date = subDays(today, i);
            const dateStr = format(date, "yyyy-MM-dd");
            dailyTrend.push({
                date: dateStr,
                label: format(date, "EEE"), // Mon, Tue
                errors: dailyErrors[dateStr] || 0,
            });
        }

        const resolutionRate = totalErrors > 0 ? (resolvedErrors / totalErrors) * 100 : 100;

        const currentWeekErrors = dailyTrend.slice(-7).reduce((sum, d) => sum + d.errors, 0);

        let prevWeekErrors = 0;
        for (let i = 7; i < 14; i++) {
            const date = subDays(today, i);
            const dateStr = format(date, "yyyy-MM-dd");
            prevWeekErrors += dailyErrors[dateStr] || 0;
        }

        const weekTrend = prevWeekErrors > 0
            ? ((currentWeekErrors - prevWeekErrors) / prevWeekErrors) * 100
            : currentWeekErrors > 0 ? 100 : 0;

        return {
            totalErrors,
            resolvedErrors,
            unresolvedErrors,
            resolutionRate,
            weekTrend,
            topErrorTypes,
            topOffendersEmployees,
            topOffendersProjects,
            dailyTrend,
            maxDailyErrors: Math.max(...dailyTrend.map(d => d.errors), 1),
        };
    }, [tasks, completedTasks, selectedPeriod]);

    const ErrorTypeBar = ({ type, count, maxCount, resolved, severity }) => {
        const severityColors = {
            low: "from-yellow-400 to-yellow-500",
            medium: "from-orange-400 to-orange-500",
            high: "from-red-400 to-red-600",
        };

        return (
            <div className="flex items-center gap-2 group">
                <span className="text-xs text-muted-foreground w-28 truncate" title={type}>
                    {type}
                </span>
                <div className="flex-1 h-5 bg-secondary rounded-full overflow-hidden relative">
                    <div
                        className={`h-full bg-gradient-to-r ${severityColors[severity] || severityColors.medium} rounded-full transition-all`}
                        style={{ width: `${(count / maxCount) * 100}%` }}
                    />
                    {resolved > 0 && (
                        <div
                            className="absolute top-0 left-0 h-full bg-emerald-500/30"
                            style={{ width: `${(resolved / count) * (count / maxCount) * 100}%` }}
                        />
                    )}
                </div>
                <div className="flex items-center gap-1 w-16 justify-end">
                    <span className="text-xs font-medium text-foreground">{count}</span>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <CheckCircle2 size={12} className="text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>{resolved} resolved</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
            </div>
        );
    };

    const DailyTrendChart = () => (
        <div className="flex items-end gap-1 h-20">
            {analytics.dailyTrend.map((day, idx) => (
                <TooltipProvider key={idx}>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className="flex-1 flex flex-col items-center gap-1 cursor-help">
                                <div
                                    className={`w-full rounded-t transition-all ${day.errors === 0
                                        ? "bg-emerald-200 dark:bg-emerald-800"
                                        : day.errors <= 2
                                            ? "bg-yellow-400 dark:bg-yellow-600"
                                            : "bg-red-500"
                                        }`}
                                    style={{
                                        height: `${Math.max((day.errors / analytics.maxDailyErrors) * 100, 8)}%`,
                                        minHeight: "8px"
                                    }}
                                />
                                <span className="text-[9px] text-muted-foreground">{day.label}</span>
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{day.label}: {day.errors} errors</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            ))}
        </div>
    );

    const OffenderCard = ({ data, type }) => (
        <div className="flex items-center gap-2 p-2 bg-muted/40 rounded-lg border border-border/50">
            {type === "employee" && (
                <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs"
                    style={{ backgroundColor: data.color }}
                >
                    {data.initial}
                </div>
            )}
            {type === "project" && (
                <div className="w-8 h-8 rounded-full flex items-center justify-center bg-blue-100 dark:bg-blue-900 text-blue-600">
                    <BarChart3 size={14} />
                </div>
            )}
            <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground truncate">{data.name}</p>
                {type === "employee" && (
                    <p className="text-[10px] text-muted-foreground">{data.resolved}/{data.count} resolved</p>
                )}
            </div>
            <Badge variant="destructive" className="h-5 px-1.5 ml-auto">{data.count}</Badge>
        </div>
    );

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-red-500 to-orange-600 text-white">
                        <AlertTriangle size={24} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-foreground">Error Trend Analysis</h2>
                        <p className="text-sm text-muted-foreground">Error patterns and resolution metrics</p>
                    </div>
                </div>
                <Tabs value={selectedPeriod} onValueChange={setSelectedPeriod}>
                    <TabsList>
                        <TabsTrigger value="week">7 Days</TabsTrigger>
                        <TabsTrigger value="month">30 Days</TabsTrigger>
                        <TabsTrigger value="quarter">90 Days</TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="p-4 text-center">
                        <div className="text-3xl font-bold text-destructive">{analytics.totalErrors}</div>
                        <div className="text-xs text-muted-foreground">Total Errors</div>
                        <div className={`text-xs mt-1 flex items-center justify-center gap-1 ${analytics.weekTrend <= 0 ? "text-emerald-600" : "text-red-600"}`}>
                            {analytics.weekTrend <= 0 ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
                            {Math.abs(analytics.weekTrend).toFixed(0)}% vs last week
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-red-50/50 border-red-100 dark:bg-red-900/10 dark:border-red-800">
                    <CardContent className="p-4 text-center">
                        <div className="text-3xl font-bold text-red-600">{analytics.unresolvedErrors}</div>
                        <div className="text-xs text-muted-foreground">Unresolved</div>
                        <div className="text-[10px] text-muted-foreground mt-1 text-red-600/70">Needs attention</div>
                    </CardContent>
                </Card>
                <Card className="bg-emerald-50/50 border-emerald-100 dark:bg-emerald-900/10 dark:border-emerald-800">
                    <CardContent className="p-4 text-center">
                        <div className="text-3xl font-bold text-emerald-600">{analytics.resolvedErrors}</div>
                        <div className="text-xs text-muted-foreground">Resolved</div>
                        <div className="text-[10px] text-muted-foreground mt-1">Completed tasks</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4 text-center">
                        <div className="text-3xl font-bold text-blue-600">{analytics.resolutionRate.toFixed(0)}%</div>
                        <div className="text-xs text-muted-foreground">Resolution Rate</div>
                        <Progress value={analytics.resolutionRate} className="h-1.5 mt-2" indicatorClassName="bg-emerald-500" />
                    </CardContent>
                </Card>
            </div>

            {/* Daily Trend Chart */}
            <Card>
                <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <Calendar size={16} />
                            Daily Error Trend (Last 7 Days)
                        </CardTitle>
                        {analytics.weekTrend <= -20 && (
                            <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border-none">
                                📉 Improving!
                            </Badge>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                    <DailyTrendChart />
                </CardContent>
            </Card>

            {/* Three Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Error Types */}
                <Card className="lg:col-span-2">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base flex items-center gap-2">
                                <XCircle size={18} className="text-red-500" />
                                Error Types Distribution
                            </CardTitle>
                            <Badge variant="outline">{analytics.topErrorTypes.length} types</Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {analytics.topErrorTypes.map((error) => (
                                <ErrorTypeBar
                                    key={error.type}
                                    type={error.type}
                                    count={error.count}
                                    maxCount={analytics.topErrorTypes[0]?.count || 1}
                                    resolved={error.resolved}
                                    severity={error.severity}
                                />
                            ))}
                            {analytics.topErrorTypes.length === 0 && (
                                <div className="text-center py-8">
                                    <CheckCircle2 size={40} className="mx-auto text-emerald-500 mb-2 opacity-80" />
                                    <p className="text-sm text-muted-foreground">No errors found! 🎉</p>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Top Offenders */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <AlertCircle size={18} className="text-orange-500" />
                            Top Error Sources
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {/* By Employee */}
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-2 font-semibold">By Employee</p>
                        <div className="space-y-2.5 mb-5">
                            {analytics.topOffendersEmployees.slice(0, 3).map((emp) => (
                                <OffenderCard key={emp.id} data={emp} type="employee" />
                            ))}
                            {analytics.topOffendersEmployees.length === 0 && (
                                <p className="text-xs text-muted-foreground text-center py-2">No data</p>
                            )}
                        </div>

                        {/* By Project */}
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-2 font-semibold">By Project</p>
                        <div className="space-y-2.5">
                            {analytics.topOffendersProjects.slice(0, 3).map((proj) => (
                                <OffenderCard key={proj.id} data={proj} type="project" />
                            ))}
                            {analytics.topOffendersProjects.length === 0 && (
                                <p className="text-xs text-muted-foreground text-center py-2">No data</p>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Insights */}
            {analytics.totalErrors > 0 && (
                <Card className="border border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/20">
                    <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                            <Target size={20} className="text-orange-600 flex-shrink-0 mt-0.5" />
                            <div>
                                <h4 className="text-sm font-bold text-orange-900 dark:text-orange-300">Error Reduction Tips</h4>
                                <ul className="mt-2 text-xs text-orange-800 dark:text-orange-400 space-y-1.5 list-disc pl-4">
                                    {analytics.topErrorTypes[0] && (
                                        <li>🎯 <strong>Focus on "{analytics.topErrorTypes[0].type}":</strong> This is the highest error type with {analytics.topErrorTypes[0].count} occurrences.</li>
                                    )}
                                    {analytics.resolutionRate < 70 && (
                                        <li>⚠️ <strong>Low Resolution Rate ({analytics.resolutionRate.toFixed(0)}%):</strong> Consider prioritizing error fixes this week.</li>
                                    )}
                                    {analytics.weekTrend > 20 && (
                                        <li>📈 <strong>Rising Trend:</strong> Errors increased by {analytics.weekTrend.toFixed(0)}% this week. Investigate root causes.</li>
                                    )}
                                    {analytics.topOffendersEmployees[0]?.count > 5 && (
                                        <li>👤 <strong>Training Opportunity:</strong> {analytics.topOffendersEmployees[0].name} has {analytics.topOffendersEmployees[0].count} errors - may need support.</li>
                                    )}
                                </ul>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
