import mongoose from 'mongoose';
import Task, { ITask, IStageHistory, IAcknowledgment } from '../models/taskModel/task.model';
import { createAuditLog } from './auditLogService';
import { notifyStageChanged, notifyTaskAcknowledged, notifySpecificEmployees } from './notificationService';
import WebSocketService from '../utils/webSocket';
import { cacheService } from '../utils/memoryCache';

/**
 * 🔄 Task Lifecycle Service
 * 
 * Manages the 7-stage task lifecycle with:
 * - Stage advancement/revert with role-based validation
 * - Team acknowledgment gating (task details hidden until acknowledged)
 * - Stage dwell-time tracking for bottleneck detection
 * - Time-elapsed progress bar (% based on estimated hours since acknowledgment)
 * - Audit trail for all transitions
 */

// ═══════════════════════════════════════════════════════════════
// 📋 STAGE DEFINITIONS
// ═══════════════════════════════════════════════════════════════

export const LIFECYCLE_STAGES = [
    { stage: 1, label: 'Assigned – Awaiting Acknowledgment', percentage: 0 },
    { stage: 2, label: 'In Progress – Task Leader Working', percentage: 15 },
    { stage: 3, label: 'Review 1 – Initial QC by Task Leader', percentage: 40 },
    { stage: 4, label: 'Review 2 – QC Member Notified', percentage: 60 },
    { stage: 5, label: 'QC Complete – Comments Updated', percentage: 75 },
    { stage: 6, label: 'Final Review – Awaiting Upload', percentage: 95 },
    { stage: 7, label: 'Delivered – Sent to Client', percentage: 100 },
];

// Work types that can advance at each stage (keys are CURRENT stage)
// 1: Assigned -> In Progress
// 2: In Progress -> Review 1
// 3: Review 1 -> QC Review
// 4: QC Review -> QC Done
// 5: QC Done -> Final Review
// 6: Final Review -> Delivered
const STAGE_ADVANCE_ROLES: Record<number, string[]> = {
    1: ['*'], // All team members must acknowledge first
    2: ['Task Leader', 'Task Leading', 'QC+Task Leader', 'QC + Task Leading', 'Record Owner+Task Leader'],
    3: ['Task Leader', 'Task Leading', 'QC+Task Leader', 'QC + Task Leading', 'Record Owner+Task Leader'],
    // User Request: "QC member would have access and not Task Leader" for QC Review (Stage 4) and QC Done (Stage 5)
    4: ['QC Member', 'QC+Record Owner', 'QC + Record Owner'], 
    5: ['QC Member', 'QC+Record Owner', 'QC + Record Owner'], 
    // User Request: "After 5th Stage once QC done is completed for Final Review again Task Leader would have access"
    6: ['Task Leader', 'Task Leading', 'QC+Task Leader', 'QC + Task Leading', 'Record Owner+Task Leader'],
};

// Work types considered "QC" roles (notified at stage 3→4)
const QC_WORK_TYPES = ['QC Member', 'QC+Task Leader', 'QC + Task Leading', 'QC+Record Owner', 'QC + Record Owner'];

// Work types that can add/edit task categories
export const CATEGORY_EDIT_ROLES = [
    'Task Leader', 'Task Leading',
    'Record Owner+Task Leader',
    'QC Member',
    'QC+Task Leader', 'QC + Task Leading',
    'QC+Record Owner', 'QC + Record Owner',
];

// Admin roles
const ADMIN_ROLES = ['Super', 'admin', 'Super Developer'];

// ═══════════════════════════════════════════════════════════════
// 🔄 STAGE MANAGEMENT
// ═══════════════════════════════════════════════════════════════

interface UserContext {
    _id: string;
    firstName: string;
    lastName: string;
    email?: string;
    userRole: string;
}

interface AdvanceStageResult {
    success: boolean;
    message: string;
    task?: ITask;
    newStage?: number;
    notifications?: { employeeId: string; employeeName: string; type: string }[];
}

/**
 * Get the stage definition by stage number
 */
export function getStageDefinition(stageNumber: number) {
    return LIFECYCLE_STAGES.find(s => s.stage === stageNumber);
}

/**
 * Advance a task to the next lifecycle stage
 * Validates role permissions and prerequisite conditions
 */
