import mongoose from 'mongoose';
import Task, { ITask, IActualHourLog } from '../models/taskModel/task.model';
import OrderType from '../models/orderTypeModel/orderType.model';
import { createAuditLog } from './auditLogService';
import { CATEGORY_EDIT_ROLES } from './taskLifecycleService';
import { notifyHoursOverbudget } from './notificationService';

/**
 * ⏱️ Actual Hours Service
 * 
 * Manages category-level actual hours tracking:
 * - Log hours against task categories from OrderType templates
 * - Autocomplete category search
 * - Employee-created custom categories (task-local only)
 * - Estimated vs Actual variance calculations
 * - Productivity metrics per employee
 */

const ADMIN_ROLES = ['Super', 'admin', 'Super Developer'];

// ═══════════════════════════════════════════════════════════════
// ⏱️ HOUR LOGGING
// ═══════════════════════════════════════════════════════════════

interface LogHoursParams {
    taskId: string;
    category: string;
    hours: number;
    date: Date;
    notes?: string;
    isCustomCategory?: boolean;
    user: { _id: string; firstName: string; lastName: string; email?: string; userRole: string };
    onBehalfOfId?: string;      // Admin proxy: employee ID to log for
    onBehalfOfName?: string;    // Admin proxy: employee name
}

/**
 * Log actual hours against a task category
 */
export async function logActualHours(params: LogHoursParams): Promise<{
    success: boolean;
    message: string;
    log?: IActualHourLog;
    task?: ITask;
}> {
    try {
        const { taskId, category, hours, date, notes, isCustomCategory, user, onBehalfOfId, onBehalfOfName } = params;
        const userName = `${user.firstName} ${user.lastName}`.trim();
        const isAdmin = ADMIN_ROLES.includes(user.userRole);

        // If admin is logging on behalf of someone else, use their ID
        const effectiveLoggerId = (isAdmin && onBehalfOfId) ? onBehalfOfId : user._id;
        const effectiveLoggerName = (isAdmin && onBehalfOfName) ? onBehalfOfName : userName;

        const task = await Task.findById(taskId);
        if (!task) {
            return { success: false, message: 'Task not found' };
        }
        if (task.draftingStatus === 'Completed') {
            return { success: false, message: 'Cannot modify hours on a completed task' };
        }

        // ── Permission check ──
        const employeeInTask = (task.employee || []).find(
            e => e._id.toString() === user._id
        );

        if (!isAdmin) {
            if (!employeeInTask) {
                return { success: false, message: 'You are not assigned to this task' };
            }
            const hasRole = CATEGORY_EDIT_ROLES.includes(employeeInTask.workType);
            if (!hasRole) {
                return {
                    success: false,
                    message: `Only ${CATEGORY_EDIT_ROLES.join(', ')} and Admins can log actual hours`
                };
            }
        }

        // ── Validate hours ──
        if (hours < 0) {
            return { success: false, message: 'Hours cannot be negative' };
        }
        if (hours > 24) {
            return { success: false, message: 'Hours cannot exceed 24 for a single day' };
        }

        // ── Create log entry ──
        const now = new Date();
        const logEntry = {
            _id: new mongoose.Types.ObjectId(),
            category: category.trim(),
            hours,
            date: new Date(date),
            loggedBy: new mongoose.Types.ObjectId(effectiveLoggerId),
            loggedByName: effectiveLoggerName,
            notes: notes || undefined,
            isCustomCategory: isCustomCategory || false,
            createdAt: now,
            updatedAt: now,
        };

        if (!task.actualHourLogs) task.actualHourLogs = [];
        task.actualHourLogs.push(logEntry as any);
        task.updatedAt = now;
        task.updatedBy = new mongoose.Types.ObjectId(user._id);

        await task.save();

        // Audit log
        try {
            await createAuditLog({
                entityType: 'task',
                entityId: (task as any)._id.toString(),
                entityName: (task as any).project?.projectName || 'Unknown',
                action: 'ACTUAL_HOURS_LOGGED',
                actionDescription: onBehalfOfId
                    ? `${userName} logged ${hours}h on behalf of ${effectiveLoggerName} on "${category}" (${new Date(date).toLocaleDateString()})`
                    : `${userName} logged ${hours}h on "${category}" (${new Date(date).toLocaleDateString()})`,
                changes: [{
                    field: 'actualHourLogs',
                    fieldLabel: 'Actual Hours',
                    previousValue: null,
                    newValue: `${hours}h - ${category}`,
                    changeType: 'added'
                }],
                userId: user._id,
                userName,
                userEmail: user.email || '',
                metadata: {
                    taskId: task._id as any,
                    notes: `Category: ${category}, Hours: ${hours}, Date: ${new Date(date).toLocaleDateString()}`,
                },
            });
        } catch (auditErr) {
            console.error('Audit log error (non-blocking):', auditErr);
        }

        // Check if hours are overbudget (>20% over estimate) and notify
        try {
            const orderType = await OrderType.findById(task.orderType);
            const catTemplate = orderType?.taskCategories?.find((tc: any) => tc.name === category.trim());
            if (catTemplate?.defaultHours) {
                const totalActualForCategory = task.actualHourLogs
                    .filter((l: any) => l.category === category.trim())
                    .reduce((sum: number, l: any) => sum + (l.hours || 0), 0);
                const estimatedHours = catTemplate.defaultHours;
                const overagePercentage = Math.round(((totalActualForCategory - estimatedHours) / estimatedHours) * 100);

                if (overagePercentage >= 20) {
                    // Notify task leaders / admins
                    const TL_TYPES = ['Task Leader', 'Task Leading', 'QC+Task Leader', 'QC + Task Leading', 'Record Owner+Task Leader'];
                    const leaders = (task.employee || []).filter((e: any) => TL_TYPES.includes(e.workType));
                    for (const leader of leaders) {
                        const leaderId = (leader as any).employeeId?.toString() || (leader as any)._id?.toString();
                        if (leaderId) {
                            await notifyHoursOverbudget(
                                leaderId,
                                (task as any)._id.toString(),
                                (task as any).project?.projectName || 'Task',
                                category.trim(),
                                estimatedHours,
                                totalActualForCategory,
                                overagePercentage
                            );
                        }
                    }
                }
            }
        } catch (overbudgetErr) {
            console.error('Overbudget check error (non-blocking):', overbudgetErr);
        }

        return {
            success: true,
            message: `${hours}h logged on "${category}"`,
            log: logEntry as any,
            task,
        };

    } catch (error: any) {
        console.error('Error logging actual hours:', error);
        return { success: false, message: error.message || 'Failed to log hours' };
    }
}

