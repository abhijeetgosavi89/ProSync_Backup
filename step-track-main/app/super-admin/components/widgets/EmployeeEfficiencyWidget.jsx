"use client";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Bar } from "react-chartjs-2";
import "./chartRegistration"; // Register Chart.js elements
import { Users } from "lucide-react";

/**
 * Employee Efficiency Widget
 * Shows hours vs tasks completed per employee
 */
export default function EmployeeEfficiencyWidget({ tasks = [], isLoading = false }) {
    // Calculate efficiency per employee
    const efficiencyData = React.useMemo(() => {
        const employees = {};

        tasks.forEach((task) => {
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    const name = emp.employeeId?.name || emp.name || "Unknown";
                    const empId = emp.employeeId?._id || emp._id || name;

                    if (!employees[empId]) {
                        employees[empId] = { name, tasks: 0, hours: 0 };
                    }

                    employees[empId].tasks += 1;

                    if (emp.workLogs && Array.isArray(emp.workLogs)) {
                        emp.workLogs.forEach((log) => {
                            employees[empId].hours += parseFloat(log.hours) || 0;
                        });
                    }
                });
            }
        });

        // Sort by tasks and limit to top 10
        return Object.values(employees)
            .sort((a, b) => b.tasks - a.tasks)
            .slice(0, 10)
            .map((emp) => ({
                ...emp,
                name: emp.name.length > 12 ? emp.name.substring(0, 12) + "..." : emp.name,
                efficiency: emp.tasks > 0 ? (emp.hours / emp.tasks).toFixed(1) : 0,
            }));
    }, [tasks]);

    const chartData = {
        labels: efficiencyData.map((e) => e.name),
        datasets: [
            {
                label: "Tasks",
                data: efficiencyData.map((e) => e.tasks),
                backgroundColor: "rgba(99, 102, 241, 0.7)",
                borderColor: "rgb(99, 102, 241)",
                borderWidth: 1,
                borderRadius: 4,
                yAxisID: "y",
            },
            {
                label: "Avg Hours/Task",
                data: efficiencyData.map((e) => e.efficiency),
                backgroundColor: "rgba(236, 72, 153, 0.7)",
                borderColor: "rgb(236, 72, 153)",
                borderWidth: 1,
                borderRadius: 4,
                yAxisID: "y1",
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: "y", // Horizontal bar chart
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
                grid: { color: "rgba(0, 0, 0, 0.05)" },
            },
            y: {
                grid: { display: false },
                ticks: { font: { size: 10 } },
            },
            y1: {
                position: "right",
                grid: { display: false },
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
                    <Skeleton className="h-[300px] w-full rounded-lg" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="h-full border border-gray-200 dark:border-gray-700 hover:shadow-lg transition-shadow duration-300">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <Users className="w-4 h-4 text-indigo-500" />
                    Employee Efficiency
                </CardTitle>
            </CardHeader>
            <CardContent>
                {efficiencyData.length > 0 ? (
                    <div className="h-[300px]">
                        <Bar data={chartData} options={chartOptions} />
                    </div>
                ) : (
                    <div className="h-[300px] flex items-center justify-center text-gray-400">
                        No employee data available
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
