import { AuditLog, IAuditLog, IFieldChange } from '../models/auditLogModel/auditLog.model';
import Employee from '../models/employeeModel/employee.model';
import mongoose from 'mongoose';

/**
 * 📋 AuditLog Service - Comprehensive change tracking
 */

interface CreateAuditLogParams {
    entityType: IAuditLog['entityType'];
    entityId: string | mongoose.Types.ObjectId;
    entityName?: string;
    action: IAuditLog['action'];
    actionDescription: string;
    changes?: IFieldChange[];
    previousState?: Record<string, any>;
    newState?: Record<string, any>;
    userId?: string | mongoose.Types.ObjectId;
    userName: string;
    userEmail: string;
    userRole?: string;
    ipAddress?: string;
    userAgent?: string;
    requestMethod?: string;
    requestUrl?: string;
    metadata?: IAuditLog['metadata'];
}

/**
 * Create a new audit log entry
 */
export const createAuditLog = async (params: CreateAuditLogParams): Promise<IAuditLog> => {
    try {
        // Validate required fields
        if (!params.entityId) {
            throw new Error('entityId is required for audit log');
        }
        if (!params.userId) {
            console.warn('⚠️ userId missing for audit log, using system user');
        }

        const auditLog = new AuditLog({
            ...params,
            entityId: new mongoose.Types.ObjectId(params.entityId.toString()),
            userId: params.userId ? new mongoose.Types.ObjectId(params.userId.toString()) : undefined,
        });

        await auditLog.save();
        console.log(`✅ Audit log created: ${params.action} on ${params.entityType}:${params.entityId}`);
        return auditLog;
    } catch (error) {
        console.error('❌ Failed to create audit log:', error);
        // Return null instead of throwing — audit log failure must NEVER fail the main operation
        return null as any;
    }
};

/**
 * Detect field-level changes between two objects
 */
export const detectChanges = (
    previousState: Record<string, any>,
    newState: Record<string, any>,
    fieldLabels?: Record<string, string>
): IFieldChange[] => {
    const changes: IFieldChange[] = [];
    const allKeys = new Set([...Object.keys(previousState || {}), ...Object.keys(newState || {})]);

    // Fields to ignore in change detection
    const ignoredFields = ['updatedAt', 'createdAt', '__v', 'password', 'token'];

    allKeys.forEach(key => {
        if (ignoredFields.includes(key)) return;

        const prevValue = previousState?.[key];
        const newValue = newState?.[key];

        // Skip if both are undefined/null
        if (prevValue == null && newValue == null) return;

        // Added
        if (prevValue == null && newValue != null) {
            changes.push({
                field: key,
                fieldLabel: fieldLabels?.[key] || formatFieldLabel(key),
                previousValue: null,
                newValue: newValue,
                changeType: 'added'
            });
        }
        // Removed
        else if (prevValue != null && newValue == null) {
            changes.push({
                field: key,
                fieldLabel: fieldLabels?.[key] || formatFieldLabel(key),
                previousValue: prevValue,
                newValue: null,
                changeType: 'removed'
            });
        }
        // Modified
        else if (JSON.stringify(prevValue) !== JSON.stringify(newValue)) {
            changes.push({
                field: key,
                fieldLabel: fieldLabels?.[key] || formatFieldLabel(key),
                previousValue: prevValue,
                newValue: newValue,
                changeType: 'modified'
            });
        }
    });

    return changes;
};

/**
 * Format field name to human-readable label
 */
export const formatFieldLabel = (field: string): string => {
    return field
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, str => str.toUpperCase())
        .replace(/_/g, ' ')
        .trim();
};

export const TASK_FIELD_LABELS: Record<string, string> = {
    draftingStatus: 'Status',
    priority: 'Priority',
    dueDateByClient: 'Client Due Date',
    revisedDueDate: 'Revised Due Date',
    taskDeliveryDate: 'Delivery Date',
    difficultyLevel: 'Difficulty',
    qCStatus: 'QC Status',
    taskType: 'Task Type',
    scheduleType: 'Schedule Type',
    draftingHours: 'Drafting Hours',
    qcHours: 'QC Hours',
    logSheetLink: 'Log Sheet Link',
    networkSharePath: 'Network Share Path',
    queryRfi: 'Query RFI',
    projectLogSheet: 'Project Log Sheet',
    status: 'Task Status',
    errorConfirmed: 'Error Confirmed',
};