/**
 * Update an existing actual hour log entry
 */
export async function updateActualHours(
    taskId: string,
    logId: string,
    updates: { hours?: number; notes?: string; category?: string; date?: Date },
    user: { _id: string; firstName: string; lastName: string; email?: string; userRole: string }
): Promise<{ success: boolean; message: string; task?: ITask }> {
    try {
        const task = await Task.findById(taskId);
        if (!task) return { success: false, message: 'Task not found' };
        if (task.draftingStatus === 'Completed') return { success: false, message: 'Cannot modify hours on a completed task' };

        const isAdmin = ADMIN_ROLES.includes(user.userRole);
        const userName = `${user.firstName} ${user.lastName}`.trim();

        const logEntry = (task.actualHourLogs || []).find(
            (l: any) => (l._id || '').toString() === logId
        );
        if (!logEntry) return { success: false, message: 'Hour log entry not found' };

        // Only original logger or admin can update
        if (!isAdmin && logEntry.loggedBy.toString() !== user._id) {
            return { success: false, message: 'You can only edit your own hour logs' };
        }

        const previousValue = `${logEntry.hours}h - ${logEntry.category}`;

        // Apply updates
        if (updates.hours !== undefined) logEntry.hours = updates.hours;
        if (updates.notes !== undefined) logEntry.notes = updates.notes;
        if (updates.category !== undefined) logEntry.category = updates.category;
        if (updates.date !== undefined) logEntry.date = new Date(updates.date);
        logEntry.updatedAt = new Date();

        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);

        await task.save();

        // Audit
        try {
            await createAuditLog({
                entityType: 'task',
                entityId: (task as any)._id.toString(),
                entityName: (task as any).project?.projectName || 'Unknown',
                action: 'ACTUAL_HOURS_UPDATED',
                actionDescription: `${userName} updated hour log: ${logEntry.hours}h on "${logEntry.category}"`,
                changes: [{
                    field: 'actualHourLogs',
                    fieldLabel: 'Actual Hours',
                    previousValue,
                    newValue: `${logEntry.hours}h - ${logEntry.category}`,
                    changeType: 'modified'
                }],
                userId: user._id,
                userName,
                userEmail: user.email || '',
                metadata: { taskId: (task as any)._id as any },
            });
        } catch (auditErr) {
            console.error('Audit log error (non-blocking):', auditErr);
        }

        return { success: true, message: 'Hour log updated', task };

    } catch (error: any) {
        console.error('Error updating actual hours:', error);
        return { success: false, message: error.message || 'Failed to update hours' };
    }
}

