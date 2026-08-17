"use client";

import React, { useState, useCallback } from "react";
import { useSelector } from "react-redux";
import { Badge } from "@/components/ui/badge";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Clock,
    Timer,
    AlertTriangle,
    Loader2,
} from "lucide-react";
import { GetCall } from "@/app/assets/apicall";

/**
 * 📋 TaskHoverPreviewCard — Rich Tooltip on Hover
 *
 * When hovering over a task row / card, shows:
 * - Current lifecycle stage with mini progress dots
 * - Current stage dwell time
 * - Who is being waited on (pending acknowledgments)
 * - Estimated vs actual hours summary
 * - Time-elapsed progress bar
 *
 * Uses shadcn Tooltip (already available) with rich content.
 */

const STAGE_SHORT = ["Assign", "Work", "Rev1", "QC", "QC✓", "Final", "Done"];

export default function TaskHoverPreviewCard({ taskId, task, children }) {
    const user = useSelector((state) => state.user?.user);
    const [status, setStatus] = useState(null);
    const [loading, setLoading] = useState(false);
    const [fetched, setFetched] = useState(false);

    const fetchStatus = useCallback(async () => {
        if (fetched || !taskId) return;
        setLoading(true);
        try {
            const response = await GetCall(`task/${taskId}/lifecycle/status`, null, user?.token);
            if (response?.success) {
                setStatus(response.data);
            }
        } catch (error) {
            console.error("Error fetching lifecycle status:", error);
        } finally {
            setLoading(false);
            setFetched(true);
        }
    }, [taskId, fetched]);

    const currentStage = status?.currentStage || task?.taskLifecycleStage?.stage || 1;
    const timeProgress = status?.timeProgress || {};

    const formatDwell = (minutes) => {
        if (!minutes && minutes !== 0) return "—";
        if (minutes < 60) return `${minutes}m`;
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
    };

    return (
        <TooltipProvider>
            <Tooltip delayDuration={300} onOpenChange={(open) => open && fetchStatus()}>
                <TooltipTrigger asChild>{children}</TooltipTrigger>
                <TooltipContent
                    side="right"
                    align="start"
                    className="w-64 p-0 bg-popover/95 backdrop-blur-xl shadow-xl border-primary/10"
                >
                    {loading ? (
                        <div className="flex items-center justify-center py-4">
                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        </div>
                    ) : (
                        <div className="p-3 space-y-2.5">
                            {/* Task Header */}
                            <div>
                                <p className="text-[11px] font-semibold truncate">
                                    {task?.project?.projectName || "Unknown Project"}
                                </p>
                                <p className="text-[9px] text-muted-foreground">
                                    #{task?.project?.projectNumber || "N/A"}
                                </p>
                            </div>

                            {/* Stage Progress Dots */}
                            <div className="space-y-1">
                                <div className="flex items-center gap-0.5">
                                    {[1, 2, 3, 4, 5, 6, 7].map((s) => (
                                        <div
                                            key={s}
                                            className={`flex-1 h-1.5 rounded-full transition-all ${s < currentStage
                                                ? "bg-primary"
                                                : s === currentStage
                                                    ? "bg-primary animate-pulse"
                                                    : "bg-muted"
                                                }`}
                                        />
                                    ))}
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-[9px] font-medium">
                                        Stage {currentStage}: {status?.currentLabel || STAGE_SHORT[currentStage - 1]}
                                    </span>
                                    <Badge variant="outline" className="text-[8px] px-1 py-0 h-3.5">
                                        {status?.completionPercentage || 0}%
                                    </Badge>
                                </div>
                            </div>

                            {/* Dwell Times */}
                            <div className="grid grid-cols-2 gap-1.5">
                                <div className="bg-muted/50 rounded p-1.5">
                                    <p className="text-[8px] text-muted-foreground flex items-center gap-0.5">
                                        <Timer className="w-2 h-2" />
                                        Current
                                    </p>
                                    <p className="text-[10px] font-semibold">
                                        {formatDwell(status?.currentStageDwellMinutes)}
                                    </p>
                                </div>
                                <div className="bg-muted/50 rounded p-1.5">
                                    <p className="text-[8px] text-muted-foreground flex items-center gap-0.5">
                                        <Clock className="w-2 h-2" />
                                        Previous
                                    </p>
                                    <p className="text-[10px] font-semibold">
                                        {status?.previousStageLabel
                                            ? formatDwell(status?.previousStageDwellMinutes)
                                            : "—"}
                                    </p>
                                </div>
                            </div>

                            {/* Waiting On */}
                            {status?.waitingOn?.length > 0 && (
                                <div className="bg-amber-500/10 rounded p-1.5 border border-amber-500/20">
                                    <p className="text-[8px] text-amber-700 dark:text-amber-400 font-medium flex items-center gap-0.5">
                                        <AlertTriangle className="w-2 h-2" />
                                        Waiting on:
                                    </p>
                                    <div className="flex flex-wrap gap-0.5 mt-0.5">
                                        {status.waitingOn.slice(0, 3).map((w, i) => (
                                            <Badge
                                                key={i}
                                                variant="outline"
                                                className="text-[7px] px-0.5 py-0 h-3 border-amber-500/30"
                                            >
                                                {w.name}
                                            </Badge>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Time Progress */}
                            {timeProgress?.estimatedTotalHours > 0 && (
                                <div className="space-y-0.5">
                                    <div className="flex justify-between text-[9px]">
                                        <span className="text-muted-foreground">Time</span>
                                        <span
                                            className={`font-medium ${timeProgress.isOverdue ? "text-destructive" : ""
                                                }`}
                                        >
                                            {timeProgress.hoursElapsed}h / {timeProgress.estimatedTotalHours}h
                                        </span>
                                    </div>
                                    <div className="h-1 bg-muted rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${timeProgress.isOverdue
                                                ? "bg-gradient-to-r from-amber-500 to-destructive"
                                                : "bg-primary"
                                                }`}
                                            style={{
                                                width: `${Math.min(timeProgress.timeElapsedPercentage || 0, 100)}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            )}

                            {currentStage === 7 && (
                                <p className="text-center text-[9px] text-emerald-600 dark:text-emerald-400 font-medium">
                                    ✅ Delivered
                                </p>
                            )}
                        </div>
                    )}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}