export const formatChangeValue = (val: any): string => {
    if (val === null || val === undefined) return 'None';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (typeof val === 'number') return `${val}`;
    if (typeof val === 'string') {
        if (/^\d{4}-\d{2}-\d{2}T/.test(val)) {
            const d = new Date(val);
            if (!isNaN(d.getTime())) {
                return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            }
        }
        return val.length > 40 ? val.substring(0, 37) + '...' : val;
    }
    if (val instanceof Date) {
        return val.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    if (typeof val === 'object') {
        if (val.projectName) return val.projectName;
        if (val.name) return val.name;
        if (Array.isArray(val)) return `${val.length} item(s)`;
        return '[Object]';
    }
    return String(val);
};

const getEmpTotalHours = (emp: any) => {
    let drafting = 0;
    let qc = 0;
    if (Array.isArray(emp?.workLogs)) {
        emp.workLogs.forEach((log: any) => {
            drafting += Number(log?.hours) || 0;
            qc += Number(log?.qcHours) || 0;
        });
    }
    drafting = Math.round(drafting * 100) / 100;
    qc = Math.round(qc * 100) / 100;
    return { drafting, qc };
};

export const buildEmployeeChangeSummary = (prevEmployees: any[], newEmployees: any[]): string[] => {
    const prevList = Array.isArray(prevEmployees) ? prevEmployees : [];
    const newList = Array.isArray(newEmployees) ? newEmployees : [];
    const prevMap = new Map(prevList.map((e: any) => [e._id?.toString() || e.employeeId?.toString() || e.name, e]));
    const newMap = new Map(newList.map((e: any) => [e._id?.toString() || e.employeeId?.toString() || e.name, e]));

    const lines: string[] = [];
    const addedNames: string[] = [];
    const removedNames: string[] = [];

    newMap.forEach((newEmp, id) => {
        const prevEmp = prevMap.get(id);
        const empName = newEmp.name || `${newEmp.firstName || ''} ${newEmp.lastName || ''}`.trim() || 'Employee';

        if (!prevEmp) {
            addedNames.push(empName);
            const { drafting, qc } = getEmpTotalHours(newEmp);
            if (drafting > 0 || qc > 0) {
                const parts: string[] = [];
                if (drafting > 0) parts.push(`${drafting}h drafting`);
                if (qc > 0) parts.push(`${qc}h QC`);
                lines.push(`• ${empName}: Added (${parts.join(', ')})`);
            }
        } else {
            // Check hours changes for this employee
            const prevHours = getEmpTotalHours(prevEmp);
            const newHours = getEmpTotalHours(newEmp);

            const draftingDiff = Math.round((newHours.drafting - prevHours.drafting) * 100) / 100;
            const qcDiff = Math.round((newHours.qc - prevHours.qc) * 100) / 100;

            if (draftingDiff !== 0) {
                const diffStr = draftingDiff > 0 ? `+${draftingDiff}h` : `${draftingDiff}h`;
                lines.push(`• ${empName}: Drafting hours: ${prevHours.drafting}h → ${newHours.drafting}h (${diffStr})`);
            }

            if (qcDiff !== 0) {
                const diffStr = qcDiff > 0 ? `+${qcDiff}h` : `${qcDiff}h`;
                lines.push(`• ${empName}: QC hours: ${prevHours.qc}h → ${newHours.qc}h (${diffStr})`);
            }
        }
    });

    prevMap.forEach((prevEmp, id) => {
        if (!newMap.has(id)) {
            const empName = prevEmp.name || `${prevEmp.firstName || ''} ${prevEmp.lastName || ''}`.trim() || 'Employee';
            removedNames.push(empName);
        }
    });

    if (addedNames.length > 0 && lines.filter(l => l.includes('Added')).length === 0) {
        lines.push(`• Team added: ${addedNames.join(', ')}`);
    }
    if (removedNames.length > 0) {
        lines.push(`• Team removed: ${removedNames.join(', ')}`);
    }

    return lines;
};

export const buildChangeSummary = (
    changes: IFieldChange[],
    previousState?: Record<string, any>,
    newState?: Record<string, any>,
    maxFields: number = 5
): string => {
    const summaryLines: string[] = [];

    // Check employee and employee hours changes specifically
    if (previousState?.employee || newState?.employee) {
        const empSummaries = buildEmployeeChangeSummary(previousState?.employee, newState?.employee);
        if (empSummaries.length > 0) {
            summaryLines.push(...empSummaries);
        }
    }

    // Ignore generic task-level draftingHours and qcHours because we are displaying specific employee hours above!
    const IGNORED_FIELDS = [
        'modifiedAt', 'modifiedBy', 'updatedAt', 'createdAt', '__v',
        'employee', '_id', 'workLogs', 'employeeErrors', 'comments', 'history',
        'draftingHours', 'qcHours', 'totalHours', 'actualHours'
    ];

    const filtered = (changes || []).filter(c => !IGNORED_FIELDS.includes(c.field));

    filtered.slice(0, maxFields).forEach(c => {
        const label = c.fieldLabel || formatFieldLabel(c.field);
        if (c.changeType === 'added') {
            summaryLines.push(`• ${label}: Set to ${formatChangeValue(c.newValue)}`);
        } else if (c.changeType === 'removed') {
            summaryLines.push(`• ${label}: Cleared (was ${formatChangeValue(c.previousValue)})`);
        } else {
            const prev = formatChangeValue(c.previousValue);
            const next = formatChangeValue(c.newValue);
            summaryLines.push(`• ${label}: ${prev} → ${next}`);
        }
    });

    if (filtered.length > maxFields) {
        summaryLines.push(`• ...and ${filtered.length - maxFields} more change(s)`);
    }

    return summaryLines.join('\n');
};

/**
 * Get audit logs for an entity
 */
export const getEntityAuditLogs = async (
    entityType: string,
    entityId: string,
    options: { limit?: number; skip?: number } = {}
): Promise<{ logs: IAuditLog[]; total: number }> => {
    const query = {
        entityType,
        entityId: new mongoose.Types.ObjectId(entityId)
    };

    const [logs, total] = await Promise.all([
        AuditLog.find(query)
            .sort({ createdAt: -1 })
            .limit(options.limit || 50)
            .skip(options.skip || 0)
            .lean(),
        AuditLog.countDocuments(query)
    ]);

    return { logs: logs as IAuditLog[], total };
};

/**
 * Get audit logs with filters
 */
export const getAuditLogs = async (
    filters: {
        entityType?: string;
        entityId?: string;
        userId?: string;
        action?: string;
        startDate?: Date;
        endDate?: Date;
        projectId?: string;
        taskId?: string;
    },
    options: { limit?: number; skip?: number; sort?: Record<string, 1 | -1> } = {}
): Promise<{ logs: IAuditLog[]; total: number }> => {
    const query: any = {};

    if (filters.entityType) query.entityType = filters.entityType.toLowerCase();
    if (filters.entityId) query.entityId = new mongoose.Types.ObjectId(filters.entityId);
    if (filters.userId) query.userId = new mongoose.Types.ObjectId(filters.userId);
    if (filters.action) query.action = filters.action;
    if (filters.projectId) query['metadata.projectId'] = new mongoose.Types.ObjectId(filters.projectId);
    if (filters.taskId) query['metadata.taskId'] = new mongoose.Types.ObjectId(filters.taskId);

    if (filters.startDate || filters.endDate) {
        query.createdAt = {};
        if (filters.startDate) query.createdAt.$gte = filters.startDate;
        if (filters.endDate) query.createdAt.$lte = filters.endDate;
    }

    const [logs, total] = await Promise.all([
        AuditLog.find(query)
            .sort(options.sort || { createdAt: -1 })
            .limit(options.limit || 50)
            .skip(options.skip || 0)
            .lean(),
        AuditLog.countDocuments(query)
    ]);

    return { logs: logs as IAuditLog[], total };
};

/**
 * Get user's activity history
 */
export const getUserActivityHistory = async (
    userId: string,
    options: { limit?: number; skip?: number } = {}
): Promise<{ logs: IAuditLog[]; total: number }> => {
    return getAuditLogs({ userId }, options);
};

// ============ Helper functions for common operations ============

/**
 * Log task creation
 */
export const logTaskCreation = async (
    task: any,
    user: { _id: string; firstName: string; lastName: string; email: string; userRole?: string },
    request?: { ip?: string; userAgent?: string }
) => {
    return createAuditLog({
        entityType: 'task',
        entityId: task._id,
        entityName: task.project?.projectNumber || task.projectNumber,
        action: 'CREATE',
        actionDescription: `Task created for project "${task.project?.projectName || 'Unknown'}"`,
        newState: task,
        userId: user._id,
        userName: `${user.firstName} ${user.lastName}`,
        userEmail: user.email,
        userRole: user.userRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent,
        metadata: {
            projectId: task.project?._id,
            projectName: task.project?.projectName,
            clientId: task.project?.clientId,
            clientName: task.project?.clientName
        }
    });
};

/**
 * Log task update
 * ✅ FIXED: Handle JWT token user format (userId) in addition to (_id, firstName, lastName)
 */
export const logTaskUpdate = async (
    previousTask: any,
    updatedTask: any,
    user: { _id?: string; userId?: string; firstName?: string; lastName?: string; email?: string; userRole?: string },
    request?: { ip?: string; userAgent?: string },
    reason?: string
) => {
    // ✅ Resolve userId from either _id or userId (JWT format)
    const resolvedUserId = user?._id?.toString() || user?.userId?.toString();

    console.log('📝 logTaskUpdate called for task:', updatedTask._id?.toString());
    console.log('👤 User context:', { _id: user?._id, userId: user?.userId, email: user?.email, resolvedUserId });


    // ✅ FIRST: Always detect employee error additions and send notifications
    // This runs BEFORE the early return so error notifications are always sent
    try {
        const { createNotification } = await import('./notificationService');

        // Compare employee errors to find new ones
        const previousEmployees = previousTask?.employee || [];
        const updatedEmployees = updatedTask?.employee || [];

        console.log(`🔍 Checking errors - Previous employees: ${previousEmployees.length}, Updated: ${updatedEmployees.length}`);

        for (const updatedEmp of updatedEmployees) {
            const prevEmp = previousEmployees.find((e: any) =>
                e._id?.toString() === updatedEmp._id?.toString()
            );

            if (!prevEmp) {
                // New employee added to task - send task assignment notification
                console.log(`👤 New employee ${updatedEmp.name} added to task - sending assignment notification`);

                const projectName = updatedTask.project?.projectName || 'Unknown Project';
                const projectNumber = updatedTask.project?.projectNumber || '';
                const clientName = updatedTask.project?.clientName || '';
                const assignerName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Admin';
                const workType = updatedEmp.workType || 'Team Member';

                const message = `📋 You've been added to a task by ${assignerName}\n\n` +
                    `🏗️ Project: ${projectName}\n` +
                    `🔢 Project #: ${projectNumber}\n` +
                    `👤 Client: ${clientName}\n` +
                    `📌 Your Role: ${workType}`;

                await createNotification({
                    userId: updatedEmp._id?.toString(),
                    type: 'task_assigned',
                    title: `📝 Task Assigned: ${projectNumber || projectName}`,
                    message: message,
                    taskId: updatedTask._id?.toString(),
                    metadata: {
                        projectName,
                        projectNumber,
                        clientName,
                        assignerName,
                        assignerId: user._id?.toString(),
                        workType,
                        actionUrl: `/super-admin/taskScheduleV2?taskId=${updatedTask._id?.toString()}`,
                    }
                });
                continue;
            }

            const prevErrors = prevEmp.employeeErrors || [];
            const currentErrors = updatedEmp.employeeErrors || [];

            console.log(`📊 Employee ${updatedEmp.name}: Previous errors: ${prevErrors.length}, Current: ${currentErrors.length}`);

            // Find new errors
            for (const error of currentErrors) {
                const isNew = !prevErrors.some((pe: any) =>
                    pe._id?.toString() === error._id?.toString()
                );

                if (isNew && error.errorTypeId) {
                    console.log(`🆕 New error found for ${updatedEmp.name}: ${error.errorTypeId}`);

                    const projectName = updatedTask.project?.projectName || 'Unknown Project';
                    const projectNumber = updatedTask.project?.projectNumber || '';
                    const clientName = updatedTask.project?.clientName || '';
                    const assignerName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'QC Team';
                    const errorCode = error.errorTypeId;
                    const errorCount = error.errorCount || 1;

                    const message = `⚠️ QC Error assigned by ${assignerName}\n\n` +
                        `❌ Error Code: ${errorCode} (×${errorCount})\n` +
                        `🏗️ Project: ${projectName}\n` +
                        `🔢 Project #: ${projectNumber}\n` +
                        `👤 Client: ${clientName}\n\n` +
                        `Please review and address this error.`;

                    // Send notification for new error
                    await createNotification({
                        userId: updatedEmp._id?.toString(),
                        type: 'error_assigned',
                        title: `⚠️ QC Error: ${errorCode} on ${projectNumber}`,
                        message: message,
                        taskId: updatedTask._id?.toString(),
                        metadata: {
                            errorCode,
                            errorCount,
                            errorId: error._id?.toString(),
                            projectName,
                            projectNumber,
                            clientName,
                            assignerName,
                            assignerId: user._id?.toString(),
                            actionUrl: `/super-admin/taskScheduleV2?taskId=${updatedTask._id?.toString()}`,
                        }
                    });
                    console.log(`✅ Notification sent to ${updatedEmp.name} (${updatedEmp._id}) for error ${error.errorTypeId}`);
                }
            }
        }

    } catch (notifError) {
        console.error('Error detecting/sending notifications:', notifError);
    }

    // Now detect field changes for audit log
    const changes = detectChanges(previousTask, updatedTask);
    console.log(`📋 Detected ${changes.length} field changes for audit log`);

    // Always create an audit log for task updates (even if detectChanges found no simple changes)
    // This ensures nested changes like employee errors are still logged

    // ✅ FIXED: Resolve userId - use _id, userId (JWT format), or fallback to createdBy from task
    // resolvedUserId is already defined at top of function from user._id or user.userId
    let finalUserId = resolvedUserId;
    let finalUserName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
    let finalUserEmail = user?.email;
    let finalUserRole = user?.userRole;

    // If still no userId, try to use the createdBy from task data
    if (!finalUserId) {
        finalUserId = updatedTask.createdBy?.toString() || updatedTask.modifiedBy?.toString();
        console.log(`🔍 Resolved userId from task data: ${finalUserId}`);
    }

    // ✅ NEW: If we have a userId but no userName, look up the user from the database
    if (finalUserId && (!finalUserName || finalUserName === '')) {
        try {
            console.log(`🔍 Looking up user name from database for userId: ${finalUserId}`);
            const userFromDb = await Employee.findById(finalUserId).select('firstName lastName email userRole').lean();
            if (userFromDb) {
                finalUserName = `${userFromDb.firstName || ''} ${userFromDb.lastName || ''}`.trim();
                finalUserEmail = finalUserEmail || userFromDb.email;
                finalUserRole = finalUserRole || userFromDb.userRole;
                console.log(`✅ Found user name from DB: ${finalUserName}`);
            } else {
                console.log(`❌ User not found in database for userId: ${finalUserId}`);
            }
        } catch (lookupError) {
            console.log(`⚠️ Error looking up user: ${lookupError}`);
        }
    }


    return createAuditLog({
        entityType: 'task',
        entityId: updatedTask._id?.toString() || updatedTask._id,
        entityName: updatedTask.project?.projectNumber || updatedTask.projectNumber,
        action: 'UPDATE',
        actionDescription: changes.length > 0
            ? `Task updated - ${changes.length} field(s) changed`
            : `Task updated`,
        changes,
        previousState: previousTask,
        newState: updatedTask,
        userId: finalUserId,
        userName: finalUserName || 'System User',
        userEmail: finalUserEmail || 'system@prosync.com',
        userRole: finalUserRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent,
        metadata: {
            projectId: updatedTask.project?._id,
            projectName: updatedTask.project?.projectName,
            reason
        }
    });
};



/**
 * Log task status change
 */
export const logTaskStatusChange = async (
    task: any,
    previousStatus: string,
    newStatus: string,
    user: { _id: string; firstName: string; lastName: string; email: string; userRole?: string },
    reason?: string,
    request?: { ip?: string; userAgent?: string }
) => {
    return createAuditLog({
        entityType: 'task',
        entityId: task._id,
        entityName: task.project?.projectNumber || task.projectNumber,
        action: 'STATUS_CHANGE',
        actionDescription: `Task status changed from "${previousStatus}" to "${newStatus}"`,
        changes: [{
            field: 'draftingStatus',
            fieldLabel: 'Status',
            previousValue: previousStatus,
            newValue: newStatus,
            changeType: 'modified'
        }],
        userId: user._id,
        userName: `${user.firstName} ${user.lastName}`,
        userEmail: user.email,
        userRole: user.userRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent,
        metadata: {
            projectId: task.project?._id,
            projectName: task.project?.projectName,
            reason
        }
    });
};

/**
 * Log employee assignment to task
 */
export const logTaskAssignment = async (
    task: any,
    assignedEmployee: { _id: string; name: string },
    assignedBy: { _id: string; firstName: string; lastName: string; email: string },
    request?: { ip?: string; userAgent?: string }
) => {
    return createAuditLog({
        entityType: 'task',
        entityId: task._id,
        entityName: task.project?.projectNumber,
        action: 'ASSIGNMENT',
        actionDescription: `Employee "${assignedEmployee.name}" assigned to task`,
        changes: [{
            field: 'employees',
            fieldLabel: 'Employee Assignment',
            previousValue: null,
            newValue: assignedEmployee.name,
            changeType: 'added'
        }],
        userId: assignedBy._id,
        userName: `${assignedBy.firstName} ${assignedBy.lastName}`,
        userEmail: assignedBy.email,
        metadata: {
            projectId: task.project?._id,
            projectName: task.project?.projectName,
            relatedEntities: [{
                type: 'employee',
                id: new mongoose.Types.ObjectId(assignedEmployee._id),
                name: assignedEmployee.name
            }]
        }
    });
};

/**
 * Log QC error added to employee
 */
export const logErrorAdded = async (
    task: any,
    employee: { _id: string; name: string },
    error: { errorTypeId: string; description?: string },
    addedBy: { _id: string; firstName: string; lastName: string; email: string },
    request?: { ip?: string; userAgent?: string }
) => {
    // Create audit log
    const auditLog = await createAuditLog({
        entityType: 'task',
        entityId: task._id,
        entityName: task.project?.projectNumber,
        action: 'ERROR_ADDED',
        actionDescription: `QC Error "${error.errorTypeId}" added to employee "${employee.name}"`,
        changes: [{
            field: 'employeeErrors',
            fieldLabel: 'QC Error',
            previousValue: null,
            newValue: error,
            changeType: 'added'
        }],
        userId: addedBy._id,
        userName: `${addedBy.firstName} ${addedBy.lastName}`,
        userEmail: addedBy.email,
        metadata: {
            projectId: task.project?._id,
            taskId: task._id,
            relatedEntities: [
                { type: 'employee', id: new mongoose.Types.ObjectId(employee._id), name: employee.name },
                { type: 'error', id: new mongoose.Types.ObjectId(), name: error.errorTypeId }
            ]
        }
    });

    // ✅ NEW: Send notification to the affected employee
    try {
        const { createNotification } = await import('./notificationService');
        await createNotification({
            userId: employee._id,
            type: 'error_assigned',
            title: 'QC Error Assigned',
            message: `Error "${error.errorTypeId}" has been assigned to you on "${task.project?.projectNumber || 'Task'}" by ${addedBy.firstName} ${addedBy.lastName}`,
            taskId: task._id?.toString(),
        });
        console.log(`✅ Notification sent to employee ${employee._id} for error ${error.errorTypeId}`);
    } catch (notifError) {
        console.error('Error sending notification:', notifError);
    }

    return auditLog;
};

/**
 * Log project creation
 */
export const logProjectCreation = async (
    project: any,
    user: { _id: string; firstName: string; lastName: string; email: string; userRole?: string },
    request?: { ip?: string; userAgent?: string }
) => {
    return createAuditLog({
        entityType: 'project',
        entityId: project._id,
        entityName: project.projectName || project.projectNumber,
        action: 'CREATE',
        actionDescription: `Project "${project.projectName}" created`,
        newState: project,
        userId: user._id,
        userName: `${user.firstName} ${user.lastName}`,
        userEmail: user.email,
        userRole: user.userRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent,
        metadata: {
            clientId: project.clientId,
            clientName: project.clientName
        }
    });
};

/**
 * Log project update
 */
export const logProjectUpdate = async (
    previousProject: any,
    updatedProject: any,
    user: { _id: string; firstName: string; lastName: string; email: string; userRole?: string },
    request?: { ip?: string; userAgent?: string }
) => {
    const changes = detectChanges(previousProject, updatedProject);

    if (changes.length === 0) return null;

    return createAuditLog({
        entityType: 'project',
        entityId: updatedProject._id,
        entityName: updatedProject.projectName || updatedProject.projectNumber,
        action: 'UPDATE',
        actionDescription: `Project updated - ${changes.length} field(s) changed`,
        changes,
        previousState: previousProject,
        newState: updatedProject,
        userId: user._id,
        userName: `${user.firstName} ${user.lastName}`,
        userEmail: user.email,
        userRole: user.userRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent
    });
};

/**
 * Log client creation
 */
export const logClientCreation = async (
    client: any,
    user: { _id: string; firstName: string; lastName: string; email: string; userRole?: string },
    request?: { ip?: string; userAgent?: string }
) => {
    return createAuditLog({
        entityType: 'client',
        entityId: client._id,
        entityName: client.name,
        action: 'CREATE',
        actionDescription: `Client "${client.name}" created`,
        newState: client,
        userId: user._id,
        userName: `${user.firstName} ${user.lastName}`,
        userEmail: user.email,
        userRole: user.userRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent
    });
};

/**
 * Log client update
 */
export const logClientUpdate = async (
    previousClient: any,
    updatedClient: any,
    user: { _id?: string; userId?: string; firstName?: string; lastName?: string; email?: string; userRole?: string },
    request?: { ip?: string; userAgent?: string },
    reason?: string
) => {
    const resolvedUserId = user?._id?.toString() || user?.userId?.toString();
    const changes = detectChanges(previousClient, updatedClient);

    if (changes.length === 0) return null;

    let finalUserId = resolvedUserId;
    let finalUserName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
    let finalUserEmail = user?.email;
    let finalUserRole = user?.userRole;

    if (finalUserId && (!finalUserName || finalUserName === '')) {
        try {
            const userFromDb = await Employee.findById(finalUserId).select('firstName lastName email userRole').lean();
            if (userFromDb) {
                finalUserName = `${userFromDb.firstName || ''} ${userFromDb.lastName || ''}`.trim();
                finalUserEmail = finalUserEmail || userFromDb.email;
                finalUserRole = finalUserRole || userFromDb.userRole;
            }
        } catch (lookupError) {
            console.log(`⚠️ Error looking up user: ${lookupError}`);
        }
    }

    return createAuditLog({
        entityType: 'client',
        entityId: updatedClient._id,
        entityName: updatedClient.name,
        action: 'UPDATE',
        actionDescription: `Client updated - ${changes.length} field(s) changed`,
        changes,
        previousState: previousClient,
        newState: updatedClient,
        userId: finalUserId,
        userName: finalUserName || 'System User',
        userEmail: finalUserEmail || 'system@prosync.com',
        userRole: finalUserRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent,
        metadata: { reason }
    });
};

/**
 * Log client deletion (soft delete)
 */
export const logClientDeletion = async (
    client: any,
    user: { _id: string; firstName: string; lastName: string; email: string; userRole?: string },
    request?: { ip?: string; userAgent?: string }
) => {
    return createAuditLog({
        entityType: 'client',
        entityId: client._id,
        entityName: client.name,
        action: 'DELETE',
        actionDescription: `Client "${client.name}" marked as inactive`,
        previousState: client,
        userId: user._id,
        userName: `${user.firstName} ${user.lastName}`,
        userEmail: user.email,
        userRole: user.userRole,
        ipAddress: request?.ip,
        userAgent: request?.userAgent
    });
};

/**
 * Log email linked to task
 */
export const logEmailLinked = async (
    task: any,
    email: { subject: string; sender: string; senderName: string; revisionNumber: number; emailMessageId?: string; category?: string; sentiment?: string; aiSummary?: string },
    matchInfo: { strategy: string; confidence: number }
) => {
    return createAuditLog({
        entityType: 'task',
        entityId: task._id,
        entityName: task.project?.projectNumber || task.project?.projectName,
        action: 'EMAIL_LINKED',
        actionDescription: `Email update #${email.revisionNumber} linked: "${email.subject}" from ${email.senderName}`,
        changes: [{
            field: 'taskUpdates',
            fieldLabel: 'Email Update',
            previousValue: null,
            newValue: {
                subject: email.subject,
                sender: email.sender,
                senderName: email.senderName,
                revisionNumber: email.revisionNumber,
                category: email.category,
                sentiment: email.sentiment,
                aiSummary: email.aiSummary
            },
            changeType: 'added'
        }],
        userId: undefined,
        userName: 'Email System',
        userEmail: 'system@prosync.com',
        userRole: 'system',
        metadata: {
            projectId: task.project?._id,
            projectName: task.project?.projectName,
            taskId: task._id,
            notes: `Match: ${matchInfo.strategy} (${matchInfo.confidence}%) | MessageID: ${email.emailMessageId || 'N/A'}`
        }
    });
};

/**
 * Log email update deleted from task
 */
export const logEmailUpdateDeleted = async (
    task: any,
    email: { subject: string; sender: string; senderName: string; revisionNumber?: number; _id?: string },
    deletedBy: { _id: string; firstName: string; lastName: string; email: string; userRole?: string },
    reason?: string
) => {
    return createAuditLog({
        entityType: 'task',
        entityId: task._id,
        entityName: task.project?.projectNumber || task.project?.projectName,
        action: 'EMAIL_UPDATE_DELETED',
        actionDescription: `Email update${email.revisionNumber ? ` #${email.revisionNumber}` : ''} deleted: "${email.subject}" from ${email.senderName}`,
        changes: [{
            field: 'taskUpdates',
            fieldLabel: 'Email Update',
            previousValue: {
                subject: email.subject,
                sender: email.sender,
                senderName: email.senderName,
                revisionNumber: email.revisionNumber
            },
            newValue: null,
            changeType: 'removed'
        }],
        userId: deletedBy._id,
        userName: `${deletedBy.firstName} ${deletedBy.lastName}`,
        userEmail: deletedBy.email,
        userRole: deletedBy.userRole,
        metadata: {
            projectId: task.project?._id,
            projectName: task.project?.projectName,
            taskId: task._id,
            notes: `Revision #${email.revisionNumber || 'N/A'}`,
            reason: reason || undefined
        }
    });
};

export default {
    createAuditLog,
    detectChanges,
    getEntityAuditLogs,
    getAuditLogs,
    getUserActivityHistory,
    logTaskCreation,
    logTaskUpdate,
    logTaskStatusChange,
    logTaskAssignment,
    logErrorAdded,
    logProjectCreation,
    logProjectUpdate,
    logClientCreation,
    logClientUpdate,
    logClientDeletion,
    logEmailLinked,
    logEmailUpdateDeleted
};
