import mongoose from 'mongoose';
import Task, { ITask, IEmployee, IError } from '../models/taskModel/task.model';
import * as auditLogService from './auditLogService';
import * as NotificationService from './notificationService';

/**
 * 🔄 Task Flow Service - QC Workflow Management with Complete Audit Trail
 * 
 * Handles:
 * - QC Review lifecycle (start, errors, rectification, verification, clearance)
 * - Role-based permissions (Designer, Record Owner, Task Leading, QC Member, QC + Task Leading)
 * - Comprehensive audit logging
 * - Real-time notifications to stakeholders
 */

interface User {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    userRole?: string;
}

interface RequestMeta {
    ip?: string;
    userAgent?: string;
}

// ============ Permission Helpers ============

/**
 * Check if user has QC permissions based on workType
 */
export const hasQcPermission = (employee: IEmployee): boolean => {
    return ['QC Member', 'QC + Task Leading'].includes(employee.workType);
};

/**
 * Check if user is the Task Leader
 */
export const isTaskLeader = (employee: IEmployee): boolean => {
    return ['Task Leading', 'QC + Task Leading'].includes(employee.workType);
};

/**
 * Get all stakeholders to notify
 */
const getTaskStakeholders = (task: any): string[] => {
    const stakeholders: string[] = [];
    if (task.employee && Array.isArray(task.employee)) {
        task.employee.forEach((emp: any) => {
            if (emp._id) {
                stakeholders.push(emp._id.toString());
            }
        });
    }
    return stakeholders;
};

// ============ QC Workflow Functions ============

/**
 * Start QC Review on a task
 */
export const startQcReview = async (
    taskId: string,
    reviewerId: string,
    reviewerName: string,
    user: User,
    request?: RequestMeta
): Promise<{ success: boolean; task?: ITask; message: string }> => {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        // Check if already in review
        if (task.qcWorkflow?.status === 'in_review') {
            return { success: false, message: 'Task is already under QC review' };
        }

        // Update QC workflow
        if (!task.qcWorkflow) {
            task.qcWorkflow = { status: 'pending', history: [] } as any;
        }
        task.qcWorkflow!.status = 'in_review';
        task.qcWorkflow!.reviewerId = new mongoose.Types.ObjectId(reviewerId);
        task.qcWorkflow!.reviewerName = reviewerName;
        task.qcWorkflow!.reviewStartedAt = new Date();

        // Add to history
        task.qcWorkflow!.history.push({
            action: 'review_started',
            performedBy: new mongoose.Types.ObjectId(user._id),
            performedByName: `${user.firstName} ${user.lastName}`,
            performedAt: new Date(),
            notes: `QC Review started by ${reviewerName}`
        } as any);

        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);
        await task.save();

        // Create audit log
        await auditLogService.createAuditLog({
            entityType: 'task',
            entityId: (task._id as mongoose.Types.ObjectId).toString(),
            entityName: task.project?.projectNumber,
            action: 'QC_REVIEW_STARTED',
            actionDescription: `QC Review started by ${reviewerName}`,
            userId: user._id,
            userName: `${user.firstName} ${user.lastName}`,
            userEmail: user.email,
            userRole: user.userRole,
            ipAddress: request?.ip,
            userAgent: request?.userAgent,
            metadata: {
                projectId: task.project?._id,
                projectName: task.project?.projectName
            }
        });

        // Notify Task Leader
        const taskLeaders = task.employee.filter((emp: any) =>
            ['Task Leading', 'QC + Task Leading'].includes(emp.workType)
        );
        for (const leader of taskLeaders) {
            try {
                await NotificationService.createNotification({
                    userId: leader._id.toString(),
                    type: 'task_assigned',
                    title: 'QC Review Started',
                    message: `QC Review has started on task ${task.project?.projectNumber} by ${reviewerName}`,
                    taskId: (task._id as any).toString()
                });
            } catch (e) {
                console.log('Notification error:', e);
            }
        }

        console.log(`✅ QC Review started on task ${taskId} by ${reviewerName}`);
        return { success: true, task, message: 'QC Review started successfully' };
    } catch (error) {
        console.error('❌ Error starting QC review:', error);
        return { success: false, message: 'Error starting QC review' };
    }
};

