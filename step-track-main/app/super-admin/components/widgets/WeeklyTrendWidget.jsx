"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Bar } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { CalendarDays } from "lucide-react";
import { format, subDays, parseISO, startOfDay, startOfWeek, endOfWeek, isWithinInterval } from "date-fns";

/**
 * Weekly Trend Widget
 * Shows tasks created vs completed per week
 */
export default function WeeklyTrendWidget({ tasks = [], completedTasks = [], isLoading = false }) {
    // Calculate weekly trends for last 8 weeks
    const weeklyData = React.useMemo(() => {
        const weeks = 8;
        const data = [];
        const today = new Date();

        for (let i = weeks - 1; i >= 0; i--) {
            const weekStart = startOfWeek(subDays(today, i * 7), { weekStartsOn: 1 });
            const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
            const weekLabel = format(weekStart, "MMM dd");

            // Count tasks created this week
            const created = tasks.filter((task) => {
                if (!task.assignDate) return false;
                const taskDate = parseISO(task.assignDate);
                return isWithinInterval(taskDate, { start: weekStart, end: weekEnd });
            }).length;

            // Count tasks completed this week
            const completed = completedTasks.filter((task) => {
                if (!task.completedAt) return false;
                const compDate = parseISO(task.completedAt);
                return isWithinInterval(compDate, { start: weekStart, end: weekEnd });
            }).length;

            data.push({ week: weekLabel, created, completed });
        }

        return data;
    }, [tasks, completedTasks]);

    const chartData = {
        labels: weeklyData.map((d) => d.week),
        datasets: [
            {
                label: "Created",
                data: weeklyData.map((d) => d.created),
                backgroundColor: "rgba(59, 130, 246, 0.7)",
                borderColor: "rgb(59, 130, 246)",
                borderWidth: 1,
                borderRadius: 4,
            },
            {
                label: "Completed",
                data: weeklyData.map((d) => d.completed),
                backgroundColor: "rgba(16, 185, 129, 0.7)",
                borderColor: "rgb(16, 185, 129)",
                borderWidth: 1,
                borderRadius: 4,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: "bottom",
                labels: {
                    padding: 16,
                    usePointStyle: true,
                    font: { size: 11 },
                },
            },
            tooltip: {
                backgroundColor: "rgba(0, 0, 0, 0.8)",
                padding: 12,
                cornerRadius: 8,
            },
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { font: { size: 10 } },
            },
            y: {
                grid: { color: "rgba(0, 0, 0, 0.05)" },
                beginAtZero: true,
            },
        },
        animation: {
            duration: 800,
            easing: "easeOutQuart",
        },
    };

    if (isLoading) {
        return (
            <Card className="h-full">
                <CardHeader className="pb-2">
                    <Skeleton className="h-5 w-36" />
                </CardHeader>
                <CardContent>
                    <Skeleton className="h-[250px] w-full rounded-lg" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="h-full border border-gray-200 dark:border-gray-700 hover:shadow-lg transition-shadow duration-300">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <CalendarDays className="w-4 h-4 text-cyan-500" />
                    Weekly Trend (8 Weeks)
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="h-[250px]">
                    <Bar data={chartData} options={chartOptions} />
                </div>
            </CardContent>
        </Card>
    );
}
