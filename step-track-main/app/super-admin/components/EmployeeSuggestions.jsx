"use client";

import React, { useState, useEffect } from "react";
import { PostCall } from "@/app/assets/apicall";
import { useSelector } from "react-redux";

const EmployeeSuggestions = ({
    taskType = "Drafter",
    estimatedHours = 8,
    priority = "Normal",
    onSelect,
    isOpen,
    onClose
}) => {
    const [suggestions, setSuggestions] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const user = useSelector((state) => state.user);

    useEffect(() => {
        if (isOpen) {
            fetchSuggestions();
        }
    }, [isOpen, taskType, estimatedHours, priority]);

    const fetchSuggestions = async () => {
        setIsLoading(true);
        setError(null);

        try {
            const response = await PostCall(
                "api/ai/suggest-employees",
                { taskType, estimatedHours, priority },
                user?.token
            );

            if (response?.status === 200) {
                setSuggestions(response.data.suggestions || []);
            } else {
                setError("Failed to fetch suggestions");
            }
        } catch (err) {
            console.error("Suggestion error:", err);
            setError("Connection error");
        } finally {
            setIsLoading(false);
        }
    };

    const getScoreColor = (score) => {
        if (score >= 80) return "text-green-600 bg-green-100 dark:bg-green-900/30";
        if (score >= 60) return "text-yellow-600 bg-yellow-100 dark:bg-yellow-900/30";
        return "text-red-600 bg-red-100 dark:bg-red-900/30";
    };

    const getUtilizationColor = (percent) => {
        if (percent <= 50) return "bg-green-500";
        if (percent <= 80) return "bg-yellow-500";
        return "bg-red-500";
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-r from-emerald-500 to-teal-600">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                            <span className="text-xl">💡</span>
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-white">Smart Assignment</h2>
                            <p className="text-xs text-white/70">AI-powered employee suggestions</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-white/80 hover:text-white transition-colors p-2 hover:bg-white/10 rounded-lg"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Task Info */}
                <div className="px-6 py-3 bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
                    <div className="flex gap-4 text-sm">
                        <span className="px-3 py-1 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 rounded-full">
                            {taskType}
                        </span>
                        <span className="px-3 py-1 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-full">
                            {estimatedHours}h estimated
                        </span>
                        <span className={`px-3 py-1 rounded-full ${priority === "Urgent"
                                ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300"
                                : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                            }`}>
                            {priority}
                        </span>
                    </div>
                </div>

                {/* Suggestions List */}
                <div className="p-4 max-h-96 overflow-y-auto">
                    {isLoading ? (
                        <div className="flex items-center justify-center py-8">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                        </div>
                    ) : error ? (
                        <div className="text-center py-8 text-red-500">
                            <p>{error}</p>
                            <button onClick={fetchSuggestions} className="mt-2 text-indigo-600 hover:underline">
                                Try again
                            </button>
                        </div>
                    ) : suggestions.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                            No suitable employees found
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {suggestions.map((emp, index) => (
                                <div
                                    key={emp.employeeId}
                                    className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-indigo-300 dark:hover:border-indigo-600 hover:shadow-md transition-all cursor-pointer group"
                                    onClick={() => onSelect?.(emp)}
                                >
                                    <div className="flex items-center gap-4">
                                        {/* Rank Badge */}
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${index === 0 ? "bg-yellow-400 text-yellow-900" :
                                                index === 1 ? "bg-gray-300 text-gray-700" :
                                                    index === 2 ? "bg-amber-600 text-white" :
                                                        "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                                            }`}>
                                            {index + 1}
                                        </div>

                                        {/* Avatar */}
                                        <div
                                            className="w-12 h-12 rounded-full flex items-center justify-center text-white font-semibold"
                                            style={{ backgroundColor: emp.color || "#6366f1" }}
                                        >
                                            {emp.initials}
                                        </div>

                                        {/* Info */}
                                        <div className="flex-1">
                                            <h3 className="font-medium text-gray-800 dark:text-gray-200">{emp.name}</h3>
                                            <div className="flex items-center gap-2 mt-1">
                                                {/* Utilization Bar */}
                                                <div className="w-24 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full ${getUtilizationColor(emp.utilizationPercent)} transition-all`}
                                                        style={{ width: `${Math.min(emp.utilizationPercent, 100)}%` }}
                                                    ></div>
                                                </div>
                                                <span className="text-xs text-gray-500">{emp.utilizationPercent}% utilized</span>
                                            </div>
                                        </div>

                                        {/* Score */}
                                        <div className={`px-3 py-1 rounded-lg font-bold ${getScoreColor(emp.score)}`}>
                                            {emp.score}
                                        </div>
                                    </div>

                                    {/* Reasons */}
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {emp.reasons?.map((reason, i) => (
                                            <span key={i} className="text-xs px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-600 dark:text-gray-300">
                                                {reason}
                                            </span>
                                        ))}
                                    </div>

                                    {/* Select Button (shows on hover) */}
                                    <div className="mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button className="w-full py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium">
                                            Select {emp.name.split(" ")[0]}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-3 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
                    <p className="text-xs text-gray-500 text-center">
                        💡 Suggestions based on workload, skills, and quality history
                    </p>
                </div>
            </div>
        </div>
    );
};

export default EmployeeSuggestions;
