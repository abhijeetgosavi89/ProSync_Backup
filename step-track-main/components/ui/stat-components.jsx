"use client";
import React from "react";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

/**
 * StatCard - Reusable statistics card with optional trend indicator
 */
export function StatCard({
    title,
    value,
    subtitle,
    icon: Icon,
    trend,
    trendValue,
    color = "blue",
    className,
    onClick,
}) {
    const colorClasses = {
        blue: "bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400",
        green: "bg-green-50 text-green-600 dark:bg-green-950/30 dark:text-green-400",
        red: "bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400",
        amber: "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400",
        purple: "bg-purple-50 text-purple-600 dark:bg-purple-950/30 dark:text-purple-400",
        gray: "bg-gray-50 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
    };

    const trendIcon = {
        up: TrendingUp,
        down: TrendingDown,
        neutral: Minus,
    };

    const TrendIcon = trendIcon[trend];

    return (
        <div
            className={cn(
                "p-4 rounded-xl border bg-white dark:bg-gray-800 transition-all duration-200",
                onClick && "cursor-pointer hover:shadow-md hover:-translate-y-0.5",
                className
            )}
            onClick={onClick}
        >
            <div className="flex items-start justify-between">
                <div className="flex-1">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                        {title}
                    </p>
                    <p className="text-2xl font-bold mt-1 text-gray-900 dark:text-white">
                        {value}
                    </p>
                    {subtitle && (
                        <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>
                    )}
                    {trend && trendValue && (
                        <div className={cn(
                            "flex items-center gap-1 mt-2 text-xs font-medium",
                            trend === "up" ? "text-green-500" : trend === "down" ? "text-red-500" : "text-gray-400"
                        )}>
                            <TrendIcon className="w-3 h-3" />
                            <span>{trendValue}</span>
                        </div>
                    )}
                </div>
                {Icon && (
                    <div className={cn("p-2.5 rounded-lg", colorClasses[color])}>
                        <Icon className="w-5 h-5" />
                    </div>
                )}
            </div>
        </div>
    );
}

/**
 * StatusBadge - Colored badge for status display
 */
export function StatusBadge({ status, size = "default", className }) {
    const statusConfig = {
        // Task statuses
        "Pending": { color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400", dot: "bg-amber-500" },
        "In Progress": { color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400", dot: "bg-blue-500" },
        "On Hold": { color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400", dot: "bg-red-500" },
        "Completed": { color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", dot: "bg-green-500" },
        "Delivered": { color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400", dot: "bg-purple-500" },
        "Not Started": { color: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400", dot: "bg-gray-500" },

        // Priorities
        "High": { color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400", dot: "bg-red-500" },
        "Normal": { color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400", dot: "bg-amber-500" },
        "Medium": { color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400", dot: "bg-amber-500" },
        "Low": { color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", dot: "bg-green-500" },
        "Urgent": { color: "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400", dot: "bg-pink-500 animate-pulse" },

        // Active/Inactive
        "Active": { color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", dot: "bg-green-500" },
        "Inactive": { color: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400", dot: "bg-gray-500" },
    };

    const config = statusConfig[status] || {
        color: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400",
        dot: "bg-gray-500"
    };

    const sizeClasses = {
        small: "px-1.5 py-0.5 text-[10px]",
        default: "px-2 py-1 text-xs",
        large: "px-3 py-1.5 text-sm",
    };

    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 font-medium rounded-full",
                config.color,
                sizeClasses[size],
                className
            )}
        >
            <span className={cn("w-1.5 h-1.5 rounded-full", config.dot)} />
            {status}
        </span>
    );
}

/**
 * ProgressBar - Animated progress indicator
 */
export function ProgressBar({
    value = 0,
    max = 100,
    color = "blue",
    size = "default",
    showLabel = true,
    className
}) {
    const percentage = Math.min(100, Math.max(0, (value / max) * 100));

    const colorClasses = {
        blue: "bg-blue-500",
        green: "bg-green-500",
        red: "bg-red-500",
        amber: "bg-amber-500",
        purple: "bg-purple-500",
        gradient: "bg-gradient-to-r from-blue-500 to-purple-500",
    };

    const sizeClasses = {
        small: "h-1",
        default: "h-2",
        large: "h-3",
    };

    return (
        <div className={cn("w-full", className)}>
            {showLabel && (
                <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>{value} / {max}</span>
                    <span>{percentage.toFixed(0)}%</span>
                </div>
            )}
            <div className={cn("w-full bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden", sizeClasses[size])}>
                <div
                    className={cn("h-full rounded-full transition-all duration-500 ease-out", colorClasses[color])}
                    style={{ width: `${percentage}%` }}
                />
            </div>
        </div>
    );
}

/**
 * EmptyState - Placeholder for empty lists/tables
 */
export function EmptyState({
    icon: Icon,
    title = "No data found",
    description,
    action,
    className,
}) {
    return (
        <div className={cn("text-center py-12 px-4", className)}>
            {Icon && (
                <div className="mx-auto w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-4">
                    <Icon className="w-6 h-6 text-gray-400" />
                </div>
            )}
            <h3 className="text-sm font-medium text-gray-900 dark:text-white">{title}</h3>
            {description && (
                <p className="text-sm text-gray-500 mt-1">{description}</p>
            )}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export default { StatCard, StatusBadge, ProgressBar, EmptyState };