/**
 * Add QC Error to an employee on a task
 */
export const addQcError = async (
    taskId: string,
    employeeId: string,
    error: { errorTypeId: string; errorColor: string; description?: string },
    user: User,
    request?: RequestMeta
): Promise<{ success: boolean; task?: ITask; message: string }> => {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        // Find the employee in the task
        const employeeIndex = task.employee.findIndex((emp: any) =>
            emp._id.toString() === employeeId
        );
        if (employeeIndex === -1) {
            return { success: false, message: 'Employee not found on this task' };
        }

        // A disabled error (or one in a disabled category) can no longer be added to tasks; old ones stay as they are
        const { disabledErrorCodes } = await import('./errorService');
        const blocked = await disabledErrorCodes([error.errorTypeId]);
        if (blocked.length) {
            return { success: false, message: `Error ${blocked[0]} is disabled and cannot be added to tasks` };
        }

        // Create error with tracking fields
        const newError = {
            _id: new mongoose.Types.ObjectId(),
            errorTypeId: error.errorTypeId,
            errorColor: error.errorColor,
            addedBy: new mongoose.Types.ObjectId(user._id),
            addedAt: new Date(),
            rectified: false,
            verified: false
        };

        // Add error to employee
        if (!task.employee[employeeIndex].employeeErrors) {
            task.employee[employeeIndex].employeeErrors = [];
        }
        task.employee[employeeIndex].employeeErrors.push(newError as any);

        // Update QC workflow status
        if (!task.qcWorkflow) {
            task.qcWorkflow = { status: 'pending', history: [] } as any;
        }
        task.qcWorkflow!.status = 'errors_found';

        // Add to history
        task.qcWorkflow!.history.push({
            action: 'error_added',
            performedBy: new mongoose.Types.ObjectId(user._id),
            performedByName: `${user.firstName} ${user.lastName}`,
            performedAt: new Date(),
            errorId: newError._id,
            employeeId: new mongoose.Types.ObjectId(employeeId),
            notes: `Error ${error.errorTypeId} added to ${task.employee[employeeIndex].name}`
        } as any);

        // Update task totals
        task.totalErrorCount = (task.totalErrorCount || 0) + 1;
        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);
        await task.save();

        // Create audit log
        await auditLogService.logErrorAdded(
            task,
            { _id: employeeId, name: task.employee[employeeIndex].name },
            error,
            user,
            request
        );

        // Notify the employee about the error
        try {
            await NotificationService.createNotification({
                userId: employeeId,
                type: 'error_assigned',
                title: 'QC Error Assigned',
                message: `Error ${error.errorTypeId} has been assigned to you on task ${task.project?.projectNumber}. Please review and rectify.`,
                taskId: (task._id as any).toString()
            });
        } catch (e) {
            console.log('Notification error:', e);
        }

        console.log(`✅ QC Error ${error.errorTypeId} added to employee ${task.employee[employeeIndex].name} on task ${taskId}`);
        return { success: true, task, message: 'Error added successfully' };
    } catch (error) {
        console.error('❌ Error adding QC error:', error);
        return { success: false, message: 'Error adding QC error' };
    }
};

/**
 * Submit error rectification (by employee)
 */
