"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { Card, CardBody, Button, Chip, Progress, Tooltip } from "@heroui/react";
import { CheckCircle, Clock, AlertTriangle, Loader2, Users, Bell, Send } from "lucide-react";
import { PostCall, GetCall } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";

/**
 * EmployeeTaskAcknowledgment — Prominent acknowledgment banner for employee task detail
 *
 * Shows at Stage 1 (or any stage with pending acknowledgments) if employee hasn't acknowledged.
 * Includes team progress, nudge button for Task Leaders, and recorded timestamps.
 */
export default function EmployeeTaskAcknowledgment({ task, onAcknowledged }) {
    const user = useSelector((state) => state.user?.user);
    const [acknowledging, setAcknowledging] = useState(false);
    const [acknowledged, setAcknowledged] = useState(false);
    const [ackTimestamp, setAckTimestamp] = useState(null);
    const [teamProgress, setTeamProgress] = useState({ done: 0, total: 0 });
    const [pendingNames, setPendingNames] = useState([]);
    const [lifecycleData, setLifecycleData] = useState(null);
    const [nudging, setNudging] = useState(false);

    const taskId = task?._id;
    const currentStage = task?.taskLifecycleStage?.stage || lifecycleData?.currentStage?.stage || 1;

    // Determine if user is a Task Leader or QC (can nudge)
    const employeeList = task?.employee?.length > 0 ? task.employee : (task?.teamMembers || []);
    const myEmployee = employeeList.find((e) => {
        const empId = (e._id || e.employeeId?._id || e.employeeId)?.toString()?.trim();
        const myId = (user?._id || user?.userId || user?.id)?.toString()?.trim();
        return empId === myId;
    });
    const myWorkType = myEmployee?.workType || "";
    const isAssigned = !!myEmployee;
    const isLeaderOrQC = /task\s*lead/i.test(myWorkType) || /qc/i.test(myWorkType) || /record\s*owner/i.test(myWorkType);

    const fetchLifecycleData = useCallback(async () => {
        // IT tasks have no lifecycle/timeline endpoint — skip silently
        const isITTask = task?.isITTask === true
            || task?.project?.projectType === "it"
            || task?.projectType === "it"
            || String(task?.project?.projectNumber || "").startsWith("IT-")
            || String(task?.projectNumber || "").startsWith("IT-");
        if (!taskId || isITTask) return;

        try {
            const response = await GetCall(`task/${taskId}/lifecycle/timeline`, null, user?.token);
            if (response?.data?.success) {
                const data = response.data;
                setLifecycleData(data);

                // Check acknowledgment status using trimmed ID comparison
                const acks = data.acknowledgments || [];
                const userId = (user?._id || user?.userId || user?.id)?.toString()?.trim();
                const myAck = acks.find(
                    (a) => a.employeeId?.toString()?.trim() === userId && a.stage === currentStage
                );
                if (myAck) {
                    setAcknowledged(true);
                    setAckTimestamp(myAck.acknowledgedAt);
                }

                // Team progress calculation (more robust: current acks + pending)
                const currentAcks = acks.filter(a => a.stage === currentStage).length;
                const pending = data.pendingAcknowledgments || [];
                const pendingCount = pending.length;
                const totalTeam = currentAcks + pendingCount;
                
                setTeamProgress({ done: currentAcks, total: totalTeam });
                setPendingNames(pending.map(p => p.employeeName || p.name || "Unknown"));
            }
        } catch (err) {
            console.error("Error fetching lifecycle data:", err);
        }
    }, [taskId, user, currentStage]);

    // Fetch lifecycle data to get acknowledgment status
    useEffect(() => {
        if (taskId) fetchLifecycleData();
    }, [taskId, fetchLifecycleData]);

    // ✅ Listen for real-time WebSocket updates to keep acknowledgment state in sync
    useEffect(() => {
        const handleLiveUpdate = (event) => {
            const updatedTask = event.detail?.data;
            if (updatedTask && (updatedTask._id === taskId || updatedTask.id === taskId)) {
                // Fetch fresh status from API when task is updated by someone else
                fetchLifecycleData();
            }
        };

        window.addEventListener("task-live-update", handleLiveUpdate);
        return () => window.removeEventListener("task-live-update", handleLiveUpdate);
    }, [taskId, fetchLifecycleData]);

    const handleAcknowledge = useCallback(async () => {
        setAcknowledging(true);
        try {
            const response = await PostCall(`task/${taskId}/acknowledge`, {}, user?.token);
            if (response?.data?.success) {
                setAcknowledged(true);
                setAckTimestamp(new Date().toISOString());
                addToast({
                    title: "Task Acknowledged! ✅",
                    description: "You've confirmed receipt of this task.",
                    color: "success",
                });
                onAcknowledged?.();
                setTimeout(() => fetchLifecycleData(), 500);
            } else {
                addToast({
                    title: "Error",
                    description: response?.data?.message || "Failed to acknowledge",
                    color: "danger",
                });
            }
        } catch (err) {
            console.error("Acknowledge error:", err);
            addToast({
                title: "Error",
                description: "Failed to acknowledge task",
                color: "danger",
            });
        } finally {
            setAcknowledging(false);
        }
    }, [taskId, user, fetchLifecycleData, onAcknowledged]);

    const handleNudge = useCallback(async () => {
        setNudging(true);
        try {
            const response = await PostCall(`task/${taskId}/lifecycle/nudge`, {}, user?.token);
            if (response?.data?.success) {
                addToast({
                    title: "Reminder Sent! 🔔",
                    description: response.data.message || `Nudged ${response.data.nudgedCount} member(s)`,
                    color: "success",
                });
            } else {
                addToast({
                    title: "Info",
                    description: response?.data?.message || "Could not send reminder",
                    color: "warning",
                });
            }
        } catch (err) {
            console.error("Nudge error:", err);
            addToast({
                title: "Error",
                description: "Failed to send reminders",
                color: "danger",
            });
        } finally {
            setNudging(false);
        }
    }, [taskId, user]);

    // Don't show if not relevant
    if (currentStage > 1 && !acknowledged) return null;

    const allAcknowledged = teamProgress.total > 0 && teamProgress.done === teamProgress.total;

    // Show "Success" card if:
    // 1. Current user has acknowledged (isAssigned && acknowledged)
    // 2. OR everyone has acknowledged (allAcknowledged)
    if (acknowledged || (allAcknowledged && currentStage === 1)) {
        return (
            <Card className="border-2 border-green-200 dark:border-green-800 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30">
                <CardBody className="p-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-full bg-green-100 dark:bg-green-900/50">
                                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
                            </div>
                            <div>
                                <p className="font-semibold text-green-800 dark:text-green-300 text-sm">
                                    {allAcknowledged ? "✅ All Members Acknowledged" : "✅ Task Acknowledged"}
                                </p>
                                {ackTimestamp && (
                                    <p className="text-xs text-green-600 dark:text-green-400">
                                        {new Date(ackTimestamp).toLocaleDateString("en-US", {
                                            weekday: "short",
                                            month: "short",
                                            day: "numeric",
                                            hour: "2-digit",
                                            minute: "2-digit",
                                        })}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {teamProgress.total > 0 && (
                                <Chip size="sm" variant="flat" color={teamProgress.done === teamProgress.total ? "success" : "warning"} startContent={<Users className="h-3 w-3" />}>
                                    {teamProgress.done}/{teamProgress.total} acknowledged
                                </Chip>
                            )}
                            {/* Nudge button for leaders or non-assigned viewers when some members are still pending */}
                            {(isLeaderOrQC || !isAssigned) && teamProgress.done < teamProgress.total && (
                                <Tooltip content={`Remind: ${pendingNames.join(", ")}`}>
                                    <Button
                                        size="sm"
                                        color="warning"
                                        variant="flat"
                                        isLoading={nudging}
                                        startContent={!nudging && <Bell className="h-3.5 w-3.5" />}
                                        onPress={handleNudge}
                                    >
                                        Nudge
                                    </Button>
                                </Tooltip>
                            )}
                        </div>
                    </div>
                </CardBody>
            </Card>
        );
    }

    // Stage 1 — needs acknowledgment (prominent banner)
    if (currentStage === 1) {
        return (
            <Card className="border-2 border-amber-300 dark:border-amber-700 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 shadow-lg shadow-amber-100/50 dark:shadow-amber-900/20">
                <CardBody className="p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-full bg-amber-100 dark:bg-amber-900/50 animate-pulse">
                                <AlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                            </div>
                            <div>
                                <p className="font-bold text-amber-800 dark:text-amber-300 text-base">
                                    {isAssigned ? "⚠️ Action Required — Acknowledge This Task" : "🔔 Awaiting Team Acknowledgment"}
                                </p>
                                <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                                    All team members must acknowledge before the task can progress
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Team progress bar */}
                    {teamProgress.total > 1 && (
                        <div className="mb-4 p-3 rounded-lg bg-white/60 dark:bg-black/20 border border-amber-200 dark:border-amber-800/50">
                            <div className="flex justify-between text-xs text-amber-700 dark:text-amber-400 mb-1.5">
                                <span className="font-medium">Team Acknowledgment Progress</span>
                                <span className="font-semibold">{teamProgress.done} of {teamProgress.total} acknowledged</span>
                            </div>
                            <Progress
                                value={(teamProgress.done / teamProgress.total) * 100}
                                color="warning"
                                size="md"
                                className="max-w-full"
                            />
                            {pendingNames.length > 0 && (
                                <p className="text-[10px] text-amber-600 dark:text-amber-500 mt-1.5">
                                    Pending: {pendingNames.join(", ")}
                                </p>
                            )}
                        </div>
                    )}

                    <div className="flex gap-2">
                        {isAssigned ? (
                            <Button
                                color="warning"
                                variant="shadow"
                                className="flex-1 font-bold text-base"
                                size="lg"
                                isLoading={acknowledging}
                                startContent={!acknowledging && <CheckCircle className="h-5 w-5" />}
                                onPress={handleAcknowledge}
                            >
                                {acknowledging ? "Acknowledging..." : "✋ I Acknowledge This Task"}
                            </Button>
                        ) : pendingNames.length > 0 ? (
                            <Button
                                color="warning"
                                variant="shadow"
                                className="flex-1 font-bold text-base"
                                size="lg"
                                isLoading={nudging}
                                startContent={!nudging && <Bell className="h-5 w-5" />}
                                onPress={handleNudge}
                            >
                                {nudging ? "Sending Reminder..." : "🔔 Nudge Pending Members"}
                            </Button>
                        ) : null}

                        {/* Small nudge button for Task Leaders who ARE assigned */}
                        {isAssigned && isLeaderOrQC && pendingNames.length > 0 && (
                            <Tooltip content={`Send reminder to: ${pendingNames.join(", ")}`}>
                                <Button
                                    color="warning"
                                    variant="bordered"
                                    size="lg"
                                    isLoading={nudging}
                                    isIconOnly
                                    onPress={handleNudge}
                                >
                                    {!nudging && <Bell className="h-5 w-5" />}
                                </Button>
                            </Tooltip>
                        )}
                    </div>
                </CardBody>
            </Card>
        );
    }

    return null;
}
