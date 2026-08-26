"use client";

import React, { useState, useEffect } from "react";
import { GetCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

const WorkloadDashboard = () => {
    const [summary, setSummary] = useState({
        overloaded: 0,
        balanced: 0,
        underutilized: 0,
        onLeave: 0,
    });
    const [isLoading, setIsLoading] = useState(true);
    const user = useSelector((state) => state.user);

    useEffect(() => {
        fetchWorkloadSummary();
    }, []);

    const fetchWorkloadSummary = async () => {
        setIsLoading(true);
        try {
            const response = await GetCall("api/ai/workload-summary", {}, user?.token);
            if (response?.status === 200) {
                setSummary(response.data.data);
            }
        } catch (error) {
            console.error("Workload fetch error:", error);
        } finally {
            setIsLoading(false);
        }
    };

    const total = summary.overloaded + summary.balanced + summary.underutilized + summary.onLeave;

    const stats = [
        {
            label: "Overloaded",
            value: summary.overloaded,
            color: "bg-red-500",
            bgColor: "bg-red-50 dark:bg-red-900/20",
            textColor: "text-red-600 dark:text-red-400",
            icon: "🔥",
            description: "5+ active tasks",
        },
        {
            label: "Balanced",
            value: summary.balanced,
            color: "bg-green-500",
            bgColor: "bg-green-50 dark:bg-green-900/20",
            textColor: "text-green-600 dark:text-green-400",
            icon: "✅",
            description: "2-4 active tasks",
        },
        {
            label: "Underutilized",
            value: summary.underutilized,
            color: "bg-yellow-500",
            bgColor: "bg-yellow-50 dark:bg-yellow-900/20",
            textColor: "text-yellow-600 dark:text-yellow-400",
            icon: "💤",
            description: "0-1 active tasks",
        },
        {
            label: "On Leave",
            value: summary.onLeave,
            color: "bg-gray-400",
            bgColor: "bg-gray-50 dark:bg-gray-900/20",
            textColor: "text-gray-600 dark:text-gray-400",
            icon: "🏖️",
            description: "Currently away",
        },
    ];

    if (isLoading) {
        return (
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
                <div className="animate-pulse">
                    <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mb-4"></div>
                    <div className="grid grid-cols-4 gap-4">
                        {[1, 2, 3, 4].map((i) => (
                            <div key={i} className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl"></div>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-200 dark:border-gray-700">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h2 className="text-lg font-semibold text-gray-800 dark:text-white flex items-center gap-2">
                        <span>⚖️</span> Team Workload
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        {total} team members
                    </p>
                </div>
                <button
                    onClick={fetchWorkloadSummary}
                    className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                    title="Refresh"
                >
                    <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                </button>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {stats.map((stat) => (
                    <div
                        key={stat.label}
                        className={`${stat.bgColor} rounded-xl p-4 transition-transform hover:scale-105`}
                    >
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-2xl">{stat.icon}</span>
                            <span className={`text-2xl font-bold ${stat.textColor}`}>
                                {stat.value}
                            </span>
                        </div>
                        <h3 className={`font-medium ${stat.textColor}`}>{stat.label}</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {stat.description}
                        </p>
                    </div>
                ))}
            </div>

            {/* Progress Bar */}
            <div className="mt-6">
                <div className="flex h-3 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-700">
                    {stats.map((stat) => (
                        stat.value > 0 && (
                            <div
                                key={stat.label}
                                className={`${stat.color} transition-all duration-500`}
                                style={{ width: `${(stat.value / total) * 100}%` }}
                                title={`${stat.label}: ${stat.value}`}
                            ></div>
                        )
                    ))}
                </div>
                <div className="flex justify-between mt-2 text-xs text-gray-500">
                    <span>Distribution across team</span>
                    <span>{total} total</span>
                </div>
            </div>

            {/* Insights */}
            {summary.overloaded > 0 && (
                <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                    <p className="text-sm text-red-700 dark:text-red-300">
                        ⚠️ <strong>{summary.overloaded}</strong> employee{summary.overloaded > 1 ? "s are" : " is"} overloaded.
                        Consider redistributing tasks.
                    </p>
                </div>
            )}

            {summary.underutilized > summary.balanced && (
                <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                    <p className="text-sm text-yellow-700 dark:text-yellow-300">
                        💡 <strong>{summary.underutilized}</strong> employee{summary.underutilized > 1 ? "s have" : " has"} low workload.
                        They can take on more tasks.
                    </p>
                </div>
            )}
        </div>
    );
};

export default WorkloadDashboard;