export const submitRectification = async (
    taskId: string,
    errorId: string,
    notes: string,
    user: User,
    request?: RequestMeta
): Promise<{ success: boolean; task?: ITask; message: string }> => {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        // Find the error
        let errorFound = false;
        let errorEmployeeName = '';
        let qcReviewerId = '';

        for (let i = 0; i < task.employee.length; i++) {
            const emp = task.employee[i];
            if (emp.employeeErrors) {
                for (let j = 0; j < emp.employeeErrors.length; j++) {
                    if (emp.employeeErrors[j]._id.toString() === errorId) {
                        emp.employeeErrors[j].rectified = true;
                        emp.employeeErrors[j].rectifiedAt = new Date();
                        emp.employeeErrors[j].rectifiedBy = new mongoose.Types.ObjectId(user._id);
                        emp.employeeErrors[j].rectificationNotes = notes;
                        errorFound = true;
                        errorEmployeeName = emp.name;
                        break;
                    }
                }
            }
            if (errorFound) break;
        }

        if (!errorFound) {
            return { success: false, message: 'Error not found' };
        }

        // Update QC workflow status
        task.qcWorkflow!.status = 'rectification_pending';
        task.qcWorkflow!.history.push({
            action: 'rectification_submitted',
            performedBy: new mongoose.Types.ObjectId(user._id),
            performedByName: `${user.firstName} ${user.lastName}`,
            performedAt: new Date(),
            errorId: new mongoose.Types.ObjectId(errorId),
            notes: `Rectification submitted: ${notes}`
        } as any);

        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);
        await task.save();

        // Create audit log
        await auditLogService.createAuditLog({
            entityType: 'task',
            entityId: (task._id as mongoose.Types.ObjectId).toString(),
            entityName: task.project?.projectNumber,
            action: 'ERROR_RECTIFIED',
            actionDescription: `Error rectification submitted by ${user.firstName} ${user.lastName}`,
            userId: user._id,
            userName: `${user.firstName} ${user.lastName}`,
            userEmail: user.email,
            userRole: user.userRole,
            ipAddress: request?.ip,
            userAgent: request?.userAgent,
            changes: [{
                field: 'errorRectification',
                fieldLabel: 'Error Rectification',
                previousValue: { rectified: false },
                newValue: { rectified: true, notes },
                changeType: 'modified'
            }],
            metadata: {
                projectId: task.project?._id,
                notes: notes
            }
        });

        // Notify QC reviewer
        if (task.qcWorkflow?.reviewerId) {
            try {
                await NotificationService.createNotification({
                    userId: task.qcWorkflow.reviewerId.toString(),
                    type: 'task_assigned',
                    title: 'Rectification Submitted',
                    message: `${user.firstName} ${user.lastName} has submitted a rectification for task ${task.project?.projectNumber}. Please verify.`,
                    taskId: (task._id as any).toString()
                });
            } catch (e) {
                console.log('Notification error:', e);
            }
        }

        console.log(`✅ Rectification submitted for error ${errorId} on task ${taskId}`);
        return { success: true, task, message: 'Rectification submitted successfully' };
    } catch (error) {
        console.error('❌ Error submitting rectification:', error);
        return { success: false, message: 'Error submitting rectification' };
    }
};

/**
 * Verify rectification (by QC member)
 */
