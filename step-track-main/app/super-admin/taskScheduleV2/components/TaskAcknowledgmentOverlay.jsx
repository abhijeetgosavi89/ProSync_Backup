"use client";

import React, { useState, useCallback } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
    Shield,
    Clock,
    Users,
    Eye,
    HandMetal,
    Loader2,
    CheckCircle2,
    Bell,
} from "lucide-react";
import { PostCall } from "@/app/assets/apicall";

/**
 * 🔒 TaskAcknowledgmentOverlay
 *
 * When an employee opens an unacknowledged task at Stage 1:
 * - Shows a prominent inline banner (no glass/frosted overlay)
 * - Center card with task name, project, team members
 * - "Acknowledge & Start" button records timestamp
 * - Admin has a "Nudge" button to remind pending members
 * - On acknowledge: card smoothly transitions to success state
 */
export default function TaskAcknowledgmentOverlay({
    task,
    currentUserId,
    onAcknowledged,
    children,
}) {
    const user = useSelector((state) => state.user?.user);
    const [acknowledging, setAcknowledging] = useState(false);
    const [acknowledged, setAcknowledged] = useState(false);
    const [nudging, setNudging] = useState(false);

    // Determine if current user has acknowledged
    const currentStage = task?.taskLifecycleStage?.stage || 1;
    const acknowledgments = task?.acknowledgments || [];
    const userId = (currentUserId || user?._id || user?.userId)?.toString()?.trim();
    const hasAcknowledged = acknowledgments.some(
        (a) => a.employeeId?.toString()?.trim() === userId && a.stage === currentStage
    );
    const totalEmployees = task?.employee?.length || 0;
    const acknowledgedCount = acknowledgments.filter((a) => a.stage === currentStage).length;
    const allAcknowledged = acknowledgedCount >= totalEmployees;

    // Pending members
    const acknowledgedIds = acknowledgments.filter(a => a.stage === currentStage).map(a => a.employeeId?.toString());
    const pendingEmployees = (task?.employee || []).filter(
        e => !acknowledgedIds.includes((e._id || e.employeeId)?.toString())
    );

    // Check if admin
    const isAdmin = ['Super', 'admin', 'Super Developer'].includes(user?.userRole);

    // Don't show overlay if already acknowledged or past stage 1
    const shouldShowOverlay =
        currentStage === 1 && !hasAcknowledged && !acknowledged && !allAcknowledged;

    const handleAcknowledge = useCallback(async () => {
        setAcknowledging(true);
        try {
            const response = await PostCall(`task/${task._id}/acknowledge`, {}, user?.token);
            if (response?.data?.success || response?.success) {
                setAcknowledged(true);
                onAcknowledged?.(response);
            }
        } catch (error) {
            console.error("Error acknowledging task:", error);
        } finally {
            setAcknowledging(false);
        }
    }, [task?._id, user?.token, onAcknowledged]);

    const handleNudge = useCallback(async () => {
        setNudging(true);
        try {
            await PostCall(`task/${task._id}/lifecycle/nudge`, {}, user?.token);
        } catch (error) {
            console.error("Error nudging:", error);
        } finally {
            setNudging(false);
        }
    }, [task?._id, user?.token]);

    if (!shouldShowOverlay) {
        return <>{children}</>;
    }

    const progressPercent = totalEmployees > 0 ? (acknowledgedCount / totalEmployees) * 100 : 0;

    return (
        <div className="space-y-4">
            {/* Prominent acknowledgment banner — NOT an overlay */}
            <Card className="border-2 border-amber-300 dark:border-amber-700 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 shadow-lg">
                <CardContent className="p-5 space-y-4">
                    {/* Header */}
                    <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-full bg-amber-100 dark:bg-amber-900/50 animate-pulse">
                                <Shield className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-amber-800 dark:text-amber-300">
                                    ⚠️ Acknowledgment Required
                                </h3>
                                <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                                    All team members must acknowledge before the task can advance
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Task Info Compact */}
                    <div className="flex items-center gap-4 text-xs text-muted-foreground bg-white/50 dark:bg-black/20 rounded-lg p-3 border border-amber-200 dark:border-amber-800/40">
                        <div className="flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5" />
                            <span className="font-medium">{task?.project?.projectName || "Unknown Project"}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{task?.assignedDate ? new Date(task.assignedDate).toLocaleDateString() : "N/A"}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            <span>{totalEmployees} members</span>
                        </div>
                    </div>

                    {/* Team Progress */}
                    <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                            <span className="text-amber-700 dark:text-amber-400 font-medium">Team Progress</span>
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                                {acknowledgedCount}/{totalEmployees} acknowledged
                            </span>
                        </div>
                        <Progress value={progressPercent} className="h-2" />
                        {pendingEmployees.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                                <span className="text-[10px] text-amber-600 dark:text-amber-500">Pending:</span>
                                {pendingEmployees.map((emp, i) => (
                                    <Badge key={i} variant="outline" className="text-[10px] px-1.5 py-0 border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-400">
                                        {emp.name}
                                    </Badge>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                        <Button
                            className="flex-1 h-11 text-sm font-bold gap-2"
                            onClick={handleAcknowledge}
                            disabled={acknowledging}
                        >
                            {acknowledging ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Acknowledging...
                                </>
                            ) : (
                                <>
                                    <HandMetal className="w-4 h-4" />
                                    ✋ Acknowledge & View Task
                                </>
                            )}
                        </Button>

                        {(isAdmin || pendingEmployees.length > 0) && (
                            <Button
                                variant="outline"
                                className="h-11 border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-400"
                                onClick={handleNudge}
                                disabled={nudging}
                            >
                                {nudging ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <>
                                        <Bell className="w-4 h-4 mr-1" />
                                        Nudge ({pendingEmployees.length})
                                    </>
                                )}
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Task content is visible below the banner (not hidden) */}
            {children}
        </div>
    );
}