export async function advanceStage(
    taskId: string,
    user: UserContext,
    notes?: string
): Promise<AdvanceStageResult> {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const currentStage = task.taskLifecycleStage?.stage || 1;
        const nextStage = currentStage + 1;

        if (nextStage > 7) {
            return { success: false, message: 'Task is already at the final stage (Delivered)' };
        }

        const isAdmin = ADMIN_ROLES.includes(user.userRole);
        const userName = `${user.firstName} ${user.lastName}`.trim();

        // ── Stage-specific validation ──

        // Stage 1→2: All team members must have acknowledged (admins can override)
        if (currentStage === 1 && !isAdmin) {
            const allEmployeeIds = (task.employee || []).map(e => (e._id || (e as any).employeeId)?.toString());
            const acknowledgedIds = (task.acknowledgments || [])
                .filter(a => a.stage === 1)
                .map(a => a.employeeId.toString());

            const unacknowledged = allEmployeeIds.filter(id => !acknowledgedIds.includes(id));
            if (unacknowledged.length > 0) {
                const unackNames = (task.employee || [])
                    .filter(e => unacknowledged.includes((e._id || (e as any).employeeId)?.toString()))
                    .map(e => e.name)
                    .join(', ');
                return {
                    success: false,
                    message: `Waiting for acknowledgment from: ${unackNames}`
                };
            }
        }

        // Role validation for non-admin users (stages 1-6)
        if (!isAdmin && currentStage >= 1) {
            const allowedRoles = STAGE_ADVANCE_ROLES[currentStage] || [];
            const userId = (user._id || '').toString().trim();
            const employeeInTask = (task.employee || []).find(
                e => (e._id || (e as any).employeeId)?.toString().trim() === userId
            );

            if (!employeeInTask) {
                return { success: false, message: 'You are not assigned to this task' };
            }

            // Split composite roles and normalize for comparison
            const myRoles = (employeeInTask.workType || '').split('+').map(r => r.trim().toLowerCase());
            const fullWorkType = (employeeInTask.workType || '').toLowerCase().trim();

            const hasRole = allowedRoles.some(
                role => role === '*' || myRoles.includes(role.toLowerCase().trim()) || fullWorkType === role.toLowerCase().trim()
            );

            if (!hasRole) {
                return {
                    success: false,
                    message: `Only ${allowedRoles.join(', ')} can advance from stage ${currentStage}`
                };
            }
        }

        // ── Execute stage transition ──
        const now = new Date();
        const nextStageDef = getStageDefinition(nextStage)!;

        // Close out current stage in history
        const stageHistory = task.stageHistory || [];
        const currentHistoryEntry = stageHistory.find(
            h => h.stage === currentStage && !h.exitedAt
        );
        if (currentHistoryEntry) {
            currentHistoryEntry.exitedAt = now;
            currentHistoryEntry.dwellTimeMinutes = Math.round(
                (now.getTime() - new Date(currentHistoryEntry.enteredAt).getTime()) / 60000
            );
        }

        // Add new stage entry
        stageHistory.push({
            stage: nextStage,
            label: nextStageDef.label,
            percentage: nextStageDef.percentage,
            enteredAt: now,
            advancedBy: new mongoose.Types.ObjectId(user._id),
            advancedByName: userName,
            notes: notes || undefined,
        } as IStageHistory);

        // Update current stage
        task.taskLifecycleStage = {
            stage: nextStage,
            label: nextStageDef.label,
            percentage: nextStageDef.percentage,
            updatedAt: now,
            updatedBy: new mongoose.Types.ObjectId(user._id),
            updatedByName: userName,
        } as any;

        task.stageHistory = stageHistory;
        task.updatedAt = now;
        task.updatedBy = new mongoose.Types.ObjectId(user._id);

        await task.save();

        // ✅ Push updated task for live UI updates
        WebSocketService.broadcastTaskEvent('task_updated', task, user._id.toString());

        // ── Determine notifications (computed sync, sent async) ──
        const notifications: { employeeId: string; employeeName: string; type: string }[] = [];

        // Stage 3→4: Notify QC members
        if (nextStage === 4) {
            (task.employee || []).forEach(emp => {
                if (QC_WORK_TYPES.includes(emp.workType)) {
                    notifications.push({
                        employeeId: emp._id.toString(),
                        employeeName: emp.name,
                        type: 'QC_REVIEW_NEEDED',
                    });
                }
            });
        }

        // Stage 5→6: Notify Task Leader
        if (nextStage === 6) {
            (task.employee || []).forEach(emp => {
                const tlTypes = ['Task Leader', 'Task Leading', 'QC+Task Leader', 'QC + Task Leading', 'Record Owner+Task Leader'];
                if (tlTypes.includes(emp.workType)) {
                    notifications.push({
                        employeeId: emp._id.toString(),
                        employeeName: emp.name,
                        type: 'QC_COMPLETE_REVIEW',
                    });
                }
            });
        }

        // ══════════════════════════════════════════════════════════
        // 🚀 FIRE-AND-FORGET: Audit log + notifications run in background
        //    Response is returned IMMEDIATELY — UI is not blocked
        // ══════════════════════════════════════════════════════════
        const taskIdStr = (task as any)._id.toString();
        const projectName = (task as any).project?.projectName || 'Task';
        const taskEmployees = (task.employee || []).map((e: any) => ({
            employeeId: e.employeeId?.toString() || e._id?.toString(),
            _id: e._id?.toString(),
            name: e.name,
        }));

        setImmediate(async () => {
            try {
                // Audit log (fire-and-forget)
                await createAuditLog({
                    entityType: 'task',
                    entityId: taskIdStr,
                    entityName: projectName,
                    action: 'STAGE_CHANGE',
                    actionDescription: `Task advanced from Stage ${currentStage} to Stage ${nextStage} (${nextStageDef.label})`,
                    changes: [{
                        field: 'taskLifecycleStage',
                        fieldLabel: 'Lifecycle Stage',
                        previousValue: `Stage ${currentStage}`,
                        newValue: `Stage ${nextStage} - ${nextStageDef.label}`,
                        changeType: 'modified'
                    }],
                    userId: user._id,
                    userName: userName,
                    userEmail: user.email || '',
                    metadata: { taskId: taskIdStr, notes: notes || `Stage advanced to ${nextStageDef.label}` },
                }).catch(err => console.error('Audit log error:', err));

                // Notify all employees about stage change
                await notifyStageChanged(
                    { _id: taskIdStr, projectName, employee: taskEmployees },
                    currentStage, nextStage, nextStageDef.label,
                    user._id?.toString(), userName
                ).catch(err => console.error('Stage notification error:', err));

                // Targeted notifications for QC/TL stages
                if (notifications.length > 0) {
                    const recipientIds = notifications.map(n => n.employeeId);
                    const notifType = nextStage === 4 ? 'QC Review Needed' : 'QC Complete — Ready for Final Review';
                    await notifySpecificEmployees(
                        recipientIds, 'stage_changed', notifType,
                        `"${projectName}" needs your attention at Stage ${nextStage}`,
                        taskIdStr,
                        { stage: nextStage, label: nextStageDef.label }
                    ).catch(err => console.error('Targeted notification error:', err));
                }
            } catch (bgErr) {
                console.error('Background task error (non-blocking):', bgErr);
            }
        });

        // ── Return immediately after save — UI is free ──
        return {
            success: true,
            message: `Task advanced to Stage ${nextStage}: ${nextStageDef.label}`,
            task,
            newStage: nextStage,
            notifications,
        };

    } catch (error: any) {
        console.error('Error advancing stage:', error);
        return { success: false, message: error.message || 'Failed to advance stage' };
    }
}

