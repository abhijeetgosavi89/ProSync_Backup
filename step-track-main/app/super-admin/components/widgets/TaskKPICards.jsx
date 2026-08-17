"use client";
import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Clock,
    AlertTriangle,
    CheckCircle2,
    Timer,
    TrendingUp,
    TrendingDown
} from "lucide-react";
import { differenceInDays, parseISO } from "date-fns";

/**
 * Task KPI Cards Widget
 * Shows: Average Resolution Time, Task Aging, Blocker Count, Overdue Tasks
 */
export default function TaskKPICards({ tasks = [], completedTasks = [], isLoading = false }) {
    // Calculate KPIs
    const kpis = React.useMemo(() => {
        const now = new Date();

        // Average Resolution Time (from completed tasks)
        let totalResolutionDays = 0;
        let resolvedCount = 0;
        completedTasks.forEach((task) => {
            if (task.completedAt && task.assignDate) {
                const assigned = parseISO(task.assignDate);
                const completed = parseISO(task.completedAt);
                totalResolutionDays += differenceInDays(completed, assigned);
                resolvedCount++;
            }
        });
        const avgResolutionTime = resolvedCount > 0 ? (totalResolutionDays / resolvedCount).toFixed(1) : "N/A";

        // Task Aging Buckets
        let aging0to2 = 0;
        let aging3to5 = 0;
        let aging5plus = 0;
        let overdueCount = 0;
        let blockerCount = 0;

        tasks.forEach((task) => {
            if (task.assignDate) {
                const age = differenceInDays(now, parseISO(task.assignDate));
                if (age <= 2) aging0to2++;
                else if (age <= 5) aging3to5++;
                else aging5plus++;
            }

            // Check for overdue
            if (task.dueDate && new Date(task.dueDate) < now && task.draftingStatus !== "Completed") {
                overdueCount++;
            }

            // Check for blockers (On Hold status or has blocking flag)
            if (task.draftingStatus === "On Hold" || task.isBlocked) {
                blockerCount++;
            }
        });

        return {
            avgResolutionTime,
            aging: { "0-2 days": aging0to2, "3-5 days": aging3to5, "5+ days": aging5plus },
            overdueCount,
            blockerCount,
            totalActive: tasks.length,
        };
    }, [tasks, completedTasks]);

    const cards = [
        {
            title: "Avg Resolution",
            value: kpis.avgResolutionTime,
            suffix: kpis.avgResolutionTime !== "N/A" ? " days" : "",
            icon: Timer,
            color: "text-blue-500",
            bgColor: "bg-blue-50 dark:bg-blue-950/30",
            borderColor: "border-blue-200 dark:border-blue-800",
        },
        {
            title: "Task Aging (5+ days)",
            value: kpis.aging["5+ days"],
            icon: Clock,
            color: "text-amber-500",
            bgColor: "bg-amber-50 dark:bg-amber-950/30",
            borderColor: "border-amber-200 dark:border-amber-800",
            trend: kpis.aging["5+ days"] > 10 ? "up" : "down",
        },
        {
            title: "Overdue Tasks",
            value: kpis.overdueCount,
            icon: AlertTriangle,
            color: kpis.overdueCount > 0 ? "text-red-500" : "text-green-500",
            bgColor: kpis.overdueCount > 0 ? "bg-red-50 dark:bg-red-950/30" : "bg-green-50 dark:bg-green-950/30",
            borderColor: kpis.overdueCount > 0 ? "border-red-200 dark:border-red-800" : "border-green-200 dark:border-green-800",
            urgent: kpis.overdueCount > 5,
        },
        {
            title: "Blockers",
            value: kpis.blockerCount,
            icon: AlertTriangle,
            color: kpis.blockerCount > 0 ? "text-orange-500" : "text-green-500",
            bgColor: kpis.blockerCount > 0 ? "bg-orange-50 dark:bg-orange-950/30" : "bg-green-50 dark:bg-green-950/30",
            borderColor: kpis.blockerCount > 0 ? "border-orange-200 dark:border-orange-800" : "border-green-200 dark:border-green-800",
            urgent: kpis.blockerCount > 3,
        },
    ];

    if (isLoading) {
        return (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                    <Card key={i} className="p-4">
                        <Skeleton className="h-4 w-20 mb-2" />
                        <Skeleton className="h-8 w-16" />
                    </Card>
                ))}
            </div>
        );
    }

    return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {cards.map((card, index) => (
                <Card
                    key={index}
                    className={`relative overflow-hidden border ${card.borderColor} ${card.bgColor} 
            hover:shadow-md transition-all duration-300 hover:-translate-y-0.5`}
                >
                    <CardContent className="p-4">
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                                    {card.title}
                                </p>
                                <p className={`text-2xl font-bold mt-1 ${card.color}`}>
                                    {card.value}{card.suffix || ""}
                                </p>
                            </div>
                            <div className={`p-2 rounded-lg ${card.bgColor}`}>
                                <card.icon className={`w-5 h-5 ${card.color}`} />
                            </div>
                        </div>
                        {card.urgent && (
                            <div className="absolute top-2 right-2">
                                <span className="flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                                </span>
                            </div>
                        )}
                        {card.trend && (
                            <div className="mt-2 flex items-center text-xs">
                                {card.trend === "up" ? (
                                    <TrendingUp className="w-3 h-3 text-red-500 mr-1" />
                                ) : (
                                    <TrendingDown className="w-3 h-3 text-green-500 mr-1" />
                                )}
                                <span className={card.trend === "up" ? "text-red-500" : "text-green-500"}>
                                    {card.trend === "up" ? "Needs attention" : "Looking good"}
                                </span>
                            </div>
                        )}
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
