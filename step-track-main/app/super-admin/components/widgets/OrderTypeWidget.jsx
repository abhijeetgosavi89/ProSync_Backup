"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Doughnut } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { Tag } from "lucide-react";

/**
 * Order Type Distribution Widget
 * Shows a doughnut chart of tasks by order type
 */
export default function OrderTypeWidget({ tasks = [], isLoading = false }) {
    // Calculate order type distribution
    const orderTypeData = React.useMemo(() => {
        const counts = {};
        tasks.forEach((task) => {
            const types = Array.isArray(task.orderType) ? task.orderType : [task.orderType];
            types.forEach((type) => {
                if (type) {
                    counts[type] = (counts[type] || 0) + 1;
                }
            });
        });
        return counts;
    }, [tasks]);

    const labels = Object.keys(orderTypeData);
    const values = Object.values(orderTypeData);
    const total = values.reduce((a, b) => a + b, 0);

    // Professional color palette
    const colors = [
        "#3B82F6", // Blue - Takeoff
        "#F59E0B", // Amber - Correction
        "#10B981", // Emerald - Submission
        "#8B5CF6", // Purple - Shop Drawing
        "#EC4899", // Pink
        "#14B8A6", // Teal
        "#F97316", // Orange
        "#6366F1", // Indigo
    ];

    const chartData = {
        labels,
        datasets: [
            {
                data: values,
                backgroundColor: colors.slice(0, labels.length),
                borderColor: colors.slice(0, labels.length).map((c) => c),
                borderWidth: 2,
                hoverOffset: 8,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "65%",
        plugins: {
            legend: {
                position: "bottom",
                labels: {
                    padding: 16,
                    usePointStyle: true,
                    pointStyle: "circle",
                    font: { size: 12, family: "Inter, sans-serif" },
                },
            },
            tooltip: {
                backgroundColor: "rgba(0, 0, 0, 0.8)",
                padding: 12,
                cornerRadius: 8,
                titleFont: { size: 14, weight: "bold" },
                bodyFont: { size: 13 },
                callbacks: {
                    label: (context) => {
                        const value = context.raw;
                        const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                        return ` ${context.label}: ${value} (${percentage}%)`;
                    },
                },
            },
        },
        animation: {
            animateRotate: true,
            animateScale: true,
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
                    <Skeleton className="h-[250px] w-full rounded-lg" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="h-full border border-gray-200 dark:border-gray-700 hover:shadow-lg transition-shadow duration-300">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <Tag className="w-4 h-4 text-blue-500" />
                    Order Type Distribution
                </CardTitle>
            </CardHeader>
            <CardContent>
                {labels.length > 0 ? (
                    <div className="h-[250px] relative">
                        <Doughnut data={chartData} options={chartOptions} />
                        {/* Center text */}
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="text-center">
                                <p className="text-3xl font-bold text-gray-900 dark:text-white">{total}</p>
                                <p className="text-xs text-gray-500">Total Tasks</p>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="h-[250px] flex items-center justify-center text-gray-400">
                        No data available
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
