"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Clock, ArrowRight } from "lucide-react";
import { parseISO, differenceInDays } from "date-fns";

/**
 * Overdue Tasks Widget
 * Shows count and list of overdue tasks
 */
export default function OverdueTasksWidget({ tasks = [], isLoading = false, onTaskClick }) {
    // Get overdue tasks
    const overdueData = React.useMemo(() => {
        const now = new Date();

        return tasks
            .filter((task) => {
                if (!task.dueDate) return false;
                const dueDate = new Date(task.dueDate);
                const isOverdue = dueDate < now;
                const isNotCompleted = task.draftingStatus !== "Completed";
                return isOverdue && isNotCompleted;
            })
            .map((task) => ({
                ...task,
                daysOverdue: differenceInDays(now, new Date(task.dueDate)),
                projectName: task.project?.projectName || task.projectName || "Unknown Project",
            }))
            .sort((a, b) => b.daysOverdue - a.daysOverdue)
            .slice(0, 5);
    }, [tasks]);

    const totalOverdue = tasks.filter((task) => {
        if (!task.dueDate) return false;
        const dueDate = new Date(task.dueDate);
        return dueDate < new Date() && task.draftingStatus !== "Completed";
    }).length;

    if (isLoading) {
        return (
            <Card className="h-full">
                <CardHeader className="pb-2">
                    <Skeleton className="h-5 w-36" />
                </CardHeader>
                <CardContent>
                    <Skeleton className="h-[200px] w-full rounded-lg" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className={`h-full border hover:shadow-lg transition-shadow duration-300 ${totalOverdue > 0
                ? "border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-950/20"
                : "border-gray-200 dark:border-gray-700"
            }`}>
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base font-semibold">
                    <div className="flex items-center gap-2">
                        <AlertTriangle className={`w-4 h-4 ${totalOverdue > 0 ? "text-red-500" : "text-gray-400"}`} />
                        Overdue Tasks
                    </div>
                    <Badge variant={totalOverdue > 0 ? "destructive" : "secondary"}>
                        {totalOverdue}
                    </Badge>
                </CardTitle>
            </CardHeader>
            <CardContent>
                {overdueData.length > 0 ? (
                    <div className="space-y-2">
                        {overdueData.map((task, index) => (
                            <div
                                key={task._id || index}
                                className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-gray-800 
                  border border-red-100 dark:border-red-900 hover:border-red-300 
                  cursor-pointer transition-colors group"
                                onClick={() => onTaskClick?.(task)}
                            >
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate text-gray-900 dark:text-gray-100">
                                        {task.project?.projectNumber && <span className="text-primary dark:text-blue-400 mr-1 text-[11px] font-bold">[{task.project.projectNumber}]</span>}
                                        {task.projectName}
                                    </p>
                                    <div className="flex items-center gap-2 text-xs text-gray-500">
                                        <Clock className="w-3 h-3" />
                                        <span className="text-red-500 font-medium">
                                            {task.daysOverdue} day{task.daysOverdue !== 1 ? "s" : ""} overdue
                                        </span>
                                    </div>
                                </div>
                                <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-red-500 transition-colors" />
                            </div>
                        ))}
                        {totalOverdue > 5 && (
                            <p className="text-xs text-center text-gray-500 pt-2">
                                + {totalOverdue - 5} more overdue tasks
                            </p>
                        )}
                    </div>
                ) : (
                    <div className="h-[150px] flex flex-col items-center justify-center text-gray-400">
                        <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mb-2">
                            <AlertTriangle className="w-6 h-6 text-green-500" />
                        </div>
                        <p className="text-sm font-medium text-green-600 dark:text-green-400">All tasks on track!</p>
                        <p className="text-xs">No overdue tasks</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