export const verifyRectification = async (
    taskId: string,
    errorId: string,
    verified: boolean,
    notes: string,
    user: User,
    request?: RequestMeta
): Promise<{ success: boolean; task?: ITask; message: string }> => {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        // Find and update the error
        let errorFound = false;
        let employeeId = '';
        let employeeName = '';

        for (let i = 0; i < task.employee.length; i++) {
            const emp = task.employee[i];
            if (emp.employeeErrors) {
                for (let j = 0; j < emp.employeeErrors.length; j++) {
                    if (emp.employeeErrors[j]._id.toString() === errorId) {
                        emp.employeeErrors[j].verified = verified;
                        emp.employeeErrors[j].verifiedAt = new Date();
                        emp.employeeErrors[j].verifiedBy = new mongoose.Types.ObjectId(user._id);
                        errorFound = true;
                        employeeId = emp._id.toString();
                        employeeName = emp.name;
                        break;
                    }
                }
            }
            if (errorFound) break;
        }

        if (!errorFound) {
            return { success: false, message: 'Error not found' };
        }

        // Check if all errors are verified - then mark as in_review for clearance
        const allErrorsVerified = task.employee.every((emp: any) => {
            if (!emp.employeeErrors || emp.employeeErrors.length === 0) return true;
            return emp.employeeErrors.every((err: any) => err.verified === true);
        });

        if (allErrorsVerified) {
            task.qcWorkflow!.status = 'in_review';
        }

        task.qcWorkflow!.history.push({
            action: 'rectification_verified',
            performedBy: new mongoose.Types.ObjectId(user._id),
            performedByName: `${user.firstName} ${user.lastName}`,
            performedAt: new Date(),
            errorId: new mongoose.Types.ObjectId(errorId),
            employeeId: new mongoose.Types.ObjectId(employeeId),
            notes: verified ? `Rectification verified: ${notes}` : `Rectification rejected: ${notes}`
        } as any);

        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);
        await task.save();

        // Create audit log
        await auditLogService.createAuditLog({
            entityType: 'task',
            entityId: (task._id as mongoose.Types.ObjectId).toString(),
            entityName: task.project?.projectNumber,
            action: 'RECTIFICATION_VERIFIED',
            actionDescription: `Rectification ${verified ? 'verified' : 'rejected'} by ${user.firstName} ${user.lastName}`,
            userId: user._id,
            userName: `${user.firstName} ${user.lastName}`,
            userEmail: user.email,
            userRole: user.userRole,
            ipAddress: request?.ip,
            userAgent: request?.userAgent,
            metadata: {
                projectId: task.project?._id,
                notes: notes
            }
        });

        // Notify the employee
        try {
            await NotificationService.createNotification({
                userId: employeeId,
                type: 'task_completed',
                title: verified ? 'Rectification Verified' : 'Rectification Rejected',
                message: verified
                    ? `Your rectification on task ${task.project?.projectNumber} has been verified.`
                    : `Your rectification on task ${task.project?.projectNumber} was rejected. Notes: ${notes}`,
                taskId: (task._id as any).toString()
            });
        } catch (e) {
            console.log('Notification error:', e);
        }

        console.log(`✅ Rectification ${verified ? 'verified' : 'rejected'} for error ${errorId} on task ${taskId}`);
        return { success: true, task, message: `Rectification ${verified ? 'verified' : 'rejected'} successfully` };
    } catch (error) {
        console.error('❌ Error verifying rectification:', error);
        return { success: false, message: 'Error verifying rectification' };
    }
};

/**
 * Clear task (QC complete)
 */
export const clearTask = async (
    taskId: string,
    notes: string,
    user: User,
    request?: RequestMeta
): Promise<{ success: boolean; task?: ITask; message: string }> => {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        // Update QC workflow
        task.qcWorkflow!.status = 'cleared';
        task.qcWorkflow!.clearedAt = new Date();
        task.qcWorkflow!.clearedBy = new mongoose.Types.ObjectId(user._id);
        task.qcWorkflow!.clearedByName = `${user.firstName} ${user.lastName}`;

        task.qcWorkflow!.history.push({
            action: 'cleared',
            performedBy: new mongoose.Types.ObjectId(user._id),
            performedByName: `${user.firstName} ${user.lastName}`,
            performedAt: new Date(),
            notes: `Task cleared by QC: ${notes}`
        } as any);

        // Update task QC status
        task.qCStatus = 'Cleared';
        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);
        await task.save();

        // Create audit log
        await auditLogService.createAuditLog({
            entityType: 'task',
            entityId: (task._id as mongoose.Types.ObjectId).toString(),
            entityName: task.project?.projectNumber,
            action: 'QC_CLEARED',
            actionDescription: `Task cleared by QC - ${user.firstName} ${user.lastName}`,
            userId: user._id,
            userName: `${user.firstName} ${user.lastName}`,
            userEmail: user.email,
            userRole: user.userRole,
            ipAddress: request?.ip,
            userAgent: request?.userAgent,
            changes: [{
                field: 'qcWorkflow.status',
                fieldLabel: 'QC Status',
                previousValue: task.qcWorkflow?.status || 'in_review',
                newValue: 'cleared',
                changeType: 'modified'
            }],
            metadata: {
                projectId: task.project?._id,
                projectName: task.project?.projectName,
                notes: notes
            }
        });

        // Notify all task participants
        const stakeholders = getTaskStakeholders(task);
        for (const empId of stakeholders) {
            try {
                await NotificationService.createNotification({
                    userId: empId,
                    type: 'task_completed',
                    title: 'Task QC Cleared',
                    message: `Task ${task.project?.projectNumber} has been cleared by QC. Great work!`,
                    taskId: (task._id as any).toString()
                });
            } catch (e) {
                console.log('Notification error:', e);
            }
        }

        console.log(`✅ Task ${taskId} cleared by QC`);
        return { success: true, task, message: 'Task cleared successfully' };
    } catch (error) {
        console.error('❌ Error clearing task:', error);
        return { success: false, message: 'Error clearing task' };
    }
};

