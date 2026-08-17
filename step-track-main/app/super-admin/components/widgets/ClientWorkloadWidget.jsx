"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Bar } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { Building2 } from "lucide-react";

/**
 * Client Workload Distribution Widget
 * Shows tasks and hours per client
 */
export default function ClientWorkloadWidget({ tasks = [], isLoading = false }) {
    // Calculate workload per client/project
    const workloadData = React.useMemo(() => {
        const clients = {};

        tasks.forEach((task) => {
            const clientName = task.project?.clientName || task.clientName || "Unknown";

            if (!clients[clientName]) {
                clients[clientName] = { tasks: 0, hours: 0 };
            }

            clients[clientName].tasks += 1;

            // Sum hours from employees
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    if (emp.workLogs && Array.isArray(emp.workLogs)) {
                        emp.workLogs.forEach((log) => {
                            clients[clientName].hours += parseFloat(log.hours) || 0;
                        });
                    }
                });
            }
        });

        // Sort by task count and limit to top 8
        return Object.entries(clients)
            .sort((a, b) => b[1].tasks - a[1].tasks)
            .slice(0, 8)
            .map(([name, data]) => ({
                name: name.length > 15 ? name.substring(0, 15) + "..." : name,
                fullName: name,
                tasks: data.tasks,
                hours: data.hours.toFixed(1),
            }));
    }, [tasks]);

    const chartData = {
        labels: workloadData.map((d) => d.name),
        datasets: [
            {
                label: "Tasks",
                data: workloadData.map((d) => d.tasks),
                backgroundColor: "rgba(59, 130, 246, 0.7)",
                borderColor: "rgb(59, 130, 246)",
                borderWidth: 1,
                borderRadius: 4,
                yAxisID: "y",
            },
            {
                label: "Hours",
                data: workloadData.map((d) => d.hours),
                backgroundColor: "rgba(16, 185, 129, 0.7)",
                borderColor: "rgb(16, 185, 129)",
                borderWidth: 1,
                borderRadius: 4,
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
                callbacks: {
                    title: (context) => {
                        const index = context[0].dataIndex;
                        return workloadData[index]?.fullName || "";
                    },
                },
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
                    text: "Tasks",
                    font: { size: 11 },
                },
            },
            y1: {
                type: "linear",
                position: "right",
                grid: { display: false },
                title: {
                    display: true,
                    text: "Hours",
                    font: { size: 11 },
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
                    <Skeleton className="h-5 w-48" />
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
                    <Building2 className="w-4 h-4 text-indigo-500" />
                    Client Workload Distribution
                </CardTitle>
            </CardHeader>
            <CardContent>
                {workloadData.length > 0 ? (
                    <div className="h-[280px]">
                        <Bar data={chartData} options={chartOptions} />
                    </div>
                ) : (
                    <div className="h-[280px] flex items-center justify-center text-gray-400">
                        No client data available
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
