"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Bar } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { AlertCircle } from "lucide-react";

/**
 * Error Frequency Widget (Pareto Chart)
 * Shows most frequent error categories
 */
export default function ErrorFrequencyWidget({ errors = [], isLoading = false }) {
    // Calculate error frequency by type
    const errorData = React.useMemo(() => {
        const counts = {};
        errors.forEach((error) => {
            const type = error.errorTypeId || error.type || "Unknown";
            counts[type] = (counts[type] || 0) + 1;
        });

        // Sort by frequency (descending) and limit to top 8
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8);
    }, [errors]);

    const labels = errorData.map(([type]) => type);
    const values = errorData.map(([, count]) => count);
    const total = values.reduce((a, b) => a + b, 0);

    // Calculate cumulative percentage for Pareto line
    let cumulative = 0;
    const cumulativePercentages = values.map((val) => {
        cumulative += val;
        return total > 0 ? (cumulative / total) * 100 : 0;
    });

    const chartData = {
        labels,
        datasets: [
            {
                type: "bar",
                label: "Error Count",
                data: values,
                backgroundColor: "rgba(239, 68, 68, 0.7)",
                borderColor: "rgb(239, 68, 68)",
                borderWidth: 1,
                borderRadius: 4,
                yAxisID: "y",
            },
            {
                type: "line",
                label: "Cumulative %",
                data: cumulativePercentages,
                borderColor: "rgb(59, 130, 246)",
                backgroundColor: "rgba(59, 130, 246, 0.1)",
                borderWidth: 2,
                pointRadius: 4,
                pointBackgroundColor: "rgb(59, 130, 246)",
                tension: 0.3,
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
                ticks: {
                    maxRotation: 45,
                    minRotation: 45,
                    font: { size: 10 },
                },
            },
            y: {
                type: "linear",
                position: "left",
                grid: { color: "rgba(0, 0, 0, 0.05)" },
                title: {
                    display: true,
                    text: "Count",
                    font: { size: 11 },
                },
            },
            y1: {
                type: "linear",
                position: "right",
                min: 0,
                max: 100,
                grid: { display: false },
                title: {
                    display: true,
                    text: "Cumulative %",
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
                    <AlertCircle className="w-4 h-4 text-red-500" />
                    Error Frequency (Pareto)
                </CardTitle>
            </CardHeader>
            <CardContent>
                {labels.length > 0 ? (
                    <div className="h-[280px]">
                        <Bar data={chartData} options={chartOptions} />
                    </div>
                ) : (
                    <div className="h-[280px] flex items-center justify-center text-gray-400">
                        <div className="text-center">
                            <AlertCircle className="w-12 h-12 mx-auto mb-2 opacity-30" />
                            <p>No error data available</p>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
