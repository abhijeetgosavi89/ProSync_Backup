"use client";

import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    Tabs,
    TabsList,
    TabsTrigger,
    TabsContent,
} from "@/components/ui/tabs";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Avatar,
    AvatarFallback,
    AvatarImage,
} from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

import {
    Shield,
    CheckCircle,
    AlertTriangle,
    FileEdit,
    RotateCcw,
    UserCheck,
    Send,
    MessageCircle,
    Clock,
    History,
    X,
    ChevronDown,
} from "lucide-react";

import { toast } from "sonner"; // Using Sonner as requested

import { PostCall, GetCall } from "@/app/assets/apicall";
import QCStatusBadge from "./QCStatusBadge";

// Helper function for user initials
const getInitials = (name) => {
    if (!name) return "??";
    return name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
};

export default function QCWorkflowPanel({ task, refreshTask }) {
    const user = useSelector((state) => state.user.user);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [workflowStatus, setWorkflowStatus] = useState("pending");

    // Modal states
    const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
    const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
    const [returnReason, setReturnReason] = useState("");
    const [errorType, setErrorType] = useState("minor_error");
    const [qcNotes, setQcNotes] = useState("");

    // Initialize status from task
    useEffect(() => {
        if (task?.qcWorkflow?.status) {
            setWorkflowStatus(task.qcWorkflow.status);
        }
    }, [task]);

    // Handle QC Action (Approve, Return, Start Review, etc.)
    const handleQCAction = async (action, payload = {}) => {
        setIsSubmitting(true);
        try {
            // Updated endpoint to match likely backend route for QC workflow
            // Assuming endpoint structure: /api/task/:id/qc-workflow
            const endpoint = `task/${task._id}/qc-workflow`;

            const body = {
                action,
                performedBy: user?._id,
                performedByName: `${user?.firstName} ${user?.lastName}`,
                ...payload,
            };

            const response = await PostCall(endpoint, body, user?.token);

            if (response?.data?.success || response?.success) { // Handle axios or direct response
                toast.success(`Action "${action}" completed successfully`);
                setReturnReason("");
                setQcNotes("");
                setIsReturnModalOpen(false);
                setIsApproveModalOpen(false);
                if (refreshTask) refreshTask();
            } else {
                toast.error(response?.data?.message || "Action failed");
            }
        } catch (error) {
            console.error("QC Action Error:", error);
            toast.error("An error occurred while processing the QC action");
        } finally {
            setIsSubmitting(false);
        }
    };

    // Calculate error rectification progress
    const errorProgress = React.useMemo(() => {
        if (!task?.employeeErrors || task.employeeErrors.length === 0) return 100;
        const resolved = task.employeeErrors.filter(e => e.resolved).length;
        return (resolved / task.employeeErrors.length) * 100;
    }, [task]);

    // Permissions check (simplified)
    const canPerformQC = user?.role === 'admin' || user?.role === 'super-admin' || user?.role === 'manager';

    if (!task) return null;

    return (
        <Card className=" border-l-4 border-l-purple-500 shadow-sm">
            <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Shield className="w-5 h-5 text-purple-600" />
                        <CardTitle className="text-lg font-bold text-foreground">
                            Quality Control Workflow
                        </CardTitle>
                    </div>
                    <QCStatusBadge status={workflowStatus} size="sm" style="pill" />
                </div>
            </CardHeader>
            <CardContent>
                {/* Workflow Steps / Status View */}
                <div className="space-y-4">
                    {/* Status Info */}
                    <div className="bg-secondary/30 p-3 rounded-lg border border-border">
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-sm font-medium text-muted-foreground">Current Reviewer</span>
                            <div className="flex items-center gap-2">
                                <Avatar className="h-6 w-6">
                                    <AvatarImage src={task.qcWorkflow?.reviewerAvatar} />
                                    <AvatarFallback className="text-[10px]">
                                        {getInitials(task.qcWorkflow?.reviewerName || "Unassigned")}
                                    </AvatarFallback>
                                </Avatar>
                                <span className="text-sm">
                                    {task.qcWorkflow?.reviewerName || "Unassigned"}
                                </span>
                            </div>
                        </div>

                        {/* Error Progress if errors exist */}
                        {(task.employeeErrors?.length > 0) && (
                            <div className="mt-3">
                                <div className="flex justify-between text-xs mb-1">
                                    <span>Error Rectification</span>
                                    <span>{errorProgress.toFixed(0)}%</span>
                                </div>
                                <Progress value={errorProgress} className="h-2" />
                            </div>
                        )}
                    </div>

                    {/* Action Buttons */}
                    {canPerformQC && (
                        <div className="grid grid-cols-2 gap-2 mt-4">
                            {workflowStatus === "pending" && (
                                <Button
                                    className="w-full col-span-2 bg-purple-600 hover:bg-purple-700 text-white"
                                    onClick={() => handleQCAction("START_REVIEW")}
                                    disabled={isSubmitting}
                                >
                                    <Eye className="w-4 h-4 mr-2" />
                                    Start QC Review
                                </Button>
                            )}

                            {workflowStatus === "in_review" && (
                                <>
                                    <Button
                                        variant="default"
                                        className="bg-green-600 hover:bg-green-700 text-white"
                                        onClick={() => setIsApproveModalOpen(true)}
                                        disabled={isSubmitting}
                                    >
                                        <CheckCircle className="w-4 h-4 mr-2" />
                                        Approve
                                    </Button>
                                    <Button
                                        variant="destructive"
                                        onClick={() => setIsReturnModalOpen(true)}
                                        disabled={isSubmitting}
                                    >
                                        <RotateCcw className="w-4 h-4 mr-2" />
                                        Return (Errors)
                                    </Button>
                                </>
                            )}

                            {workflowStatus === "errors_found" && (
                                <div className="col-span-2 text-center text-sm text-muted-foreground py-2 bg-red-50 dark:bg-red-900/10 rounded">
                                    <AlertTriangle className="w-4 h-4 inline mr-2 text-red-500" />
                                    Waiting for employee changes
                                </div>
                            )}

                            {workflowStatus === "rectification_pending" && (
                                <Button
                                    className="w-full col-span-2 bg-blue-600 hover:bg-blue-700 text-white"
                                    onClick={() => handleQCAction("VERIFY_FIXES")}
                                    disabled={isSubmitting}
                                >
                                    <CheckCircle className="w-4 h-4 mr-2" />
                                    Verify Corrections
                                </Button>
                            )}

                            {workflowStatus === "cleared" && (
                                <div className="col-span-2 text-center text-sm text-muted-foreground py-2 bg-green-50 dark:bg-green-900/10 rounded">
                                    <Shield className="w-4 h-4 inline mr-2 text-green-500" />
                                    QC Cleared & Approved
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </CardContent>

            {/* Footer with Timestamp */}
            {task.qcWorkflow?.lastUpdated && (
                <CardFooter className="py-2 bg-muted/20 border-t border-border mt-auto">
                    <p className="text-[10px] text-muted-foreground w-full text-center flex items-center justify-center gap-1">
                        <History className="w-3 h-3" />
                        Last updated: {new Date(task.qcWorkflow.lastUpdated).toLocaleString()}
                    </p>
                </CardFooter>
            )}


            {/* Return / Report Error Modal */}
            <Dialog open={isReturnModalOpen} onOpenChange={setIsReturnModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600">
                            <AlertTriangle className="w-5 h-5" />
                            Return Task for Correction
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Error Severity</label>
                            <Select value={errorType} onValueChange={setErrorType}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select severity" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="minor_error">Minor Error (Formatting, Typos)</SelectItem>
                                    <SelectItem value="major_error">Major Error (Data accuracy, Missing info)</SelectItem>
                                    <SelectItem value="critical_error">Critical Error (Wrong client, Policy breach)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Description of Issues</label>
                            <Textarea
                                placeholder="Describe the errors found..."
                                value={returnReason}
                                onChange={(e) => setReturnReason(e.target.value)}
                                className="min-h-[100px]"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsReturnModalOpen(false)}>Cancel</Button>
                        <Button
                            variant="destructive"
                            onClick={() => handleQCAction("MARK_ERRORS", {
                                errorType,
                                notes: returnReason
                            })}
                            disabled={!returnReason.trim() || isSubmitting}
                        >
                            Return for Correction
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Approval Modal */}
            <Dialog open={isApproveModalOpen} onOpenChange={setIsApproveModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-green-600">
                            <CheckCircle className="w-5 h-5" />
                            Approve Task
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <p className="text-sm text-muted-foreground">
                            Are you sure you want to clear this task? This indicates the quality meets all standards.
                        </p>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">QC Notes (Optional)</label>
                            <Textarea
                                placeholder="Any final comments..."
                                value={qcNotes}
                                onChange={(e) => setQcNotes(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsApproveModalOpen(false)}>Cancel</Button>
                        <Button
                            className="bg-green-600 hover:bg-green-700 text-white"
                            onClick={() => handleQCAction("APPROVE", { notes: qcNotes })}
                            disabled={isSubmitting}
                        >
                            Confirm Approval
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