/**
 * Delete an actual hour log entry (admin only)
 */
export async function deleteActualHours(
    taskId: string,
    logId: string,
    user: { _id: string; firstName: string; lastName: string; email?: string; userRole: string }
): Promise<{ success: boolean; message: string }> {
    try {
        if (!ADMIN_ROLES.includes(user.userRole)) {
            return { success: false, message: 'Only admins can delete hour logs' };
        }

        const task = await Task.findById(taskId);
        if (!task) return { success: false, message: 'Task not found' };
        if (task.draftingStatus === 'Completed') return { success: false, message: 'Cannot modify hours on a completed task' };

        const logIndex = (task.actualHourLogs || []).findIndex(
            (l: any) => (l._id || '').toString() === logId
        );
        if (logIndex === -1) return { success: false, message: 'Hour log entry not found' };

        const deletedLog = task.actualHourLogs![logIndex];
        task.actualHourLogs!.splice(logIndex, 1);
        task.updatedAt = new Date();
        task.updatedBy = new mongoose.Types.ObjectId(user._id);

        await task.save();

        const userName = `${user.firstName} ${user.lastName}`.trim();
        try {
            await createAuditLog({
                entityType: 'task',
                entityId: (task as any)._id.toString(),
                entityName: (task as any).project?.projectName || 'Unknown',
                action: 'ACTUAL_HOURS_UPDATED',
                actionDescription: `${userName} deleted hour log: ${deletedLog.hours}h on "${deletedLog.category}"`,
                changes: [{
                    field: 'actualHourLogs',
                    fieldLabel: 'Actual Hours',
                    previousValue: `${deletedLog.hours}h - ${deletedLog.category}`,
                    newValue: null,
                    changeType: 'removed'
                }],
                userId: user._id,
                userName,
                userEmail: user.email || '',
                metadata: { taskId: (task as any)._id as any },
            });
        } catch (auditErr) {
            console.error('Audit log error (non-blocking):', auditErr);
        }

        return { success: true, message: 'Hour log deleted' };

    } catch (error: any) {
        console.error('Error deleting actual hours:', error);
        return { success: false, message: error.message || 'Failed to delete hours' };
    }
}

// ═══════════════════════════════════════════════════════════════
// 📊 VARIANCE & INSIGHTS
// ═══════════════════════════════════════════════════════════════

/**
 * Get estimated vs actual hours summary per category for a task
 */