/**
 * Revert a task to the previous lifecycle stage (admin only)
 */
export async function revertStage(
    taskId: string,
    user: UserContext,
    reason: string
): Promise<AdvanceStageResult> {
    try {
        if (!ADMIN_ROLES.includes(user.userRole)) {
            return { success: false, message: 'Only admins can revert task stages' };
        }

        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const currentStage = task.taskLifecycleStage?.stage || 1;
        if (currentStage <= 1) {
            return { success: false, message: 'Task is already at Stage 1, cannot revert further' };
        }

        const prevStage = currentStage - 1;
        const prevStageDef = getStageDefinition(prevStage)!;
        const now = new Date();
        const userName = `${user.firstName} ${user.lastName}`.trim();

        // Close current stage in history
        const stageHistory = task.stageHistory || [];
        const currentHistoryEntry = stageHistory.find(
            h => h.stage === currentStage && !h.exitedAt
        );
        if (currentHistoryEntry) {
            currentHistoryEntry.exitedAt = now;
            currentHistoryEntry.dwellTimeMinutes = Math.round(
                (now.getTime() - new Date(currentHistoryEntry.enteredAt).getTime()) / 60000
            );
        }

        // Add reverted stage entry
        stageHistory.push({
            stage: prevStage,
            label: prevStageDef.label + ' (Reverted)',
            percentage: prevStageDef.percentage,
            enteredAt: now,
            advancedBy: new mongoose.Types.ObjectId(user._id),
            advancedByName: userName,
            notes: `Reverted: ${reason}`,
        } as IStageHistory);

        task.taskLifecycleStage = {
            stage: prevStage,
            label: prevStageDef.label,
            percentage: prevStageDef.percentage,
            updatedAt: now,
            updatedBy: new mongoose.Types.ObjectId(user._id),
            updatedByName: userName,
        } as any;

        task.stageHistory = stageHistory;
        task.updatedAt = now;
        task.updatedBy = new mongoose.Types.ObjectId(user._id);

        await task.save();

        // ✅ Push updated task for live UI updates
        WebSocketService.broadcastTaskEvent('task_updated', task, user._id.toString());

        // Audit log
        try {
            await createAuditLog({
                entityType: 'task',
                entityId: (task as any)._id.toString(),
                entityName: (task as any).project?.projectName || 'Unknown',
                action: 'STAGE_CHANGE',
                actionDescription: `Task reverted from Stage ${currentStage} to Stage ${prevStage}. Reason: ${reason}`,
                changes: [{
                    field: 'taskLifecycleStage',
                    fieldLabel: 'Lifecycle Stage',
                    previousValue: `Stage ${currentStage}`,
                    newValue: `Stage ${prevStage} - ${prevStageDef.label} (Reverted)`,
                    changeType: 'modified'
                }],
                userId: user._id,
                userName: userName,
                userEmail: user.email || '',
                metadata: {
                    taskId: task._id as any,
                    reason,
                },
            });
        } catch (auditErr) {
            console.error('Audit log error (non-blocking):', auditErr);
        }

        return {
            success: true,
            message: `Task reverted to Stage ${prevStage}: ${prevStageDef.label}`,
            task,
            newStage: prevStage,
        };

    } catch (error: any) {
        console.error('Error reverting stage:', error);
        return { success: false, message: error.message || 'Failed to revert stage' };
    }
}

