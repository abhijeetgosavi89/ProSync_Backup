"use client";

import React from "react";

/**
 * Modern skeleton loading component for better perceived performance
 * Use these to show content placeholders while data is loading
 */

// Base skeleton pulse animation
const SkeletonBase = ({ className = "", children }) => (
    <div className={`animate-pulse ${className}`}>
        {children}
    </div>
);

// Text line skeleton
export const SkeletonText = ({
    width = "100%",
    height = "16px",
    className = "",
    lines = 1
}) => (
    <SkeletonBase className={className}>
        {Array.from({ length: lines }).map((_, i) => (
            <div
                key={i}
                className="skeleton rounded"
                style={{
                    width: i === lines - 1 && lines > 1 ? "80%" : width,
                    height,
                    marginBottom: i < lines - 1 ? "8px" : 0
                }}
            />
        ))}
    </SkeletonBase>
);

// Circle skeleton (avatars)
export const SkeletonCircle = ({ size = 40, className = "" }) => (
    <div
        className={`skeleton rounded-full ${className}`}
        style={{ width: size, height: size }}
    />
);

// Card skeleton
export const SkeletonCard = ({ className = "" }) => (
    <div className={`bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700 ${className}`}>
        <div className="flex items-center gap-3 mb-4">
            <SkeletonCircle size={48} />
            <div className="flex-1">
                <SkeletonText width="60%" height="14px" />
                <div className="mt-2">
                    <SkeletonText width="40%" height="12px" />
                </div>
            </div>
        </div>
        <SkeletonText lines={3} />
        <div className="flex gap-2 mt-4">
            <div className="skeleton h-8 w-20 rounded-lg" />
            <div className="skeleton h-8 w-20 rounded-lg" />
        </div>
    </div>
);

// Table skeleton
export const SkeletonTable = ({ rows = 5, columns = 4, className = "" }) => (
    <div className={`bg-white dark:bg-gray-800 rounded-xl overflow-hidden shadow-sm ${className}`}>
        {/* Header */}
        <div className="bg-gray-50 dark:bg-gray-700/50 px-4 py-3 flex gap-4">
            {Array.from({ length: columns }).map((_, i) => (
                <div key={i} className="skeleton h-4 flex-1 rounded" />
            ))}
        </div>
        {/* Rows */}
        {Array.from({ length: rows }).map((_, rowIdx) => (
            <div
                key={rowIdx}
                className="px-4 py-3 flex gap-4 border-b border-gray-100 dark:border-gray-700 last:border-b-0"
            >
                {Array.from({ length: columns }).map((_, colIdx) => (
                    <div
                        key={colIdx}
                        className="skeleton h-4 flex-1 rounded"
                        style={{ animationDelay: `${(rowIdx * columns + colIdx) * 50}ms` }}
                    />
                ))}
            </div>
        ))}
    </div>
);

// Dashboard stats skeleton
export const SkeletonStats = ({ count = 4, className = "" }) => (
    <div className={`grid grid-cols-2 lg:grid-cols-4 gap-4 ${className}`}>
        {Array.from({ length: count }).map((_, i) => (
            <div
                key={i}
                className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700"
                style={{ animationDelay: `${i * 100}ms` }}
            >
                <div className="flex items-center justify-between mb-3">
                    <SkeletonCircle size={40} />
                    <div className="skeleton h-6 w-16 rounded-lg" />
                </div>
                <SkeletonText width="70%" height="20px" />
                <div className="mt-2">
                    <SkeletonText width="50%" height="12px" />
                </div>
            </div>
        ))}
    </div>
);

// Chart skeleton
export const SkeletonChart = ({ height = 300, className = "" }) => (
    <div
        className={`bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm ${className}`}
        style={{ height }}
    >
        <div className="flex items-center justify-between mb-4">
            <SkeletonText width="150px" height="20px" />
            <div className="flex gap-2">
                <div className="skeleton h-6 w-16 rounded" />
                <div className="skeleton h-6 w-16 rounded" />
            </div>
        </div>
        <div className="flex items-end justify-between h-48 gap-2">
            {Array.from({ length: 12 }).map((_, i) => (
                <div
                    key={i}
                    className="skeleton flex-1 rounded-t"
                    style={{
                        height: `${Math.random() * 60 + 40}%`,
                        animationDelay: `${i * 50}ms`
                    }}
                />
            ))}
        </div>
    </div>
);

// Full page loading skeleton
export const SkeletonPage = () => (
    <div className="p-6 space-y-6 animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between">
            <div>
                <SkeletonText width="200px" height="24px" />
                <div className="mt-2">
                    <SkeletonText width="300px" height="14px" />
                </div>
            </div>
            <div className="flex gap-3">
                <div className="skeleton h-10 w-32 rounded-xl" />
                <div className="skeleton h-10 w-32 rounded-xl" />
            </div>
        </div>

        {/* Stats */}
        <SkeletonStats />

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SkeletonChart />
            <SkeletonChart />
        </div>

        {/* Table */}
        <SkeletonTable rows={6} columns={5} />
    </div>
);

// Simple spinner with modern styling
export const LoadingSpinner = ({ size = "md", className = "" }) => {
    const sizes = {
        sm: "w-4 h-4",
        md: "w-8 h-8",
        lg: "w-12 h-12",
        xl: "w-16 h-16",
    };

    return (
        <div className={`relative ${sizes[size]} ${className}`}>
            <div className="absolute inset-0 rounded-full border-2 border-gray-200 dark:border-gray-700" />
            <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-indigo-500 animate-spin" />
        </div>
    );
};

// Full screen loading overlay
export const LoadingOverlay = ({ message = "Loading..." }) => (
    <div className="fixed inset-0 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm flex items-center justify-center z-50">
        <div className="text-center">
            <LoadingSpinner size="xl" className="mx-auto" />
            <p className="mt-4 text-gray-600 dark:text-gray-300 font-medium">{message}</p>
        </div>
    </div>
);

export default {
    SkeletonText,
    SkeletonCircle,
    SkeletonCard,
    SkeletonTable,
    SkeletonStats,
    SkeletonChart,
    SkeletonPage,
    LoadingSpinner,
    LoadingOverlay,
};