/**
 * Reopen a cleared task (Admin only)
 */
export const reopenTask = async (
    taskId: string,
    reason: string,
    user: User,
    request?: RequestMeta
): Promise<{ success: boolean; task?: ITask; message: string }> => {
    try {
        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        const previousStatus = task.qcWorkflow?.status;

        // Reset QC workflow
        task.qcWorkflow!.status = 'pending';
        task.qcWorkflow!.clearedAt = undefined;
        task.qcWorkflow!.clearedBy = undefined;
        task.qcWorkflow!.clearedByName = undefined;

        task.qcWorkflow!.history.push({
            action: 'reopened',
            performedBy: new mongoose.Types.ObjectId(user._id),
            performedByName: `${user.firstName} ${user.lastName}`,
            performedAt: new Date(),
            notes: `Task reopened: ${reason}`
        } as any);

        // Update task status
        task.qCStatus = 'Pending';
        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);
        await task.save();

        // Create audit log
        await auditLogService.createAuditLog({
            entityType: 'task',
            entityId: (task._id as mongoose.Types.ObjectId).toString(),
            entityName: task.project?.projectNumber,
            action: 'TASK_REOPENED',
            actionDescription: `Task reopened by ${user.firstName} ${user.lastName}`,
            userId: user._id,
            userName: `${user.firstName} ${user.lastName}`,
            userEmail: user.email,
            userRole: user.userRole,
            ipAddress: request?.ip,
            userAgent: request?.userAgent,
            changes: [{
                field: 'qcWorkflow.status',
                fieldLabel: 'QC Status',
                previousValue: previousStatus,
                newValue: 'pending',
                changeType: 'modified'
            }],
            metadata: {
                projectId: task.project?._id,
                projectName: task.project?.projectName,
                reason: reason
            }
        });

        // Notify stakeholders
        const stakeholders = getTaskStakeholders(task);
        for (const empId of stakeholders) {
            try {
                await NotificationService.createNotification({
                    userId: empId,
                    type: 'system',
                    title: 'Task Reopened',
                    message: `Task ${task.project?.projectNumber} has been reopened. Reason: ${reason}`,
                    taskId: (task._id as any).toString()
                });
            } catch (e) {
                console.log('Notification error:', e);
            }
        }

        console.log(`✅ Task ${taskId} reopened`);
        return { success: true, task, message: 'Task reopened successfully' };
    } catch (error) {
        console.error('❌ Error reopening task:', error);
        return { success: false, message: 'Error reopening task' };
    }
};

/**
 * Get task flow history (timeline)
 */