// ═══════════════════════════════════════════════════════════════
// ✅ ACKNOWLEDGMENT SYSTEM
// ═══════════════════════════════════════════════════════════════

/**
 * Employee acknowledges a task at the current stage
 * At Stage 1, this is required from ALL team members before task details are visible
 */
export async function acknowledgeTask(
    taskId: string,
    user: UserContext
): Promise<{ success: boolean; message: string; task?: ITask; allAcknowledged?: boolean }> {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const currentStage = task.taskLifecycleStage?.stage || 1;
        const userName = `${user.firstName} ${user.lastName}`.trim();

        // Check if employee is assigned to this task
        const userId = (user._id || '').toString().trim();
        const employeeInTask = (task.employee || []).find(
            e => (e._id || (e as any).employeeId)?.toString().trim() === userId
        );
        if (!employeeInTask && !ADMIN_ROLES.includes(user.userRole)) {
            return { success: false, message: 'You are not assigned to this task' };
        }

        // Check if already acknowledged at this stage
        const alreadyAcked = (task.acknowledgments || []).find(
            a => a.employeeId.toString().trim() === userId && a.stage === currentStage
        );
        if (alreadyAcked) {
            return { success: false, message: 'You have already acknowledged this task at this stage' };
        }

        const now = new Date();

        // Find when the employee was notified (stage entry time)
        const stageEntry = (task.stageHistory || []).find(
            h => h.stage === currentStage
        );
        const notifiedAt = stageEntry?.enteredAt || task.createdAt;
        const responseTimeMinutes = Math.round(
            (now.getTime() - new Date(notifiedAt).getTime()) / 60000
        );

        // Add acknowledgment
        const acknowledgment: IAcknowledgment = {
            employeeId: new mongoose.Types.ObjectId(user._id),
            employeeName: userName,
            workType: employeeInTask?.workType || user.userRole,
            stage: currentStage,
            acknowledgedAt: now,
            notifiedAt: notifiedAt,
            responseTimeMinutes,
        } as any;

        if (!task.acknowledgments) task.acknowledgments = [];
        task.acknowledgments.push(acknowledgment as any);

        task.updatedAt = now;
        task.updatedBy = new mongoose.Types.ObjectId(user._id);

        await task.save();

        // ✅ Push updated task for live UI updates
        WebSocketService.broadcastTaskEvent('task_updated', task, user._id.toString());

        // Check if all team members have acknowledged at Stage 1
        let allAcknowledged = false;
        if (currentStage === 1) {
            const allEmployeeIds = (task.employee || []).map(e => (e._id || (e as any).employeeId)?.toString());
            const acknowledgedIds = (task.acknowledgments || [])
                .filter(a => a.stage === 1)
                .map(a => a.employeeId.toString());

            allAcknowledged = allEmployeeIds.every(id => acknowledgedIds.includes(id));
        }

        // Audit log
        try {
            await createAuditLog({
                entityType: 'task',
                entityId: (task as any)._id.toString(),
                entityName: (task as any).project?.projectName || 'Unknown',
                action: 'TASK_ACKNOWLEDGED',
                actionDescription: `${userName} acknowledged task at Stage ${currentStage} (response time: ${responseTimeMinutes}m)`,
                changes: [{
                    field: 'acknowledgments',
                    fieldLabel: 'Task Acknowledgment',
                    previousValue: null,
                    newValue: `${userName} - Stage ${currentStage}`,
                    changeType: 'added'
                }],
                userId: user._id,
                userName: userName,
                userEmail: user.email || '',
                metadata: {
                    taskId: task._id as any,
                    notes: `Response time: ${responseTimeMinutes} minutes`,
                },
            });
        } catch (auditErr) {
            console.error('Audit log error (non-blocking):', auditErr);
        }

        // ── Send notification to Task Leader about acknowledgment (non-blocking) ──
        try {
            const TL_TYPES = ['Task Leader', 'Task Leading', 'QC+Task Leader', 'QC + Task Leading', 'Record Owner+Task Leader'];
            const taskLeaders = (task.employee || []).filter((e: any) => TL_TYPES.includes(e.workType));
            for (const tl of taskLeaders) {
                const tlUserId = (tl as any).employeeId?.toString() || (tl as any)._id?.toString();
                if (tlUserId && tlUserId !== user._id?.toString()) {
                    await notifyTaskAcknowledged(
                        (task as any)._id.toString(),
                        (task as any).project?.projectName || 'Task',
                        userName,
                        tlUserId,
                        responseTimeMinutes
                    );
                }
            }
        } catch (notifyErr) {
            console.error('Notification error (non-blocking):', notifyErr);
        }

        return {
            success: true,
            message: allAcknowledged
                ? 'All team members have acknowledged. Task details are now visible.'
                : `Acknowledged successfully (${responseTimeMinutes}m response time)`,
            task,
            allAcknowledged,
        };

    } catch (error: any) {
        console.error('Error acknowledging task:', error);
        return { success: false, message: error.message || 'Failed to acknowledge task' };
    }
}