export async function getActualHoursSummary(taskId: string): Promise<{
    success: boolean;
    message?: string;
    data?: {
        categories: {
            name: string;
            estimatedHours: number;
            actualHours: number;
            varianceHours: number;
            variancePercentage: number;
            status: 'under' | 'on_track' | 'over';
            isCustom: boolean;
            logCount: number;
            contributors: { name: string; hours: number }[];
        }[];
        totals: {
            estimatedTotal: number;
            actualTotal: number;
            varianceTotal: number;
            variancePercentageTotal: number;
            overallStatus: 'under' | 'on_track' | 'over';
        };
        employeeBreakdown: {
            employeeId: string;
            employeeName: string;
            totalHours: number;
            categories: { name: string; hours: number }[];
        }[];
    };
}> {
    try {
        const task = await Task.findById(taskId).lean();
        if (!task) return { success: false, message: 'Task not found' };

        // Get estimated hours from orderType
        const orderTypeNames = (task.orderType || []).map((o: any) => o.name || o);
        let estimatedCategories: Record<string, number> = {};

        if (orderTypeNames.length > 0) {
            const orderTypes = await OrderType.find({
                name: { $in: orderTypeNames },
                isActive: true,
            }).lean();

            orderTypes.forEach(ot => {
                (ot.taskCategories || []).forEach(cat => {
                    const key = cat.name.toLowerCase().trim();
                    if (!estimatedCategories[key]) {
                        estimatedCategories[key] = 0;
                    }
                    estimatedCategories[key] += cat.defaultHours || 0;
                });
            });
        }

        // Aggregate actual hours per category
        const actualByCategory: Record<string, {
            hours: number;
            isCustom: boolean;
            logCount: number;
            contributors: Record<string, { name: string; hours: number }>;
        }> = {};

        ((task as any).actualHourLogs || []).forEach((log: any) => {
            const key = (log.category || '').toLowerCase().trim();
            if (!actualByCategory[key]) {
                actualByCategory[key] = { hours: 0, isCustom: log.isCustomCategory || false, logCount: 0, contributors: {} };
            }
            actualByCategory[key].hours += log.hours || 0;
            actualByCategory[key].logCount += 1;

            const contribKey = log.loggedBy.toString();
            if (!actualByCategory[key].contributors[contribKey]) {
                actualByCategory[key].contributors[contribKey] = { name: log.loggedByName, hours: 0 };
            }
            actualByCategory[key].contributors[contribKey].hours += log.hours || 0;
        });

        // Merge estimated and actual into category list
        const allCategoryKeys = new Set([
            ...Object.keys(estimatedCategories),
            ...Object.keys(actualByCategory),
        ]);

        const categories = Array.from(allCategoryKeys).map(key => {
            const estimated = estimatedCategories[key] || 0;
            const actual = actualByCategory[key]?.hours || 0;
            const variance = estimated - actual;
            const variancePercentage = estimated > 0 ? Math.round(((estimated - actual) / estimated) * 100) : 0;

            let status: 'under' | 'on_track' | 'over' = 'on_track';
            if (actual < estimated - 0.01) status = 'under';
            else if (actual > estimated + 0.01) status = 'over';

            // Find the display name (original casing)
            const displayName = Object.entries(estimatedCategories).find(
                ([k]) => k === key
            )?.[0] || actualByCategory[key]
                ? ((task as any).actualHourLogs || []).find(
                    (l: any) => (l.category || '').toLowerCase().trim() === key
                )?.category || key
                : key;

            return {
                name: displayName,
                estimatedHours: estimated,
                actualHours: Math.round(actual * 100) / 100,
                varianceHours: Math.round(variance * 100) / 100,
                variancePercentage,
                status,
                isCustom: actualByCategory[key]?.isCustom || !estimatedCategories[key],
                logCount: actualByCategory[key]?.logCount || 0,
                contributors: Object.values(actualByCategory[key]?.contributors || {}),
            };
        });

        // Calculate totals — estimated comes from task-level draftingHours + qcHours
        const estimatedTotal = (Number((task as any).draftingHours) || 0) + (Number((task as any).qcHours) || 0);

        const actualTotal = Object.values(actualByCategory).reduce((sum, c) => sum + c.hours, 0);
        const varianceTotal = estimatedTotal - actualTotal;
        const variancePercentageTotal = estimatedTotal > 0
            ? Math.round(((estimatedTotal - actualTotal) / estimatedTotal) * 100) : 0;

        let overallStatus: 'under' | 'on_track' | 'over' = 'on_track';
        if (actualTotal < estimatedTotal - 0.01) overallStatus = 'under';
        else if (actualTotal > estimatedTotal + 0.01) overallStatus = 'over';

        // Employee breakdown
        const empMap: Record<string, { name: string; totalHours: number; assignedHours: number; cats: Record<string, number> }> = {};

        // Add assigned employees first — per-employee estimated from their workLogs (sum of hours + qcHours)
        (task.employee || []).forEach((e: any) => {
            const empKey = (e._id || e.employeeId?._id || e.employeeId)?.toString();
            if (empKey) {
                const empName = e.name || (e.firstName && e.lastName ? `${e.firstName} ${e.lastName}` : (e.firstName || 'Unknown'));
                // Per-employee estimated = sum of (hours + qcHours) from their workLogs
                const empEstimated = (e.workLogs || []).reduce((sum: number, wl: any) =>
                    sum + (Number(wl.hours) || 0) + (Number(wl.qcHours) || 0), 0);
                empMap[empKey] = { name: empName, totalHours: 0, assignedHours: empEstimated, cats: {} };
            }
        });

        ((task as any).actualHourLogs || []).forEach((log: any) => {
            const empKey = log.loggedBy?.toString();
            if (!empKey) return;
            if (!empMap[empKey]) {
                const logName = log.loggedByName || 'Unknown User';
                empMap[empKey] = { name: logName, totalHours: 0, assignedHours: 0, cats: {} };
            }
            empMap[empKey].totalHours += log.hours || 0;
            const catKey = (log.category || '').toLowerCase().trim();
            empMap[empKey].cats[catKey] = (empMap[empKey].cats[catKey] || 0) + (log.hours || 0);
        });

        const employeeBreakdown = Object.entries(empMap).map(([id, data]) => ({
            employeeId: id,
            employeeName: data.name,
            totalHours: Math.round(data.totalHours * 100) / 100,
            assignedHours: Math.round(data.assignedHours * 100) / 100,
            categories: Object.entries(data.cats).map(([name, hours]) => ({ name, hours })),
        }));

        return {
            success: true,
            data: {
                categories,
                totals: {
                    estimatedTotal,
                    actualTotal: Math.round(actualTotal * 100) / 100,
                    varianceTotal: Math.round(varianceTotal * 100) / 100,
                    variancePercentageTotal,
                    overallStatus,
                },
                employeeBreakdown,
            },
        };

    } catch (error: any) {
        console.error('Error getting actual hours summary:', error);
        return { success: false, message: error.message || 'Failed to get summary' };
    }
}

