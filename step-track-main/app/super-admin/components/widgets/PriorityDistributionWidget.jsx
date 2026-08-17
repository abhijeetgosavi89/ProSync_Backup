"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Pie } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { Flag } from "lucide-react";

/**
 * Priority Distribution Widget
 * Shows task distribution by priority
 */
export default function PriorityDistributionWidget({ tasks = [], isLoading = false }) {
    // Calculate priority distribution
    const priorityData = React.useMemo(() => {
        const counts = { High: 0, Normal: 0, Low: 0 };

        tasks.forEach((task) => {
            const priority = task.priority || "Moderate";
            if (counts.hasOwnProperty(priority)) {
                counts[priority]++;
            } else {
                counts["Normal"]++;
            }
        });

        return counts;
    }, [tasks]);

    const labels = Object.keys(priorityData);
    const values = Object.values(priorityData);
    const total = values.reduce((a, b) => a + b, 0);

    const colors = {
        High: "#EF4444",
        Normal: "#F59E0B",
        Low: "#10B981",
    };

    const chartData = {
        labels,
        datasets: [
            {
                data: values,
                backgroundColor: labels.map((l) => colors[l]),
                borderWidth: 2,
                borderColor: "#fff",
                hoverOffset: 8,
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
                    pointStyle: "circle",
                    font: { size: 12 },
                },
            },
            tooltip: {
                backgroundColor: "rgba(0, 0, 0, 0.8)",
                padding: 12,
                cornerRadius: 8,
                callbacks: {
                    label: (context) => {
                        const value = context.raw;
                        const pct = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                        return ` ${context.label}: ${value} (${pct}%)`;
                    },
                },
            },
        },
        animation: {
            animateRotate: true,
            duration: 800,
        },
    };

    if (isLoading) {
        return (
            <Card className="h-full">
                <CardHeader className="pb-2">
                    <Skeleton className="h-5 w-40" />
                </CardHeader>
                <CardContent>
                    <Skeleton className="h-[200px] w-full rounded-lg" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="h-full border border-gray-200 dark:border-gray-700 hover:shadow-lg transition-shadow duration-300">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <Flag className="w-4 h-4 text-amber-500" />
                    Priority Distribution
                </CardTitle>
            </CardHeader>
            <CardContent>
                {total > 0 ? (
                    <div className="h-[200px]">
                        <Pie data={chartData} options={chartOptions} />
                    </div>
                ) : (
                    <div className="h-[200px] flex items-center justify-center text-gray-400">
                        No data available
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
