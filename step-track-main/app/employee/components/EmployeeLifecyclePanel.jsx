"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import {
    Card, CardBody, CardHeader, Button, Chip, Tooltip, Progress, Modal,
    ModalContent, ModalHeader, ModalBody, ModalFooter, Textarea, Divider,
} from "@heroui/react";
import {
    Clock, Play, Eye, MessageSquare, CheckCircle, Upload, Send,
    ArrowRight, Loader2, AlertTriangle, TrendingUp, Timer, User,
    ChevronDown, ChevronUp, History,
} from "lucide-react";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";
import { formatDistanceToNow, format } from "date-fns";

const STAGE_ICONS = [Clock, Play, Eye, MessageSquare, CheckCircle, Upload, Send];
const STAGE_SHORT = ["Assigned", "In Progress", "Review 1", "QC Review", "QC Done", "Final Review", "Delivered"];
const STAGE_LABELS = {
    1: "Assigned – Awaiting Acknowledgment",
    2: "In Progress – Task Leader Working",
    3: "Review 1 – Initial QC by TL",
    4: "Review 2 – QC Member Review",
    5: "QC Complete – Comments Updated",
    6: "Final Review – Awaiting Upload",
    7: "Delivered – Sent to Client",
};

// Who can advance from each stage (only QC and Task Leader roles)
const STAGE_ADVANCE_ROLES = {
    1: ["Task Leader", "Task Leading", "QC Member", "QC+Task Leader", "QC + Task Leading", "QC+Record Owner", "Record Owner+Task Leader"],
    2: ["Task Leader", "Task Leading", "QC+Task Leader", "QC + Task Leading", "Record Owner+Task Leader"],
    3: ["Task Leader", "Task Leading", "QC+Task Leader", "QC + Task Leading", "Record Owner+Task Leader"],
    4: ["QC Member", "QC+Task Leader", "QC + Task Leading", "QC+Record Owner"],
    5: ["Task Leader", "Task Leading", "QC+Task Leader", "QC + Task Leading", "Record Owner+Task Leader"],
    6: ["Task Leader", "Task Leading", "QC+Task Leader", "QC + Task Leading", "Record Owner+Task Leader"],
};

