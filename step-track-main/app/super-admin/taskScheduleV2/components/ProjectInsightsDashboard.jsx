"use client";

import { useMemo, useState } from "react";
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
    Folder,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Users,
    AlertCircle,
    Timer,
} from "lucide-react";
import { isBefore, isAfter, startOfDay } from "date-fns";

/**
 * 📁 ProjectInsightsDashboard - Project-level analytics and health scores
 * 
 * HOURS LOGIC:
 *  - totalHours    = sum of log.hours   (actual billable/work hours per employee worklogs)
 *  - totalQCHours  = sum of log.qcHours (quality-check specific hours)
 *  - "By Hours" sort uses totalHours (work hours) by default
 *  - User can toggle to sort by QC Hours via the hoursType toggle
 */
export default function ProjectInsightsDashboard({ tasks = [], completedTasks = [] }) {
    const [sortBy, setSortBy] = useState("health");
    // When "By Hours" is active, user can toggle between work hours and QC hours
    const [hoursType, setHoursType] = useState("work"); // "work" | "qc"

    // Calculate project metrics
    const projectMetrics = useMemo(() => {
        // The tasks arrays coming from Quality Hub are FLAT arrays of individual task objects.
        // We do NOT use flatMap here to avoid duplicating tasks from grouped responses.
        const flatTasks = Array.isArray(tasks) ? tasks : [];
        const flatCompleted = Array.isArray(completedTasks) ? completedTasks : [];

        // Build a Set of IDs seen in flatCompleted to avoid counting them twice
        // (in case a task somehow appears in both arrays)
        const completedIds = new Set(flatCompleted.map(t => t._id).filter(Boolean));
        const uniqueFlatTasks = flatTasks.filter(t => !completedIds.has(t._id));
        const allTasks = [...uniqueFlatTasks, ...flatCompleted];

        const projectMap = new Map();
        const today = startOfDay(new Date());

        allTasks.forEach((task) => {
            const projectId = task.project?._id || task.project?.projectNumber || "unknown";
            const projectName = task.project?.projectName || "Unknown Project";
            const clientName = task.project?.client?.clientName || task.project?.clientName || "Unknown Client";

            if (!projectMap.has(projectId)) {
                projectMap.set(projectId, {
                    id: projectId,
                    name: projectName,
                    client: clientName,
                    projectNumber: task.project?.projectNumber,
                    tasks: [],
                    totalTasks: 0,
                    completedTasks: 0,
                    totalHours: 0,       // sum of log.hours (work hours)
                    totalQCHours: 0,     // sum of log.qcHours (QC hours)
                    totalErrors: 0,
                    teamMembers: new Set(),
                    orderTypes: {},
                    overdueCount: 0,
                    onTimeCount: 0,
                    inProgressCount: 0,
                    tasksWithHours: 0,   // count of tasks that actually have hours logged
                });
            }

            const project = projectMap.get(projectId);
            project.tasks.push(task);
            project.totalTasks++;

            // Task status
            if (task.draftingStatus === "Completed") {
                project.completedTasks++;
                // On-time delivery check
                if (task.dueDate && task.deliveryDate) {
                    const due = new Date(task.dueDate);
                    const delivered = new Date(task.deliveryDate);
                    if (!isAfter(delivered, due)) {
                        project.onTimeCount++;
                    }
                } else {
                    // Assume on time if no dates provided for completed tasks
                    project.onTimeCount++;
                }
            } else if (task.draftingStatus === "In Progress") {
                project.inProgressCount++;
            }

            // Overdue check for incomplete tasks
            if (task.dueDate && task.draftingStatus !== "Completed") {
                const due = new Date(task.dueDate);
                if (isBefore(due, today)) {
                    project.overdueCount++;
                }
            }

            // Order Types
            const orderType = Array.isArray(task.orderType) ? task.orderType[0] : task.orderType;
            if (orderType) {
                project.orderTypes[orderType] = (project.orderTypes[orderType] || 0) + 1;
            }

            // Employee & Hours Data
            // Employee & Hours Data
            let taskHours = 0;
            let taskQCHours = 0;
            let taskHasHours = false;
            let hasWorkLogs = false;

            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    if (emp._id || emp.initial) {
                        project.teamMembers.add(emp._id || emp.initial);
                    }
                    project.totalErrors += emp.employeeErrors?.length || 0;

                    if (emp.workLogs && Array.isArray(emp.workLogs) && emp.workLogs.length > 0) {
                        hasWorkLogs = true;
                        emp.workLogs.forEach((log) => {
                            const wh = parseFloat(log.hours) || 0;
                            const qh = parseFloat(log.qcHours) || 0;
                            taskHours += wh;
                            taskQCHours += qh;
                            if (wh > 0 || qh > 0) taskHasHours = true;
                        });
                    }
                });
            }

            // Fallback to task-level pre-calculated/stored hours if employee workLogs are omitted/not populated
            if (!hasWorkLogs) {
                taskHours = parseFloat(task.draftingHours) || 0;
                taskQCHours = parseFloat(task.qcHours) || 0;
                if (taskHours > 0 || taskQCHours > 0) {
                    taskHasHours = true;
                }
            }

            project.totalHours += taskHours;
            project.totalQCHours += taskQCHours;
            if (taskHasHours) project.tasksWithHours++;
        });

        const projects = Array.from(projectMap.values()).map((project) => {
            const completionRate = project.totalTasks > 0
                ? (project.completedTasks / project.totalTasks) * 100
                : 0;
            const errorRate = project.totalTasks > 0
                ? (project.totalErrors / project.totalTasks) * 100
                : 0;
            const onTimeRate = project.completedTasks > 0
                ? (project.onTimeCount / project.completedTasks) * 100
                : 100;

            // Health Score Algorithm
            let healthScore = 100;
            healthScore -= project.overdueCount * 10;
            healthScore -= (project.totalErrors / Math.max(project.totalTasks, 1)) * 20;
            healthScore -= (100 - completionRate) * 0.1;
            if (project.overdueCount === 0 && project.completedTasks > 0 && onTimeRate < 80) {
                healthScore -= (100 - onTimeRate) * 0.5;
            }

            healthScore = Math.max(0, Math.min(100, Math.round(healthScore)));

            let healthStatus = "healthy";
            if (healthScore < 40) healthStatus = "critical";
            else if (healthScore < 70) healthStatus = "at-risk";
            else if (healthScore < 85) healthStatus = "attention";

            return {
                ...project,
                teamSize: project.teamMembers.size,
                completionRate,
                errorRate,
                onTimeRate,
                healthScore,
                healthStatus,
                avgWorkHoursPerTask: project.totalTasks > 0 ? project.totalHours / project.totalTasks : 0,
                avgQCHoursPerTask: project.totalTasks > 0 ? project.totalQCHours / project.totalTasks : 0,
            };
        });

        // Sort logic
        if (sortBy === "health") {
            // Lowest health first (most critical needs attention)
            projects.sort((a, b) => a.healthScore - b.healthScore);
        } else if (sortBy === "tasks") {
            projects.sort((a, b) => b.totalTasks - a.totalTasks);
        } else if (sortBy === "hours") {
            if (hoursType === "qc") {
                projects.sort((a, b) => b.totalQCHours - a.totalQCHours);
            } else {
                projects.sort((a, b) => b.totalHours - a.totalHours);
            }
        }

        const summary = {
            totalProjects: projects.length,
            healthyProjects: projects.filter((p) => p.healthStatus === "healthy").length,
            atRiskProjects: projects.filter((p) => p.healthStatus === "at-risk" || p.healthStatus === "attention").length,
            criticalProjects: projects.filter((p) => p.healthStatus === "critical").length,
            totalWorkHours: projects.reduce((sum, p) => sum + p.totalHours, 0),
            totalQCHours: projects.reduce((sum, p) => sum + p.totalQCHours, 0),
            avgHealthScore: projects.length > 0
                ? Math.round(projects.reduce((sum, p) => sum + p.healthScore, 0) / projects.length)
                : 0,
        };

        return { projects, summary };
    }, [tasks, completedTasks, sortBy, hoursType]);

    const getHealthColor = (status) => {
        switch (status) {
            case "healthy": return "border-l-4 border-l-emerald-500";
            case "attention": return "border-l-4 border-l-yellow-500";
            case "at-risk": return "border-l-4 border-l-orange-500";
            case "critical": return "border-l-4 border-l-red-500";
            default: return "border-l-4 border-l-gray-300";
        }
    };

    const getHealthBadge = (score) => {
        if (score >= 85) return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none">Healthy</Badge>;
        if (score >= 70) return <Badge className="bg-yellow-100 text-yellow-700 hover:bg-yellow-200 border-none">Attention</Badge>;
        if (score >= 40) return <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-200 border-none">At Risk</Badge>;
        return <Badge className="bg-red-100 text-red-700 hover:bg-red-200 border-none">Critical</Badge>;
    };

    // Project Card
    const ProjectCard = ({ project }) => {
        const displayHours = sortBy === "hours" && hoursType === "qc"
            ? project.totalQCHours
            : project.totalHours;
        const hoursLabel = sortBy === "hours" && hoursType === "qc" ? "QC Hrs" : "Work Hrs";
        const hasNoHours = project.totalHours === 0 && project.totalQCHours === 0;

        return (
            <Card className={`shadow-sm hover:shadow-md transition-all ${getHealthColor(project.healthStatus)} ${hasNoHours && sortBy === "hours" ? "opacity-60" : ""}`}>
                <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                                <Folder size={16} className="text-blue-500 flex-shrink-0" />
                                <h4 className="text-sm font-semibold text-foreground truncate" title={project.name}>
                                    {project.name}
                                </h4>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5 truncate" title={project.client}>
                                {project.client} {project.projectNumber && `• #${project.projectNumber}`}
                            </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                            <span className={`text-xl font-bold ${project.healthScore >= 85 ? "text-emerald-600" :
                                    project.healthScore >= 70 ? "text-yellow-600" : "text-red-600"
                                }`}>
                                {project.healthScore}
                            </span>
                        </div>
                    </div>

                    {/* Progress bars */}
                    <div className="space-y-3 mb-4">
                        <div>
                            <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                                <span>Completion</span>
                                <span>{project.completionRate.toFixed(0)}%</span>
                            </div>
                            <Progress value={project.completionRate} className="h-1.5" indicatorClassName="bg-emerald-500" />
                        </div>
                        <div>
                            <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                                <span>On-Time Rate</span>
                                <span>{project.onTimeRate.toFixed(0)}%</span>
                            </div>
                            <Progress value={project.onTimeRate} className="h-1.5" indicatorClassName="bg-blue-500" />
                        </div>
                    </div>

                    {/* Stats row - clearly labeled */}
                    <div className="grid grid-cols-4 gap-1 text-center bg-muted/30 p-2 rounded-lg">
                        {/* Tasks */}
                        <div className="flex flex-col items-center gap-0.5">
                            <CheckCircle2 size={13} className="text-muted-foreground" />
                            <div className="text-xs font-bold text-foreground">{project.totalTasks}</div>
                            <div className="text-[9px] text-muted-foreground leading-tight">Tasks</div>
                        </div>
                        {/* Work Hours */}
                        <div className="flex flex-col items-center gap-0.5">
                            <Clock size={13} className="text-blue-500" />
                            <div className={`text-xs font-bold ${project.totalHours > 0 ? "text-blue-600" : "text-muted-foreground"}`}>
                                {project.totalHours > 0 ? `${project.totalHours.toFixed(0)}h` : "—"}
                            </div>
                            <div className="text-[9px] text-muted-foreground leading-tight">Work Hrs</div>
                        </div>
                        {/* QC Hours */}
                        <div className="flex flex-col items-center gap-0.5">
                            <Timer size={13} className="text-purple-500" />
                            <div className={`text-xs font-bold ${project.totalQCHours > 0 ? "text-purple-600" : "text-muted-foreground"}`}>
                                {project.totalQCHours > 0 ? `${project.totalQCHours.toFixed(0)}h` : "—"}
                            </div>
                            <div className="text-[9px] text-muted-foreground leading-tight">QC Hrs</div>
                        </div>
                        {/* Errors */}
                        <div className="flex flex-col items-center gap-0.5">
                            <AlertCircle size={13} className={project.totalErrors === 0 ? "text-emerald-500" : "text-red-500"} />
                            <div className={`text-xs font-bold ${project.totalErrors === 0 ? "text-emerald-600" : "text-red-600"}`}>
                                {project.totalErrors}
                            </div>
                            <div className="text-[9px] text-muted-foreground leading-tight">Errors</div>
                        </div>
                    </div>

                    {/* No hours warning in "By Hours" mode */}
                    {hasNoHours && sortBy === "hours" && (
                        <div className="mt-2 text-[10px] text-muted-foreground text-center italic">
                            No hours logged yet
                        </div>
                    )}

                    {/* Alerts */}
                    {project.overdueCount > 0 && (
                        <div className="mt-3 flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-100 p-2 rounded-md">
                            <AlertTriangle size={14} />
                            <span className="font-medium">{project.overdueCount} overdue task(s)</span>
                        </div>
                    )}

                    {/* Order types */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                        {Object.entries(project.orderTypes).slice(0, 3).map(([type, count]) => (
                            <Badge key={type} variant="secondary" className="text-[10px] px-2 h-5 font-normal bg-background border">
                                {type}: {count}
                            </Badge>
                        ))}
                    </div>
                </CardContent>
            </Card>
        );
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
                        <Folder size={24} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-foreground">Project Insights</h2>
                        <p className="text-sm text-muted-foreground">Project health &amp; performance analytics</p>
                    </div>
                </div>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                    <Tabs value={sortBy} onValueChange={setSortBy} className="w-full md:w-auto">
                        <TabsList className="grid w-full grid-cols-3 md:w-[300px]">
                            <TabsTrigger value="health">By Health</TabsTrigger>
                            <TabsTrigger value="tasks">By Tasks</TabsTrigger>
                            <TabsTrigger value="hours">By Hours</TabsTrigger>
                        </TabsList>
                    </Tabs>
                    {/* Hours sub-toggle — only visible when "By Hours" is active */}
                    {sortBy === "hours" && (
                        <Tabs value={hoursType} onValueChange={setHoursType} className="w-full md:w-auto">
                            <TabsList className="grid w-full grid-cols-2 md:w-[200px] h-8">
                                <TabsTrigger value="work" className="text-xs h-6">
                                    <Clock size={11} className="mr-1" />
                                    Work Hrs
                                </TabsTrigger>
                                <TabsTrigger value="qc" className="text-xs h-6">
                                    <Timer size={11} className="mr-1" />
                                    QC Hrs
                                </TabsTrigger>
                            </TabsList>
                        </Tabs>
                    )}
                </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                <Card>
                    <CardContent className="p-4 text-center">
                        <div className="text-2xl font-bold text-foreground">{projectMetrics.summary.totalProjects}</div>
                        <div className="text-xs text-muted-foreground mt-1">Total Projects</div>
                    </CardContent>
                </Card>
                <Card className="bg-emerald-50/50 border-emerald-100 dark:bg-emerald-900/10 dark:border-emerald-800">
                    <CardContent className="p-4 text-center">
                        <div className="text-2xl font-bold text-emerald-600">{projectMetrics.summary.healthyProjects}</div>
                        <div className="text-xs text-emerald-700/70 dark:text-emerald-400 mt-1">Healthy</div>
                    </CardContent>
                </Card>
                <Card className="bg-yellow-50/50 border-yellow-100 dark:bg-yellow-900/10 dark:border-yellow-800">
                    <CardContent className="p-4 text-center">
                        <div className="text-2xl font-bold text-yellow-600">{projectMetrics.summary.atRiskProjects}</div>
                        <div className="text-xs text-yellow-700/70 dark:text-yellow-400 mt-1">At Risk</div>
                    </CardContent>
                </Card>
                <Card className="bg-red-50/50 border-red-100 dark:bg-red-900/10 dark:border-red-800">
                    <CardContent className="p-4 text-center">
                        <div className="text-2xl font-bold text-red-600">{projectMetrics.summary.criticalProjects}</div>
                        <div className="text-xs text-red-700/70 dark:text-red-400 mt-1">Critical</div>
                    </CardContent>
                </Card>
                <Card className="bg-blue-50/50 border-blue-100 dark:bg-blue-900/10 dark:border-blue-800">
                    <CardContent className="p-4 text-center">
                        <div className="text-2xl font-bold text-blue-600">{projectMetrics.summary.totalWorkHours.toFixed(0)}h</div>
                        <div className="text-xs text-blue-700/70 dark:text-blue-400 mt-1">Total Work Hrs</div>
                    </CardContent>
                </Card>
                <Card className="bg-purple-50/50 border-purple-100 dark:bg-purple-900/10 dark:border-purple-800">
                    <CardContent className="p-4 text-center">
                        <div className="text-2xl font-bold text-purple-600">{projectMetrics.summary.totalQCHours.toFixed(0)}h</div>
                        <div className="text-xs text-purple-700/70 dark:text-purple-400 mt-1">Total QC Hrs</div>
                    </CardContent>
                </Card>
            </div>

            {/* Hours mode info banner */}
            {sortBy === "hours" && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 border rounded-lg px-4 py-2">
                    {hoursType === "work" ? (
                        <>
                            <Clock size={13} className="text-blue-500 flex-shrink-0" />
                            <span>Sorted by <strong>Work Hours</strong> (actual hours logged per task via employee work logs). Projects with no hours logged appear dimmed at the bottom.</span>
                        </>
                    ) : (
                        <>
                            <Timer size={13} className="text-purple-500 flex-shrink-0" />
                            <span>Sorted by <strong>QC Hours</strong> (quality check hours logged per task). Projects with no QC hours appear dimmed at the bottom.</span>
                        </>
                    )}
                </div>
            )}

            {/* Projects Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {projectMetrics.projects.map((project) => (
                    <ProjectCard key={project.id} project={project} />
                ))}
                {projectMetrics.projects.length === 0 && (
                    <div className="col-span-full flex flex-col items-center justify-center py-12 text-muted-foreground">
                        <Folder className="h-12 w-12 text-muted-foreground/20 mb-4" />
                        <p>No project data available for the selected filters.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