/**
 * Get available categories for a task (from OrderType templates + existing custom ones)
 * Used for autocomplete in the frontend
 */
export async function getAvailableCategories(
    taskId: string,
    searchQuery?: string
): Promise<{
    success: boolean;
    categories?: { name: string; defaultHours: number; description?: string; isTemplate: boolean }[];
}> {
    try {
        const task = await Task.findById(taskId).lean();
        if (!task) return { success: false };

        const orderTypeNames = (task.orderType || []).map((o: any) => o.name || o);
        const categories: { name: string; defaultHours: number; description?: string; isTemplate: boolean }[] = [];

        // Get template categories from order types
        if (orderTypeNames.length > 0) {
            const orderTypes = await OrderType.find({
                name: { $in: orderTypeNames },
                isActive: true,
            }).lean();

            orderTypes.forEach(ot => {
                (ot.taskCategories || []).forEach(cat => {
                    if (!categories.find(c => c.name.toLowerCase() === cat.name.toLowerCase())) {
                        categories.push({
                            name: cat.name,
                            defaultHours: cat.defaultHours || 0,
                            description: (cat as any).description,
                            isTemplate: true,
                        });
                    }
                });
            });
        }

        // Add custom categories from this task's existing logs
        ((task as any).actualHourLogs || []).forEach((log: any) => {
            if (log.isCustomCategory && !categories.find(c => c.name.toLowerCase() === (log.category || '').toLowerCase())) {
                categories.push({
                    name: log.category,
                    defaultHours: 0,
                    description: undefined,
                    isTemplate: false,
                });
            }
        });

        // Apply search filter
        let filtered = categories;
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = categories.filter(c => c.name.toLowerCase().includes(query));
        }

        return { success: true, categories: filtered };

    } catch (error: any) {
        console.error('Error getting categories:', error);
        return { success: false };
    }
}