export default function EmployeeLifecyclePanel({ taskId, task, onStageChanged }) {
    const user = useSelector((state) => state.user?.user);
    const [loading, setLoading] = useState(true);
    const [lifecycleData, setLifecycleData] = useState(null);
    const [advancing, setAdvancing] = useState(false);
    const [showAdvanceModal, setShowAdvanceModal] = useState(false);
    const [advanceNotes, setAdvanceNotes] = useState("");
    const [showHistory, setShowHistory] = useState(false);

    useEffect(() => {
        if (taskId) fetchLifecycleData();
    }, [taskId]);

    const fetchLifecycleData = useCallback(async () => {
        setLoading(true);
        try {
            const response = await GetCall(`task/${taskId}/lifecycle/timeline`, null, user?.token);
            if (response?.data?.success) {
                setLifecycleData(response.data);
            }
        } catch (err) {
            console.error("Error fetching lifecycle:", err);
        } finally {
            setLoading(false);
        }
    }, [taskId, user]);

    const handleAdvance = useCallback(async () => {
        setAdvancing(true);
        // Optimistic: close modal immediately so UI feels instant
        setShowAdvanceModal(false);
        const savedNotes = advanceNotes;
        setAdvanceNotes("");

        try {
            const response = await PostCall(`task/${taskId}/lifecycle/advance`, {
                notes: savedNotes || undefined,
            }, user?.token);

            if (response?.data?.success) {
                addToast({
                    title: "Stage Advanced! 🚀",
                    description: `Task moved to Stage ${(response.data.newStage || currentStage + 1)}`,
                    color: "success",
                });
                fetchLifecycleData();
                onStageChanged?.();
            } else {
                addToast({
                    title: "Cannot Advance",
                    description: response?.data?.message || "Stage advance failed",
                    color: "warning",
                });
            }
        } catch (err) {
            console.error("Advance error:", err);
            addToast({
                title: "Error",
                description: err?.response?.data?.message || "Failed to advance stage",
                color: "danger",
            });
        } finally {
            setAdvancing(false);
        }
    }, [taskId, advanceNotes, user, fetchLifecycleData, onStageChanged]);

    const currentStage = lifecycleData?.currentStage?.stage || task?.taskLifecycleStage?.stage || 1;
    const timeline = lifecycleData?.timeline || [];
    const timeProgress = lifecycleData?.timeProgress || {};

    // Determine if current user can advance
    // NOTE: user-recent-tasks API returns employee data in both 'employee' and 'teamMembers'
    const employeeList = task?.employee?.length > 0 ? task.employee : (task?.teamMembers || []);
    const myEmployee = employeeList.find((e) => {
        const empId = (e._id || e.employeeId?._id || e.employeeId)?.toString()?.trim();
        const myId = (user?._id || user?.userId || user?.id)?.toString()?.trim();
        return empId === myId;
    });
    const myWorkType = myEmployee?.workType || "";
    // Split composite roles like "QC+Task Leader" into ["QC", "Task Leader"]
    const myRoles = myWorkType.split('+').map(r => r.trim().toLowerCase());
    const fullWorkType = myWorkType.toLowerCase().trim();

    const allowedRoles = STAGE_ADVANCE_ROLES[currentStage] || [];
    const canAdvance = currentStage < 7 && currentStage >= 1 &&
        allowedRoles.some(allowedRole =>
            allowedRole === "*" || myRoles.includes(allowedRole.toLowerCase().trim()) || fullWorkType === allowedRole.toLowerCase().trim()
        );

    if (loading) {
        return (
            <Card>
                <CardBody className="flex justify-center items-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </CardBody>
            </Card>
        );
    }

    return (
        <>
            <Card className="shadow-md">
                <CardHeader className="flex justify-between items-center pb-2">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        <div>
                            <h4 className="font-semibold text-sm">Task Lifecycle</h4>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                Stage {currentStage} of 7 — {STAGE_SHORT[currentStage - 1]}
                            </p>
                        </div>
                    </div>
                    <div className="flex gap-2 items-center">
                        {canAdvance && (
                            <Button
                                size="sm"
                                color="primary"
                                variant="shadow"
                                endContent={<ArrowRight className="h-3.5 w-3.5" />}
                                onPress={() => setShowAdvanceModal(true)}
                            >
                                Advance
                            </Button>
                        )}
                        {!canAdvance && currentStage < 7 && currentStage >= 1 && (
                            <Chip size="sm" variant="flat" color="default" className="text-xs">
                                {allowedRoles.length > 0
                                    ? `${allowedRoles[0]} can advance`
                                    : "Admin only"
                                }
                            </Chip>
                        )}
                    </div>
                </CardHeader>

                <CardBody className="space-y-4 pt-0">
                    {/* 7-Stage Stepper */}
                    <div className="flex items-center justify-between relative px-1">
                        {/* Connector line */}
                        <div className="absolute top-4 left-4 right-4 h-0.5 bg-gray-200 dark:bg-gray-700 z-0" />
                        <div
                            className="absolute top-4 left-4 h-0.5 bg-primary z-0 transition-all duration-700"
                            style={{
                                width: `${currentStage >= 7 ? 100 : ((currentStage - 1) / 6) * 100}%`,
                                maxWidth: "calc(100% - 32px)",
                            }}
                        />

                        {[1, 2, 3, 4, 5, 6, 7].map((stageNum) => {
                            const Icon = STAGE_ICONS[stageNum - 1];
                            const isCompleted = stageNum < currentStage;
                            const isCurrent = stageNum === currentStage;
                            const stageHistory = timeline.find((h) => h.stage === stageNum);

                            return (
                                <Tooltip
                                    key={stageNum}
                                    content={
                                        <div className="px-2 py-1.5 max-w-[250px]">
                                            <p className="font-semibold text-xs">
                                                Stage {stageNum}: {STAGE_LABELS[stageNum]}
                                            </p>
                                            {stageHistory && (
                                                <>
                                                    <Divider className="my-1" />
                                                    {stageHistory.enteredAt ? (
                                                        <p className="text-[11px] text-gray-400">
                                                            📅 Entered: {format(new Date(stageHistory.enteredAt), "MMM dd, yyyy 'at' h:mm a")}
                                                        </p>
                                                    ) : (
                                                        <p className="text-[11px] text-gray-400">📅 Entered: Unknown</p>
                                                    )}
                                                    {stageHistory.exitedAt && (
                                                        <p className="text-[11px] text-gray-400">
                                                            📤 Exited: {format(new Date(stageHistory.exitedAt), "MMM dd, yyyy 'at' h:mm a")}
                                                        </p>
                                                    )}
                                                    {stageHistory.dwellTimeMinutes != null && (
                                                        <p className="text-[11px] text-blue-400 font-medium">
                                                            ⏱️ Dwell: {stageHistory.dwellTimeMinutes < 60
                                                                ? `${stageHistory.dwellTimeMinutes}m`
                                                                : `${(stageHistory.dwellTimeMinutes / 60).toFixed(1)}h`
                                                            }
                                                        </p>
                                                    )}
                                                    {stageHistory.advancedByName && (
                                                        <p className="text-[11px] text-gray-400">
                                                            👤 By: {stageHistory.advancedByName}
                                                        </p>
                                                    )}
                                                    {stageHistory.notes && (
                                                        <p className="text-[11px] italic text-gray-300 mt-1">
                                                            💬 "{stageHistory.notes}"
                                                        </p>
                                                    )}
                                                    {!stageHistory.exitedAt && isCurrent && stageHistory.enteredAt && (
                                                        <p className="text-[11px] text-amber-400 mt-1">
                                                            🔄 In progress — {formatDistanceToNow(new Date(stageHistory.enteredAt), { addSuffix: false })} elapsed
                                                        </p>
                                                    )}
                                                </>
                                            )}
                                            {!stageHistory && (
                                                <p className="text-[11px] text-gray-500 mt-1">Not yet reached</p>
                                            )}
                                        </div>
                                    }
                                    placement="bottom"
                                    delay={200}
                                >
                                    <div className="relative z-10 flex flex-col items-center cursor-pointer group">
                                        <div
                                            className={`
                                                w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold
                                                transition-all duration-300 border-2
                                                ${isCompleted
                                                    ? "bg-primary border-primary text-white shadow-md"
                                                    : isCurrent
                                                        ? "bg-primary/20 border-primary text-primary shadow-lg ring-4 ring-primary/10 animate-pulse"
                                                        : "bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-400"
                                                }
                                                group-hover:scale-110
                                            `}
                                        >
                                            {isCompleted ? (
                                                <CheckCircle className="w-4 h-4" />
                                            ) : (
                                                <Icon className="w-3.5 h-3.5" />
                                            )}
                                        </div>
                                        <span
                                            className={`mt-1.5 text-[9px] leading-tight text-center max-w-[50px] ${isCurrent ? "font-semibold text-primary"
                                                : isCompleted ? "text-gray-700 dark:text-gray-300" : "text-gray-400"
                                                }`}
                                        >
                                            {STAGE_SHORT[stageNum - 1]}
                                        </span>

                                        {/* Dwell time badge */}
                                        {isCompleted && stageHistory?.dwellTimeMinutes != null && (
                                            <Chip size="sm" variant="flat" color="primary" className="mt-0.5 h-4 text-[8px] px-1">
                                                {stageHistory.dwellTimeMinutes < 60
                                                    ? `${stageHistory.dwellTimeMinutes}m`
                                                    : `${Math.round(stageHistory.dwellTimeMinutes / 60)}h`
                                                }
                                            </Chip>
                                        )}
                                    </div>
                                </Tooltip>
                            );
                        })}
                    </div>

                    {/* Time-Elapsed Progress Bar */}
                    {timeProgress?.estimatedTotalHours > 0 && (
                        <div className="space-y-1.5">
                            <div className="flex justify-between text-xs">
                                <span className="text-gray-500 flex items-center gap-1">
                                    <Timer className="w-3 h-3" />
                                    Time Progress
                                </span>
                                <span className={`font-medium ${timeProgress.isOverdue ? "text-red-500" : "text-gray-700 dark:text-gray-300"}`}>
                                    {timeProgress.hoursElapsed}h / {timeProgress.estimatedTotalHours}h
                                    {timeProgress.isOverdue && (
                                        <span className="ml-1 text-red-500">
                                            (⚠ +{Math.abs(timeProgress.hoursRemaining)}h overdue)
                                        </span>
                                    )}
                                </span>
                            </div>
                            <Progress
                                value={Math.min(timeProgress.timeElapsedPercentage || 0, 100)}
                                color={timeProgress.isOverdue ? "danger" : timeProgress.timeElapsedPercentage > 75 ? "warning" : "primary"}
                                size="sm"
                                className="max-w-full"
                            />
                        </div>
                    )}

                    {/* Stage 7 — Delivered */}
                    {currentStage === 7 && (
                        <div className="text-center p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                            <p className="text-sm font-semibold text-green-700 dark:text-green-400 flex items-center justify-center gap-2">
                                ✨ Task Delivered Successfully ✨
                            </p>
                        </div>
                    )}

                    {/* Your Role Info */}
                    {myEmployee && currentStage < 7 && (
                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 rounded-lg px-3 py-2">
                            <User className="w-3 h-3" />
                            <span>Your role: <strong className="text-gray-700 dark:text-gray-300">{myWorkType}</strong></span>
                            {canAdvance && (
                                <Chip size="sm" variant="flat" color="success" className="text-[10px] h-5 ml-auto">
                                    You can advance
                                </Chip>
                            )}
                        </div>
                    )}

                    {/* Expand History */}
                    {timeline.length > 0 && (
                        <div>
                            <Button
                                variant="light"
                                size="sm"
                                className="w-full text-gray-500 text-xs h-7"
                                startContent={<History className="w-3 h-3" />}
                                endContent={showHistory ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                onPress={() => setShowHistory(!showHistory)}
                            >
                                Stage History ({timeline.length} entries)
                            </Button>
                            {showHistory && (
                                <div className="mt-2 space-y-2 pl-3 border-l-2 border-primary/30 animate-appearance-in">
                                    {timeline.map((entry, i) => (
                                        <div key={i} className="relative">
                                            <div className={`absolute -left-[9px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-gray-900 ${entry.stage < currentStage ? "bg-primary"
                                                : entry.stage === currentStage ? "bg-amber-500 animate-pulse" : "bg-gray-300"
                                                }`} />
                                            <div className="pl-3">
                                                <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                                                    Stage {entry.stage}: {entry.label}
                                                </p>
                                                <p className="text-[10px] text-gray-500">
                                                    Entered: {format(new Date(entry.enteredAt), "MMM dd 'at' h:mm a")}
                                                    {entry.advancedByName && ` • by ${entry.advancedByName}`}
                                                </p>
                                                {entry.dwellTimeMinutes != null && (
                                                    <p className="text-[10px] text-blue-500">
                                                        ⏱ {entry.dwellTimeMinutes < 60 ? `${entry.dwellTimeMinutes}m` : `${(entry.dwellTimeMinutes / 60).toFixed(1)}h`}
                                                    </p>
                                                )}
                                                {entry.notes && (
                                                    <p className="text-[10px] italic text-gray-400 mt-0.5">"{entry.notes}"</p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </CardBody>
            </Card>

            {/* Advance Modal */}
            <Modal isOpen={showAdvanceModal} onClose={() => setShowAdvanceModal(false)} size="md">
                <ModalContent>
                    <ModalHeader>
                        <div>
                            <h3 className="text-base font-bold">Advance to Stage {currentStage + 1}</h3>
                            <p className="text-xs text-gray-500">
                                Moving from "{STAGE_SHORT[currentStage - 1]}" to "{STAGE_SHORT[currentStage]}"
                            </p>
                        </div>
                    </ModalHeader>
                    <ModalBody>
                        <Textarea
                            label="Notes (optional)"
                            placeholder="Add notes for this transition..."
                            value={advanceNotes}
                            onValueChange={setAdvanceNotes}
                            minRows={3}
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setShowAdvanceModal(false)}>Cancel</Button>
                        <Button
                            color="primary"
                            isLoading={advancing}
                            endContent={!advancing && <ArrowRight className="h-4 w-4" />}
                            onPress={handleAdvance}
                        >
                            {advancing ? "Advancing..." : "Advance Stage"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </>
    );
}
