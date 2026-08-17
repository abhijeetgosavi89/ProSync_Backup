"use client";

import React from 'react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    ArcElement,
    LineElement,
    PointElement,
    Title,
    Tooltip as ChartTooltip,
    Legend,
    Filler,
} from 'chart.js';
import { Bar, Pie, Line, Doughnut } from 'react-chartjs-2';
import { BarChart3 } from "lucide-react";

// Register Chart.js components
ChartJS.register(
    CategoryScale,
    LinearScale,
    BarElement,
    ArcElement,
    LineElement,
    PointElement,
    Title,
    ChartTooltip,
    Legend,
    Filler
);

export function EmptyState({ message }) {
    return (
        <div className="flex flex-col items-center justify-center h-64 text-default-400">
            <BarChart3 className="h-12 w-12 mb-3 opacity-30" />
            <p>{message}</p>
        </div>
    );
}

export function EmployeeChart({ data }) {
    if (!data || data.length === 0) {
        return <EmptyState message="No department data available" />;
    }

    const chartData = {
        labels: data.map(item => item.name),
        datasets: [
            {
                label: 'Male',
                data: data.map(item => item.Male),
                backgroundColor: 'rgba(59, 130, 246, 0.8)',
                borderRadius: 6,
            },
            {
                label: 'Female',
                data: data.map(item => item.Female),
                backgroundColor: 'rgba(236, 72, 153, 0.8)',
                borderRadius: 6,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { position: 'top', labels: { usePointStyle: true, padding: 20 } },
        },
        scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(100, 116, 139, 0.1)' } },
            x: { grid: { display: false } }
        }
    };

    return (
        <div style={{ height: '280px' }}>
            <Bar data={chartData} options={options} />
        </div>
    );
}

export function TaskStatusChart({ data }) {
    if (!data || data.length === 0) {
        return <EmptyState message="No task data available" />;
    }

    const colors = [
        'rgba(34, 197, 94, 0.85)',
        'rgba(59, 130, 246, 0.85)',
        'rgba(245, 158, 11, 0.85)',
        'rgba(239, 68, 68, 0.85)',
        'rgba(139, 92, 246, 0.85)',
        'rgba(6, 182, 212, 0.85)',
    ];

    const chartData = {
        labels: data.map(item => item.status),
        datasets: [{
            data: data.map(item => item.count),
            backgroundColor: colors.slice(0, data.length),
            borderWidth: 0,
            hoverOffset: 10,
        }],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, padding: 15 } },
        },
        cutout: '65%',
    };

    return (
        <div style={{ height: '280px' }}>
            <Doughnut data={chartData} options={options} />
        </div>
    );
}

export function TodayLeaveReport({ data }) {
    const leaveCount = data?.[0]?.todaysLeave || 0;
    const presentCount = Math.max(0, 100 - leaveCount);

    const chartData = {
        labels: ['On Leave', 'Present'],
        datasets: [{
            data: [leaveCount, presentCount],
            backgroundColor: ['rgba(239, 68, 68, 0.8)', 'rgba(34, 197, 94, 0.8)'],
            borderWidth: 0,
        }],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, padding: 15 } },
        },
    };

    return (
        <div style={{ height: '280px' }}>
            <Pie data={chartData} options={options} />
        </div>
    );
}

export function WeeklyTaskProgressChart({ data }) {
    if (!data || data.length === 0) {
        return <EmptyState message="No weekly progress data" />;
    }

    const chartData = {
        labels: data.map(item => item.week),
        datasets: [
            {
                label: 'Completed',
                data: data.map(item => item.completed),
                borderColor: 'rgba(34, 197, 94, 1)',
                backgroundColor: 'rgba(34, 197, 94, 0.1)',
                fill: true,
                tension: 0.4,
            },
            {
                label: 'Assigned',
                data: data.map(item => item.assigned),
                borderColor: 'rgba(59, 130, 246, 1)',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                fill: true,
                tension: 0.4,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { position: 'top', labels: { usePointStyle: true, padding: 20 } },
        },
        scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(100, 116, 139, 0.1)' } },
            x: { grid: { display: false } }
        }
    };

    return (
        <div style={{ height: '280px' }}>
            <Line data={chartData} options={options} />
        </div>
    );
}

export function ErrorTrendsChart({ data }) {
    if (!data || data.length === 0) {
        return <EmptyState message="No error data available" />;
    }

    const chartData = {
        labels: data.map(item => item.week),
        datasets: [{
            label: 'Errors',
            data: data.map(item => item.errors),
            backgroundColor: 'rgba(239, 68, 68, 0.8)',
            borderRadius: 6,
        }],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { position: 'top', labels: { usePointStyle: true, padding: 20 } },
        },
        scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(100, 116, 139, 0.1)' } },
            x: { grid: { display: false } }
        }
    };

    return (
        <div style={{ height: '280px' }}>
            <Bar data={chartData} options={options} />
        </div>
    );
}

export function ClientTaskStats({ data }) {
    if (!data || data.length === 0) {
        return <EmptyState message="No client task data available" />;
    }

    const chartData = {
        labels: data.map(item => item.client),
        datasets: [
            {
                label: 'Active',
                data: data.map(item => item.activeTasks || 0),
                backgroundColor: 'rgba(59, 130, 246, 0.8)',
                borderRadius: 6,
            },
            {
                label: 'Completed',
                data: data.map(item => item.completedTasks || 0),
                backgroundColor: 'rgba(34, 197, 94, 0.8)',
                borderRadius: 6,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { position: 'top', labels: { usePointStyle: true, padding: 20 } },
        },
        scales: {
            y: { beginAtZero: true, stacked: true, grid: { color: 'rgba(100, 116, 139, 0.1)' } },
            x: { stacked: true, grid: { display: false } }
        }
    };

    return (
        <div>
            <div style={{ height: '300px' }}>
                <Bar data={chartData} options={options} />
            </div>

            {/* Stats Table */}
            <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-default-200">
                            <th className="text-left p-2 text-default-500 font-medium">Client</th>
                            <th className="text-center p-2 text-default-500 font-medium">Total</th>
                            <th className="text-center p-2 text-default-500 font-medium">Active</th>
                            <th className="text-center p-2 text-default-500 font-medium">Done</th>
                            <th className="text-center p-2 text-default-500 font-medium">Errors</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.slice(0, 5).map((item, i) => (
                            <tr key={i} className="border-b border-default-100 hover:bg-default-50">
                                <td className="p-2 font-medium text-foreground">{item.client}</td>
                                <td className="p-2 text-center text-foreground">{item.totalTasks || 0}</td>
                                <td className="p-2 text-center text-blue-500">{item.activeTasks || 0}</td>
                                <td className="p-2 text-center text-green-500">{item.completedTasks || 0}</td>
                                <td className="p-2 text-center text-red-500">{item.totalErrors || 0}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