// ═══════════════════════════════════════════════════════════════
// 🔔 NUDGE PENDING ACKNOWLEDGMENTS
// ═══════════════════════════════════════════════════════════════

/**
 * Send reminder notifications to team members who haven't acknowledged yet.
 * Can be triggered by Task Leaders or Admins.
 */
export async function nudgePendingAcknowledgments(
    taskId: string,
    user: UserContext
): Promise<{ success: boolean; message: string; nudgedCount?: number; nudgedNames?: string[] }> {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const currentStage = task.taskLifecycleStage?.stage || 1;
        const nudgerId = (user._id || '').toString().trim();

        // 1. Access Control: Check if nudger is Admin/SuperDev OR assigned to the task
        const isAdmin = ADMIN_ROLES.includes(user.userRole);
        const nudgerInTask = (task.employee || []).find(
            e => (e._id || (e as any).employeeId)?.toString().trim() === nudgerId
        );

        if (!isAdmin && !nudgerInTask) {
            return { success: false, message: 'Only team members assigned to this task can send reminders' };
        }

        // 2. Rate Limiting: 1-minute cooldown for bulk nudges
        const bulkCacheKey = `nudge_bulk:${taskId}`;
        if (cacheService.has(bulkCacheKey)) {
            return { success: false, message: 'Please wait 1 minute before sending bulk reminders again.' };
        }

        const allEmployeeIds = (task.employee || []).map(e => (e._id || (e as any).employeeId)?.toString());
        const acknowledgedIds = (task.acknowledgments || [])
            .filter(a => a.stage === currentStage)
            .map(a => a.employeeId.toString());

        const pendingIds = allEmployeeIds.filter(id => !acknowledgedIds.includes(id));

        if (pendingIds.length === 0) {
            return { success: true, message: 'All team members have already acknowledged', nudgedCount: 0 };
        }

        const pendingNames: string[] = [];
        const projectName = (task as any).project?.projectName || 'Task';

        // Send notification & email to each pending member (send-and-forget to avoid blocking UI)
        setImmediate(async () => {
            try {
                for (const pendingId of pendingIds) {
                    const emp = (task.employee || []).find(e => (e._id || (e as any).employeeId)?.toString() === pendingId);
                    if (emp) {
                        pendingNames.push(emp.name);
                    }
                }

                const title = '⏰ Reminder: Please Acknowledge Task';
                const message = `"${projectName}" is waiting for your acknowledgment at Stage ${currentStage}. Please acknowledge to allow the task to proceed.`;

                await notifySpecificEmployees(
                    pendingIds,
                    'acknowledgment_reminder',
                    title,
                    message,
                    (task as any)._id.toString(),
                    { stage: currentStage, nudgedBy: `${user.firstName} ${user.lastName}`.trim() }
                );

                // Also dispatch email notification to each pending employee
                const { sendDualReminder } = await import('./reminderService');
                for (const pendingId of pendingIds) {
                    sendDualReminder({
                        userId: pendingId,
                        title,
                        message,
                        taskId: (task as any)._id.toString(),
                        reminderType: 'acknowledgment_reminder',
                    }).catch(mailErr => console.error(`Bulk nudge email error for ${pendingId}:`, mailErr));
                }
            } catch (notifyErr) {
                console.error('Nudge notification error (non-blocking):', notifyErr);
            }
        });

        // 3. Set Cooldown
        cacheService.set(bulkCacheKey, true, 60);

        return {
            success: true,
            message: `Reminder sent to ${pendingIds.length} pending member(s): ${pendingNames.join(', ')}`,
            nudgedCount: pendingIds.length,
            nudgedNames: pendingNames,
        };

    } catch (error: any) {
        console.error('Error nudging acknowledgments:', error);
        return { success: false, message: error.message || 'Failed to send reminders' };
    }
}

