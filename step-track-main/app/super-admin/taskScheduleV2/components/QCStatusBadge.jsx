"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Clock,
    Eye,
    AlertTriangle,
    FileEdit,
    CheckCircle,
    Shield,
} from "lucide-react";

/**
 * 🛡️ QCStatusBadge - Compact QC Status Indicator
 * Migrated to shadcn/ui
 */

const STATUS_CONFIG = {
    pending: {
        color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-300 dark:border-amber-700",
        icon: Clock,
        label: "Pending",
        description: "Awaiting QC review",
    },
    in_review: {
        color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-300 dark:border-blue-700",
        icon: Eye,
        label: "In Review",
        description: "Currently under QC review",
        animated: true,
    },
    errors_found: {
        color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300 border-red-300 dark:border-red-700",
        icon: AlertTriangle,
        label: "Errors",
        description: "Errors found during QC",
    },
    rectification_pending: {
        color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-purple-300 dark:border-purple-700",
        icon: FileEdit,
        label: "Rectifying",
        description: "Awaiting rectification verification",
    },
    cleared: {
        color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300 border-green-300 dark:border-green-700",
        icon: CheckCircle,
        label: "Cleared",
        description: "QC approved",
    },
};

export default function QCStatusBadge({
    status = "pending",
    size = "sm", // sm or md
    showLabel = true,
    showIcon = true,
    reviewerName = null,
    errorCount = 0,
    style = "chip", // 'chip' | 'pill' | 'minimal'
}) {
    const config = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
    const Icon = config.icon;

    // Build tooltip content
    const tooltipContent = (
        <div className="text-center py-1">
            <p className="font-semibold">{config.label}</p>
            <p className="text-xs opacity-80">{config.description}</p>
            {reviewerName && (
                <p className="text-xs mt-1">Reviewer: {reviewerName}</p>
            )}
            {errorCount > 0 && (
                <p className="text-xs mt-1">{errorCount} error(s)</p>
            )}
        </div>
    );

    // Minimal style - just icon with tooltip
    if (style === 'minimal') {
        return (
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <div className={`p-1.5 rounded-full ${config.color.split(' ')[0]} ${config.animated ? 'animate-pulse' : ''}`}>
                            <Icon className={`w-3.5 h-3.5 ${config.color.split(' ')[1]}`} />
                        </div>
                    </TooltipTrigger>
                    <TooltipContent>
                        {tooltipContent}
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        );
    }

    // Pill style - rounded with icon and label
    if (style === 'pill') {
        return (
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <div className={`
                            inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full
                            ${config.color} border
                            ${config.animated ? 'animate-pulse' : ''}
                            transition-all hover:scale-105 cursor-help
                        `}>
                            {showIcon && <Icon className="w-3.5 h-3.5" />}
                            {showLabel && (
                                <span className="text-xs font-medium">
                                    {config.label}
                                </span>
                            )}
                            {errorCount > 0 && (
                                <span className="text-[10px] font-bold rounded-full px-1.5 py-0.5 bg-white/50 text-inherit">
                                    {errorCount}
                                </span>
                            )}
                        </div>
                    </TooltipTrigger>
                    <TooltipContent>
                        {tooltipContent}
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        );
    }

    // Default chip style using Badge
    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Badge
                        variant="outline"
                        className={`
                            ${config.color} border
                            ${config.animated ? 'animate-pulse' : ''}
                            gap-1 font-normal
                        `}
                    >
                        {showIcon && <Icon className="w-3 h-3" />}
                        {showLabel && config.label}
                        {errorCount > 0 && ` (${errorCount})`}
                    </Badge>
                </TooltipTrigger>
                <TooltipContent>
                    {tooltipContent}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

// Quick helper for inline use
export function QCBadgeInline({ task }) {
    const status = task?.qcWorkflow?.status || 'pending';
    const errorCount = task?.totalErrorCount || 0;
    const reviewerName = task?.qcWorkflow?.reviewerName;

    return (
        <QCStatusBadge
            status={status}
            errorCount={errorCount}
            reviewerName={reviewerName}
            style="pill"
            size="sm"
        />
    );
}
