"use client";

import React, { useState, useEffect } from "react";
import { PostCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler,
} from "chart.js";
import { Line, Doughnut, Bar } from "react-chartjs-2";

// Register Chart.js
ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

const ErrorAnalytics = () => {
    const [errorData, setErrorData] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [dateRange, setDateRange] = useState("6months");
    const user = useSelector((state) => state.user.user);

    useEffect(() => {
        fetchErrorAnalytics();
    }, [dateRange]);

    const fetchErrorAnalytics = async () => {
        setIsLoading(true);
        try {
            const response = await PostCall(
                "report/qc/trends",
                { months: dateRange === "6months" ? 6 : 12 },
                user?.token
            );

            if (response?.status === 200) {
                setErrorData(response.data);
            }
        } catch (error) {
            console.error("Error fetching analytics:", error);
        } finally {
            setIsLoading(false);
        }
    };

    // Chart colors
    const chartColors = {
        primary: "rgba(99, 102, 241, 1)",
        primaryLight: "rgba(99, 102, 241, 0.2)",
        danger: "rgba(239, 68, 68, 1)",
        dangerLight: "rgba(239, 68, 68, 0.2)",
        success: "rgba(34, 197, 94, 1)",
        warning: "rgba(245, 158, 11, 1)",
    };

    // Error trend line chart data
    const trendChartData = {
        labels: errorData?.monthlyTrends?.map(m => m.month) || [],
        datasets: [
            {
                label: "Total Errors",
                data: errorData?.monthlyTrends?.map(m => m.totalErrors) || [],
                borderColor: chartColors.danger,
                backgroundColor: chartColors.dangerLight,
                fill: true,
                tension: 0.4,
            },
            {
                label: "Tasks with Errors",
                data: errorData?.monthlyTrends?.map(m => m.tasksWithErrors) || [],
                borderColor: chartColors.primary,
                backgroundColor: chartColors.primaryLight,
                fill: true,
                tension: 0.4,
            },
        ],
    };

    // Error by employee chart
    const employeeChartData = {
        labels: errorData?.topErrorEmployees?.slice(0, 5).map(e => e.name) || [],
        datasets: [
            {
                label: "Errors",
                data: errorData?.topErrorEmployees?.slice(0, 5).map(e => e.totalErrors) || [],
                backgroundColor: [
                    "rgba(239, 68, 68, 0.8)",
                    "rgba(245, 158, 11, 0.8)",
                    "rgba(234, 179, 8, 0.8)",
                    "rgba(132, 204, 22, 0.8)",
                    "rgba(34, 197, 94, 0.8)",
                ],
                borderWidth: 0,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: "top",
                labels: {
                    usePointStyle: true,
                    padding: 15,
                },
            },
        },
        scales: {
            y: {
                beginAtZero: true,
                grid: {
                    color: "rgba(0, 0, 0, 0.05)",
                },
            },
            x: {
                grid: {
                    display: false,
                },
            },
        },
    };

    if (isLoading) {
        return (
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm animate-pulse">
                <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mb-4"></div>
                <div className="h-64 bg-gray-200 dark:bg-gray-700 rounded"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h2 className="text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                            <span>🔍</span> QC Error Analytics
                        </h2>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Track and reduce quality control issues
                        </p>
                    </div>
                    <select
                        value={dateRange}
                        onChange={(e) => setDateRange(e.target.value)}
                        className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-indigo-500"
                    >
                        <option value="6months">Last 6 Months</option>
                        <option value="12months">Last 12 Months</option>
                    </select>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <div className="bg-gradient-to-br from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-800/20 rounded-xl p-4">
                        <div className="text-3xl font-bold text-red-600">
                            {errorData?.summary?.totalErrors || 0}
                        </div>
                        <div className="text-sm text-red-700 dark:text-red-400">Total Errors</div>
                    </div>
                    <div className="bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-800/20 rounded-xl p-4">
                        <div className="text-3xl font-bold text-amber-600">
                            {errorData?.summary?.tasksWithErrors || 0}
                        </div>
                        <div className="text-sm text-amber-700 dark:text-amber-400">Affected Tasks</div>
                    </div>
                    <div className="bg-gradient-to-br from-indigo-50 to-indigo-100 dark:from-indigo-900/20 dark:to-indigo-800/20 rounded-xl p-4">
                        <div className="text-3xl font-bold text-indigo-600">
                            {errorData?.summary?.avgErrorsPerTask?.toFixed(1) || 0}
                        </div>
                        <div className="text-sm text-indigo-700 dark:text-indigo-400">Avg Errors/Task</div>
                    </div>
                    <div className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20 rounded-xl p-4">
                        <div className="text-3xl font-bold text-green-600">
                            {errorData?.summary?.errorRate?.toFixed(1) || 0}%
                        </div>
                        <div className="text-sm text-green-700 dark:text-green-400">Error Rate</div>
                    </div>
                </div>

                {/* Trend Chart */}
                <div className="h-80">
                    <Line data={trendChartData} options={chartOptions} />
                </div>
            </div>

            {/* Employee Error Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm">
                    <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-4">
                        Top Error Contributors
                    </h3>
                    <div className="h-64">
                        <Bar
                            data={employeeChartData}
                            options={{
                                ...chartOptions,
                                indexAxis: 'y',
                                plugins: { legend: { display: false } }
                            }}
                        />
                    </div>
                </div>

                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm">
                    <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-4">
                        Error Categories
                    </h3>
                    <div className="h-64">
                        <Doughnut
                            data={{
                                labels: errorData?.errorCategories?.map(c => c.category) || ['Calculation', 'Drawing', 'Measurement', 'Other'],
                                datasets: [{
                                    data: errorData?.errorCategories?.map(c => c.count) || [30, 25, 20, 25],
                                    backgroundColor: [
                                        'rgba(239, 68, 68, 0.8)',
                                        'rgba(245, 158, 11, 0.8)',
                                        'rgba(59, 130, 246, 0.8)',
                                        'rgba(107, 114, 128, 0.8)',
                                    ],
                                    borderWidth: 0,
                                }],
                            }}
                            options={{
                                ...chartOptions,
                                cutout: '60%',
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Insights */}
            <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-2xl p-6 text-white">
                <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                    <span>💡</span> AI Insights
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
                        <div className="text-sm opacity-90">
                            {errorData?.summary?.totalErrors > 50
                                ? "⚠️ High error volume detected. Consider additional QC training sessions."
                                : "✅ Error rate is within acceptable limits. Keep up the good work!"}
                        </div>
                    </div>
                    <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
                        <div className="text-sm opacity-90">
                            {errorData?.topErrorEmployees?.[0]
                                ? `📊 ${errorData.topErrorEmployees[0].name} may need additional support.`
                                : "📊 No significant error patterns detected."}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ErrorAnalytics;