/**
 * Send reminder notification to a specific team member who hasn't acknowledged yet.
 * Can be triggered by ANY member assigned to the task or Admins.
 * Includes a 1-minute rate limit per recipient.
 */
export async function nudgeSpecificEmployee(
    taskId: string,
    targetEmployeeId: string,
    user: UserContext
): Promise<{ success: boolean; message: string }> {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const currentStage = task.taskLifecycleStage?.stage || 1;
        const nudgerId = (user._id || '').toString().trim();
        const targetId = targetEmployeeId.toString().trim();

        // 1. Access Control: Check if nudger is Admin/SuperDev OR assigned to the task
        const isAdmin = ADMIN_ROLES.includes(user.userRole);
        const nudgerInTask = (task.employee || []).find(
            e => (e._id || (e as any).employeeId)?.toString().trim() === nudgerId
        );

        if (!isAdmin && !nudgerInTask) {
            return { success: false, message: 'Only team members assigned to this task can send reminders' };
        }

        // 2. Target Validation: Check if target is assigned and hasn't acknowledged yet
        const targetInTask = (task.employee || []).find(
            e => (e._id || (e as any).employeeId)?.toString().trim() === targetId
        );
        if (!targetInTask) {
            return { success: false, message: 'Target member is not assigned to this task' };
        }

        const hasAcked = (task.acknowledgments || []).some(
            a => a.employeeId.toString().trim() === targetId && a.stage === currentStage
        );
        if (hasAcked) {
            return { success: false, message: `${targetInTask.name} has already acknowledged this stage` };
        }

        // 3. Rate Limiting: 1-minute cooldown per recipient
        const cacheKey = `nudge:${taskId}:${targetId}`;
        if (cacheService.has(cacheKey)) {
            return { success: false, message: 'Please wait 1 minute before nudging this member again.' };
        }

        // 4. Send Notification (fire-and-forget)
        const projectName = (task as any).project?.projectName || 'Task';
        const nudgerName = `${user.firstName} ${user.lastName}`.trim();

        setImmediate(async () => {
            try {
                const title = '⏰ Reminder: Please Acknowledge Task';
                const message = `"${projectName}" is waiting for your acknowledgment at Stage ${currentStage}. (Reminded by ${nudgerName})`;

                await notifySpecificEmployees(
                    [targetId],
                    'acknowledgment_reminder',
                    title,
                    message,
                    taskId,
                    { stage: currentStage, nudgedBy: nudgerName }
                );

                // Also dispatch email alert to the specific employee
                const { sendDualReminder } = await import('./reminderService');
                sendDualReminder({
                    userId: targetId,
                    title,
                    message,
                    taskId,
                    reminderType: 'acknowledgment_reminder',
                }).catch(mailErr => console.error(`Specific nudge email error for ${targetId}:`, mailErr));
            } catch (notifyErr) {
                console.error('Specific nudge notification error:', notifyErr);
            }
        });

        // 5. Set Cooldown
        cacheService.set(cacheKey, true, 60);

        return {
            success: true,
            message: `Reminder sent to ${targetInTask.name}`
        };

    } catch (error: any) {
        console.error('Error in nudgeSpecificEmployee:', error);
        return { success: false, message: error.message || 'Failed to send reminder' };
    }
}

// ═══════════════════════════════════════════════════════════════
// ⏱️ TIME-ELAPSED PROGRESS BAR
// ═══════════════════════════════════════════════════════════════

/**
 * Calculate the time-elapsed progress percentage for a task.
 * 
 * This is based on the estimated total hours vs how much time has elapsed
 * since the task was acknowledged (Stage 1→2 transition).
 * 
 * Example: If a task has 10 estimated hours and 9 hours have elapsed
 * since acknowledgment, the progress bar shows 90%.
 * 
 * Returns:
 * - timeElapsedPercentage: 0-100+ (can exceed 100% if overdue)
 * - estimatedTotalHours: from orderType categories
 * - hoursElapsed: since first acknowledgment
 * - hoursRemaining: estimated - elapsed (negative if overdue)
 * - isOverdue: true if elapsed > estimated
 * - startTime: when the clock started (first acknowledgment)
 * - estimatedEndTime: projected completion time
 */