/**
 * Add a new custom category to a task (task-local only)
 */
export async function addCustomCategory(
    taskId: string,
    categoryName: string,
    user: { _id: string; firstName: string; lastName: string; email?: string; userRole: string }
): Promise<{ success: boolean; message: string }> {
    try {
        const task = await Task.findById(taskId);
        if (!task) return { success: false, message: 'Task not found' };

        const isAdmin = ADMIN_ROLES.includes(user.userRole);
        const employeeInTask = (task.employee || []).find(
            e => e._id.toString() === user._id
        );

        if (!isAdmin) {
            if (!employeeInTask) {
                return { success: false, message: 'You are not assigned to this task' };
            }
            if (!CATEGORY_EDIT_ROLES.includes(employeeInTask.workType)) {
                return { success: false, message: 'You do not have permission to add categories' };
            }
        }

        // Check if category already exists in this task's logs
        const existsInLogs = (task.actualHourLogs || []).some(
            (l: any) => (l.category || '').toLowerCase().trim() === categoryName.toLowerCase().trim()
        );

        if (existsInLogs) {
            return { success: false, message: 'This category already exists for this task' };
        }

        const userName = `${user.firstName} ${user.lastName}`.trim();

        // Audit log the custom category addition
        try {
            await createAuditLog({
                entityType: 'task',
                entityId: (task as any)._id.toString(),
                entityName: (task as any).project?.projectName || 'Unknown',
                action: 'CATEGORY_ADDED_BY_EMPLOYEE',
                actionDescription: `${userName} added custom category "${categoryName}" to task`,
                changes: [{
                    field: 'actualHourLogs.category',
                    fieldLabel: 'Custom Category',
                    previousValue: null,
                    newValue: categoryName,
                    changeType: 'added'
                }],
                userId: user._id,
                userName,
                userEmail: user.email || '',
                metadata: { taskId: (task as any)._id as any, notes: `Custom category: ${categoryName}` },
            });
        } catch (auditErr) {
            console.error('Audit log error (non-blocking):', auditErr);
        }

        return { success: true, message: `Category "${categoryName}" is ready to use. Log hours against it.` };

    } catch (error: any) {
        console.error('Error adding custom category:', error);
        return { success: false, message: error.message || 'Failed to add category' };
    }
}

// ═══════════════════════════════════════════════════════════════
// 📋 GET ALL LOGS (Admin)
// ═══════════════════════════════════════════════════════════════

/**
 * Get all raw log entries for a task (admin only)
 */
export async function getAllLogs(
    taskId: string,
    user: { _id: string; userRole: string }
): Promise<{ success: boolean; message?: string; logs?: any[] }> {
    try {
        if (!ADMIN_ROLES.includes(user.userRole)) {
            return { success: false, message: 'Only admins can view all logs' };
        }

        const task = await Task.findById(taskId);
        if (!task) return { success: false, message: 'Task not found' };

        const logs = (task.actualHourLogs || []).map((log: any) => ({
            _id: log._id?.toString(),
            category: log.category,
            hours: log.hours,
            date: log.date,
            notes: log.notes,
            loggedBy: log.loggedBy?.toString(),
            loggedByName: log.loggedByName || 'Unknown',
            isCustomCategory: log.isCustomCategory || false,
            createdAt: log.createdAt,
            updatedAt: log.updatedAt,
        }));

        // Sort newest first
        logs.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        return { success: true, logs };
    } catch (error: any) {
        console.error('Error fetching all logs:', error);
        return { success: false, message: error.message || 'Failed to fetch logs' };
    }
}
