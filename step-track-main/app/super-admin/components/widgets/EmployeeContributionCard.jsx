"use client";
import React, { useMemo, useState } from "react";
import {
    Trophy,
    Medal,
    Star,
    TrendingUp,
    TrendingDown,
    Clock,
    CheckCircle,
    Award,
    Users,
    Crown,
    Target,
    ChevronRight,
} from "lucide-react";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { checkEarnedBadges, DEFAULT_BADGES } from "@/hooks/useContributionPoints";

const ICONS = {
    Trophy,
    Medal,
    Star,
    Award,
    Users,
    Crown,
    Target,
    TrendingUp,
};

/**
 * EmployeeContributionCard - Shows contribution stats for dashboard
 * Displays points, badges, and rankings for top employees
 */
export default function EmployeeContributionCard({
    tasks = [],
    employees = [],
    isLoading = false,
    showTopN = 5,
    variant = "card", // "card" | "compact"
}) {
    const [selectedEmployee, setSelectedEmployee] = useState(null);
    const [detailsOpen, setDetailsOpen] = useState(false);

    // Calculate employee stats from tasks
    const employeeStats = useMemo(() => {
        const statsMap = {};

        // Initialize stats for all employees
        employees.forEach((emp) => {
            const empId = emp._id || emp.id;
            if (!empId) return;

            statsMap[empId] = {
                _id: empId,
                name: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "Unknown",
                initial: emp.initial || emp.initials || (emp.name || emp.firstName || "U").charAt(0).toUpperCase(),
                color: emp.color || "#6B7280",
                totalPoints: 0,
                totalTasks: 0,
                totalHours: 0,
                totalOTHours: 0,
                totalExtraHours: 0,
                zeroErrorTasks: 0,
                earlyDeliveries: 0,
                lateDeliveries: 0,
                breakdown: {
                    completion: 0,
                    overtime: 0,
                    quality: 0,
                    delivery: 0,
                    penalty: 0,
                    bonus: 0,
                },
            };
        });

        // Accumulate stats from tasks
        tasks.forEach((task) => {
            const taskEmployees = task.employee || [];

            taskEmployees.forEach((emp) => {
                const empId = emp._id || emp.id;
                if (!empId || !statsMap[empId]) return;

                // Count task
                statsMap[empId].totalTasks += 1;

                // Calculate hours
                const hours = (emp.workLogs || []).reduce((sum, log) => sum + (parseFloat(log.hours) || 0), 0);
                const qcHours = (emp.workLogs || []).reduce((sum, log) => sum + (parseFloat(log.qcHours) || 0), 0);
                statsMap[empId].totalHours += hours + qcHours;

                // Base task completion points
                const taskCompletePoints = 10;
                statsMap[empId].totalPoints += taskCompletePoints;
                statsMap[empId].breakdown.completion += taskCompletePoints;

                // Zero errors bonus
                if ((emp.employeeErrors || []).length === 0) {
                    statsMap[empId].zeroErrorTasks += 1;
                    statsMap[empId].totalPoints += 5;
                    statsMap[empId].breakdown.quality += 5;
                }

                // OT from extra hours tracking
                if (task.extraHoursData) {
                    Object.values(task.extraHoursData).forEach((data) => {
                        if (data.otHours > 0) {
                            const otPoints = Math.floor(data.otHours) * 5;
                            statsMap[empId].totalOTHours += data.otHours;
                            statsMap[empId].totalPoints += otPoints;
                            statsMap[empId].breakdown.overtime += otPoints;
                        }
                        if (data.extraHours > 0) {
                            const extraPenalty = Math.floor(data.extraHours) * -2;
                            statsMap[empId].totalExtraHours += data.extraHours;
                            statsMap[empId].totalPoints += extraPenalty;
                            statsMap[empId].breakdown.penalty += Math.abs(extraPenalty);
                        }
                    });
                }

                // On-time delivery bonus
                if (task.dueDateByClient && task.completedAt) {
                    const isOnTime = new Date(task.completedAt) <= new Date(task.dueDateByClient);
                    if (isOnTime) {
                        statsMap[empId].totalPoints += 3;
                        statsMap[empId].earlyDeliveries += 1;
                        statsMap[empId].breakdown.delivery += 3;
                    } else {
                        statsMap[empId].totalPoints -= 3;
                        statsMap[empId].lateDeliveries += 1;
                    }
                }

                // Difficulty bonus
                if (task.difficultyLevel === "Complex") {
                    statsMap[empId].totalPoints += 5;
                    statsMap[empId].breakdown.bonus += 5;
                }
            });
        });

        // Convert to array and sort by points
        return Object.values(statsMap)
            .sort((a, b) => b.totalPoints - a.totalPoints)
            .map((emp, idx) => ({
                ...emp,
                rank: idx + 1,
                badges: checkEarnedBadges(emp, DEFAULT_BADGES),
            }));
    }, [tasks, employees]);

    const topEmployees = employeeStats.slice(0, showTopN);
    const totalTeamPoints = employeeStats.reduce((sum, emp) => sum + emp.totalPoints, 0);
    const averagePoints = employeeStats.length > 0 ? Math.round(totalTeamPoints / employeeStats.length) : 0;

    const openEmployeeDetails = (emp) => {
        setSelectedEmployee(emp);
        setDetailsOpen(true);
    };

    const getRankBadge = (rank) => {
        if (rank === 1) return { color: "#FFD700", label: "🥇" };
        if (rank === 2) return { color: "#C0C0C0", label: "🥈" };
        if (rank === 3) return { color: "#CD7F32", label: "🥉" };
        return { color: "#6B7280", label: `#${rank}` };
    };

    if (variant === "compact") {
        return (
            <Card className="h-full">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-yellow-500" />
                        Top Contributors
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="space-y-2">
                        {topEmployees.slice(0, 3).map((emp) => (
                            <div
                                key={emp._id}
                                className="flex items-center justify-between p-2 rounded-lg bg-muted/50"
                            >
                                <div className="flex items-center gap-2">
                                    <span>{getRankBadge(emp.rank).label}</span>
                                    <div
                                        className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs"
                                        style={{ backgroundColor: emp.color }}
                                    >
                                        {emp.initial}
                                    </div>
                                    <span className="text-sm font-medium truncate max-w-[80px]">
                                        {emp.name.split(" ")[0]}
                                    </span>
                                </div>
                                <Badge variant="secondary">{emp.totalPoints} pts</Badge>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <>
            <Card className="h-full">
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2">
                                <Trophy className="w-5 h-5 text-yellow-500" />
                                Employee Contributions
                            </CardTitle>
                            <CardDescription>Points, badges, and rankings</CardDescription>
                        </div>
                        <div className="text-right">
                            <div className="text-2xl font-bold">{totalTeamPoints}</div>
                            <div className="text-xs text-muted-foreground">Team Total</div>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Overview Stats */}
                    <div className="grid grid-cols-3 gap-3">
                        <div className="text-center p-3 bg-muted/50 rounded-lg">
                            <div className="text-lg font-bold text-green-500">{averagePoints}</div>
                            <div className="text-xs text-muted-foreground">Avg Points</div>
                        </div>
                        <div className="text-center p-3 bg-muted/50 rounded-lg">
                            <div className="text-lg font-bold text-blue-500">
                                {employeeStats.reduce((sum, e) => sum + e.totalTasks, 0)}
                            </div>
                            <div className="text-xs text-muted-foreground">Total Tasks</div>
                        </div>
                        <div className="text-center p-3 bg-muted/50 rounded-lg">
                            <div className="text-lg font-bold text-purple-500">
                                {employeeStats.reduce((sum, e) => sum + e.badges.length, 0)}
                            </div>
                            <div className="text-xs text-muted-foreground">Badges Earned</div>
                        </div>
                    </div>

                    {/* Leaderboard */}
                    <div className="space-y-2">
                        <h4 className="text-sm font-semibold flex items-center gap-2">
                            <Medal className="w-4 h-4" /> Top Performers
                        </h4>
                        {topEmployees.length === 0 ? (
                            <div className="text-center py-6 text-muted-foreground">
                                No employee data available
                            </div>
                        ) : (
                            topEmployees.map((emp) => (
                                <div
                                    key={emp._id}
                                    className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 cursor-pointer transition-colors"
                                    onClick={() => openEmployeeDetails(emp)}
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="text-xl w-8 text-center">
                                            {getRankBadge(emp.rank).label}
                                        </span>
                                        <div
                                            className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold"
                                            style={{ backgroundColor: emp.color }}
                                        >
                                            {emp.initial}
                                        </div>
                                        <div>
                                            <div className="font-medium">{emp.name}</div>
                                            <div className="text-xs text-muted-foreground">
                                                {emp.totalTasks} tasks • {emp.totalHours.toFixed(1)}h
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {emp.badges.slice(0, 2).map((badge) => (
                                            <TooltipProvider key={badge._id}>
                                                <Tooltip>
                                                    <TooltipTrigger>
                                                        <div
                                                            className="w-6 h-6 rounded-full flex items-center justify-center"
                                                            style={{ backgroundColor: `${badge.color}30` }}
                                                        >
                                                            <Medal className="w-3 h-3" style={{ color: badge.color }} />
                                                        </div>
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <p className="font-semibold">{badge.name}</p>
                                                        <p className="text-xs">{badge.description}</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        ))}
                                        <div className="text-right">
                                            <div className="font-bold text-green-600">{emp.totalPoints}</div>
                                            <div className="text-xs text-muted-foreground">points</div>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Employee Details Modal */}
            <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-3">
                            {selectedEmployee && (
                                <>
                                    <div
                                        className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                                        style={{ backgroundColor: selectedEmployee.color }}
                                    >
                                        {selectedEmployee.initial}
                                    </div>
                                    {selectedEmployee.name}
                                </>
                            )}
                        </DialogTitle>
                    </DialogHeader>
                    {selectedEmployee && (
                        <div className="space-y-4">
                            {/* Points Breakdown */}
                            <div className="text-center p-4 bg-gradient-to-br from-yellow-50 to-orange-50 dark:from-yellow-950/30 dark:to-orange-950/30 rounded-lg">
                                <div className="text-3xl font-bold text-yellow-600">
                                    {selectedEmployee.totalPoints}
                                </div>
                                <div className="text-sm text-muted-foreground">Total Points</div>
                                <Badge className="mt-2">Rank #{selectedEmployee.rank}</Badge>
                            </div>

                            {/* Stats Grid */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 bg-muted/50 rounded-lg">
                                    <div className="flex items-center gap-2 text-blue-500">
                                        <CheckCircle className="w-4 h-4" />
                                        <span className="font-bold">{selectedEmployee.totalTasks}</span>
                                    </div>
                                    <div className="text-xs text-muted-foreground">Tasks Completed</div>
                                </div>
                                <div className="p-3 bg-muted/50 rounded-lg">
                                    <div className="flex items-center gap-2 text-green-500">
                                        <Clock className="w-4 h-4" />
                                        <span className="font-bold">{selectedEmployee.totalHours.toFixed(1)}h</span>
                                    </div>
                                    <div className="text-xs text-muted-foreground">Hours Logged</div>
                                </div>
                                <div className="p-3 bg-muted/50 rounded-lg">
                                    <div className="flex items-center gap-2 text-orange-500">
                                        <TrendingUp className="w-4 h-4" />
                                        <span className="font-bold">{selectedEmployee.totalOTHours.toFixed(1)}h</span>
                                    </div>
                                    <div className="text-xs text-muted-foreground">OT Hours</div>
                                </div>
                                <div className="p-3 bg-muted/50 rounded-lg">
                                    <div className="flex items-center gap-2 text-purple-500">
                                        <Star className="w-4 h-4" />
                                        <span className="font-bold">{selectedEmployee.zeroErrorTasks}</span>
                                    </div>
                                    <div className="text-xs text-muted-foreground">Zero Error Tasks</div>
                                </div>
                            </div>

                            {/* Badges */}
                            {selectedEmployee.badges.length > 0 && (
                                <div>
                                    <h4 className="text-sm font-semibold mb-2">Earned Badges</h4>
                                    <div className="flex flex-wrap gap-2">
                                        {selectedEmployee.badges.map((badge) => {
                                            const IconComponent = ICONS[badge.icon] || Medal;
                                            return (
                                                <div
                                                    key={badge._id}
                                                    className="flex items-center gap-2 px-3 py-1.5 rounded-full border"
                                                    style={{ borderColor: badge.color }}
                                                >
                                                    <IconComponent className="w-4 h-4" style={{ color: badge.color }} />
                                                    <span className="text-sm font-medium">{badge.name}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Points Breakdown */}
                            <div>
                                <h4 className="text-sm font-semibold mb-2">Points Breakdown</h4>
                                <div className="space-y-2">
                                    {Object.entries(selectedEmployee.breakdown)
                                        .filter(([_, pts]) => pts > 0)
                                        .map(([category, pts]) => (
                                            <div key={category} className="flex justify-between items-center">
                                                <span className="text-sm capitalize">{category}</span>
                                                <span className={cn(
                                                    "font-medium",
                                                    category === "penalty" ? "text-red-500" : "text-green-500"
                                                )}>
                                                    {category === "penalty" ? "-" : "+"}{pts}
                                                </span>
                                            </div>
                                        ))}
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