export function calculateTimeElapsedProgress(task: ITask): {
    timeElapsedPercentage: number;
    estimatedTotalHours: number;
    hoursElapsed: number;
    hoursRemaining: number;
    isOverdue: boolean;
    startTime: Date | null;
    estimatedEndTime: Date | null;
} {
    const estimatedTotalHours = task.estimatedTotalHours || 0;

    if (estimatedTotalHours <= 0) {
        return {
            timeElapsedPercentage: 0,
            estimatedTotalHours: 0,
            hoursElapsed: 0,
            hoursRemaining: 0,
            isOverdue: false,
            startTime: null,
            estimatedEndTime: null,
        };
    }

    // Find the start time — when the task was first acknowledged
    // This is the first Stage 1 acknowledgment, or the Stage 1→2 transition
    let startTime: Date | null = null;

    // Priority 1: First acknowledgment at Stage 1
    const firstAck = (task.acknowledgments || [])
        .filter(a => a.stage === 1)
        .sort((a, b) => new Date(a.acknowledgedAt).getTime() - new Date(b.acknowledgedAt).getTime())[0];

    if (firstAck) {
        startTime = new Date(firstAck.acknowledgedAt);
    }

    // Priority 2: Stage 2 entry time (if no ack recorded, e.g., legacy tasks)
    if (!startTime) {
        const stage2Entry = (task.stageHistory || []).find(h => h.stage === 2);
        if (stage2Entry) {
            startTime = new Date(stage2Entry.enteredAt);
        }
    }

    // Priority 3: Task assigned date as fallback
    if (!startTime) {
        startTime = task.assignedDate ? new Date(task.assignedDate) : new Date(task.createdAt);
    }

    const now = new Date();
    const hoursElapsed = (now.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const hoursRemaining = estimatedTotalHours - hoursElapsed;
    const timeElapsedPercentage = Math.round((hoursElapsed / estimatedTotalHours) * 100);
    const isOverdue = hoursElapsed > estimatedTotalHours;

    // Calculate estimated end time
    const estimatedEndTime = new Date(startTime.getTime() + estimatedTotalHours * 60 * 60 * 1000);

    return {
        timeElapsedPercentage: Math.max(0, timeElapsedPercentage),
        estimatedTotalHours,
        hoursElapsed: Math.round(hoursElapsed * 100) / 100,
        hoursRemaining: Math.round(hoursRemaining * 100) / 100,
        isOverdue,
        startTime,
        estimatedEndTime,
    };
}

// ═══════════════════════════════════════════════════════════════
// 📊 LIFECYCLE INSIGHTS
// ═══════════════════════════════════════════════════════════════

/**
 * Get the complete lifecycle timeline for a task
 */
export async function getLifecycleTimeline(taskId: string): Promise<{
    success: boolean;
    message?: string;
    timeline?: IStageHistory[];
    currentStage?: any;
    acknowledgments?: IAcknowledgment[];
    timeProgress?: any;
    pendingAcknowledgments?: { employeeId: string; employeeName: string; workType: string }[];
}> {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const currentStage = task.taskLifecycleStage || {
            stage: 1,
            label: 'Assigned – Awaiting Acknowledgment',
            percentage: 0,
        };

        // Find who hasn't acknowledged at current stage
        const currentStageNum = (currentStage as any).stage || 1;
        const allEmployeeIds = (task.employee || []).map(e => ({
            id: ((e as any).employeeId || e._id).toString(),
            name: e.name,
            workType: e.workType,
        }));
        const acknowledgedIds = (task.acknowledgments || [])
            .filter(a => a.stage === currentStageNum)
            .map(a => a.employeeId.toString());

        const pendingAcknowledgments = allEmployeeIds
            .filter(e => !acknowledgedIds.includes(e.id))
            .map(e => ({ employeeId: e.id, employeeName: e.name, workType: e.workType }));

        return {
            success: true,
            timeline: (task.stageHistory || []) as IStageHistory[],
            currentStage,
            acknowledgments: (task.acknowledgments || []) as IAcknowledgment[],
            timeProgress: calculateTimeElapsedProgress(task),
            pendingAcknowledgments,
        };

    } catch (error: any) {
        console.error('Error getting lifecycle timeline:', error);
        return { success: false, message: error.message || 'Failed to get timeline' };
    }
}

/**
 * Get lifecycle status summary for a task (used in hover tooltip cards)
 */
