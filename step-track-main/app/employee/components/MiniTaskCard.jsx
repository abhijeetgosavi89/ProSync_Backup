"use client";

/**
 * MiniTaskCard - Compact task card with hover effects and click-to-expand
 * 
 * Features:
 * - Compact design showing essential info
 * - Priority color-coded border
 * - Smooth hover animations
 * - Click to view full details
 * - Professional gradient overlays
 */

import { Card, CardBody, Progress, Chip } from "@heroui/react";
import { useSelector } from "react-redux";
import { daysUntilDue, isTaskOverdue as sharedIsTaskOverdue } from "@/app/utilities/globalFunctions";
import {
    Calendar,
    Clock,
    AlertCircle,
    CheckCircle,
    Users,
    Flag,
    ExternalLink,
} from "lucide-react";

export default function MiniTaskCard({ task, onViewDetails, compact = false }) {
    // Priority colors with gradients
    const getPriorityStyles = (priority) => {
        switch (priority) {
            case 'High':
                return {
                    border: 'border-l-red-500',
                    bg: 'from-red-50/50 to-transparent dark:from-red-950/20',
                    badge: 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300'
                };
            case 'Medium':
                return {
                    border: 'border-l-amber-500',
                    bg: 'from-amber-50/50 to-transparent dark:from-amber-950/20',
                    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                };
            case 'Low':
                return {
                    border: 'border-l-emerald-500',
                    bg: 'from-emerald-50/50 to-transparent dark:from-emerald-950/20',
                    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                };
            default:
                return {
                    border: 'border-l-gray-400',
                    bg: 'from-gray-50/50 to-transparent dark:from-gray-950/20',
                    badge: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                };
        }
    };

    // Status colors
    const getStatusStyles = (status) => {
        switch (status) {
            case 'Completed':
                return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300';
            case 'In Progress':
                return 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300';
            case 'Pending':
                return 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300';
            case 'Not Started':
                return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
            default:
                return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
        }
    };

    // Progress bar color
    const getProgressColor = (percentage) => {
        if (percentage >= 100) return 'success';
        if (percentage >= 70) return 'primary';
        if (percentage >= 30) return 'warning';
        return 'danger';
    };

    // Format due date
    const formatDueDate = (dateString) => {
        if (!dateString) return 'No due date';
        const date = new Date(dateString);
        const today = new Date();
        const diffDays = Math.ceil((date - today) / (1000 * 60 * 60 * 24));

        if (diffDays < 0) return `${Math.abs(diffDays)}d overdue`;
        if (diffDays === 0) return 'Due today';
        if (diffDays === 1) return 'Due tomorrow';
        if (diffDays <= 7) return `${diffDays}d left`;
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    const loggedInUser = useSelector((state) => state.user.user);

    // Status calculations matching TaskDataTable highlights
    const isCompleted = task.draftingStatus === "Completed" || (task.completionPercentage || 0) >= 100;
    const dueDate = (task.revisedDueDate || task.dueDateByClient) || task.dueDate;

    // IST day boundaries, shared with the server's taskStatus rule — the old
    // inline version used the browser's local midnight, which drifts for any
    // viewer outside IST.
    const daysLeft = daysUntilDue(dueDate);

    // Define states exactly matching TaskDataTable
    const isOverdue = !isCompleted && sharedIsTaskOverdue(dueDate, task.draftingStatus);
    const isOnHold = !isCompleted && task.draftingStatus === "On Hold";
    const isDueToday = !isCompleted && daysLeft === 0;
    const isExtended = !isCompleted && dueDate && (task.employee || []).some(emp => 
        (emp.workLogs || []).some(log => {
            const logDate = new Date(log.date);
            logDate.setHours(0, 0, 0, 0);
            const dueDateObj = new Date(dueDate);
            dueDateObj.setHours(0, 0, 0, 0);
            const h = parseFloat(log.hours) || 0;
            const qh = parseFloat(log.qcHours) || 0;
            return logDate > dueDateObj && (h > 0 || qh > 0);
        })
    );

    // Check if logged-in user has errors on this task themselves
    const hasUserErrors = (() => {
        if (!loggedInUser?._id) return false;
        const empRecord = (task.employee || []).find(emp => 
            (emp._id || emp.employeeId || "").toString() === loggedInUser._id.toString()
        );
        return (empRecord?.employeeErrors || []).length > 0;
    })();

    const priorityStyles = getPriorityStyles(task.priority);
    const isUrgent = task.isUrgent && !isOverdue;

    // Dynamic background, border, and ring colors
    const cardHighlightClasses = (() => {
        if (hasUserErrors) {
            return "border-l-4 border-l-red-600 bg-red-50/90 dark:bg-red-950/20 ring-2 ring-red-500 shadow-[0_0_12px_rgba(239,68,68,0.4)] z-10 animate-pulse";
        }
        if (isOverdue) {
            return "border-l-4 border-l-red-600 bg-red-100/20 dark:bg-red-950/20 ring-1 ring-red-300 dark:ring-red-700/60";
        }
        if (isOnHold) {
            return "border-l-4 border-l-purple-600 bg-purple-100/20 dark:bg-purple-950/20 ring-1 ring-purple-300 dark:ring-purple-700/60";
        }
        if (isExtended) {
            return "border-l-4 border-l-pink-600 bg-pink-100/20 dark:bg-pink-950/20 ring-1 ring-pink-300 dark:ring-pink-700/60";
        }
        if (isDueToday) {
            return "border-l-4 border-l-blue-600 bg-blue-100/20 dark:bg-blue-950/20 ring-1 ring-blue-300 dark:ring-blue-700/60";
        }
        return `border-l-4 ${priorityStyles.border} bg-gradient-to-r ${priorityStyles.bg} dark:bg-gradient-to-br dark:from-gray-800/90 dark:via-gray-850/80 dark:to-gray-900/70 ${isUrgent ? 'ring-1 ring-amber-300 dark:ring-amber-700/60' : ''}`;
    })();

    return (
        <Card
            isPressable
            onPress={() => onViewDetails?.(task)}
            className={`
        group relative overflow-hidden cursor-pointer
        shadow-sm hover:shadow-xl
        dark:shadow-lg dark:shadow-black/30 dark:hover:shadow-xl dark:hover:shadow-black/40
        transition-all duration-200 ease-out
        hover:-translate-y-1 hover:scale-[1.02]
        dark:border-l-4 dark:border-gray-700/50
        ${cardHighlightClasses}
      `}
        >
            {/* Shine effect on hover */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                      opacity-0 group-hover:opacity-100 transition-opacity duration-300
                      -translate-x-full group-hover:translate-x-full pointer-events-none"
                style={{ transition: 'transform 0.6s ease-in-out, opacity 0.3s' }}
            />

            <CardBody className={`${compact ? 'p-3' : 'p-4'} relative`}>
                {/* Header: Project name + Priority */}
                <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                        <h4 className={`font-semibold text-gray-900 dark:text-white truncate ${compact ? 'text-sm' : 'text-base'}`}>
                            {task.project?.projectName || 'Unnamed Project'}
                        </h4>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5 font-medium">
                            {task.project?.projectNumber && <span className="text-primary dark:text-blue-400 mr-1">{task.project.projectNumber}</span>}
                            {task.project?.projectNumber && task.project?.clientName && <span className="mx-1 text-gray-300 dark:text-gray-600">•</span>}
                            {task.project?.clientName || 'No Client'}
                        </p>
                    </div>

                    {/* Priority & Error Indicator */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        {hasUserErrors && (
                            <Chip size="sm" color="danger" variant="solid" className="text-[9px] font-bold px-1.5 py-0.5 animate-bounce">
                                ⚠️ ERROR
                            </Chip>
                        )}
                        <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wide ${priorityStyles.badge}`}>
                            {task.priority?.[0] || '—'}
                        </div>
                    </div>
                </div>

                {/* Progress bar */}
                <div className="mb-3">
                    <div className="flex justify-between items-center mb-1">
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wide">Progress</span>
                        <span className="text-xs font-semibold">{task.completionPercentage || 0}%</span>
                    </div>
                    <Progress
                        value={task.completionPercentage || 0}
                        color={getProgressColor(task.completionPercentage || 0)}
                        size="sm"
                        className="max-w-full"
                        aria-label="Task progress"
                    />
                </div>

                {/* Status badge */}
                <div className="flex items-center justify-between mb-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${getStatusStyles(task.draftingStatus)}`}>
                        {task.draftingStatus || 'Unknown'}
                    </span>

                    {/* Quick indicators */}
                    <div className="flex items-center gap-1">
                        {task.queryRfi && (
                            <div className="w-4 h-4 rounded-full bg-yellow-100 dark:bg-yellow-900/50 flex items-center justify-center" title="Has Query/RFI">
                                <AlertCircle className="w-2.5 h-2.5 text-yellow-600" />
                            </div>
                        )}
                        {task.isTaskDelivered && (
                            <div className="w-4 h-4 rounded-full bg-green-100 dark:bg-green-900/50 flex items-center justify-center" title="Delivered">
                                <CheckCircle className="w-2.5 h-2.5 text-green-600" />
                            </div>
                        )}
                        {task.logSheetLink && (
                            <div className="w-4 h-4 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center" title="Log Sheet Available">
                                <ExternalLink className="w-2.5 h-2.5 text-blue-600" />
                            </div>
                        )}
                    </div>
                </div>

                {/* Key metrics row */}
                <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400 border-t border-gray-100 dark:border-gray-700/50 pt-2">
                    {/* Due date */}
                    <div className={`flex items-center gap-1 ${isOverdue ? 'text-red-600 font-medium' : isUrgent ? 'text-amber-600 font-medium' : ''}`}>
                        <Calendar className="w-3 h-3" />
                        <span>{formatDueDate((task.revisedDueDate || task.dueDateByClient))}</span>
                    </div>

                    {/* Hours logged */}
                    <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{task.userHours || 0}h</span>
                    </div>

                    {/* Team size */}
                    {task.totalTeamMembers > 1 && (
                        <div className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            <span>{task.totalTeamMembers}</span>
                        </div>
                    )}
                </div>

                {/* Error indicator if any */}

            </CardBody>

            {/* ✅ Quick Actions Footer */}
            {!compact && task.logSheetLink && (
                <div className="px-4 py-2 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-100 dark:border-gray-700/50 flex gap-2">
                    {task.logSheetLink && (
                        <div
                            role="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                window.open(task.logSheetLink, '_blank');
                            }}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded text-xs font-medium 
                                         bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600
                                         hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 
                                         dark:hover:bg-blue-900/30 dark:hover:text-blue-300 dark:hover:border-blue-700
                                         transition-colors cursor-pointer"
                        >
                            <ExternalLink className="w-3 h-3" />
                            Log Sheet
                        </div>
                    )}
                </div>
            )}
        </Card>
    );
}