export const getTaskFlowHistory = async (
    taskId: string
): Promise<{ success: boolean; history?: any[]; message: string }> => {
    try {
        const task = await Task.findById(taskId).lean();
        if (!task) {
            return { success: false, message: 'Task not found' };
        }

        // Get audit logs for the task
        const auditLogs = await auditLogService.getAuditLogs(
            { taskId },
            { limit: 100, sort: { createdAt: -1 } }
        );

        // Combine with QC workflow history
        const qcHistory = (task as any).qcWorkflow?.history || [];

        // Format combined timeline
        const timeline = [
            ...qcHistory.map((h: any) => ({
                type: 'qc_event',
                action: h.action,
                performedBy: h.performedByName,
                timestamp: h.performedAt,
                notes: h.notes,
                errorId: h.errorId,
                employeeId: h.employeeId
            })),
            ...auditLogs.logs.map((log: any) => ({
                type: 'audit',
                action: log.action,
                performedBy: log.userName,
                timestamp: log.createdAt,
                description: log.actionDescription,
                changes: log.changes
            }))
        ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        return { success: true, history: timeline, message: 'History retrieved successfully' };
    } catch (error) {
        console.error('❌ Error getting task flow history:', error);
        return { success: false, message: 'Error getting task flow history' };
    }
};

/**
 * Get task insights/analytics
 */
export const getTaskInsights = async (
    filters?: { startDate?: Date; endDate?: Date; employeeId?: string }
): Promise<any> => {
    try {
        const query: any = {};

        if (filters?.startDate || filters?.endDate) {
            query.createdAt = {};
            if (filters.startDate) query.createdAt.$gte = filters.startDate;
            if (filters.endDate) query.createdAt.$lte = filters.endDate;
        }

        const tasks = await Task.find(query).lean();

        // Calculate insights
        const insights = {
            totalTasks: tasks.length,
            byQcStatus: {
                pending: tasks.filter((t: any) => t.qcWorkflow?.status === 'pending').length,
                in_review: tasks.filter((t: any) => t.qcWorkflow?.status === 'in_review').length,
                errors_found: tasks.filter((t: any) => t.qcWorkflow?.status === 'errors_found').length,
                rectification_pending: tasks.filter((t: any) => t.qcWorkflow?.status === 'rectification_pending').length,
                cleared: tasks.filter((t: any) => t.qcWorkflow?.status === 'cleared').length
            },
            totalErrors: tasks.reduce((sum: number, t: any) => sum + (t.totalErrorCount || 0), 0),
            avgErrorsPerTask: tasks.length > 0
                ? (tasks.reduce((sum: number, t: any) => sum + (t.totalErrorCount || 0), 0) / tasks.length).toFixed(2)
                : 0,
            errorsByEmployee: {} as Record<string, { name: string; total: number; rectified: number; verified: number }>,
            tasksByWorkType: {} as Record<string, number>
        };

        // Error breakdown by employee
        tasks.forEach((task: any) => {
            task.employee?.forEach((emp: any) => {
                if (!insights.errorsByEmployee[emp._id]) {
                    insights.errorsByEmployee[emp._id] = {
                        name: emp.name,
                        total: 0,
                        rectified: 0,
                        verified: 0
                    };
                }
                emp.employeeErrors?.forEach((err: any) => {
                    insights.errorsByEmployee[emp._id].total += 1;
                    if (err.rectified) insights.errorsByEmployee[emp._id].rectified += 1;
                    if (err.verified) insights.errorsByEmployee[emp._id].verified += 1;
                });

                // Count by workType
                if (!insights.tasksByWorkType[emp.workType]) {
                    insights.tasksByWorkType[emp.workType] = 0;
                }
                insights.tasksByWorkType[emp.workType] += 1;
            });
        });

        return { success: true, insights };
    } catch (error) {
        console.error('❌ Error getting task insights:', error);
        return { success: false, message: 'Error getting task insights' };
    }
};

export default {
    hasQcPermission,
    isTaskLeader,
    startQcReview,
    addQcError,
    submitRectification,
    verifyRectification,
    clearTask,
    reopenTask,
    getTaskFlowHistory,
    getTaskInsights
};