export async function getLifecycleStatus(taskId: string): Promise<{
    success: boolean;
    message?: string;
    data?: {
        currentStage: number;
        currentLabel: string;
        completionPercentage: number;
        currentStageDwellMinutes: number;
        previousStageDwellMinutes?: number;
        previousStageLabel?: string;
        waitingOn: { name: string; workType: string }[];
        timeProgress: ReturnType<typeof calculateTimeElapsedProgress>;
    };
}> {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const currentStageNum = task.taskLifecycleStage?.stage || 1;
        const currentLabel = task.taskLifecycleStage?.label || 'Assigned – Awaiting Acknowledgment';
        const completionPercentage = task.taskLifecycleStage?.percentage || 0;

        // Current stage dwell time
        const currentHistoryEntry = (task.stageHistory || []).find(
            h => h.stage === currentStageNum && !h.exitedAt
        );
        const currentStageDwellMinutes = currentHistoryEntry
            ? Math.round((Date.now() - new Date(currentHistoryEntry.enteredAt).getTime()) / 60000)
            : 0;

        // Previous stage info
        const completedStages = (task.stageHistory || [])
            .filter(h => h.exitedAt && h.stage < currentStageNum)
            .sort((a, b) => b.stage - a.stage);

        const previousStage = completedStages[0];

        // Who is being waited on
        const acknowledgedIds = (task.acknowledgments || [])
            .filter(a => a.stage === currentStageNum)
            .map(a => a.employeeId.toString());

        const waitingOn = (task.employee || [])
            .filter(e => !acknowledgedIds.includes(((e as any).employeeId || e._id).toString()))
            .map(e => ({ name: e.name, workType: e.workType }));

        return {
            success: true,
            data: {
                currentStage: currentStageNum,
                currentLabel,
                completionPercentage,
                currentStageDwellMinutes,
                previousStageDwellMinutes: previousStage?.dwellTimeMinutes,
                previousStageLabel: previousStage?.label,
                waitingOn,
                timeProgress: calculateTimeElapsedProgress(task),
            },
        };

    } catch (error: any) {
        console.error('Error getting lifecycle status:', error);
        return { success: false, message: error.message || 'Failed to get lifecycle status' };
    }
}

/**
 * Get bottleneck analysis across multiple tasks
 */
export async function getBottleneckAnalysis(filters: {
    startDate?: Date;
    endDate?: Date;
    orderType?: string;
}): Promise<{
    success: boolean;
    data?: {
        stageAverages: { stage: number; label: string; avgDwellMinutes: number; taskCount: number }[];
        bottleneckStage: number | null;
        slowestEmployees: { employeeId: string; employeeName: string; avgResponseMinutes: number; taskCount: number }[];
    };
}> {
    try {
        const query: any = {};
        if (filters.startDate || filters.endDate) {
            query.assignedDate = {};
            if (filters.startDate) query.assignedDate.$gte = filters.startDate;
            if (filters.endDate) query.assignedDate.$lte = filters.endDate;
        }

        const tasks = await Task.find(query).select('stageHistory acknowledgments employee').lean();

        // Aggregate dwell times per stage
        const stageStats: Record<number, { totalDwell: number; count: number }> = {};
        for (let i = 1; i <= 7; i++) {
            stageStats[i] = { totalDwell: 0, count: 0 };
        }

        tasks.forEach(task => {
            ((task as any).stageHistory || []).forEach((h: any) => {
                if (h.dwellTimeMinutes != null && h.stage >= 1 && h.stage <= 7) {
                    stageStats[h.stage].totalDwell += h.dwellTimeMinutes;
                    stageStats[h.stage].count += 1;
                }
            });
        });

        const stageAverages = Object.entries(stageStats)
            .map(([stage, stats]) => {
                const stageNum = parseInt(stage);
                const def = getStageDefinition(stageNum);
                return {
                    stage: stageNum,
                    label: def?.label || `Stage ${stageNum}`,
                    avgDwellMinutes: stats.count > 0 ? Math.round(stats.totalDwell / stats.count) : 0,
                    taskCount: stats.count,
                };
            });

        // Find bottleneck: stage with highest average dwell time (excluding stage 1 & 7)
        const middleStages = stageAverages.filter(s => s.stage >= 2 && s.stage <= 6 && s.taskCount > 0);
        const bottleneckStage = middleStages.length > 0
            ? middleStages.reduce((max, s) => s.avgDwellMinutes > max.avgDwellMinutes ? s : max).stage
            : null;

        // Slowest acknowledgment response times per employee
        const empResponseTimes: Record<string, { name: string; total: number; count: number }> = {};
        tasks.forEach(task => {
            ((task as any).acknowledgments || []).forEach((a: any) => {
                if (a.responseTimeMinutes != null) {
                    const key = a.employeeId.toString();
                    if (!empResponseTimes[key]) {
                        empResponseTimes[key] = { name: a.employeeName, total: 0, count: 0 };
                    }
                    empResponseTimes[key].total += a.responseTimeMinutes;
                    empResponseTimes[key].count += 1;
                }
            });
        });

        const slowestEmployees = Object.entries(empResponseTimes)
            .map(([id, data]) => ({
                employeeId: id,
                employeeName: data.name,
                avgResponseMinutes: Math.round(data.total / data.count),
                taskCount: data.count,
            }))
            .sort((a, b) => b.avgResponseMinutes - a.avgResponseMinutes)
            .slice(0, 10);

        return {
            success: true,
            data: {
                stageAverages,
                bottleneckStage,
                slowestEmployees,
            },
        };

    } catch (error: any) {
        console.error('Error getting bottleneck analysis:', error);
        return { success: false };
    }
}
