"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Doughnut } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { GitBranch } from "lucide-react";

/**
 * Status Pipeline Widget (Funnel)
 * Shows task distribution by status
 */
export default function StatusPipelineWidget({ tasks = [], isLoading = false }) {
    // Calculate status distribution
    const statusData = React.useMemo(() => {
        const counts = {
            "Pending": 0,
            "In Progress": 0,
            "On Hold": 0,
            "Completed": 0,
        };

        tasks.forEach((task) => {
            const status = task.draftingStatus || task.status || "Pending";
            if (counts.hasOwnProperty(status)) {
                counts[status]++;
            } else {
                // Map unknown statuses
                if (status.toLowerCase().includes("progress")) counts["In Progress"]++;
                else if (status.toLowerCase().includes("hold")) counts["On Hold"]++;
                else if (status.toLowerCase().includes("complet")) counts["Completed"]++;
                else counts["Pending"]++;
            }
        });

        return counts;
    }, [tasks]);

    const labels = Object.keys(statusData);
    const values = Object.values(statusData);
    const total = values.reduce((a, b) => a + b, 0);

    // Status colors
    const colors = {
        "Pending": "#F59E0B",
        "In Progress": "#3B82F6",
        "On Hold": "#EF4444",
        "Completed": "#10B981",
    };

    const chartData = {
        labels,
        datasets: [
            {
                data: values,
                backgroundColor: labels.map((l) => colors[l] || "#6B7280"),
                borderWidth: 0,
                hoverOffset: 8,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "55%",
        plugins: {
            legend: {
                display: false,
            },
            tooltip: {
                backgroundColor: "rgba(0, 0, 0, 0.8)",
                padding: 12,
                cornerRadius: 8,
                callbacks: {
                    label: (context) => {
                        const value = context.raw;
                        const pct = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                        return ` ${value} tasks (${pct}%)`;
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
                    <Skeleton className="h-5 w-36" />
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
                    <GitBranch className="w-4 h-4 text-purple-500" />
                    Status Pipeline
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="flex gap-4">
                    {/* Chart */}
                    <div className="h-[180px] w-[180px] relative flex-shrink-0">
                        <Doughnut data={chartData} options={chartOptions} />
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="text-center">
                                <p className="text-2xl font-bold">{total}</p>
                                <p className="text-xs text-gray-500">Total</p>
                            </div>
                        </div>
                    </div>

                    {/* Legend with counts */}
                    <div className="flex flex-col justify-center gap-2 flex-1">
                        {labels.map((label, i) => (
                            <div key={label} className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div
                                        className="w-3 h-3 rounded-full"
                                        style={{ backgroundColor: colors[label] }}
                                    />
                                    <span className="text-sm text-gray-600 dark:text-gray-400">{label}</span>
                                </div>
                                <span className="text-sm font-semibold">{values[i]}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
