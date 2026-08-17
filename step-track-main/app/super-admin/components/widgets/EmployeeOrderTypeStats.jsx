"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Bar, Doughnut } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { Tag, Clock, CheckCircle2 } from "lucide-react";

/**
 * EmployeeOrderTypeStats - Shows Order Type breakdown for a specific employee
 * Use in Employee detail view or Reports
 */
export default function EmployeeOrderTypeStats({
    tasks = [],
    employeeId,
    employeeName = "Employee",
    isLoading = false,
    variant = "card" // "card" | "inline"
}) {
    // Calculate stats for this employee
    const stats = React.useMemo(() => {
        const orderTypeStats = {};
        let totalTasks = 0;
        let totalHours = 0;

        tasks.forEach((task) => {
            // Check if this employee is assigned to this task
            const employeeData = task.employee?.find(
                (e) => e.employeeId?._id === employeeId || e.employeeId === employeeId
            );

            if (!employeeData) return;

            totalTasks++;

            // Get order types
            const orderTypes = Array.isArray(task.orderType)
                ? task.orderType
                : task.orderType ? [task.orderType] : ["Unknown"];

            orderTypes.forEach((type) => {
                if (!orderTypeStats[type]) {
                    orderTypeStats[type] = { tasks: 0, hours: 0, completed: 0 };
                }
                orderTypeStats[type].tasks++;

                // Calculate hours
                if (employeeData.workLogs) {
                    employeeData.workLogs.forEach((log) => {
                        const hours = parseFloat(log.hours) || 0;
                        orderTypeStats[type].hours += hours;
                        totalHours += hours;
                    });
                }

                // Check if completed
                if (task.draftingStatus === "Completed" || task.status === "Completed") {
                    orderTypeStats[type].completed++;
                }
            });
        });

        return {
            byType: orderTypeStats,
            totalTasks,
            totalHours: totalHours.toFixed(1),
            types: Object.keys(orderTypeStats),
        };
    }, [tasks, employeeId]);

    // Chart colors
    const colors = [
        "#3B82F6", "#F59E0B", "#10B981", "#8B5CF6",
        "#EC4899", "#14B8A6", "#F97316", "#6366F1"
    ];

    const doughnutData = {
        labels: stats.types,
        datasets: [{
            data: stats.types.map((t) => stats.byType[t].tasks),
            backgroundColor: colors.slice(0, stats.types.length),
            borderWidth: 2,
            borderColor: "#fff",
        }],
    };

    const barData = {
        labels: stats.types,
        datasets: [
            {
                label: "Tasks",
                data: stats.types.map((t) => stats.byType[t].tasks),
                backgroundColor: "rgba(59, 130, 246, 0.7)",
                borderRadius: 4,
            },
            {
                label: "Hours",
                data: stats.types.map((t) => stats.byType[t].hours.toFixed(1)),
                backgroundColor: "rgba(16, 185, 129, 0.7)",
                borderRadius: 4,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { position: "bottom", labels: { font: { size: 11 } } },
        },
    };

    if (isLoading) {
        return (
            <Card>
                <CardHeader className="pb-2">
                    <Skeleton className="h-5 w-48" />
                </CardHeader>
                <CardContent>
                    <Skeleton className="h-[200px] w-full" />
                </CardContent>
            </Card>
        );
    }

    if (stats.totalTasks === 0) {
        return (
            <Card className="border-dashed">
                <CardContent className="py-8 text-center text-gray-400">
                    <Tag className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No task data for {employeeName}</p>
                </CardContent>
            </Card>
        );
    }

    if (variant === "inline") {
        return (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {stats.types.map((type, index) => (
                    <div
                        key={type}
                        className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border"
                        style={{ borderLeftColor: colors[index], borderLeftWidth: 3 }}
                    >
                        <p className="text-xs text-gray-500 mb-1">{type}</p>
                        <div className="flex items-center justify-between">
                            <div>
                                <span className="text-lg font-bold">{stats.byType[type].tasks}</span>
                                <span className="text-xs text-gray-400 ml-1">tasks</span>
                            </div>
                            <Badge variant="outline" className="text-xs">
                                {stats.byType[type].hours.toFixed(1)}h
                            </Badge>
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    return (
        <Card className="border border-gray-200 dark:border-gray-700">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                    <div className="flex items-center gap-2">
                        <Tag className="w-4 h-4 text-blue-500" />
                        Order Type Breakdown
                    </div>
                    <div className="flex gap-3 text-sm font-normal text-gray-500">
                        <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            {stats.totalTasks} tasks
                        </span>
                        <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {stats.totalHours}h
                        </span>
                    </div>
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Doughnut Chart */}
                    <div className="h-[200px] relative">
                        <Doughnut data={doughnutData} options={{ ...chartOptions, cutout: "60%" }} />
                    </div>

                    {/* Bar Chart */}
                    <div className="h-[200px]">
                        <Bar data={barData} options={chartOptions} />
                    </div>
                </div>

                {/* Type Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4">
                    {stats.types.map((type, index) => (
                        <div
                            key={type}
                            className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800 text-center"
                        >
                            <div
                                className="w-3 h-3 rounded-full mx-auto mb-1"
                                style={{ backgroundColor: colors[index] }}
                            />
                            <p className="text-xs font-medium truncate">{type}</p>
                            <p className="text-lg font-bold">{stats.byType[type].tasks}</p>
                            <p className="text-xs text-gray-500">
                                {stats.byType[type].completed} completed
                            </p>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}
