"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardHeader,
    CardContent,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
    Clock,
    CheckCircle2,
    Circle,
    ArrowRight,
    ArrowLeft,
    Loader2,
    User,
    Timer,
    AlertTriangle,
    TrendingUp,
    Play,
    Eye,
    MessageSquare,
    Upload,
    Send,
    Sparkles,
    ChevronDown,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { GetCall, PostCall } from "@/app/assets/apicall";

/**
 * 🔄 TaskLifecycleTimeline — 7-Stage Visual Stepper
 *
 * Features:
 * - Horizontal stepper with 7 connected nodes
 * - Pulsing animation on current stage
 * - Click completed stages to see dwell time & notes
 * - "Advance Stage" button with role validation
 * - Acknowledgment status panel below
 * - Time-elapsed progress bar
 */

const STAGE_ICONS = {
    1: Clock,
    2: Play,
    3: Eye,
    4: MessageSquare,
    5: CheckCircle2,
    6: Upload,
    7: Send,
};

const STAGE_SHORT_LABELS = [
    "Assigned",
    "In Progress",
    "Review 1",
    "QC Review",
    "QC Done",
    "Final Review",
    "Delivered",
];

const STAGE_ADVANCE_ROLES = {
    1: ["*"],
    2: ["Task Leader", "Task Leading", "QC+Task Leader", "QC + Task Leading", "Record Owner+Task Leader"],
    3: ["Task Leader", "Task Leading", "QC+Task Leader", "QC + Task Leading", "Record Owner+Task Leader"],
    4: ["QC Member", "QC+Record Owner", "QC + Record Owner"],
    5: ["QC Member", "QC+Record Owner", "QC + Record Owner"],
    6: ["Task Leader", "Task Leading", "QC+Task Leader", "QC + Task Leading", "Record Owner+Task Leader"],
};

