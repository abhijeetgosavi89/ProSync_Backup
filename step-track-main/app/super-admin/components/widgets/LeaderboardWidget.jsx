"use client";
import React, { useMemo, useState } from "react";
import {
    Trophy,
    Medal,
    Crown,
    Star,
    TrendingUp,
    TrendingDown,
    ChevronUp,
    ChevronDown,
    Minus,
    Flame,
    Zap,
} from "lucide-react";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

/**
 * LeaderboardWidget - Competitive ranking display
 * Shows employee rankings across different metrics
 */
export default function LeaderboardWidget({
    tasks = [],
    employees = [],
    period = "week", // "day" | "week" | "month" | "all"
    showMetricTabs = true,
}) {
    const [activeMetric, setActiveMetric] = useState("points");

    // Calculate employee rankings from tasks
    const rankings = useMemo(() => {
        const statsMap = {};

        // Initialize stats
        employees.forEach((emp) => {
            const empId = emp._id || emp.id;
            if (!empId) return;

            statsMap[empId] = {
                _id: empId,
                name: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "Unknown",
                initial: emp.initial || (emp.name || emp.firstName || "U").charAt(0).toUpperCase(),
                color: emp.color || "#6B7280",
                points: 0,
                tasks: 0,
                hours: 0,
                quality: 0, // Zero error tasks
                previousRank: null,
            };
        });

        // Accumulate stats
        tasks.forEach((task) => {
            (task.employee || []).forEach((emp) => {
                const empId = emp._id || emp.id;
                if (!empId || !statsMap[empId]) return;

                statsMap[empId].tasks += 1;

                // Hours
                const hours = (emp.workLogs || []).reduce((sum, log) => sum + (parseFloat(log.hours) || 0), 0);
                statsMap[empId].hours += hours;

                // Points (simplified calculation)
                let points = 10; // Base task completion
                if ((emp.employeeErrors || []).length === 0) {
                    points += 5;
                    statsMap[empId].quality += 1;
                }
                if (task.difficultyLevel === "Complex") points += 5;
                statsMap[empId].points += points;
            });
        });

        return Object.values(statsMap);
    }, [tasks, employees]);

    // Sort by active metric
    const sortedRankings = useMemo(() => {
        const sorted = [...rankings];

        switch (activeMetric) {
            case "points":
                sorted.sort((a, b) => b.points - a.points);
                break;
            case "tasks":
                sorted.sort((a, b) => b.tasks - a.tasks);
                break;
            case "hours":
                sorted.sort((a, b) => b.hours - a.hours);
                break;
            case "quality":
                sorted.sort((a, b) => b.quality - a.quality);
                break;
        }

        return sorted.slice(0, 10).map((emp, idx) => ({
            ...emp,
            rank: idx + 1,
        }));
    }, [rankings, activeMetric]);

    const getMetricValue = (emp) => {
        switch (activeMetric) {
            case "points": return `${emp.points} pts`;
            case "tasks": return `${emp.tasks} tasks`;
            case "hours": return `${emp.hours.toFixed(1)}h`;
            case "quality": return `${emp.quality} clean`;
        }
    };

    const getRankIcon = (rank) => {
        if (rank === 1) return <Crown className="w-5 h-5 text-yellow-500" />;
        if (rank === 2) return <Medal className="w-5 h-5 text-gray-400" />;
        if (rank === 3) return <Medal className="w-5 h-5 text-orange-400" />;
        return <span className="text-sm font-bold text-muted-foreground">#{rank}</span>;
    };

    const getRankChange = (emp) => {
        if (emp.previousRank === null) return null;
        const change = emp.previousRank - emp.rank;
        if (change > 0) {
            return <ChevronUp className="w-4 h-4 text-green-500" />;
        } else if (change < 0) {
            return <ChevronDown className="w-4 h-4 text-red-500" />;
        }
        return <Minus className="w-4 h-4 text-gray-400" />;
    };

    const getTop3Background = (rank) => {
        if (rank === 1) return "bg-gradient-to-r from-yellow-50 to-orange-50 dark:from-yellow-950/20 dark:to-orange-950/20 border-yellow-200 dark:border-yellow-800";
        if (rank === 2) return "bg-gradient-to-r from-gray-50 to-slate-50 dark:from-gray-900/40 dark:to-slate-900/40 border-gray-200 dark:border-gray-700";
        if (rank === 3) return "bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/20 border-orange-200 dark:border-orange-800";
        return "hover:bg-muted/50";
    };

    return (
        <Card className="h-full">
            <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                        <Trophy className="w-5 h-5 text-yellow-500" />
                        Leaderboard
                    </CardTitle>
                    <Badge variant="outline" className="capitalize">{period}</Badge>
                </div>
            </CardHeader>
            <CardContent className="pt-0">
                {showMetricTabs && (
                    <Tabs value={activeMetric} onValueChange={setActiveMetric} className="mb-4">
                        <TabsList className="grid w-full grid-cols-4">
                            <TabsTrigger value="points" className="text-xs">
                                <Star className="w-3 h-3 mr-1" /> Points
                            </TabsTrigger>
                            <TabsTrigger value="tasks" className="text-xs">
                                <Zap className="w-3 h-3 mr-1" /> Tasks
                            </TabsTrigger>
                            <TabsTrigger value="hours" className="text-xs">
                                <Flame className="w-3 h-3 mr-1" /> Hours
                            </TabsTrigger>
                            <TabsTrigger value="quality" className="text-xs">
                                <Medal className="w-3 h-3 mr-1" /> Quality
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                )}

                {/* Podium View for Top 3 */}
                {sortedRankings.length >= 3 && (
                    <div className="flex items-end justify-center gap-2 mb-4 h-24">
                        {/* 2nd Place */}
                        <div className="flex flex-col items-center">
                            <div
                                className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold shadow-md mb-1"
                                style={{ backgroundColor: sortedRankings[1]?.color }}
                            >
                                {sortedRankings[1]?.initial}
                            </div>
                            <div className="w-16 h-14 bg-gray-400 rounded-t-lg flex items-center justify-center">
                                <span className="text-white font-bold text-lg">2</span>
                            </div>
                        </div>

                        {/* 1st Place */}
                        <div className="flex flex-col items-center">
                            <Crown className="w-5 h-5 text-yellow-500 mb-0.5" />
                            <div
                                className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold shadow-lg mb-1 ring-2 ring-yellow-400"
                                style={{ backgroundColor: sortedRankings[0]?.color }}
                            >
                                {sortedRankings[0]?.initial}
                            </div>
                            <div className="w-16 h-20 bg-yellow-400 rounded-t-lg flex items-center justify-center">
                                <span className="text-white font-bold text-xl">1</span>
                            </div>
                        </div>

                        {/* 3rd Place */}
                        <div className="flex flex-col items-center">
                            <div
                                className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold shadow-md mb-1"
                                style={{ backgroundColor: sortedRankings[2]?.color }}
                            >
                                {sortedRankings[2]?.initial}
                            </div>
                            <div className="w-16 h-10 bg-orange-400 rounded-t-lg flex items-center justify-center">
                                <span className="text-white font-bold text-lg">3</span>
                            </div>
                        </div>
                    </div>
                )}

                {/* Full Rankings List */}
                <div className="space-y-1">
                    {sortedRankings.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            No ranking data available
                        </div>
                    ) : (
                        sortedRankings.map((emp) => (
                            <div
                                key={emp._id}
                                className={cn(
                                    "flex items-center justify-between p-2 rounded-lg border transition-colors",
                                    getTop3Background(emp.rank)
                                )}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-8 flex justify-center">
                                        {getRankIcon(emp.rank)}
                                    </div>
                                    <div
                                        className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold"
                                        style={{ backgroundColor: emp.color }}
                                    >
                                        {emp.initial}
                                    </div>
                                    <div>
                                        <div className="font-medium text-sm">{emp.name}</div>
                                        {emp.rank <= 3 && (
                                            <div className="text-xs text-muted-foreground">
                                                {emp.tasks} tasks • {emp.hours.toFixed(1)}h
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {getRankChange(emp)}
                                    <Badge
                                        variant={emp.rank <= 3 ? "default" : "secondary"}
                                        className={cn(
                                            emp.rank === 1 && "bg-yellow-500 hover:bg-yellow-600",
                                            emp.rank === 2 && "bg-gray-400 hover:bg-gray-500",
                                            emp.rank === 3 && "bg-orange-400 hover:bg-orange-500"
                                        )}
                                    >
                                        {getMetricValue(emp)}
                                    </Badge>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
