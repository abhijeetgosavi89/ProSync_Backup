"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Line } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { TrendingUp } from "lucide-react";
import { format, subDays, parseISO, startOfDay } from "date-fns";

/**
 * Quality Trends Widget
 * Shows Error Rate vs Total Tasks over time
 */
export default function QualityTrendsWidget({ tasks = [], errors = [], isLoading = false }) {
    // Calculate daily trends for last 14 days
    const trendData = React.useMemo(() => {
        const days = 14;
        const data = [];
        const today = startOfDay(new Date());

        for (let i = days - 1; i >= 0; i--) {
            const date = subDays(today, i);
            const dateStr = format(date, "yyyy-MM-dd");
            const displayDate = format(date, "MMM dd");

            // Count tasks created on this date
            const tasksOnDate = tasks.filter((task) => {
                if (!task.assignDate) return false;
                const taskDate = format(parseISO(task.assignDate), "yyyy-MM-dd");
                return taskDate === dateStr;
            }).length;

            // Count errors on this date
            const errorsOnDate = errors.filter((error) => {
                if (!error.createdAt) return false;
                const errorDate = format(parseISO(error.createdAt), "yyyy-MM-dd");
                return errorDate === dateStr;
            }).length;

            // Error rate = (errors / tasks) * 100
            const errorRate = tasksOnDate > 0 ? (errorsOnDate / tasksOnDate) * 100 : 0;

            data.push({
                date: displayDate,
                tasks: tasksOnDate,
                errors: errorsOnDate,
                errorRate: errorRate.toFixed(1),
            });
        }

        return data;
    }, [tasks, errors]);

    const chartData = {
        labels: trendData.map((d) => d.date),
        datasets: [
            {
                label: "Tasks",
                data: trendData.map((d) => d.tasks),
                borderColor: "rgb(59, 130, 246)",
                backgroundColor: "rgba(59, 130, 246, 0.1)",
                fill: true,
                tension: 0.4,
                yAxisID: "y",
            },
            {
                label: "Error Rate %",
                data: trendData.map((d) => d.errorRate),
                borderColor: "rgb(239, 68, 68)",
                backgroundColor: "rgba(239, 68, 68, 0.1)",
                borderDash: [5, 5],
                tension: 0.4,
                yAxisID: "y1",
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
            mode: "index",
            intersect: false,
        },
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
                type: "linear",
                position: "left",
                grid: { color: "rgba(0, 0, 0, 0.05)" },
                title: {
                    display: true,
                    text: "Tasks",
                    font: { size: 11 },
                },
            },
            y1: {
                type: "linear",
                position: "right",
                min: 0,
                grid: { display: false },
                title: {
                    display: true,
                    text: "Error Rate %",
                    font: { size: 11 },
                },
                ticks: {
                    callback: (value) => `${value}%`,
                },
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
                    <Skeleton className="h-5 w-40" />
                </CardHeader>
                <CardContent>
                    <Skeleton className="h-[280px] w-full rounded-lg" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="h-full border border-gray-200 dark:border-gray-700 hover:shadow-lg transition-shadow duration-300">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <TrendingUp className="w-4 h-4 text-green-500" />
                    Quality Trends (14 Days)
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="h-[280px]">
                    <Line data={chartData} options={chartOptions} />
                </div>
            </CardContent>
        </Card>
    );
}