export default function TaskLifecycleTimeline({
    taskId,
    task,
    isAdmin = false,
    currentUserId,
    onStageChanged,
    compact = false,
}) {
    const user = useSelector((state) => state.user?.user);
    const [loading, setLoading] = useState(!task);
    const [lifecycleData, setLifecycleData] = useState(null);
    const [advancing, setAdvancing] = useState(false);
    const [reverting, setReverting] = useState(false);
    const [showRevertDialog, setShowRevertDialog] = useState(false);
    const [revertReason, setRevertReason] = useState("");
    const [advanceNotes, setAdvanceNotes] = useState("");
    const [showAdvanceDialog, setShowAdvanceDialog] = useState(false);
    const [expandedStage, setExpandedStage] = useState(null);

    useEffect(() => {
        if (taskId) {
            fetchLifecycleData();
        }
    }, [taskId]);

    const fetchLifecycleData = useCallback(async () => {
        setLoading(true);
        try {
            const response = await GetCall(`task/${taskId}/lifecycle/timeline`, null, user?.token);
            if (response?.data?.success) {
                setLifecycleData(response.data);
            }
        } catch (error) {
            console.error("Error fetching lifecycle data:", error);
        } finally {
            setLoading(false);
        }
    }, [taskId]);

    const handleAdvanceStage = useCallback(async () => {
        setAdvancing(true);
        // Optimistic: close modal immediately so UI feels instant
        setShowAdvanceDialog(false);
        const savedNotes = advanceNotes;
        setAdvanceNotes("");
        try {
            const response = await PostCall(`task/${taskId}/lifecycle/advance`, {
                notes: savedNotes || undefined,
            }, user?.token);
            if (response?.data?.success) {
                fetchLifecycleData();
                onStageChanged?.(response.data);
            }
        } catch (error) {
            console.error("Error advancing stage:", error);
        } finally {
            setAdvancing(false);
        }
    }, [taskId, advanceNotes, fetchLifecycleData, onStageChanged]);

    const handleRevertStage = useCallback(async () => {
        if (!revertReason.trim()) return;
        setReverting(true);
        try {
            const response = await PostCall(`task/${taskId}/lifecycle/revert`, {
                reason: revertReason,
            }, user?.token);
            if (response?.data?.success) {
                setShowRevertDialog(false);
                setRevertReason("");
                fetchLifecycleData();
                onStageChanged?.(response.data);
            }
        } catch (error) {
            console.error("Error reverting stage:", error);
        } finally {
            setReverting(false);
        }
    }, [taskId, revertReason, fetchLifecycleData, onStageChanged]);

    const currentStageNum = lifecycleData?.currentStage?.stage || task?.taskLifecycleStage?.stage || 1;
    const timeline = lifecycleData?.timeline || [];
    const pendingAcks = lifecycleData?.pendingAcknowledgments || [];
    const timeProgress = lifecycleData?.timeProgress || {};

    // Determine if the current user is allowed to advance the current stage
    const isAllowedToAdvance = (() => {
        if (isAdmin) return true;
        if (currentStageNum >= 7) return false;

        const allowedRoles = STAGE_ADVANCE_ROLES[currentStageNum] || [];
        if (allowedRoles.includes("*")) return true;

        const employeeInTask = (task?.employee || []).find(
            (e) => (e?._id || e?.employeeId) === currentUserId
        );
        if (!employeeInTask) return false;

        const myRoles = (employeeInTask.workType || "").toLowerCase().split("+").map(r => r.trim());
        const fullWorkType = (employeeInTask.workType || "").toLowerCase().trim();

        return allowedRoles.some(
            (role) => myRoles.includes(role.toLowerCase()) || fullWorkType === role.toLowerCase()
        );
    })();

    if (loading) {
        return (
            <Card className="shadow-sm">
                <CardContent className="flex justify-center items-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="shadow-sm overflow-hidden">
            <CardHeader className="pb-2 bg-muted/20">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-primary" />
                        <div>
                            <CardTitle className="text-sm">Task Lifecycle</CardTitle>
                            <CardDescription className="text-[11px]">
                                Stage {currentStageNum} of 7 — {STAGE_SHORT_LABELS[currentStageNum - 1]}
                            </CardDescription>
                        </div>
                    </div>
                    <div className="flex gap-1.5">
                        {isAdmin && currentStageNum > 1 && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs gap-1"
                                onClick={() => setShowRevertDialog(true)}
                            >
                                <ArrowLeft className="w-3 h-3" />
                                Revert
                            </Button>
                        )}
                        {currentStageNum < 7 && isAllowedToAdvance && (
                            <Button
                                size="sm"
                                className="h-7 text-xs gap-1"
                                onClick={() => setShowAdvanceDialog(true)}
                            >
                                Advance
                                <ArrowRight className="w-3 h-3" />
                            </Button>
                        )}
                    </div>
                </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
                {/* ── 7-Stage Stepper ── */}
                <div className="flex items-center justify-between relative px-2">
                    {/* Connector line */}
                    <div className="absolute top-4 left-6 right-6 h-0.5 bg-border z-0" />
                    <div
                        className="absolute top-4 left-6 h-0.5 bg-primary z-0 transition-all duration-700"
                        style={{
                            width: `${currentStageNum >= 7 ? 100 : ((currentStageNum - 1) / 6) * 100}%`,
                            maxWidth: "calc(100% - 48px)",
                        }}
                    />

                    {[1, 2, 3, 4, 5, 6, 7].map((stageNum) => {
                        const Icon = STAGE_ICONS[stageNum];
                        const isCompleted = stageNum < currentStageNum;
                        const isCurrent = stageNum === currentStageNum;
                        const isUpcoming = stageNum > currentStageNum;
                        const stageHistory = timeline.find((h) => h.stage === stageNum);
                        const isExpanded = expandedStage === stageNum;

                        return (
                            <TooltipProvider key={stageNum}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div
                                            className="relative z-10 flex flex-col items-center cursor-pointer group"
                                            onClick={() =>
                                                setExpandedStage(isExpanded ? null : stageNum)
                                            }
                                        >
                                            {/* Node */}
                                            <div
                                                className={`
                                                    w-8 h-8 rounded-full flex items-center justify-center
                                                    text-xs font-semibold transition-all duration-300 border-2
                                                    ${isCompleted
                                                        ? "bg-primary border-primary text-primary-foreground shadow-md"
                                                        : isCurrent
                                                            ? "bg-primary/20 border-primary text-primary shadow-lg shadow-primary/25 ring-4 ring-primary/10 animate-pulse"
                                                            : "bg-muted border-border text-muted-foreground"
                                                    }
                                                    group-hover:scale-110
                                                `}
                                            >
                                                {isCompleted ? (
                                                    <CheckCircle2 className="w-4 h-4" />
                                                ) : (
                                                    <Icon className="w-3.5 h-3.5" />
                                                )}
                                            </div>

                                            {/* Label */}
                                            {!compact && (
                                                <span
                                                    className={`mt-1.5 text-[9px] leading-tight text-center max-w-[52px] ${isCurrent
                                                        ? "font-semibold text-primary"
                                                        : isCompleted
                                                            ? "text-foreground"
                                                            : "text-muted-foreground"
                                                        }`}
                                                >
                                                    {STAGE_SHORT_LABELS[stageNum - 1]}
                                                </span>
                                            )}

                                            {/* Dwell time badge on completed stages */}
                                            {isCompleted && stageHistory?.dwellTimeMinutes != null && (
                                                <Badge
                                                    variant="outline"
                                                    className="mt-0.5 text-[8px] px-1 py-0 h-3.5 border-primary/30"
                                                >
                                                    {stageHistory.dwellTimeMinutes < 60
                                                        ? `${stageHistory.dwellTimeMinutes}m`
                                                        : `${Math.round(stageHistory.dwellTimeMinutes / 60)}h`}
                                                </Badge>
                                            )}
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent side="bottom" className="max-w-[250px] p-3 shadow-lg">
                                        <div className="space-y-1">
                                            <p className="font-semibold text-sm">
                                                Stage {stageNum}: {STAGE_SHORT_LABELS[stageNum - 1]}
                                            </p>
                                            {stageHistory && (
                                                <div className="pt-2 border-t border-border mt-2">
                                                    {stageHistory.enteredAt ? (
                                                        <p className="text-[11px] text-muted-foreground">
                                                            📅 Entered: {format(new Date(stageHistory.enteredAt), "MMM dd, yyyy 'at' h:mm a")}
                                                        </p>
                                                    ) : (
                                                        <p className="text-[11px] text-muted-foreground">📅 Entered: Unknown</p>
                                                    )}
                                                    {stageHistory.exitedAt && (
                                                        <p className="text-[11px] text-muted-foreground mt-0.5">
                                                            📤 Exited: {format(new Date(stageHistory.exitedAt), "MMM dd, yyyy 'at' h:mm a")}
                                                        </p>
                                                    )}
                                                    {stageHistory.dwellTimeMinutes != null && (
                                                        <p className="text-[11px] text-blue-500 dark:text-blue-400 font-medium mt-1">
                                                            ⏱️ Dwell: {stageHistory.dwellTimeMinutes < 60
                                                                ? `${stageHistory.dwellTimeMinutes}m`
                                                                : `${(stageHistory.dwellTimeMinutes / 60).toFixed(1)}h`
                                                            }
                                                        </p>
                                                    )}
                                                    {stageHistory.advancedByName && (
                                                        <p className="text-[11px] text-muted-foreground mt-1">
                                                            👤 By: <span className="font-medium text-foreground">{stageHistory.advancedByName}</span>
                                                        </p>
                                                    )}
                                                    {stageHistory.notes && (
                                                        <p className="text-[11px] italic text-muted-foreground mt-1.5 bg-muted/50 p-1.5 rounded-md border border-border">
                                                            "{stageHistory.notes}"
                                                        </p>
                                                    )}
                                                    {!stageHistory.exitedAt && isCurrent && stageHistory.enteredAt && (
                                                        <p className="text-[11px] text-amber-500 font-medium mt-1.5 flex items-center gap-1">
                                                            <Timer className="w-3 h-3" />
                                                            In progress — {formatDistanceToNow(new Date(stageHistory.enteredAt), { addSuffix: false })} elapsed
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                            {!stageHistory && (
                                                <p className="text-[11px] text-muted-foreground mt-1 pt-2 border-t border-border">
                                                    Not yet reached
                                                </p>
                                            )}
                                        </div>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        );
                    })}
                </div>

                {/* ── Time-Elapsed Progress Bar ── */}
                {timeProgress?.estimatedTotalHours > 0 && (
                    <div className="space-y-1.5 pt-2">
                        <div className="flex justify-between text-[10px]">
                            <span className="text-muted-foreground flex items-center gap-1">
                                <Timer className="w-3 h-3" />
                                Time Progress
                            </span>
                            <span className={`font-medium ${timeProgress.isOverdue ? "text-destructive" : "text-foreground"}`}>
                                {timeProgress.hoursElapsed}h / {timeProgress.estimatedTotalHours}h
                                {timeProgress.isOverdue && (
                                    <span className="ml-1 text-destructive">
                                        (⚠ +{Math.abs(timeProgress.hoursRemaining)}h overdue)
                                    </span>
                                )}
                            </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-700 ${timeProgress.isOverdue
                                    ? "bg-gradient-to-r from-amber-500 to-destructive"
                                    : timeProgress.timeElapsedPercentage > 75
                                        ? "bg-gradient-to-r from-primary to-amber-500"
                                        : "bg-gradient-to-r from-primary to-primary"
                                    }`}
                                style={{
                                    width: `${Math.min(timeProgress.timeElapsedPercentage, 100)}%`,
                                }}
                            />
                        </div>
                    </div>
                )}

                {/* ── Pending Acknowledgments ── */}
                {currentStageNum === 1 && pendingAcks.length > 0 && (
                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Waiting for acknowledgment ({pendingAcks.length})
                        </div>
                        <div className="flex flex-wrap gap-1">
                            {pendingAcks.map((p, i) => (
                                <Badge
                                    key={i}
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 border-amber-500/30"
                                >
                                    <User className="w-2.5 h-2.5 mr-1" />
                                    {p.employeeName} ({p.workType})
                                </Badge>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── Completed at Stage 7 ── */}
                {currentStageNum === 7 && (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3 text-center">
                        <div className="flex items-center justify-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                            <Sparkles className="w-4 h-4" />
                            Task Delivered Successfully
                            <Sparkles className="w-4 h-4" />
                        </div>
                    </div>
                )}
            </CardContent>

            {/* ── Advance Stage Dialog ── */}
            <Dialog open={showAdvanceDialog} onOpenChange={setShowAdvanceDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            Advance to Stage {currentStageNum + 1}
                        </DialogTitle>
                        <DialogDescription>
                            Moving from &ldquo;{STAGE_SHORT_LABELS[currentStageNum - 1]}&rdquo; to &ldquo;
                            {STAGE_SHORT_LABELS[currentStageNum]}&rdquo;
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        <Textarea
                            placeholder="Add optional notes for this transition..."
                            value={advanceNotes}
                            onChange={(e) => setAdvanceNotes(e.target.value)}
                            className="min-h-[80px] text-sm"
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowAdvanceDialog(false)}>
                            Cancel
                        </Button>
                        <Button onClick={handleAdvanceStage} disabled={advancing} className="gap-1.5">
                            {advancing ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    Advancing...
                                </>
                            ) : (
                                <>
                                    Advance
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Revert Stage Dialog ── */}
            <Dialog open={showRevertDialog} onOpenChange={setShowRevertDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-base">Revert to Previous Stage</DialogTitle>
                        <DialogDescription>
                            This will move the task back from Stage {currentStageNum} to Stage{" "}
                            {currentStageNum - 1}. A reason is required.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        <Textarea
                            placeholder="Reason for reverting (required)..."
                            value={revertReason}
                            onChange={(e) => setRevertReason(e.target.value)}
                            className="min-h-[80px] text-sm"
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowRevertDialog(false)}>
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleRevertStage}
                            disabled={reverting || !revertReason.trim()}
                            className="gap-1.5"
                        >
                            {reverting ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    Reverting...
                                </>
                            ) : (
                                <>
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    Revert Stage
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
