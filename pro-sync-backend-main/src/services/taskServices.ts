import { applyDueDateEdit, effectiveDue } from "./task/revisedDue";
import { qbSearchConditions } from "./task/taskSearch";
import mongoose, { type PipelineStage } from "mongoose";
import { errorPeriodDate, employeeErrorsInRange, errorPeriodTaskFilter } from "./quality/errorPeriod";
import Employee from "../models/employeeModel/employee.model";
import Task from "../models/taskModel/task.model";
import ITTask from "../models/taskModel/it.task.model";
import { logOperationTiming } from "../utils/operationTiming";
import WebSocketService from "../utils/webSocket";
import { canManageCompletedTasks } from "../utils/completedTaskAccess";
import { prepareCompletion, saveCompletionForm, discardForm, supersedeForTask, ReviewError } from "./taskReview/taskReviewService";
import { updateEmployeeWorkLogs } from "./developmentTaskServices";
import { getOrSetCache, delCache, delCachePattern } from "../models/cacheModel/cache.model";
import { isTaskOverdue, daysUntilDue, getTaskDueState, isTerminalStatus } from "../utils/taskStatus";
import { materialSpellings } from "./material/library";
// Removed Firebase-related imports - using WebSocket notifications now

/**
 * Purge short-TTL task count caches after any task mutation so the next
 * getAllTasks / getCompletedTask call gets a fresh count.
 */
export async function invalidateTaskCountCaches(): Promise<void> {
  try {
    await Promise.all([
      delCachePattern("tasks:activeCount:"),
      delCachePattern("tasks:completedCount:"),
      delCachePattern("logsheet:emp:"), // Purge Log Sheet cache globally for all connected employees
    ]);
  } catch (error) {
    console.error("[cache] Failed to purge task count caches:", error);
  }
}

export const createTask = async (taskData: any, createdByUser?: any) => {
  try {
    // 📋 A task can't be born "Completed" past the Task Review Form gate.
    if (taskData?.draftingStatus === "Completed") {
      const { clientReviewFlag } = await import("./taskReview/taskReviewService");
      const flag = await clientReviewFlag(taskData);
      // Only mandatory clients restrict completion (form + QC / Task Leader / Admin / Super Admin); optional/off don't.
      if (flag.mode === "mandatory") {
        return `${flag.clientName || "This client"} requires the Task Review Form. Create the task first, then mark it Completed from Edit Task.`;
      }
    }
    delete taskData?.reviewForm;

    // Task No (QuickBase task number, optional): digits only; empty = none.
    if (taskData && "taskNo" in taskData) {
      const { parseTaskNo } = await import("./quickbase/taskNo");
      const tn = parseTaskNo(taskData.taskNo);
      if (!tn.ok) return tn.error;
      if (tn.value === null) delete taskData.taskNo; else taskData.taskNo = tn.value;
    }

    // IT / System Admin work lives in its own collection (ittasks); this engine is Design only.
    if (taskData) {
      delete taskData.domain;
      delete taskData.subTasks;
      delete taskData.itCategory;
      delete taskData.itSubCategory;
    }

    // ✅ STEP 1: Update worklog (validation is now skipped to allow multi-day task scheduling)
    const res = await updateEmployeeWorkLogs(taskData.employee, "create", undefined, undefined, true); // skipHoursValidation=true

    if (res !== "Worklog updated successfully") {
      console.log("❌ Worklog validation failed:", res);
      return res; // Return error without saving task
    }

    // ✅ STEP 2: Handle "Clone with New Project Number" feature
    if (taskData.createNewProject && taskData.newProjectNumber && taskData.project?._id) {
      try {
        const { createProject, linkProjects } = await import('./projectService');
        const mongoose = (await import('mongoose')).default;

        const originalProjectId = taskData.project._id.toString();
        const newProjectNumber = String(taskData.newProjectNumber).trim().toUpperCase();

        // Create a new project with the same details but new project number
        const newProjectBody = {
          projectDate: taskData.project.projectDate || new Date(),
          projectName: taskData.newProjectName || taskData.project.projectName,
          projectNumber: newProjectNumber,
          clientName: taskData.project.clientName,
          clientDepartment: taskData.project.clientDepartment || '',
          clientId: taskData.project.clientId,
          projectType: taskData.project.projectType || 'General',
          isDeleted: false,
          createdBy: taskData.createdBy,
          updatedBy: taskData.createdBy,
        };

        const newProjectId = await createProject(newProjectBody);

        if (typeof newProjectId === 'string' && newProjectId.includes('Error')) {
          console.error('❌ Failed to create new project for clone:', newProjectId);
          return newProjectId;
        }

        if (typeof newProjectId === 'string' && newProjectId === 'Project already exists') {
          // Project number already exists — return a user-friendly error
          return 'Project number already exists. Please use a different number.';
        }

        // Link the old and new projects together
        const linkResult = await linkProjects(
          originalProjectId,
          newProjectId.toString(),
          createdByUser?._id?.toString(),
          createdByUser ? `${createdByUser.firstName} ${createdByUser.lastName}` : 'System',
          createdByUser?.email || 'system@prosync.com'
        );

        console.log(`🔗 Clone project link result:`, linkResult);

        // Update the task's project subdocument to use the new project
        taskData.project = {
          _id: new mongoose.Types.ObjectId(newProjectId.toString()),
          projectDate: taskData.project.projectDate,
          projectName: taskData.project.projectName,
          projectNumber: newProjectNumber,
          clientName: taskData.project.clientName,
          clientDepartment: taskData.project.clientDepartment || '',
          clientId: taskData.project.clientId,
          projectType: taskData.project.projectType || 'General',
          taskOwnerName: taskData.project.taskOwnerName || '',
          taskOwnerId: taskData.project.taskOwnerId,
        };

        console.log(`✅ Clone: New project ${newProjectNumber} created and linked to original ${originalProjectId}`);
      } catch (projError) {
        console.error('Error creating new project for clone:', projError);
        return 'Error creating new project for clone';
      }
    }

    // ✅ STEP 3: Only create task if worklog validation passed

    // Revision number behavior:
    // - If user provided a valid positive number, keep it.
    // - Otherwise auto-suggest the next number.
    let revisionNumber = undefined;
    if (taskData.taskType === 'Revision') {
      const requestedRevisionNumber = Number(taskData.revisionNumber);
      if (Number.isInteger(requestedRevisionNumber) && requestedRevisionNumber > 0) {
        revisionNumber = requestedRevisionNumber;
      } else {
        try {
          const projectId = taskData.project?._id;
          const teams = Array.isArray(taskData.teams) ? taskData.teams : [];
          const orderType = Array.isArray(taskData.orderType) ? taskData.orderType : [];

          if (projectId && teams.length > 0 && orderType.length > 0) {
            revisionNumber = await suggestRevisionNumber({ projectId, teams, orderType });
          } else {
            // Fallback when task payload is incomplete
            revisionNumber = 1;
          }
          console.log(`🔢 Using revision number ${revisionNumber} for revision task`);
        } catch (err) {
          console.error("Error calculating revision number:", err);
          revisionNumber = 1;
        }
      }
    }

    // Due Date (ProSync) is optional on a new task; clients never write the date history or the edit-only flags.
    delete taskData.dueDateHistory;
    delete taskData.dueDateClear;
    delete taskData.revisedDueDateEdit;
    delete taskData.dueDateReasonRequired;
    delete taskData.dueDateRevisionReason;
    if (taskData.revisedDueDate) {
      const rd = new Date(taskData.revisedDueDate);
      if (isNaN(rd.getTime())) delete taskData.revisedDueDate; else taskData.revisedDueDate = rd;
    } else delete taskData.revisedDueDate;

    const task = new Task({
      ...taskData,
      revisionNumber, // Add the calculated revision number
      createdBy: taskData.createdBy,
      updatedBy: taskData.createdBy,
      createdAt: new Date(),
      modifiedAt: new Date(),
    });

    // ✅ CRITICAL FIX: Mark the employee array as modified
    if (taskData.employee && taskData.employee.length > 0) {
      task.employee = taskData.employee;
      task.markModified("employee");
    }

    await task.save();

    // A Task No typed on a new Thermal task links it to QuickBase (when QuickBase's copy has it; otherwise after the next sync).
    if ((task as any).taskNo) import("./quickbase/forTaskService").then((m) => m.applyTaskNo(String(task._id))).catch(() => undefined);

    if (!task || !task._id) {
      // ✅ ROLLBACK: If task save fails, restore worklog hours
      await rollbackEmployeeWorkLogs(taskData.employee);
      return "Error creating task";
    }

    const taskId = task._id.toString();

    console.log("✅ Task created successfully:", task._id);
    console.log('taskData============', taskData)

    // ✅ STEP 3: Send notifications in PARALLEL (fire-and-forget for speed)
    if (taskData.employee && Array.isArray(taskData.employee)) {
      const { createNotification } = await import('./notificationService');

      // Build common notification data
      const projectName = taskData?.project?.projectName || 'Unknown Project';
      const projectNumber = taskData?.project?.projectNumber || '';
      const clientName = taskData?.project?.clientName || '';
      const assignerName = createdByUser?.firstName ? `${createdByUser.firstName} ${createdByUser.lastName || ''}`.trim() : 'Admin';
      const dueDate = taskData?.dueDateByClient ? new Date(taskData.dueDateByClient).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

      // ⚡ Send all notifications in parallel
      const notificationPromises = taskData.employee.map(async (emp: any) => {
        try {
          const workType = emp.workType || 'Designer';
          const message = `📋 New task assigned by ${assignerName}\n\n` +
            `🏗️ Project: ${projectName} (${projectNumber})\n` +
            `👤 Client: ${clientName}\n` +
            `📌 Role: ${workType}\n` +
            (dueDate ? `📅 Due: ${dueDate}` : '');

          await createNotification({
            userId: emp._id?.toString(),
            type: 'task_assigned',
            title: `🆕 Task Assigned: ${projectNumber || projectName}`,
            message: message,
            taskId: taskId,
            metadata: {
              projectName,
              projectNumber,
              clientName,
              assignerName,
              assignerId: createdByUser?._id?.toString(),
              workType,
              dueDate: taskData?.dueDateByClient,
              actionUrl: `/super-admin/taskScheduleV2?taskId=${taskId}`,
            }
          });
          return { success: true, name: emp.name };
        } catch (notifError) {
          // Fallback to WebSocket
          try {
            await WebSocketService.sendNotification(emp._id?.toString(), {
              type: 'task_assigned',
              title: `🆕 Task Assigned: ${projectNumber || 'New Task'}`,
              message: `You have been assigned to "${projectName}" by ${assignerName}`,
              taskId: taskId,
              read: false,
              createdAt: new Date(),
            });
            return { success: true, name: emp.name, fallback: true };
          } catch (wsError) {
            return { success: false, name: emp.name, error: wsError };
          }
        }
      });

      // Fire-and-forget: Don't await all, just log results
      Promise.allSettled(notificationPromises).then(results => {
        const successful = results.filter(r => r.status === 'fulfilled' && (r.value as any)?.success).length;
        console.log(`⚡ Notifications sent: ${successful}/${taskData.employee.length} employees`);
      });
    }


    // ✅ STEP 4: Create Audit Log for task creation
    try {
      const { createAuditLog } = await import('./auditLogService');
      await createAuditLog({
        entityType: 'task',
        entityId: task._id?.toString() || taskId, // Cast to string
        entityName: taskData?.project?.projectNumber || taskData.projectNumber,
        action: 'CREATE',
        actionDescription: taskData.clonedFrom
          ? `Task cloned from existing task (Origin Project: ${taskData.clonedFromProject || 'Unknown'})`
          : `Task created for project "${taskData?.project?.projectName || taskData.projectNumber}"`,
        changes: [],
        previousState: undefined, // Use undefined instead of null
        newState: task.toObject ? task.toObject() : task,
        userId: createdByUser?._id || taskData.createdBy,
        userName: createdByUser ? `${createdByUser.firstName} ${createdByUser.lastName}` : 'System',
        userEmail: createdByUser?.email || 'system@prosync.com',
        metadata: {
          projectId: taskData?.project?._id,
          projectName: taskData?.project?.projectName,
          notes: `Assigned to ${taskData.employee?.length || 0} employees`,
          clonedFrom: taskData.clonedFrom || undefined,
          clonedFromProject: taskData.clonedFromProject || undefined
        }
      });
      console.log('📋 Audit log created for new task');
    } catch (auditError) {
      console.error('Audit log error (non-fatal):', auditError);
    }

    // ✅ Push full task data for live UI updates (no page refresh needed)
    await invalidateTaskCountCaches();
    await WebSocketService.broadcastTaskEvent('task_created', task.toObject ? task.toObject() : task, createdByUser?._id?.toString());
    WebSocketService.refreshEmployeeHours().catch(err => console.error('Error refreshing employee hours after create:', err));

    return task._id;
  } catch (error) {
    console.error("Error creating task:", error);
    // ✅ ROLLBACK: Restore worklog hours on any error
    try {
      await rollbackEmployeeWorkLogs(taskData.employee);
    } catch (rollbackError) {
      console.error("Error rolling back worklog:", rollbackError);
    }
    return "Error creating task";
  }
};

// ✅ Helper function to rollback worklog changes if task creation fails
const rollbackEmployeeWorkLogs = async (employees: any[]) => {
  const today = new Date();
  const utcToday = new Date(
    Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate(),
      0,
      0,
      0,
      0
    )
  );

  for (const employee of employees) {
    try {
      let totalHours = 0;
      if (employee.workLogs && employee.workLogs.length > 0) {
        totalHours = employee.workLogs.reduce(
          (sum: number, log: any) =>
            sum + (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0),
          0
        );
      }

      // Find today's worklog
      const freshEmpData = await Employee.collection.findOne(
        { _id: new mongoose.Types.ObjectId(employee._id) },
        { projection: { workLog: 1 } }
      );

      if (!freshEmpData?.workLog) continue;

      let existingLogIndex = -1;
      for (let i = 0; i < freshEmpData.workLog.length; i++) {
        const log = freshEmpData.workLog[i];
        if (log && log.date) {
          const logDate = new Date(log.date);
          const logDateUTC = new Date(
            Date.UTC(
              logDate.getUTCFullYear(),
              logDate.getUTCMonth(),
              logDate.getUTCDate(),
              0,
              0,
              0,
              0
            )
          );

          if (logDateUTC.getTime() === utcToday.getTime()) {
            existingLogIndex = i;
            break;
          }
        }
      }

      if (existingLogIndex !== -1) {
        const currentTotal = parseFloat(
          String(freshEmpData.workLog[existingLogIndex].totalHours || 0)
        );
        const restoredHours = Math.min(9, currentTotal + totalHours);

        await Employee.updateOne(
          { _id: employee._id },
          {
            $set: {
              [`workLog.${existingLogIndex}.totalHours`]: restoredHours,
              updatedAt: new Date(),
            },
          }
        );

        console.log(
          `♻️ Rolled back worklog for ${employee.name}: ${currentTotal}h → ${restoredHours}h`
        );
      }
    } catch (error) {
      console.error(`Error rolling back worklog for ${employee._id}:`, error);
    }
  }
};

// ✅ FIXED: Update task order - worklog first, then task update
export const editTask = async (taskId: string, taskData: any, user?: any) => {
  try {
    if (!taskId) {
      return "Task id is missing";
    }
    if (taskId.length !== 24) {
      return "Id must be of 24 character";
    }
    if (Object.keys(taskData).length === 1) {
      return "Some fields are missing";
    }

    // ✅ NEW: Fetch previous task state for change detection
    const previousTask = await Task.findById(taskId).lean();
    if (!previousTask) {
      return "Task not found";
    }

    // Guard: Only super roles or whitelisted users can edit completed/delivered tasks
    const wasLocked = previousTask.draftingStatus === "Completed" || previousTask.draftingStatus === "Delivered" || (previousTask as any).isTaskDelivered === true;
    if (wasLocked) {
      if (!canManageCompletedTasks(user)) {
        return "COMPLETED_TASK_LOCKED: Cannot edit a completed or delivered task. Access denied.";
      }
      console.log(`🔓 [editTask] Authorized user editing completed task ${taskId}`);
    }

    // 📋 Task Review Form gate — only QC / Task Leader, Admin, or Super Admin may mark a task
    // Completed, and for clients with the form enabled it must be submitted with the request.
    // Validated BEFORE any write (work logs included) so a rejected completion changes nothing.
    const reviewInput = taskData.reviewForm;
    delete taskData.reviewForm;
    // Task No: only touched when the request carries it. Empty clears the number (an existing QuickBase link stays).
    let taskNoChanged = false;
    if ("taskNo" in taskData) {
      const { parseTaskNo } = await import("./quickbase/taskNo");
      const tn = parseTaskNo(taskData.taskNo);
      if (!tn.ok) return tn.error;
      taskData.taskNo = tn.value;
      taskNoChanged = tn.value !== ((previousTask as any).taskNo ?? null);
    }
    // Newly added errors must not be disabled catalog errors (errors already on the task are left alone).
    if (Array.isArray(taskData.employee)) {
      const { newErrorCodes } = await import("./quality/errorSelection");
      const added = newErrorCodes((previousTask as any).employee, taskData.employee);
      if (added.length) {
        const { disabledErrorCodes } = await import("./errorService");
        const blocked = await disabledErrorCodes(added);
        if (blocked.length) return `Error ${blocked.join(", ")} is disabled and cannot be added to tasks`;
      }
    }
    // The task editor asks for a reason whenever a date changes; enforce it here too, before anything is saved.
    const reasonRequired = taskData.dueDateReasonRequired === true;
    delete taskData.dueDateReasonRequired;
    if (reasonRequired) {
      const probe: any = { ...taskData };
      const changes = applyDueDateEdit(previousTask, probe, user);
      if (changes.length && !String(taskData.dueDateRevisionReason || "").trim()) return "Select a reason for the date change";
    }
    // The domain / IT fields can't be changed by an edit (IT work lives in ittasks; an old "it" task keeps its value).
    const isITTask = (previousTask as any).domain === "it";
    delete taskData.domain;
    delete taskData.subTasks;
    delete taskData.itCategory;
    delete taskData.itSubCategory;
    // IT work has no QC review form or error verification.
    const becomingCompleted = !isITTask && taskData.draftingStatus === "Completed" && previousTask.draftingStatus !== "Completed";
    const reopening = previousTask.draftingStatus === "Completed" && taskData.draftingStatus !== undefined && taskData.draftingStatus !== "Completed";
    let reviewDoc: any = null;
    if (becomingCompleted) {
      // Error verification: "No Errors" confirmed, or every team member has errors recorded.
      const emps: any[] = Array.isArray(taskData.employee) ? taskData.employee : (previousTask.employee as any[]) || [];
      const errorsVerified = taskData.errorConfirmed === true
        || (emps.length > 0 && emps.every((e: any) => (e?.employeeErrors?.length || 0) > 0));
      if (!errorsVerified) {
        return {
          reviewError: "TASK_ERRORS_UNVERIFIED",
          message: "Verify errors before completing: add errors for each team member or confirm “No Errors”.",
          status: 409,
        };
      }
      try {
        // Roles come from the saved task, not the payload — nobody can make themselves QC in the same save.
        reviewDoc = (await prepareCompletion(previousTask, user, reviewInput)).doc;
      } catch (err: any) {
        if (err instanceof ReviewError) return { reviewError: err.code, message: err.message, status: err.status, fields: err.fields };
        throw err;
      }
    }

    // ✅ STEP 1: Update work logs (validation is now skipped to allow multi-day task scheduling)
    const res = await updateEmployeeWorkLogs(
      taskData.employee,
      "update",
      taskId,
      undefined,
      true // skipHoursValidation=true
    );

    if (res !== "Worklog updated successfully") {
      return res; // Return error message
    }

    // ✅ STEP 2: Pre-process updates for completed state logic
    const updates: any = {
      ...taskData,
      modifiedAt: new Date(),
    };

    // Due Date is freely editable (history only); Revised Due Date changes only when asked or when QuickBase moves it.
    applyDueDateEdit(previousTask, updates, user);

    // If marked as completed/delivered and doesn't explicitly have a delivery date, lock it in so subsequent edits don't bump it!
    const isNowCompleted = updates.draftingStatus === "Completed" || updates.draftingStatus === "Delivered" || updates.isTaskDelivered === true;
    const wasCompleted = previousTask.draftingStatus === "Completed" || previousTask.draftingStatus === "Delivered" || previousTask.isTaskDelivered === true;

    if (isNowCompleted && !wasCompleted && !updates.taskDeliveryDate && !previousTask.taskDeliveryDate) {
      updates.taskDeliveryDate = new Date();
    }

    if (isNowCompleted && !wasCompleted) {
      updates.completedAt = new Date();
    } else if (!isNowCompleted && wasCompleted) {
      updates.completedAt = null;
    }

    // Save the review form right before the task update; roll it back if the update fails.
    let savedReview: any = null;
    if (reviewDoc) savedReview = await saveCompletionForm(reviewDoc, user);

    // ✅ STEP 3: NOW update the task in database
    let updatedTask: any = null;
    try {
      updatedTask = await Task.findByIdAndUpdate(
        taskId,
        updates,
        { new: true }
      ).lean();
    } catch (err) {
      await discardForm(savedReview?._id);
      throw err;
    }

    if (!updatedTask) {
      await discardForm(savedReview?._id);
      return "Task not found";
    }

    // A changed Task No re-links to that QuickBase task (a link made from a different number is replaced).
    if (taskNoChanged && (updatedTask as any).taskNo) {
      import("./quickbase/forTaskService")
        .then(async (m) => {
          const q = (updatedTask as any).qb;
          if (q?.rid && Number(q.rid) !== Number((updatedTask as any).taskNo)) await m.linkTaskToQb(taskId, Number((updatedTask as any).taskNo), { replace: true });
          else await m.applyTaskNo(taskId);
        })
        .catch(() => undefined);
    }

    if (reopening) supersedeForTask(taskId, user).catch(() => undefined);

    // 🔓 Override edit of a completed task — explicit audit entry on top of the normal update log.
    if (wasLocked) {
      import('./auditLogService').then(({ createAuditLog, detectChanges, TASK_FIELD_LABELS }) => {
        const changes = detectChanges(previousTask, updatedTask, TASK_FIELD_LABELS);
        createAuditLog({
          entityType: 'task',
          entityId: taskId,
          entityName: (updatedTask as any)?.project?.projectNumber || (updatedTask as any)?.project?.projectName,
          action: 'COMPLETED_TASK_OVERRIDE_EDIT',
          actionDescription: `Completed task edited via override by ${user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email : 'System'}${reopening ? ' (reopened)' : ''}`,
          changes: changes.slice(0, 50) as any,
          userId: user?._id,
          userName: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'User' : 'System',
          userEmail: user?.email || '',
          userRole: user?.userRole,
        }).catch(() => undefined);
      }).catch(() => undefined);
    }

    // ✅ OPTIMIZED: Audit logging and detailed notifications
    const taskAny = updatedTask as any;
    const updaterName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Someone' : 'System';
    const taskName = taskAny.projectName || taskAny.name || taskAny.project?.projectName || 'Task';
    const projectNumber = taskAny.project?.projectNumber || taskAny.projectNumber || '';

    import('./auditLogService').then(({ logTaskUpdate, detectChanges, TASK_FIELD_LABELS, buildChangeSummary }) => {
      // 1. Audit log
      logTaskUpdate(
        previousTask,
        updatedTask,
        user || { _id: undefined, firstName: 'System', lastName: '', email: 'system@prosync.com' }
      ).catch(err => console.error('Audit log error (non-fatal):', err));

      // 2. Compute human-readable change summary
      const changes = detectChanges(previousTask, updatedTask, TASK_FIELD_LABELS);
      const changeSummary = buildChangeSummary(changes, previousTask, updatedTask, 6);

      const notificationTitle = projectNumber 
        ? `📝 Task Updated: ${projectNumber}`
        : '📝 Task Updated';

      const notificationMessage = changeSummary
        ? `"${taskName}" was updated by ${updaterName}\n\n${changeSummary}`
        : `"${taskName}" was updated by ${updaterName}`;

      import('./notificationService').then(({ notifyAllTaskEmployees }) => {
        notifyAllTaskEmployees(
          {
            _id: taskId,
            projectName: taskName,
            employee: taskAny.employee,
          },
          'task_updated',
          notificationTitle,
          notificationMessage,
          user?._id?.toString(),
          {
            updatedBy: updaterName,
            updateType: 'general',
            projectNumber,
            changes: changes.slice(0, 10),
            taskId: taskId,
            actionUrl: `/employee/task/${taskId}`,
          }
        ).catch(err => console.error('Notification error (non-fatal):', err));
      }).catch(err => console.error('Notification import error:', err));
    }).catch(err => console.error('Audit import error:', err));

    // ✅ Push full updated task data for live UI updates
    await invalidateTaskCountCaches();
    WebSocketService.broadcastTaskEvent('task_updated', updatedTask, user?._id?.toString());
    WebSocketService.refreshEmployeeHours().catch(err => console.error('Error refreshing employee hours after edit:', err));

    return updatedTask._id;
  } catch (error) {
    console.error("Error editing task:", error);
    return "Error editing task";
  }
};

export const removeTask = async (taskId: string) => {
  try {
    if (taskId.length !== 24) {
      return "Id must be of 24 character";
    }
    const task = await Task.findByIdAndDelete(taskId);
    if (!task) {
      return "Task not found";
    }
    // ✅ Push delete event for live UI updates
    await invalidateTaskCountCaches();
    WebSocketService.broadcastTaskEvent('task_deleted', { _id: taskId });
    WebSocketService.refreshEmployeeHours().catch(err => console.error('Error refreshing employee hours after remove:', err));
    return "Task removed successfully";
  } catch (error) {
    console.error("Error removing task:", error);
    return "Error removing task";
  }
};

export const getTaskById = async (taskId: string) => {
  try {
    if (taskId.length !== 24) {
      return "Id must be of 24 character";
    }
    const task = await Task.findById(taskId);
    if (!task) {
      return "Task not found";
    }
    return task;
  } catch (error) {
    console.error("Error fetching task:", error);
    return "Error fetching task";
  }
};

/** Help expand a search term into a list of linked project numbers */
async function getExpandedProjectNumbers(search: string): Promise<string[]> {
  if (!search || !search.trim()) return [];
  try {
    const searchRegex = new RegExp(search.trim(), "i");
    const Project = (await import('../models/projectModel/project.model')).default;

    // Find projects matching search term
    const matchingProjects = await Project.find({
      $or: [{ projectName: searchRegex }, { projectNumber: searchRegex }]
    }).select('_id projectNumber linkedProjectIds');

    const linkedProjectIds = new Set<string>();
    matchingProjects.forEach(p => {
      if (p.linkedProjectIds && p.linkedProjectIds.length > 0) {
        p.linkedProjectIds.forEach((id: any) => linkedProjectIds.add(String(id)));
      }
    });

    if (linkedProjectIds.size > 0) {
      const linkedProjects = await Project.find({ _id: { $in: Array.from(linkedProjectIds) as any } }).select('projectNumber');
      return linkedProjects.map(p => p.projectNumber).filter(Boolean) as string[];
    }
  } catch (err) {
    console.error("Error expanding project numbers for search:", err);
  }
  return [];
}

export const getAllTasks = async (page: number = 1, limit: number = 100, search: string = "", user?: any, quickFilter: string = "all") => {
  const perfStartedAt = Date.now();
  try {
    const skip = (page - 1) * limit;

    // Apply search filter if present
    const matchStage: any = {
      draftingStatus: { $ne: "Completed" }
    };

    // ✅ Apply Admin (restricted) filtering: 
    // They see tasks for their assigned clients OR tasks assigned to them specifically
    const role = user?.userRole || user?.role;
    const isAdminRole = role === 'Admin' || role === 'admin';
    if (isAdminRole && user?.assignedClients?.length > 0) {
      matchStage["$or"] = [
        { "project.clientName": { $in: user.assignedClients } },
        { "employee._id": new mongoose.Types.ObjectId(user._id) }
      ];
    }

    if (search && search.trim()) {
      const cleanSearch = search.trim();
      const escapedSearch = cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escapedSearch, "i");

      const cleanMatSearch = cleanSearch.replace(/^@material\s*/i, '').trim();
      const escapedMat = cleanMatSearch ? cleanMatSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : null;
      const matRegex = escapedMat ? new RegExp(escapedMat, "i") : null;

      const orConditions: any[] = [
        { "project.projectName": searchRegex },
        { "project.projectNumber": searchRegex },
        { "project.clientName": searchRegex },
        { "employee.name": searchRegex },
        { "taskType": searchRegex },
        { "materials": searchRegex },
        { "comments.text": searchRegex },
        { "comments.materials": searchRegex },
      ];

      if (matRegex) {
        orConditions.push({ "materials": matRegex });
        orConditions.push({ "comments.materials": matRegex });
        orConditions.push({ "comments.text": matRegex });
        // Library aliases: an old/alternate tag also finds tasks tagged with the item's code (and vice versa).
        for (const rx of await materialSpellings(cleanMatSearch)) {
          orConditions.push({ "materials": rx });
          orConditions.push({ "comments.materials": rx });
        }
      }

      // Expand search for linked projects
      const expandedNumbers = await getExpandedProjectNumbers(cleanSearch);
      expandedNumbers.forEach(num => {
        if (num) orConditions.push({ "project.projectNumber": new RegExp(num, "i") });
      });

      orConditions.push(...qbSearchConditions(cleanSearch));
      matchStage.$or = orConditions;
    }

    // Apply quickFilter criteria at database query level
    if (quickFilter && quickFilter !== "all") {
      const now = new Date();
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date(now);
      todayEnd.setHours(23, 59, 59, 999);

      const dueDateNormalizedExpr = { $ifNull: ["$revisedDueDate", { $ifNull: ["$dueDateByClient", "$dueDate"] }] };

      switch (quickFilter) {
        case "inProgress":
          matchStage.draftingStatus = "In Progress";
          break;
        case "notStarted":
          matchStage.draftingStatus = "Not Started";
          break;
        case "onHold":
          matchStage.draftingStatus = "On Hold";
          break;
        case "highPriority":
          matchStage.priority = { $in: ["High", "Urgent"] };
          break;
        case "dueToday":
          matchStage.$expr = {
            $and: [
              { $eq: [{ $type: dueDateNormalizedExpr }, "date"] },
              { $gte: [dueDateNormalizedExpr, todayStart] },
              { $lte: [dueDateNormalizedExpr, todayEnd] }
            ]
          };
          break;
        case "overdue":
          matchStage.$expr = {
            $and: [
              { $eq: [{ $type: dueDateNormalizedExpr }, "date"] },
              { $lt: [dueDateNormalizedExpr, todayStart] }
            ]
          };
          break;
        case "extended":
          matchStage.$expr = {
            $and: [
              { $eq: [{ $type: dueDateNormalizedExpr }, "date"] },
              {
                $gt: [
                  {
                    $size: {
                      $filter: {
                        input: {
                          $reduce: {
                            input: "$employee",
                            initialValue: [],
                            in: { $concatArrays: ["$$value", { $ifNull: ["$$this.workLogs", []] }] }
                          }
                        },
                        as: "log",
                        cond: {
                          $and: [
                            { $gt: [{ $toDate: "$$log.date" }, dueDateNormalizedExpr] },
                            {
                              $or: [
                                { $gt: [{ $toDouble: { $ifNull: ["$$log.hours", 0] } }, 0] },
                                { $gt: [{ $toDouble: { $ifNull: ["$$log.qcHours", 0] } }, 0] }
                              ]
                            }
                          ]
                        }
                      }
                    }
                  },
                  0
                ]
              }
            ]
          };
          break;
        default:
          break;
      }
    }

    const countCacheKey = `tasks:activeCount:${search || "all"}:${quickFilter || "all"}:${user?._id || "sys"}`;
    const totalCount = await getOrSetCache<number>(
      countCacheKey,
      () => Task.countDocuments(matchStage),
      60  // 60s TTL — count changes only on task add/delete, not on reads
    ) ?? 0;

    const tasks = await Task.aggregate([
      // ✅ RESTORED: Filter out completed tasks to prevent duplicates in frontend
      {
        $match: matchStage
      },
      // Pagination before complex lookups for performance
      { $sort: { createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      {
        $lookup: {
          from: "clients",
          localField: "project.clientName",
          foreignField: "name",
          as: "clientDetails",
        },
      },
      {
        $unwind: {
          path: "$clientDetails",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "coordinators",
          localField: "coordinatorId",
          foreignField: "_id",
          as: "coordinatorDetails",
        },
      },
      {
        $unwind: {
          path: "$coordinatorDetails",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "coordinators",
          localField: "coordinator2Id",
          foreignField: "_id",
          as: "coordinator2Details",
        },
      },
      {
        $unwind: {
          path: "$coordinator2Details",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $addFields: {
          "project.clientShortName": "$clientDetails.shortName",
          coordinatorName: {
            $cond: {
              if: { $ifNull: ["$coordinatorDetails", false] },
              then: {
                $let: {
                  vars: {
                    fn: { $trim: { input: { $ifNull: ["$coordinatorDetails.fullName", ""] } } },
                    fl: {
                      $trim: {
                        input: {
                          $concat: [
                            { $ifNull: ["$coordinatorDetails.firstName", ""] },
                            " ",
                            { $ifNull: ["$coordinatorDetails.lastName", ""] },
                          ],
                        },
                      },
                    },
                  },
                  in: {
                    $cond: [
                      { $ne: ["$$fn", ""] },
                      "$$fn",
                      { $cond: [{ $ne: ["$$fl", ""] }, "$$fl", null] },
                    ],
                  },
                },
              },
              else: null,
            },
          },
          coordinator2Name: {
            $cond: {
              if: { $ifNull: ["$coordinator2Details", false] },
              then: {
                $let: {
                  vars: {
                    fn: { $trim: { input: { $ifNull: ["$coordinator2Details.fullName", ""] } } },
                    fl: {
                      $trim: {
                        input: {
                          $concat: [
                            { $ifNull: ["$coordinator2Details.firstName", ""] },
                            " ",
                            { $ifNull: ["$coordinator2Details.lastName", ""] },
                          ],
                        },
                      },
                    },
                  },
                  in: {
                    $cond: [
                      { $ne: ["$$fn", ""] },
                      "$$fn",
                      { $cond: [{ $ne: ["$$fl", ""] }, "$$fl", null] },
                    ],
                  },
                },
              },
              else: null,
            },
          },
          // Combined list for Frontend Display (Column)
          coordinatorsList: {
            $filter: {
              input: [
                {
                  $cond: {
                    if: { $ifNull: ["$coordinatorDetails", false] },
                    then: { $concat: [{ $ifNull: ["$coordinatorDetails.fullName", "$coordinatorDetails.firstName"] }] }, // Use firstName or fullName depending on what's available, logic above used firstName+lastName, model has fullName.
                    else: null
                  }
                },
                {
                  $cond: {
                    if: { $ifNull: ["$coordinator2Details", false] },
                    then: { $concat: [{ $ifNull: ["$coordinator2Details.fullName", "$coordinator2Details.firstName"] }] },
                    else: null
                  }
                }
              ],
              as: "coord",
              cond: { $ne: ["$$coord", null] }
            }
          },
          coordinatorId: "$coordinatorDetails._id",
          coordinator2Id: "$coordinator2Details._id",
        },
      },
      {
        $group: {
          _id: {
            clientName: "$project.clientName",
            clientDepartment: "$project.clientDepartment",
          },
          tasks: {
            $push: {
              $mergeObjects: [
                "$$ROOT",
                {
                  coordinatorName: "$coordinatorName",
                  coordinatorId: "$coordinatorId",
                },
              ],
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          clientName: "$_id.clientName",
          departmentName: "$_id.clientDepartment",
          tasks: 1,
        },
      },
      {
        $sort: {
          clientName: -1,
          departmentName: 1,
        },
      },
    ])
      .allowDiskUse(true)
      .option({ maxTimeMS: 15000 });

    logOperationTiming("getAllTasks", Date.now() - perfStartedAt, {
      page,
      limit,
      totalCount,
      searchLength: search?.length ?? 0,
    });
    return {
      tasks,
      noOfRecord: tasks.length,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
      hasMore: page * limit < totalCount
    };
  } catch (error) {
    console.error("Error fetching tasks:", error);
    logOperationTiming("getAllTasks", Date.now() - perfStartedAt, { error: true });
    return "Error fetching tasks";
  }
};

export const getTaskByDay = async (date?: Date) => {
  try {
    const targetDate = date ? new Date(date) : new Date();
    const startOfDay = new Date(targetDate.setHours(0, 0, 0, 0));
    const endOfDay = new Date(targetDate.setHours(23, 59, 59, 999));

    const tasks = await Task.find({
      createdAt: {
        $gte: startOfDay,
        $lt: endOfDay,
      },
    });

    if (tasks.length === 0) {
      return "No tasks found for this day";
    }

    return {
      tasks,
    };
  } catch (error) {
    console.error("Error fetching tasks:", error);
    return "Error fetching tasks";
  }
};

// ✅ FIXED: Delete task and restore employee hours
export const deleteLiveTask = async (taskId: string) => {
  try {
    if (taskId.length !== 24) {
      return "Id must be of 24 characters";
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return "Task not found";
    }

    // ✅ Restore employee hours before deleting
    if (task.employee && task.employee.length > 0) {
      const today = new Date();
      const utcToday = new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth(),
          today.getUTCDate(),
          0,
          0,
          0,
          0
        )
      );

      for (const taskEmployee of task.employee) {
        try {
          const employee = await Employee.findById(taskEmployee._id);
          if (!employee || !taskEmployee.workLogs) continue;

          // Calculate total hours to restore
          let totalHoursToRestore = 0;
          taskEmployee.workLogs.forEach((taskLog: any) => {
            totalHoursToRestore +=
              (parseFloat(taskLog.hours) || 0) +
              (parseFloat(taskLog.qcHours) || 0);
          });

          console.log(
            `Restoring ${totalHoursToRestore}h for ${taskEmployee.name}`
          );

          // Find today's worklog
          let existingIndex = -1;
          if (employee.workLog && employee.workLog.length > 0) {
            employee.workLog.forEach((log: any, idx: number) => {
              if (log && log.date) {
                const logDate = new Date(log.date);
                const logDateUTC = new Date(
                  Date.UTC(
                    logDate.getUTCFullYear(),
                    logDate.getUTCMonth(),
                    logDate.getUTCDate(),
                    0,
                    0,
                    0,
                    0
                  )
                );
                if (logDateUTC.getTime() === utcToday.getTime()) {
                  existingIndex = idx;
                }
              }
            });
          }

          if (existingIndex !== -1) {
            // ✅ FIXED: Handle undefined/null totalHours with proper type casting
            const currentTotal = parseFloat(
              String(employee.workLog[existingIndex].totalHours || 0)
            );
            const restoredHours = Math.min(
              9,
              currentTotal + totalHoursToRestore
            );

            await Employee.findByIdAndUpdate(
              taskEmployee._id,
              {
                $set: {
                  [`workLog.${existingIndex}.totalHours`]: restoredHours,
                },
              },
              { new: true }
            );

            console.log(
              `✅ Restored ${totalHoursToRestore}h for ${taskEmployee.name}: ${currentTotal}h → ${restoredHours}h`
            );
          }
        } catch (empError) {
          console.error(
            `❌ Error restoring hours for employee ${taskEmployee._id}:`,
            empError
          );
          continue;
        }
      }
    }

    // ✅ Now delete the task
    const deletedTask = await Task.findByIdAndDelete(taskId);
    if (!deletedTask) {
      return "Error deleting task";
    }

    // ✅ Log the deletion to audit trail
    try {
      const { createAuditLog } = await import('./auditLogService');
      await createAuditLog({
        entityType: 'task',
        entityId: taskId,
        entityName: task.project?.projectNumber || 'Unknown Task',
        action: 'DELETE',
        actionDescription: `Task "${task.project?.projectName || task.project?.projectNumber}" was deleted`,
        changes: [],
        previousState: task.toObject ? task.toObject() : task,
        newState: undefined,
        userId: undefined, // TODO: Pass user from controller
        userName: 'System',
        userEmail: 'system@prosync.com',
        metadata: {
          projectId: task.project?._id,
          projectName: task.project?.projectName,
          notes: `${task.employee?.length || 0} employees were unassigned`,
        }
      });
      console.log('📋 Audit log created for deleted task');
    } catch (auditError) {
      console.error('Audit log error (non-fatal):', auditError);
    }

    // ✅ Push delete event for live UI updates
    await invalidateTaskCountCaches();
    await WebSocketService.broadcastTaskEvent('task_deleted', { _id: taskId });

    return {
      message: "Task deleted successfully and employees' work logs restored",
    };
  } catch (error) {
    console.error("Error deleting task:", error);
    return "Error deleting task";
  }
};

/** YYYY-MM-DD → local Date at start or end of day (aligned with schedule metrics). */
const parseYmdToLocalDate = (ymd: string, time: "start" | "end"): Date => {
  const [yearString, monthString, dayString] = ymd.split("-");
  const year = Number(yearString);
  const month = Number(monthString);
  const day = Number(dayString);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return new Date(ymd);
  }
  const hour = time === "start" ? 0 : 23;
  const minute = time === "start" ? 0 : 59;
  const second = time === "start" ? 0 : 59;
  const millisecond = time === "start" ? 0 : 999;
  return new Date(year, month - 1, day, hour, minute, second, millisecond);
};

/**
 * Same completion-instant logic as getTaskScheduleMetricsForRange completed branch:
 * taskDeliveryDate → updatedAt → modifiedAt → assignedDate → createdAt
 */
const completedTaskScheduleDateForFilterStage = {
  $addFields: {
    dateForFilter: {
      $ifNull: [
        "$completedAt",
        "$taskDeliveryDate",
        "$updatedAt",
        "$assignedDate",
        "$createdAt",
      ],
    },
  },
};

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Max completed tasks returned for one Gantt period (a month is typically a few hundred). */
export const COMPLETED_PERIOD_CAP = 3000;

const completedTaskBaseMatchStage = {
  $match: {
    $or: [
      { draftingStatus: { $in: ["Completed", "Delivered"] } },
      { isTaskDelivered: true },
    ],
  },
};

export const getCompletedTask = async (
  page: number = 1,
  limit: number = 100,
  startDate?: string | null,
  endDate?: string | null,
  search: string = "",
  user?: any,
  /**
   * Work-period mode (Task Schedule Gantt): every completed task that has work logged in the
   * period, or was completed / assigned in it. Each branch of the $or uses its own index
   * (employee.workLogs.date, {draftingStatus, completedAt}, assignedDate), so it stays fast.
   */
  work?: { from: string; to: string } | null
) => {
  const perfStartedAt = Date.now();
  try {
    const workMode = !!(work && YMD_RE.test(work.from) && YMD_RE.test(work.to));
    if (workMode) {
      page = 1;
      limit = Math.min(Math.max(limit, 1), COMPLETED_PERIOD_CAP);
    }
    const skip = (page - 1) * limit;
    const periodStages: PipelineStage[] = [];
    if (workMode) {
      const from = parseYmdToLocalDate(work!.from, "start");
      const to = parseYmdToLocalDate(work!.to, "end");
      const range = { $gte: from, $lte: to };
      periodStages.push({
        $match: {
          $or: [
            { "employee.workLogs.date": range },
            { draftingStatus: { $in: ["Completed", "Delivered"] }, completedAt: range },
            { assignedDate: range },
          ],
        },
      });
    }

    const hasRange = !workMode &&
      typeof startDate === "string" &&
      startDate.trim().length > 0 &&
      typeof endDate === "string" &&
      endDate.trim().length > 0;

    const rangeMatchStages: PipelineStage[] = [];
    if (hasRange) {
      const rangeStart = parseYmdToLocalDate(startDate!.trim(), "start");
      const rangeEnd = parseYmdToLocalDate(endDate!.trim(), "end");
      rangeMatchStages.push({
        $match: {
          dateForFilter: { $gte: rangeStart, $lte: rangeEnd },
        },
      });
    }

    // ✅ Apply Admin (restricted) filtering
    const clientMatchStages: PipelineStage[] = [];
    const role = user?.userRole || user?.role;
    const isAdminRole = role === 'Admin' || role === 'admin';
    if (isAdminRole && user?.assignedClients?.length > 0) {
      clientMatchStages.push({
        $match: {
          $or: [
            { "project.clientName": { $in: user.assignedClients } },
            { "employee._id": new mongoose.Types.ObjectId(user._id) }
          ]
        },
      });
    }

    const searchMatchStages: PipelineStage[] = [];
    if (search && search.trim()) {
      const cleanSearch = search.trim();
      const escapedSearch = cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escapedSearch, "i");

      const cleanMatSearch = cleanSearch.replace(/^@material\s*/i, '').trim();
      const escapedMat = cleanMatSearch ? cleanMatSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : null;
      const matRegex = escapedMat ? new RegExp(escapedMat, "i") : null;

      const searchOrArray: any[] = [
        ...qbSearchConditions(cleanSearch),
        { "project.projectName": searchRegex },
        { "project.projectNumber": searchRegex },
        { "project.clientName": searchRegex },
        { "taskType": searchRegex },
        { "employee.name": searchRegex },
        { "materials": searchRegex },
        { "comments.text": searchRegex },
        { "comments.materials": searchRegex },
      ];

      if (matRegex) {
        searchOrArray.push({ "materials": matRegex });
        searchOrArray.push({ "comments.materials": matRegex });
        searchOrArray.push({ "comments.text": matRegex });
        // Library aliases: an old/alternate tag also finds tasks tagged with the item's code (and vice versa).
        for (const rx of await materialSpellings(cleanMatSearch)) {
          searchOrArray.push({ "materials": rx });
          searchOrArray.push({ "comments.materials": rx });
        }
      }

      // Expand search for linked projects
      const expandedNumbers = await getExpandedProjectNumbers(cleanSearch);
      expandedNumbers.forEach(num => {
        if (num) searchOrArray.push({ "project.projectNumber": new RegExp(num, "i") });
      });

      searchMatchStages.push({
        $match: {
          $or: searchOrArray,
        },
      });
    }

    const countPipeline: PipelineStage[] = [
      ...periodStages,
      completedTaskBaseMatchStage,
      completedTaskScheduleDateForFilterStage,
      ...rangeMatchStages,
      ...clientMatchStages,
      ...searchMatchStages,
      { $count: "total" },
    ];

    const idPipeline: PipelineStage[] = [
      ...periodStages,
      completedTaskBaseMatchStage,
      completedTaskScheduleDateForFilterStage,
      ...rangeMatchStages,
      ...clientMatchStages,
      ...searchMatchStages,
      { $sort: workMode ? { assignedDate: 1, _id: 1 } : { modifiedAt: -1, updatedAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $project: { _id: 1 } },
    ];

    const completedCountCacheKey = `tasks:completedCount:${workMode ? `work_${work!.from}_${work!.to}` : hasRange ? `${startDate}_${endDate}` : "all"}:${search || "all"}:${user?._id || "sys"}`;
    const [totalCount, idRows] = await Promise.all([
      getOrSetCache<number>(
        completedCountCacheKey,
        async () => {
          const result = await Task.aggregate(countPipeline).option({ maxTimeMS: 60000 });
          return result[0]?.total ?? 0;
        },
        60  // 60s TTL — count changes only on task add/delete, not on reads
      ).then((cachedCount) => cachedCount ?? 0),
      Task.aggregate(idPipeline).option({ maxTimeMS: 60000 }),
    ]);
    const orderedIds = idRows.map((row: { _id: unknown }) => row._id).filter(Boolean);

    if (orderedIds.length === 0) {
      logOperationTiming("getCompletedTask", Date.now() - perfStartedAt, {
        page,
        limit,
        totalCount,
        hasRange,
        emptyPage: true,
      });
      return {
        tasks: [],
        noOfRecord: 0,
        totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
        hasMore: page * limit < totalCount,
      };
    }

    // Omit per-day actualHourLogs, stageHistory etc. here for payload size; task editor loads GET /task/:id for full details.
    const rawTasksUnsorted = await Task.find({ _id: { $in: orderedIds } })
      .select(
        "-stageHistory -acknowledgments -actualHourLogs -comments -taskUpdates -readBy -acknowledgedBy"
      )
      .populate("coordinatorId", "firstName lastName fullName")
      .populate("coordinator2Id", "firstName lastName fullName")
      .lean();

    const idOrder = new Map(orderedIds.map((id, index) => [String(id), index]));
    const rawTasks = rawTasksUnsorted.sort(
      (a: any, b: any) =>
        (idOrder.get(String(a._id)) ?? 0) - (idOrder.get(String(b._id)) ?? 0)
    );

    const flatTasks = rawTasks.map((task: any) => {
      const coordinator = task.coordinatorId;
      const coordinator2 = task.coordinator2Id;

      const coordNameOf = (c: any) => {
        if (!c) return null;
        const fn = String(c.fullName || "").trim();
        if (fn) return fn;
        const fl = `${c.firstName || ""} ${c.lastName || ""}`.trim();
        return fl || null;
      };
      const coordinatorName = coordNameOf(coordinator);
      const coordinator2Name = coordNameOf(coordinator2);

      const coordinatorsList = [coordinatorName, coordinator2Name].filter(Boolean);

      return {
        ...task,
        coordinatorName,
        coordinator2Name,
        coordinatorId: coordinator?._id || task.coordinatorId,
        coordinator2Id: coordinator2?._id || task.coordinator2Id,
        coordinatorsList,
      };
    });

    const groupedByClient = new Map<string, { clientName: string; departmentName: string; tasks: any[] }>();
    for (const task of flatTasks) {
      const clientName = task?.project?.clientName || "Unknown Client";
      const departmentName = task?.project?.clientDepartment || "Unknown Department";
      const mapKey = `${clientName}__${departmentName}`;

      if (!groupedByClient.has(mapKey)) {
        groupedByClient.set(mapKey, { clientName, departmentName, tasks: [] });
      }
      groupedByClient.get(mapKey)!.tasks.push(task);
    }

    const tasks = Array.from(groupedByClient.values()).sort((leftClient, rightClient) => {
      if (leftClient.clientName === rightClient.clientName) {
        return leftClient.departmentName.localeCompare(rightClient.departmentName);
      }
      return rightClient.clientName.localeCompare(leftClient.clientName);
    });

    logOperationTiming("getCompletedTask", Date.now() - perfStartedAt, {
      page,
      limit,
      totalCount,
      hasRange,
      pageTaskCount: flatTasks.length,
    });
    return {
      tasks,
      noOfRecord: flatTasks.length,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
      hasMore: page * limit < totalCount
    };
  } catch (error) {
    console.error("Error fetching completed tasks:", error);
    logOperationTiming("getCompletedTask", Date.now() - perfStartedAt, { error: true });
    return {
      tasks: [],
      noOfRecord: 0,
      totalCount: 0,
      page,
      limit,
      totalPages: 0,
      hasMore: false,
    };
  }
};

/**
 * Returns schedule metrics for a date window, independent of pagination.
 * Date matching logic:
 * - Active tasks: uses `assignedDate` (fallback `createdAt`)
 * - Completed tasks: uses `taskDeliveryDate` (fallback `updatedAt/modifiedAt`, then assignedDate/createdAt)
 */
export const getTaskScheduleMetricsForRange = async (
  startDate: string,
  endDate: string,
  user?: any
) => {
  const perfStartedAt = Date.now();
  try {
    const activeDateStart = parseYmdToLocalDate(startDate, "start");
    const activeDateEnd = parseYmdToLocalDate(endDate, "end");

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    // ✅ Apply Admin (restricted) filtering
    const role = user?.userRole || user?.role;
    const isAdminRole = role === 'Admin' || role === 'admin';
    const clientMatchStage = (isAdminRole && user?.assignedClients?.length > 0)
      ? {
        $match: {
          $or: [
            { "project.clientName": { $in: user.assignedClients } },
            { "employee._id": new mongoose.Types.ObjectId(user._id) }
          ]
        }
      }
      : null;

    const activePipeline: any[] = [
      {
        $match: {
          draftingStatus: { $nin: ["Completed", "Delivered"] },
          isTaskDelivered: { $ne: true },
        },
      },
    ];

    if (clientMatchStage) {
      activePipeline.push(clientMatchStage);
    }

    activePipeline.push(
      {
        $addFields: {
          dateForFilter: { $ifNull: ["$assignedDate", "$createdAt"] },
          dueDateNormalized: { $ifNull: ["$revisedDueDate", { $ifNull: ["$dueDateByClient", "$dueDate"] }] },
        },
      },
      {
        $match: {
          dateForFilter: { $gte: activeDateStart, $lte: activeDateEnd },
        },
      },
      {
        $group: {
          _id: null,
          activeCount: { $sum: 1 },
          inProgressCount: {
            $sum: {
              $cond: [{ $eq: ["$draftingStatus", "In Progress"] }, 1, 0],
            },
          },
          notStartedCount: {
            $sum: {
              $cond: [{ $eq: ["$draftingStatus", "Not Started"] }, 1, 0],
            },
          },
          onHoldCount: {
            $sum: {
              $cond: [{ $eq: ["$draftingStatus", "On Hold"] }, 1, 0],
            },
          },
          highPriorityCount: {
            $sum: {
              $cond: [
                { $in: ["$priority", ["High", "Urgent"]] },
                1,
                0,
              ],
            },
          },
          dueTodayCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: [{ $type: "$dueDateNormalized" }, "date"] },
                    { $gte: ["$dueDateNormalized", todayStart] },
                    { $lte: ["$dueDateNormalized", todayEnd] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          overdueCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: [{ $type: "$dueDateNormalized" }, "date"] },
                    { $lt: ["$dueDateNormalized", todayStart] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          extendedCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: [{ $type: "$dueDateNormalized" }, "date"] },
                    {
                      $gt: [
                        {
                          $size: {
                            $filter: {
                              input: {
                                $reduce: {
                                  input: "$employee",
                                  initialValue: [],
                                  in: { $concatArrays: ["$$value", { $ifNull: ["$$this.workLogs", []] }] }
                                }
                              },
                              as: "log",
                              cond: {
                                $and: [
                                  { $gt: [{ $toDate: "$$log.date" }, "$dueDateNormalized"] },
                                  {
                                    $or: [
                                      { $gt: [{ $toDouble: { $ifNull: ["$$log.hours", 0] } }, 0] },
                                      { $gt: [{ $toDouble: { $ifNull: ["$$log.qcHours", 0] } }, 0] }
                                    ]
                                  }
                                ]
                              }
                            }
                          }
                        },
                        0
                      ]
                    }
                  ]
                },
                1,
                0
              ]
            }
          }
        },
      }
    );

    const completedPipeline: any[] = [
      completedTaskBaseMatchStage,
      completedTaskScheduleDateForFilterStage,
      {
        $match: {
          dateForFilter: { $gte: activeDateStart, $lte: activeDateEnd },
        },
      },
    ];

    if (clientMatchStage) {
      completedPipeline.push(clientMatchStage);
    }

    completedPipeline.push({
      $group: {
        _id: null,
        completedCount: { $sum: 1 },
      },
    });

    const [activeAggResult, completedAggResult] = await Promise.all([
      Task.aggregate(activePipeline),
      Task.aggregate(completedPipeline),
    ]);

    const activeMetrics = activeAggResult?.[0] ?? {
      activeCount: 0,
      inProgressCount: 0,
      notStartedCount: 0,
      onHoldCount: 0,
      highPriorityCount: 0,
      dueTodayCount: 0,
      overdueCount: 0,
      extendedCount: 0,
    };
    const completedMetrics = completedAggResult?.[0] ?? {
      completedCount: 0,
    };

    const completedCount = completedMetrics.completedCount || 0;
    const activeCount = activeMetrics.activeCount || 0;

    logOperationTiming("getTaskScheduleMetricsForRange", Date.now() - perfStartedAt, {
      startDate,
      endDate,
      totalCount: activeCount + completedCount,
    });
    return {
      activeCount,
      completedCount,
      totalCount: activeCount + completedCount,
      dueTodayCount: activeMetrics.dueTodayCount || 0,
      overdueCount: activeMetrics.overdueCount || 0,
      highPriorityCount: activeMetrics.highPriorityCount || 0,
      extendedCount: activeMetrics.extendedCount || 0,
      inProgressCount: activeMetrics.inProgressCount || 0,
      notStartedCount: activeMetrics.notStartedCount || 0,
      onHoldCount: activeMetrics.onHoldCount || 0,
      isScoped: !!clientMatchStage
    };
  } catch (error) {
    console.error("Error fetching task schedule metrics:", error);
    logOperationTiming("getTaskScheduleMetricsForRange", Date.now() - perfStartedAt, {
      startDate,
      endDate,
      error: true,
    });
    return null;
  }
};

export const getRecentTaskTeam = async (projectId: string) => {
  try {
    const recentTask = await Task.findOne({
      "project._id": projectId,
    })
      .sort({ createdAt: -1 })
      .limit(1);

    if (!recentTask) {
      return "No task found for this project";
    }

    const recentTaskTeam = recentTask.employee.map((emp: any) => ({
      _id: emp._id,
      name: emp.name,
      initials: emp.initial,
      color: emp.color,
      role: emp.workType,
      workLogs: emp.workLogs,
    }));

    return recentTaskTeam;
  } catch (error) {
    console.error("Error fetching recent task team:", error);
    return "Error fetching recent task team";
  }
};

export const getUserTasks = async (userId: string) => {
  try {
    if (!userId || userId.length !== 24) {
      return "Id must be of 24 character";
    }

    const userExists = await Employee.findById(userId);
    if (!userExists) {
      return "provided user id is not valid";
    }

    const userTasks = await Task.find({
      "employee._id": userId,
    })
      .populate("project")
      .populate("employee")
      .sort({ createdAt: -1 });

    if (!userTasks || userTasks.length === 0) {
      return "No tasks found for this user";
    }

    const processedTasks = userTasks.map((task: any) => ({
      _id: task._id,
      taskType: task.taskType,
      priority: task.priority,
      draftingStatus: task.draftingStatus,
      qCStatus: task.qCStatus,
      difficultyLevel: task.difficultyLevel,
      orderType: task.orderType,
      draftingHours: task.draftingHours,
      qcHours: task.qcHours,
      totalErrorCount: task.totalErrorCount,
      assignedDate: task.assignedDate,
      dueDateByClient: task.dueDateByClient,
      revisedDueDate: task.revisedDueDate || null,
      dueDateHistory: task.dueDateHistory || [],
      taskDeliveryDate: task.taskDeliveryDate,
      projectLogSheet: task.projectLogSheet,
      queryRfi: task.queryRfi,
      isTaskDelivered: task.isTaskDelivered,
      logSheetLink: task.logSheetLink,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      project: {
        _id: task.project._id,
        projectName: task.project.projectName,
        projectNumber: task.project.projectNumber,
        clientName: task.project.clientName,
        clientDepartment: task.project.clientDepartment,
        projectType: task.project.projectType,
        taskOwnerName: task.project.taskOwnerName,
      },
      employee: task.employee.map((emp: any) => ({
        _id: emp._id,
        name: emp.name,
        initial: emp.initial,
        color: emp.color,
        workType: emp.workType,
        workLogs: emp.workLogs,
      })),
      isOverdue: isTaskOverdue(effectiveDue(task), task.draftingStatus),
      // null (not NaN) when the task has no due date, so the UI can say
      // "no deadline" instead of rendering "NaN days".
      daysUntilDue: daysUntilDue(effectiveDue(task)),
      dueState: getTaskDueState(effectiveDue(task), task.draftingStatus),
      completionPercentage: (() => {
        // Dynamic completion % from lifecycle stage
        const stagePercent: Record<number, number> = { 1: 0, 2: 15, 3: 40, 4: 60, 5: 75, 6: 95, 7: 100 };
        const stage = task.taskLifecycleStage?.stage || (task.draftingStatus === "Completed" ? 7 : 1);
        return stagePercent[stage] ?? 0;
      })(),
      qcWorkflow: task.qcWorkflow // ✅ NEW: Include QC Workflow data
    }));

    return processedTasks;
  } catch (error) {
    console.error("Error fetching user tasks:", error);
    return "Error fetching user tasks";
  }
};

const mapITTaskToRecentTaskEntry = (itTask: any, userId: string) => {
  const currentDate = new Date();
  const assignedDate = new Date(itTask.assignedDate);
  const draftingStatus = itTask.taskStatus || "Not Started";
  const isCompleted = draftingStatus === "Completed";
  const taskId = itTask._id?.toString() || "";

  const currentUserEmployee = (itTask.employee || []).find(
    (emp: any) => emp._id?.toString() === userId
  );
  const userWorkType = currentUserEmployee?.workType || "Designer";
  const userHours =
    currentUserEmployee?.workLogs?.reduce(
      (total: number, log: any) => total + (log.hours || 0),
      0
    ) || 0;

  const taskAge = Math.ceil(
    (currentDate.getTime() - assignedDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  const lifecycleStage = isCompleted
    ? 7
    : draftingStatus === "In Progress"
      ? 2
      : 1;

  return {
    _id: itTask._id,
    taskType: itTask.taskName || "IT Task",
    scheduleType: "it",
    priority: "Normal",
    orderType: itTask.taskName || "IT Task",
    draftingStatus,
    qCStatus: isCompleted ? "Completed" : "Pending",
    difficultyLevel: "N/A",
    coordinatorName: itTask.recordOwnerName || null,
    coordinatorsList: itTask.recordOwnerName ? [itTask.recordOwnerName] : [],
    project: {
      _id: itTask.projectId,
      projectName: itTask.projectName,
      projectNumber: `IT-${taskId.slice(-6).toUpperCase()}`,
      clientName: "IT",
      clientDepartment: itTask.projectName,
      projectType: "it",
      taskOwnerName: itTask.recordOwnerName || "",
    },
    clientName: "IT",
    clientShortName: "IT",
    assignedDate: itTask.assignedDate,
    dueDateByClient: itTask.assignedDate,
    dueDate: itTask.assignedDate,
    taskDeliveryDate: null,
    createdAt: itTask.createdAt,
    modifiedAt: itTask.modifiedAt,
    modifiedBy: itTask.modifiedBy,
    isTaskDelivered: isCompleted,
    draftingHours: itTask.draftingHours || 0,
    qcHours: 0,
    totalErrorCount: 0,
    totalTeamMembers: itTask.employee?.length || 0,
    teamMembers: (itTask.employee || []).map((emp: any) => ({
      _id: emp._id,
      name: emp.name,
      initial: emp.initial,
      color: emp.color,
      workType: emp.workType,
      errorCount: 0,
      totalHours: emp.workLogs?.reduce((total: number, log: any) => total + (log.hours || 0), 0) || 0,
      totalQcHours: 0,
      workLogs: emp.workLogs || [],
      errors: [],
    })),
    userRole: userWorkType,
    userErrors: [],
    userErrorCount: 0,
    userHours,
    userQcHours: 0,
    isOverdue: false,
    daysUntilDue: null,
    taskAge,
    isUrgent: false,
    completionPercentage: lifecycleStage === 7 ? 100 : lifecycleStage === 2 ? 15 : 0,
    errorRate: 0,
    qualityScore: "Excellent",
    priorityScore: 1,
    workflowStage: isCompleted
      ? "Ready for Delivery"
      : draftingStatus === "In Progress"
        ? "In Development"
        : "Pending Start",
    employee: itTask.employee || [],
    taskLifecycleStage: { stage: lifecycleStage },
    acknowledgments: [],
    stageHistory: [],
    isITTask: true,
  };
};

const buildEmployeeTaskDateQuery = (
  userId: string,
  startDate?: string,
  endDate?: string,
  includeErrorDates = false
) => {
  const query: any = { "employee._id": userId };
  if (startDate || endDate) {
    const dateCond: any = {};
    if (startDate) dateCond.$gte = new Date(startDate);
    if (endDate) dateCond.$lte = new Date(endDate);
    const orConditions: any[] = [
      { assignedDate: dateCond },
      { "employee.workLogs.date": dateCond },
    ];
    if (includeErrorDates) {
      orConditions.push({ "employee.employeeErrors.addedAt": dateCond });
    }
    query.$or = orConditions;
  }
  return query;
};

const normalizeITTaskForStats = (itTask: any) => ({
  ...itTask,
  draftingStatus: itTask.taskStatus || "Not Started",
  dueDateByClient: itTask.assignedDate,
  priority: "Normal",
  totalErrorCount: 0,
  createdAt: itTask.createdAt,
  assignedDate: itTask.assignedDate,
});

export const getUserTaskStats = async (
  userId: string,
  startDate?: string,
  endDate?: string
) => {
  try {
    if (!userId || userId.length !== 24) {
      return "Id must be of 24 character";
    }

    const userExists = await Employee.findById(userId);
    if (!userExists) {
      return "provided user id is not valid";
    }

    // Build task query with optional date filter (regular + IT tasks)
    const taskQuery = buildEmployeeTaskDateQuery(userId, startDate, endDate, true);
    const itTaskQuery = buildEmployeeTaskDateQuery(userId, startDate, endDate, false);

    const [userTasksRaw, itUserTasksRaw] = await Promise.all([
      Task.find(taskQuery),
      ITTask.find(itTaskQuery).lean(),
    ]);

    const userTasks = [
      ...userTasksRaw,
      ...itUserTasksRaw.map(normalizeITTaskForStats),
    ];

    if (!userTasks || userTasks.length === 0) {
      return {
        totalTasks: 0,
        completedTasks: 0,
        inProgressTasks: 0,
        pendingTasks: 0,
        overdueTasks: 0,
        highPriorityTasks: 0,
        onHoldTasks: 0,
        avgDraftingHours: 0,
        avgErrorCount: 0,
        completionRate: 0,
        totalDraftingHours: 0,
        totalErrors: 0,
        tasksWithErrors: 0,
        roleStats: {}, // Added roleStats
      };
    }

    const totalTasks = userTasks.length;
    const completedTasks = userTasks.filter(
      (task) => task.draftingStatus === "Completed"
    ).length;
    const inProgressTasks = userTasks.filter(
      (task) => task.draftingStatus === "In Progress"
    ).length;
    const pendingTasks = userTasks.filter(
      (task) =>
        task.draftingStatus === "Pending" ||
        task.draftingStatus === "Not Started"
    ).length;

    const overdueTasks = userTasks.filter((task) =>
      isTaskOverdue(effectiveDue(task), task.draftingStatus)
    ).length;

    const highPriorityTasks = userTasks.filter(
      (task) => task.priority === "High"
    ).length;

    // Calculate user-specific hours and role-based stats
    let totalUserHours = 0;
    const roleStats: any = {};
    const ROLES = ["Designer", "Record Owner", "Task Leading", "QC Member", "QC + Task Leading"];

    // Initialize role stats with structure { hours: 0, count: 0 }
    ROLES.forEach(role => roleStats[role] = { hours: 0, count: 0 });

    userTasks.forEach((task) => {
      const userEmployee = task.employee?.find(
        (e: any) => e._id?.toString() === userId
      );

      if (userEmployee) {
        // Track task count per role
        const role = userEmployee.workType || "Designer";

        // Ensure role exists in stats object (handle custom roles)
        if (!roleStats[role]) {
          roleStats[role] = { hours: 0, count: 0 };
        }

        roleStats[role].count += 1;

        // Track hours
        if (userEmployee.workLogs) {
          userEmployee.workLogs.forEach((log: any) => {
            // Filter log by date too for accuracy within the task
            const logDate = new Date(log.date);
            if (startDate && logDate < new Date(startDate)) return;
            if (endDate && logDate > new Date(endDate)) return;

            const hours = (log.hours || 0) + (log.qcHours || 0); // Include QC hours too
            totalUserHours += hours;
            roleStats[role].hours += hours;
          });
        }
      }
    });

    // THIS USER's errors, by the shared period rule (task delivery → completion → date marked).
    // Read separately so a task that ended in the range is counted even if it was worked earlier.
    let userErrors = 0;
    let tasksWithErrors = 0;
    const errorTasks: any[] = await Task.find({
      isDeleted: { $ne: true },
      "employee._id": userId,
      ...(startDate || endDate
        ? errorPeriodTaskFilter(startDate ? new Date(startDate) : new Date(0), endDate ? new Date(endDate) : new Date(8640000000000000))
        : { "employee.employeeErrors.0": { $exists: true } }),
    }).select("taskDeliveryDate completedAt assignedDate createdAt employee._id employee.employeeErrors").lean();
    errorTasks.forEach((task) => {
      const n = employeeErrorsInRange(task, userId, startDate || null, endDate || null).length;
      userErrors += n;
      if (n > 0) tasksWithErrors++;
    });

    const onHoldTasks = userTasks.filter(
      (task) => task.draftingStatus === "On Hold"
    ).length;

    const avgDraftingHours = totalTasks > 0 ? totalUserHours / totalTasks : 0;
    const avgErrorCount = totalTasks > 0 ? userErrors / totalTasks : 0;
    const completionRate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    return {
      totalTasks,
      completedTasks,
      inProgressTasks,
      pendingTasks,
      overdueTasks,
      highPriorityTasks,
      onHoldTasks,
      avgDraftingHours: Math.round(avgDraftingHours * 100) / 100,
      avgErrorCount: Math.round(avgErrorCount * 100) / 100,
      completionRate: Math.round(completionRate * 100) / 100,
      totalDraftingHours: Math.round(totalUserHours * 100) / 100,
      totalErrors: userErrors,
      tasksWithErrors,
      roleStats, // Added roleStats to response
    };
  } catch (error) {
    console.error("Error fetching user task stats:", error);
    return "Error fetching user task stats";
  }
};

/**
 * Update task quick links (accessible by employees assigned to the task)
 * Fields: logSheetLink, networkSharePath, queryRfi, projectLogSheet
 */
export const updateTaskQuickLinks = async (
  taskId: string,
  userId: string,
  updates: {
    logSheetLink?: string;
    networkSharePath?: string;
    queryRfi?: boolean;
    projectLogSheet?: boolean;
  },
  user?: any
) => {
  try {
    if (!taskId || taskId.length !== 24) {
      return { error: "Invalid task ID" };
    }

    // Verify task exists and user is assigned to it
    const task = await Task.findById(taskId).lean();
    if (!task) {
      return { error: "Task not found" };
    }

    // Check if user is assigned to this task (for employee access)
    const isAssigned = task.employee?.some(
      (emp: any) => emp._id?.toString() === userId
    );

    if (!isAssigned) {
      return { error: "You are not assigned to this task" };
    }

    // Store previous state for audit logging
    const previousState = {
      logSheetLink: task.logSheetLink,
      networkSharePath: task.networkSharePath,
      queryRfi: task.queryRfi,
      projectLogSheet: task.projectLogSheet,
    };

    // Build update object with only provided fields
    const updateFields: any = { modifiedAt: new Date() };
    const changes: Array<{
      field: string;
      fieldLabel: string;
      previousValue: any;
      newValue: any;
      changeType: 'added' | 'modified' | 'removed';
    }> = [];

    if (updates.logSheetLink !== undefined && updates.logSheetLink !== previousState.logSheetLink) {
      updateFields.logSheetLink = updates.logSheetLink;
      changes.push({
        field: "logSheetLink",
        fieldLabel: "Log Sheet Link",
        previousValue: previousState.logSheetLink || null,
        newValue: updates.logSheetLink,
        changeType: previousState.logSheetLink ? "modified" : "added",
      });
    }


    if (updates.networkSharePath !== undefined && updates.networkSharePath !== previousState.networkSharePath) {
      updateFields.networkSharePath = updates.networkSharePath;
      changes.push({
        field: "networkSharePath",
        fieldLabel: "Network Share Path",
        previousValue: previousState.networkSharePath || null,
        newValue: updates.networkSharePath,
        changeType: previousState.networkSharePath ? "modified" : "added",
      });
    }

    if (updates.queryRfi !== undefined && updates.queryRfi !== previousState.queryRfi) {
      updateFields.queryRfi = updates.queryRfi;
      changes.push({
        field: "queryRfi",
        fieldLabel: "Query/RFI Status",
        previousValue: previousState.queryRfi,
        newValue: updates.queryRfi,
        changeType: "modified",
      });
    }

    if (updates.projectLogSheet !== undefined && updates.projectLogSheet !== previousState.projectLogSheet) {
      updateFields.projectLogSheet = updates.projectLogSheet;
      changes.push({
        field: "projectLogSheet",
        fieldLabel: "Project Log Sheet Status",
        previousValue: previousState.projectLogSheet,
        newValue: updates.projectLogSheet,
        changeType: "modified",
      });
    }

    // If no changes, return early
    if (changes.length === 0) {
      return { message: "No changes detected", task };
    }

    // Update the task
    const updatedTask = await Task.findByIdAndUpdate(taskId, updateFields, {
      new: true,
    }).lean();

    if (!updatedTask) {
      return { error: "Failed to update task" };
    }

    // Create audit log for the update
    try {
      const { createAuditLog } = await import("./auditLogService");
      await createAuditLog({
        entityType: "task",
        entityId: taskId,
        entityName: (task as any).project?.projectNumber || "Task",
        action: "UPDATE",
        actionDescription: `Task quick links updated by employee - ${changes.length} field(s) changed`,
        changes,
        previousState,
        newState: {
          logSheetLink: updatedTask.logSheetLink,
          networkSharePath: updatedTask.networkSharePath,
          queryRfi: updatedTask.queryRfi,
          projectLogSheet: updatedTask.projectLogSheet,
        },
        userId: userId,
        userName: user?.firstName
          ? `${user.firstName} ${user.lastName || ""}`
          : "Employee",
        userEmail: user?.email || "unknown@prosync.com",
        userRole: "employee",
        metadata: {
          projectId: (task as any).project?._id,
          projectName: (task as any).project?.projectName,
          notes: "Quick links updated via Employee Dashboard",
        },
      });
      console.log("✅ Audit log created for task quick links update");
    } catch (auditError) {
      console.error("Audit log error (non-fatal):", auditError);
    }

    // ✅ Push updated task for live UI updates
    await invalidateTaskCountCaches();
    WebSocketService.broadcastTaskEvent('task_updated', updatedTask, userId);

    return {
      message: "Task quick links updated successfully",
      task: updatedTask,
      changes,
    };
  } catch (error) {
    console.error("Error updating task quick links:", error);
    return { error: "Error updating task quick links" };
  }
};

export const getUserRecentTasks = async (userId: string, limit: number = 5) => {
  try {
    if (!userId || userId.length !== 24) {
      return "Id must be of 24 character";
    }

    const userExists = await Employee.findById(userId);
    if (!userExists) {
      return "provided user id is not valid";
    }

    const [recentTasks, recentITTasks] = await Promise.all([
      Task.find({
        "employee._id": userId,
      })
        .populate({
          path: 'employee.employeeErrors.addedBy',
          select: 'firstName lastName _id'
        })
        .populate('coordinatorId', 'firstName lastName fullName')
        .populate('coordinator2Id', 'firstName lastName fullName')
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      ITTask.find({
        "employee._id": userId,
      })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
    ]);

    if ((!recentTasks || recentTasks.length === 0) && (!recentITTasks || recentITTasks.length === 0)) {
      return "No recent tasks found for this user";
    }

    const processedRecentTasks = [
      ...recentTasks.map((task: any) => {
        const currentDate = new Date();

        const assignedDate = new Date(task.assignedDate);

        // Both null-safe: no due date yields null days and never "overdue".
        const daysUntilDueValue = daysUntilDue(effectiveDue(task));
        const isOverdue = isTaskOverdue(effectiveDue(task), task.draftingStatus);
        const dueState = getTaskDueState(effectiveDue(task), task.draftingStatus);

        const taskAge = Math.ceil(
          (currentDate.getTime() - assignedDate.getTime()) / (1000 * 60 * 60 * 24)
        );

        const currentUserEmployee = task.employee.find(
          (emp: any) => emp._id.toString() === userId
        );
        const userWorkType = currentUserEmployee?.workType || "Unknown";
        const userErrors = currentUserEmployee?.employeeErrors || [];
        const userHours =
          currentUserEmployee?.workLogs?.reduce(
            (total: number, log: any) => total + (log.hours || 0),
            0
          ) || 0;
        const userQcHours =
          currentUserEmployee?.workLogs?.reduce(
            (total: number, log: any) => total + (log.qcHours || 0),
            0
          ) || 0;

        // Automatically set qCStatus to "Completed" if draftingStatus is "Completed"
        const finalQcStatus = task.draftingStatus === "Completed"
          ? "Completed"
          : task.qCStatus;

        // Resolve Coordinator details
        const coordinator1 = task.coordinatorId as any;
        const coordinator2 = task.coordinator2Id as any;
        const coordinator1Name = coordinator1 ? (String(coordinator1.fullName || '').trim() || `${coordinator1.firstName || ''} ${coordinator1.lastName || ''}`.trim() || null) : null;
        const coordinator2Name = coordinator2 ? (String(coordinator2.fullName || '').trim() || `${coordinator2.firstName || ''} ${coordinator2.lastName || ''}`.trim() || null) : null;
        const coordinatorsList = [coordinator1Name, coordinator2Name].filter(Boolean);
        const coordinatorName = coordinator1Name || null;

        return {
          _id: task._id,
          taskType: task.taskType,
          scheduleType: task.scheduleType,
          priority: task.priority,
          orderType: task.orderType,
          draftingStatus: task.draftingStatus,
          qCStatus: finalQcStatus,
          difficultyLevel: task.difficultyLevel,
          coordinatorId: coordinator1?._id || task.coordinatorId || null,
          coordinator2Id: coordinator2?._id || task.coordinator2Id || null,
          coordinatorName,
          coordinator2Name,
          coordinatorsList,
          coordinator: coordinator1 || null,
          project: {
            _id: task.project._id,
            projectName: task.project.projectName,
            projectNumber: task.project.projectNumber,
            clientName: task.project.clientName,
            clientDepartment: task.project.clientDepartment,
            clientId: task.project.clientId,
            projectType: task.project.projectType,
            taskOwnerName: task.project.taskOwnerName,
            taskOwnerId: task.project.taskOwnerId,
            projectDate: task.project.projectDate,
          },
          assignedDate: task.assignedDate,
          dueDateByClient: task.dueDateByClient,
          revisedDueDate: task.revisedDueDate || null,
          dueDateHistory: task.dueDateHistory || [],
          taskDeliveryDate: task.taskDeliveryDate,
          createdAt: task.createdAt,
          modifiedAt: task.modifiedAt,
          modifiedBy: task.modifiedBy,
          isTaskDelivered: task.isTaskDelivered,
          queryRfi: task.queryRfi,
          projectLogSheet: task.projectLogSheet,
          logSheetLink: task.logSheetLink,
          networkSharePath: task.networkSharePath,
          draftingHours: task.draftingHours,
          qcHours: task.qcHours,
          totalErrorCount: task.totalErrorCount,
          totalTeamMembers: task.employee?.length || 0,
          teamMembers:
            task.employee?.map((emp: any) => ({
              _id: emp._id,
              name: emp.name,
              initial: emp.initial,
              color: emp.color,
              workType: emp.workType,
              errorCount: emp.employeeErrors?.length || 0,
              totalHours:
                emp.workLogs?.reduce(
                  (total: number, log: any) => total + (log.hours || 0),
                  0
                ) || 0,
              totalQcHours:
                emp.workLogs?.reduce(
                  (total: number, log: any) => total + (log.qcHours || 0),
                  0
                ) || 0,
              workLogs: emp.workLogs, // ✅ NEW: Include workLogs for daily breakdown
              errors: emp.employeeErrors?.map((err: any) => ({
                _id: err._id,
                errorTypeId: err.errorTypeId,
                errorColor: err.errorColor,
                description: err.description || null,
                internal: !!err.internal,
                external: !!err.external,
                comment: err.comment || "",
                addedBy: err.addedBy ? {
                  _id: err.addedBy._id,
                  firstName: err.addedBy.firstName,
                  lastName: err.addedBy.lastName
                } : null,
                addedAt: err.addedAt || null,
                rectified: err.rectified || false,
                rectifiedAt: err.rectifiedAt || null,
              })) || [],
            })) || [],
          userRole: userWorkType,
          userErrors: userErrors.map((err: any) => ({
            _id: err._id,
            errorTypeId: err.errorTypeId,
            errorColor: err.errorColor,
            description: err.description || null,
            internal: !!err.internal,
            external: !!err.external,
            comment: err.comment || "",
            addedBy: err.addedBy ? {
              _id: err.addedBy._id,
              firstName: err.addedBy.firstName,
              lastName: err.addedBy.lastName
            } : null,
            addedAt: err.addedAt || null,
            rectified: err.rectified || false,
            rectifiedAt: err.rectifiedAt || null,
          })),
          userErrorCount: userErrors.length,
          userHours: userHours,
          userQcHours: userQcHours,
          isOverdue,
          daysUntilDue: daysUntilDueValue,
          dueState,
          taskAge,
          // "Urgent" means due today or tomorrow and still open — a task with no
          // deadline is never urgent, and an overdue one is labelled overdue.
          isUrgent:
            daysUntilDueValue !== null &&
            daysUntilDueValue <= 1 &&
            !isOverdue &&
            !isTerminalStatus(task.draftingStatus),
          completionPercentage: (() => {
            // Dynamic completion % from lifecycle stage
            const stagePercent: Record<number, number> = { 1: 0, 2: 15, 3: 40, 4: 60, 5: 75, 6: 95, 7: 100 };
            const stage = task.taskLifecycleStage?.stage || (task.draftingStatus === "Completed" ? 7 : 1);
            return stagePercent[stage] ?? 0;
          })(),
          errorRate:
            task.draftingHours > 0
              ? (task.totalErrorCount / task.draftingHours) * 100
              : 0,
          qualityScore:
            task.totalErrorCount === 0
              ? "Excellent"
              : task.totalErrorCount <= 2
                ? "Good"
                : task.totalErrorCount <= 5
                  ? "Fair"
                  : "Needs Improvement",
          priorityScore:
            task.priority === "High" ? 3 : task.priority === "Medium" ? 2 : 1,
          workflowStage: task.isTaskDelivered
            ? "Delivered"
            : task.draftingStatus === "Completed"
              ? "Ready for Delivery"
              : task.draftingStatus === "In Progress"
                ? "In Development"
                : "Pending Start",
          qcWorkflow: task.qcWorkflow, // ✅ Include QC Workflow data
          // ✅ Include raw employee array for lifecycle panel identity matching
          employee: task.employee || [],
          // ✅ Include lifecycle stage and acknowledgments for advance/acknowledge features
          taskLifecycleStage: task.taskLifecycleStage || { stage: 1 },
          acknowledgments: task.acknowledgments || [],
          stageHistory: task.stageHistory || [],
        };
      }),
      ...recentITTasks.map((itTask: any) => mapITTaskToRecentTaskEntry(itTask, userId)),
    ]
      .sort((a, b) => {
        const dateA = new Date(a.createdAt || a.assignedDate).getTime();
        const dateB = new Date(b.createdAt || b.assignedDate).getTime();
        return dateB - dateA;
      })
      .slice(0, limit);

    let finalRecentTasks = processedRecentTasks;

    // POST-PROCESSING: Lookup reviewer names for error addedBy IDs
    const allAddedByIds = new Set<string>();
    finalRecentTasks.forEach((task: any) => {
      task.userErrors?.forEach((err: any) => {
        if (err.addedBy?._id) {
          allAddedByIds.add(err.addedBy._id.toString());
        }
      });
    });

    // Batch lookup employee names
    if (allAddedByIds.size > 0) {
      const reviewers = await Employee.find(
        { _id: { $in: Array.from(allAddedByIds) } },
        { _id: 1, firstName: 1, lastName: 1, initial: 1 }
      ).lean();

      const reviewerMap = new Map(
        reviewers.map((r: any) => [
          r._id.toString(),
          { firstName: r.firstName, lastName: r.lastName, name: `${r.firstName} ${r.lastName}`, initial: r.initial }
        ])
      );

      finalRecentTasks.forEach((task: any) => {
        task.userErrors?.forEach((err: any) => {
          if (err.addedBy?._id) {
            const reviewer = reviewerMap.get(err.addedBy._id.toString());
            if (reviewer) {
              err.addedBy = reviewer;
            }
          }
        });
      });
    }

    return finalRecentTasks;
  } catch (error) {
    console.error("Error fetching user recent tasks:", error);
    return "Error fetching user recent tasks";
  }
};

/**
 * Add a comment to a task
 * Comments are immutable - cannot be deleted or edited
 * All authenticated users can add comments
 * Features: @mentions, notifications to assignees and mentioned users
 */
export const addTaskComment = async (
  taskId: string,
  userId: string,
  userName: string,
  userRole: string,
  text: string,
  mentions: string[] = [] // Array of mentioned user IDs
) => {
  try {
    // Validate task ID
    if (!taskId || taskId.length !== 24) {
      return { error: "Invalid task ID" };
    }

    // Validate text
    if (!text || text.trim().length === 0) {
      return { error: "Comment text is required" };
    }

    if (text.length > 2000) {
      return { error: "Comment text must be less than 2000 characters" };
    }

    // Verify task exists and get employee list for notifications
    const task = await Task.findById(taskId);
    if (!task) {
      return { error: "Task not found" };
    }

    // Parse valid mention IDs (24-char MongoDB ObjectIds)
    const validMentions = mentions
      .filter(id => id && id.length === 24)
      .map(id => new mongoose.Types.ObjectId(id));

    // ============================================
    // ✅ NEW: AUTO-ADD MENTIONED USERS TO TASK
    // ============================================
    let addedToTaskUsers: string[] = [];
    if (validMentions.length > 0) {
      try {
        const Employee = mongoose.model("employees");

        // Get current task employee IDs
        const currentEmployeeIds = ((task.employee || []) as any[])
          .map(emp => emp._id?.toString())
          .filter(Boolean);

        // Find mentioned users who are NOT already on the task
        const newMentionIds = validMentions
          .filter(id => !currentEmployeeIds.includes(id.toString()));

        if (newMentionIds.length > 0) {
          // Fetch details of new mentioned users
          const mentionedEmployees = await Employee.find({
            _id: { $in: newMentionIds },
            isDeleted: { $ne: true }
          }).select('_id firstName lastName email initials color designation').lean();

          // Add them to the task's employee array
          if (mentionedEmployees.length > 0) {
            await Task.findByIdAndUpdate(taskId, {
              $push: {
                employee: {
                  $each: mentionedEmployees
                }
              }
            });

            addedToTaskUsers = mentionedEmployees.map((emp: any) =>
              `${emp.firstName} ${emp.lastName}`
            );

            console.log(`✅ @mention: Added ${addedToTaskUsers.length} users to task ${taskId}:`, addedToTaskUsers);
          }
        }
      } catch (addError) {
        console.error("Error auto-adding mentioned users to task (non-fatal):", addError);
      }
    }

    // ============================================
    // 🏷️ EXTRACT MATERIAL TAGS (@material <name>)
    // ============================================
    const materialMatches = Array.from(text.matchAll(/@material\s+([A-Za-z0-9_\-\.]+)/gi));
    const extractedMaterials: string[] = [];
    for (const match of materialMatches) {
      if (match[1]) {
        const mat = match[1].trim();
        if (mat && !extractedMaterials.some(m => m.toLowerCase() === mat.toLowerCase())) {
          extractedMaterials.push(mat);
        }
      }
    }

    // Create comment object with mentions and material tags
    const newComment = {
      _id: new mongoose.Types.ObjectId(),
      text: text.trim(),
      userId: new mongoose.Types.ObjectId(userId),
      userName: userName,
      userRole: userRole,
      mentions: validMentions,
      materials: extractedMaterials,
      createdAt: new Date(),
    };

    // Add comment using $push and update Task.materials using $addToSet
    const updateOps: any = {
      $push: { comments: newComment }
    };
    if (extractedMaterials.length > 0) {
      updateOps.$addToSet = { materials: { $each: extractedMaterials } };
    }

    const updatedTask = await Task.findByIdAndUpdate(
      taskId,
      updateOps,
      { new: true }
    ).lean();

    if (!updatedTask) {
      return { error: "Failed to add comment" };
    }

    // === NOTIFICATIONS ===
    const projectName = (task.project as any)?.projectName || "Task";
    const projectNumber = (task.project as any)?.projectNumber || "";
    const taskTitle = projectNumber ? `${projectNumber} - ${projectName}` : projectName;
    const commentPreview = text.length > 80 ? text.substring(0, 80) + "..." : text;

    // 1. Notify all task assignees (employees on the task)
    const taskEmployees = (task.employee || []) as any[];
    const assigneeIds = taskEmployees
      .map(emp => emp._id?.toString())
      .filter(id => id && id !== userId); // Don't notify commenter

    // 2. Notify mentioned users (may overlap with assignees)
    const mentionIds = validMentions
      .map(id => id.toString())
      .filter(id => id !== userId); // Don't notify commenter

    // Combine unique user IDs to notify
    const usersToNotify = new Set([...assigneeIds, ...mentionIds]);

    // Create notifications with real-time delivery
    try {
      const { createNotification } = await import("./notificationService");

      for (const notifyUserId of usersToNotify) {
        const isMentioned = mentionIds.includes(notifyUserId);
        const wasAddedToTask = addedToTaskUsers.length > 0 && isMentioned;

        // Use notificationService for WebSocket + Push delivery
        await createNotification({
          userId: notifyUserId,
          type: "comment_added",
          title: isMentioned
            ? `💬 ${userName} mentioned you${wasAddedToTask ? ' and added you to task' : ''}`
            : `💬 New comment on ${projectNumber || "task"}`,
          message: isMentioned
            ? `In ${taskTitle}: "${commentPreview}"`
            : `${userName}: "${commentPreview}"`,
          taskId: taskId,
          metadata: {
            commentId: newComment._id.toString(),
            commenterId: userId,
            commenterName: userName,
            isMention: isMentioned,
            wasAddedToTask: wasAddedToTask,
          }
        });
      }

      console.log(`✅ Created ${usersToNotify.size} real-time comment notifications`);
    } catch (notifyError) {
      console.error("Real-time notification error (non-fatal):", notifyError);

      // Fallback: Create DB notifications only
      try {
        const Notification = mongoose.model("Notification");
        const notifications = [];

        for (const notifyUserId of usersToNotify) {
          const isMentioned = mentionIds.includes(notifyUserId);

          notifications.push({
            userId: new mongoose.Types.ObjectId(notifyUserId),
            type: "comment_added",
            title: isMentioned
              ? `💬 ${userName} mentioned you`
              : `💬 New comment on ${projectNumber || "task"}`,
            message: isMentioned
              ? `In ${taskTitle}: "${commentPreview}"`
              : `${userName}: "${commentPreview}"`,
            taskId: new mongoose.Types.ObjectId(taskId),
            projectId: (task.project as any)?._id,
            read: false,
            createdAt: new Date(),
            metadata: {
              commentId: newComment._id.toString(),
              commenterId: userId,
              commenterName: userName,
              isMention: isMentioned,
            }
          });
        }

        if (notifications.length > 0) {
          await Notification.insertMany(notifications);
          console.log(`✅ Created ${notifications.length} comment notifications (DB only)`);
        }
      } catch (dbNotifyError) {
        console.error("DB Notification error (non-fatal):", dbNotifyError);
      }
    }

    // Create audit log
    try {
      const { createAuditLog } = await import("./auditLogService");
      await createAuditLog({
        entityType: "task",
        entityId: taskId,
        entityName: (task.project as any)?.projectNumber || "Task",
        action: "UPDATE",
        actionDescription: `Comment added by ${userName}${validMentions.length > 0 ? ` (mentioned ${validMentions.length} user${validMentions.length > 1 ? 's' : ''})` : ''}${addedToTaskUsers.length > 0 ? ` - Auto-added: ${addedToTaskUsers.join(', ')}` : ''}`,
        changes: [
          {
            field: "comments",
            fieldLabel: "Task Comment",
            previousValue: null,
            newValue: text.substring(0, 100) + (text.length > 100 ? "..." : ""),
            changeType: "added",
          },
        ],
        userId: userId,
        userName: userName,
        userEmail: "comment@prosync.com",
        userRole: userRole,
        metadata: {
          projectId: (task.project as any)?._id,
          projectName: (task.project as any)?.projectName,
          notes: `Comment ID: ${newComment._id.toString()}${addedToTaskUsers.length > 0 ? ` | Auto-added to task: ${addedToTaskUsers.join(', ')}` : ''}`,
        },
      });
      console.log("✅ Audit log created for task comment");
    } catch (auditError) {
      console.error("Audit log error (non-fatal):", auditError);
    }

    // ✅ Push updated task for live UI updates (includes new comment for real-time UI)
    WebSocketService.broadcastTaskEvent('task_updated', updatedTask, userId);

    return {
      message: "Comment added successfully",
      comment: newComment,
      totalComments: (updatedTask.comments || []).length,
      notifiedUsers: Array.from(usersToNotify).length,
      addedToTask: addedToTaskUsers, // NEW: Return list of users auto-added to task
    };
  } catch (error) {
    console.error("Error adding task comment:", error);
    return { error: "Error adding comment" };
  }
};

/**
 * Get all comments for a task
 * Returns comments sorted by newest first
 */
export const getTaskComments = async (taskId: string) => {
  try {
    if (!taskId || taskId.length !== 24) {
      return { error: "Invalid task ID" };
    }

    const task = await Task.findById(taskId, { comments: 1 }).lean();
    if (!task) {
      return { error: "Task not found" };
    }

    // Sort comments by createdAt descending (newest first)
    const comments = (task.comments || []).sort(
      (a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return {
      comments,
      totalComments: comments.length,
    };
  } catch (error) {
    console.error("Error fetching task comments:", error);
    return { error: "Error fetching comments" };
  }
};

/**
 * 🏷️ Get distinct material tags used across all tasks and comments
 */
export const getDistinctMaterials = async (): Promise<string[]> => {
  try {
    const distinctFromDb: string[] = await Task.distinct("materials");
    const defaultMaterials = [
      "AP300",
      "Phenolic",
      "ACM",
      "Single Skin",
      "Perforated",
      "Terracotta",
      "Plate",
      "Zinc",
      "Insulated",
      "T&G"
    ];
    const combined = Array.from(
      new Set([
        ...defaultMaterials,
        ...(distinctFromDb || []).filter(m => m && typeof m === "string" && m.trim().length > 0)
      ])
    ).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    return combined;
  } catch (error) {
    console.error("Error fetching distinct materials:", error);
    return ["AP300", "Phenolic", "ACM", "Single Skin", "Perforated", "Terracotta", "Plate", "Zinc", "Insulated", "T&G"];
  }
};

/**
 * 🗑️ Delete a comment from a task
 * Authorized for: Super-Developer role OR user Nitin Chalke (nitin.chalke@stepron.com)
 */
export const deleteTaskComment = async (
  taskId: string,
  commentId: string,
  currentUser: any
) => {
  try {
    if (!taskId || taskId.length !== 24) {
      return { error: "Invalid task ID" };
    }
    if (!commentId || commentId.length !== 24) {
      return { error: "Invalid comment ID" };
    }

    // Check authorization: Super Developer role OR nitin.chalke@stepron.com
    const userRole = (currentUser?.userRole || currentUser?.role || "").toLowerCase().replace(/[-_]/g, ' ');
    const userEmail = (currentUser?.email || "").toLowerCase().trim();
    const isSuperDev = userRole === "super developer";
    const isNitinChalke = userEmail === "nitin.chalke@stepron.com";

    if (!isSuperDev && !isNitinChalke) {
      return { error: "Unauthorized. Only Super Developer or Nitin Chalke can delete comments." };
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return { error: "Task not found" };
    }

    const commentToDelete = (task.comments || []).find(
      (c: any) => c._id?.toString() === commentId
    );
    if (!commentToDelete) {
      return { error: "Comment not found" };
    }

    // Remove comment from task
    const commentObjectId = new mongoose.Types.ObjectId(commentId);
    const updatedTaskDoc = await Task.findByIdAndUpdate(
      taskId,
      {
        $pull: { comments: { _id: commentObjectId } }
      },
      { new: true }
    );

    if (!updatedTaskDoc) {
      return { error: "Failed to delete comment" };
    }

    // Recalculate remaining materials from remaining comments
    const remainingMaterials = Array.from(
      new Set(
        (updatedTaskDoc.comments || []).flatMap((c: any) => {
          if (c.materials && c.materials.length > 0) return c.materials;
          const matches = Array.from((c.text || '').matchAll(/@material\s+([A-Za-z0-9_\-\.]+)/gi));
          return matches.map((m: any) => m[1]);
        })
      )
    ).filter(Boolean);

    // Update Task.materials
    updatedTaskDoc.materials = remainingMaterials as any;
    await updatedTaskDoc.save();

    const updatedTask = updatedTaskDoc.toObject ? updatedTaskDoc.toObject() : updatedTaskDoc;

    // Create audit log
    try {
      const { createAuditLog } = await import("./auditLogService");
      const userName = currentUser?.firstName
        ? `${currentUser.firstName} ${currentUser.lastName || ""}`.trim()
        : currentUser?.userName || currentUser?.email || "User";

      await createAuditLog({
        entityType: "task",
        entityId: taskId,
        entityName: (task.project as any)?.projectNumber || "Task",
        action: "DELETE",
        actionDescription: `Comment deleted by ${userName}`,
        changes: [
          {
            field: "comments",
            fieldLabel: "Task Comment",
            previousValue: commentToDelete.text?.substring(0, 100) || "Comment",
            newValue: null,
            changeType: "removed",
          },
        ],
        userId: currentUser?._id || currentUser?.userId,
        userName: userName,
        userEmail: currentUser?.email || "user@prosync.com",
        userRole: currentUser?.userRole || currentUser?.role || "Employee",
        metadata: {
          projectId: (task.project as any)?._id,
          projectName: (task.project as any)?.projectName,
          notes: `Deleted comment ID: ${commentId}`,
        },
      });
    } catch (auditError) {
      console.error("Audit log error on comment deletion (non-fatal):", auditError);
    }

    // Broadcast WebSocket event for real-time sync across connected clients
    WebSocketService.broadcastTaskEvent('task_updated', updatedTask, currentUser?._id || currentUser?.userId);

    return {
      message: "Comment deleted successfully",
      totalComments: (updatedTask.comments || []).length,
      materials: remainingMaterials,
    };
  } catch (error) {
    console.error("Error deleting task comment:", error);
    return { error: "Error deleting comment" };
  }
};

/**
 * Get employee error synopsis for dashboard analytics
 * Aggregates employee's errors by time period with category breakdown and trends
 */
export const getEmployeeErrorSynopsis = async (
  employeeId: string,
  period: 'day' | 'week' | 'month' | 'quarter' | 'year' = 'month'
) => {
  try {
    if (!employeeId || employeeId.length !== 24) {
      return { error: "Invalid employee ID" };
    }

    const empObjectId = new mongoose.Types.ObjectId(employeeId);
    const now = new Date();
    let startDate: Date;
    let previousStartDate: Date;
    let previousEndDate: Date;

    // Calculate date ranges based on period
    switch (period) {
      case 'day':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        previousStartDate = new Date(startDate);
        previousStartDate.setDate(previousStartDate.getDate() - 1);
        previousEndDate = new Date(startDate);
        break;
      case 'week':
        startDate = new Date(now);
        startDate.setDate(now.getDate() - 6);
        startDate.setHours(0, 0, 0, 0);
        previousStartDate = new Date(startDate);
        previousStartDate.setDate(previousStartDate.getDate() - 7);
        previousEndDate = new Date(startDate);
        break;
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        previousStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        previousEndDate = new Date(startDate);
        break;
      case 'quarter':
        const quarterMonth = Math.floor(now.getMonth() / 3) * 3;
        startDate = new Date(now.getFullYear(), quarterMonth, 1);
        previousStartDate = new Date(now.getFullYear(), quarterMonth - 3, 1);
        previousEndDate = new Date(startDate);
        break;
      case 'year':
        startDate = new Date(now.getFullYear(), 0, 1);
        previousStartDate = new Date(now.getFullYear() - 1, 0, 1);
        previousEndDate = new Date(startDate);
        break;
      default:
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        previousStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        previousEndDate = new Date(startDate);
    }

    // Aggregation pipeline to get employee errors
    const pipeline = [
      { $match: { isDeleted: { $ne: true }, "employee._id": empObjectId } },
      { $unwind: "$employee" },
      { $match: { "employee._id": empObjectId } },
      { $unwind: { path: "$employee.employeeErrors", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          projectName: "$project.projectName",
          projectNumber: "$project.projectNumber",
          clientName: "$project.clientName",
          taskDeliveryDate: 1,
          completedAt: 1,
          assignedDate: 1,
          createdAt: 1,
          error: "$employee.employeeErrors",
          addedAt: "$employee.employeeErrors.addedAt",
          errorName: "$employee.employeeErrors.errorName",
          errorTypeId: "$employee.employeeErrors.errorTypeId",
          errorColor: "$employee.employeeErrors.errorColor",
          rectified: "$employee.employeeErrors.rectified",
        }
      },
      { $match: { error: { $exists: true, $ne: null } } }
    ];

    const allErrors = await Task.aggregate(pipeline);

    // The period an error belongs to — shared rule (delivery date → completion date → date marked).
    const getStatsDate = (e: any): Date => errorPeriodDate(e, e.error) || new Date(0);

    // Filter by period (mapped by task completion date)
    const currentPeriodErrors = allErrors.filter((e: any) => {
      const errorDate = getStatsDate(e);
      return errorDate >= startDate && errorDate <= now;
    });

    const previousPeriodErrors = allErrors.filter((e: any) => {
      const errorDate = getStatsDate(e);
      return errorDate >= previousStartDate && errorDate < previousEndDate;
    });

    // Fetch active errors from the database to map error codes to categories and descriptions
    let errorMap = new Map<string, any>();
    try {
      // Proactively import and register ErrorCategory model to prevent Schema registration errors
      await import('../models/errorCategoryModel/errorCategory.model');
      const ErrorModel = (await import('../models/errorModel/errorModel')).default;
      const activeErrors = await ErrorModel.find({ isDeleted: false }).populate('category').lean();
      activeErrors.forEach((err: any) => {
        if (err.errorTypeId) {
          errorMap.set(err.errorTypeId.toUpperCase(), err);
        }
      });
    } catch (errError) {
      console.error("Error loading error codes mapping:", errError);
    }

    // Group current errors by Category for Category Breakdown
    const categoryGroups = new Map<string, { name: string, color: string, count: number }>();

    // Group current errors by individual errorTypeId for Most Frequent Errors (Top 5)
    const errorTypeIdGroups = new Map<string, { count: number, color: string, description: string }>();

    currentPeriodErrors.forEach((e: any) => {
      const typeId = (e.errorTypeId || e.error?.errorTypeId || 'Unknown').toUpperCase();
      const errObj = errorMap.get(typeId);

      // 1. Determine Category Info
      let catName = 'Uncategorized';
      let catColor = '#6B7280';
      if (errObj && errObj.category) {
        catName = errObj.category.name || 'Uncategorized';
        catColor = errObj.category.color || '#6B7280';
      } else {
        // Fallback guess based on prefix (e.g. STR -> Structural, E -> Estimation, SD -> Shop Drawing)
        if (typeId.startsWith('STR')) {
          catName = 'Structural';
          catColor = '#F59E0B'; // Amber
        } else if (typeId.startsWith('ESTI') || typeId.startsWith('E')) {
          catName = 'Estimation';
          catColor = '#EF4444'; // Red
        } else if (typeId.startsWith('SD')) {
          catName = 'Shop Drawing';
          catColor = '#10B981'; // Emerald
        } else if (typeId.startsWith('PD')) {
          catName = 'Panel Department';
          catColor = '#EC4899'; // Pink
        } else if (typeId.startsWith('PM')) {
          catName = 'Project Management';
          catColor = '#3B82F6'; // Blue
        }
      }

      // Update Category groups
      const catKey = catName;
      if (!categoryGroups.has(catKey)) {
        categoryGroups.set(catKey, { name: catName, color: catColor, count: 0 });
      }
      categoryGroups.get(catKey)!.count++;

      // 2. Determine Error Type Info for Top Errors
      const description = errObj?.description || e.errorName || e.error?.errorName || typeId;
      const color = e.errorColor || e.error?.errorColor || errObj?.textColor || '#6366F1';

      if (!errorTypeIdGroups.has(typeId)) {
        errorTypeIdGroups.set(typeId, { count: 0, color, description });
      }
      errorTypeIdGroups.get(typeId)!.count++;
    });

    // Construct final categoryBreakdown (grouped by category)
    const categoryBreakdown = Array.from(categoryGroups.entries())
      .map(([catKey, data]) => ({
        errorTypeId: data.name, // The UI shows cat.errorTypeId as the label
        name: data.name,
        count: data.count,
        color: data.color,
        percentage: currentPeriodErrors.length > 0
          ? Math.round((data.count / currentPeriodErrors.length) * 100)
          : 0
      }))
      .sort((a, b) => b.count - a.count);

    // Construct final frequentErrors (grouped by individual error, but showing description as name)
    const frequentErrors = Array.from(errorTypeIdGroups.entries())
      .map(([typeId, data]) => ({
        errorTypeId: typeId,
        name: data.description, // Show the actual description instead of code
        count: data.count,
        color: data.color,
        percentage: currentPeriodErrors.length > 0
          ? Math.round((data.count / currentPeriodErrors.length) * 100)
          : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Calculate trend data (daily for week, weekly for month, monthly for quarter/year)
    const trendData: { label: string, count: number }[] = [];

    if (period === 'day' || period === 'week') {
      // Daily breakdown
      const days = period === 'day' ? 1 : 7;
      for (let i = days - 1; i >= 0; i--) {
        const dayStart = new Date(now);
        dayStart.setDate(now.getDate() - i);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart);
        dayEnd.setHours(23, 59, 59, 999);

        const count = allErrors.filter((e: any) => {
          const errorDate = getStatsDate(e);
          return errorDate >= dayStart && errorDate <= dayEnd;
        }).length;

        trendData.push({
          label: dayStart.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
          count
        });
      }
    } else if (period === 'month') {
      // Weekly breakdown for month
      for (let week = 0; week < 5; week++) {
        const weekStart = new Date(startDate);
        weekStart.setDate(startDate.getDate() + (week * 7));
        weekStart.setHours(0, 0, 0, 0);

        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);

        if (weekStart > now) break;

        const count = allErrors.filter((e: any) => {
          const errorDate = getStatsDate(e);
          return errorDate >= weekStart && errorDate <= weekEnd;
        }).length;

        trendData.push({
          label: `Week ${week + 1}`,
          count
        });
      }
    } else {
      // Monthly breakdown for quarter/year
      const months = period === 'quarter' ? 3 : 12;
      for (let m = 0; m < months; m++) {
        const monthStart = new Date(startDate);
        monthStart.setMonth(startDate.getMonth() + m);
        const nextMonthStart = new Date(monthStart);
        nextMonthStart.setMonth(nextMonthStart.getMonth() + 1);

        if (monthStart > now) break;

        const count = allErrors.filter((e: any) => {
          const errorDate = getStatsDate(e);
          return errorDate >= monthStart && errorDate < nextMonthStart;
        }).length;

        trendData.push({
          label: monthStart.toLocaleDateString('en-US', { month: 'short' }),
          count
        });
      }
    }

    // Get recent errors (last 10)
    const recentErrors = allErrors
      .sort((a: any, b: any) => {
        const dateA = new Date(a.addedAt || a.error?.addedAt || 0);
        const dateB = new Date(b.addedAt || b.error?.addedAt || 0);
        return dateB.getTime() - dateA.getTime();
      })
      .slice(0, 10)
      .map((e: any) => ({
        errorTypeId: e.errorTypeId || e.error?.errorTypeId,
        errorName: e.errorName || e.error?.errorName,
        errorColor: e.errorColor || e.error?.errorColor,
        projectName: e.projectName,
        projectNumber: e.projectNumber,
        clientName: e.clientName,
        addedAt: e.addedAt || e.error?.addedAt,
        rectified: e.rectified || e.error?.rectified || false
      }));

    // Calculate improvement percentage
    const previousCount = previousPeriodErrors.length;
    const currentCount = currentPeriodErrors.length;
    let improvementPercent = 0;

    if (previousCount > 0) {
      improvementPercent = Math.round(((previousCount - currentCount) / previousCount) * 100);
    } else if (currentCount > 0) {
      improvementPercent = -100; // More errors than before (when there were none)
    }

    // Calculate total hours worked and QC hours in period
    const hoursAggregation = await Task.aggregate([
      { $unwind: "$employee" },
      { $match: { "employee._id": empObjectId } },
      { $unwind: { path: "$employee.workLogs", preserveNullAndEmptyArrays: true } },
      {
        $match: {
          "employee.workLogs.date": { $gte: startDate, $lte: now }
        }
      },
      {
        $group: {
          _id: null,
          totalHours: { $sum: "$employee.workLogs.hours" },
          totalQcHours: { $sum: "$employee.workLogs.qcHours" }
        }
      }
    ]);

    const totalHoursWorked = hoursAggregation[0]?.totalHours || 0;
    const totalQcHours = hoursAggregation[0]?.totalQcHours || 0;
    const errorRate = totalHoursWorked > 0
      ? Math.round((currentCount / totalHoursWorked) * 100) / 100
      : 0;

    // Calculate trend start date to cover the historical sliding trend window
    let trendStartDate = new Date(startDate);
    if (period === 'day' || period === 'week') {
      const days = period === 'day' ? 1 : 7;
      trendStartDate = new Date(now);
      trendStartDate.setDate(now.getDate() - (days - 1));
      trendStartDate.setHours(0, 0, 0, 0);
    }

    // Get QC hours daily breakdown for the period
    const qcHoursDaily = await Task.aggregate([
      { $unwind: "$employee" },
      { $match: { "employee._id": empObjectId } },
      { $unwind: { path: "$employee.workLogs", preserveNullAndEmptyArrays: true } },
      {
        $match: {
          "employee.workLogs.date": { $gte: trendStartDate, $lte: now }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" }
          },
          qcHours: { $sum: "$employee.workLogs.qcHours" },
          regularHours: { $sum: "$employee.workLogs.hours" }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Build QC hours trend (similar structure to error trend)
    const qcHoursTrend: { label: string, qcHours: number, regularHours: number }[] = [];

    if (period === 'day' || period === 'week') {
      // Daily breakdown
      const days = period === 'day' ? 1 : 7;
      for (let i = days - 1; i >= 0; i--) {
        const dayStart = new Date(now);
        dayStart.setDate(now.getDate() - i);
        dayStart.setHours(0, 0, 0, 0);
        const dateStr = dayStart.toISOString().split('T')[0];

        const dayData = qcHoursDaily.find((d: any) => d._id === dateStr);
        qcHoursTrend.push({
          label: dayStart.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }),
          qcHours: dayData?.qcHours || 0,
          regularHours: dayData?.regularHours || 0
        });
      }
    } else if (period === 'month') {
      // Daily breakdown from day 1 to the end of the current month
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      const daysInMonth = endOfMonth.getDate();

      for (let day = 1; day <= daysInMonth; day++) {
        const dayDate = new Date(now.getFullYear(), now.getMonth(), day, 12, 0, 0, 0);
        const dateStr = dayDate.toISOString().split('T')[0];

        const dayData = qcHoursDaily.find((d: any) => d._id === dateStr);
        qcHoursTrend.push({
          // Format label as e.g. "May 1" or just "1" for cleaner display
          label: `${now.toLocaleDateString('en-US', { month: 'short' })} ${day}`,
          qcHours: dayData?.qcHours || 0,
          regularHours: dayData?.regularHours || 0
        });
      }
    } else {
      // Monthly breakdown for quarter/year
      const months = period === 'quarter' ? 3 : 12;
      for (let m = 0; m < months; m++) {
        const monthStart = new Date(startDate);
        monthStart.setMonth(startDate.getMonth() + m);
        const monthEnd = new Date(monthStart);
        monthEnd.setMonth(monthEnd.getMonth() + 1);

        if (monthStart > now) break;

        // Sum QC hours for this month
        let monthQcHours = 0;
        let monthRegularHours = 0;
        qcHoursDaily.forEach((d: any) => {
          const dDate = new Date(d._id);
          if (dDate >= monthStart && dDate < monthEnd) {
            monthQcHours += d.qcHours || 0;
            monthRegularHours += d.regularHours || 0;
          }
        });

        qcHoursTrend.push({
          label: monthStart.toLocaleDateString('en-US', { month: 'short' }),
          qcHours: monthQcHours,
          regularHours: monthRegularHours
        });
      }
    }

    return {
      period,
      periodStart: startDate,
      periodEnd: now,
      summary: {
        totalErrors: currentCount,
        previousPeriodErrors: previousCount,
        improvementPercent,
        totalHoursWorked,
        totalQcHours,
        errorRate,
        qcCoverage: totalHoursWorked > 0 ? Math.round((totalQcHours / totalHoursWorked) * 100) : 0,
        rectifiedCount: currentPeriodErrors.filter((e: any) => e.rectified || e.error?.rectified).length,
      },
      categoryBreakdown,
      frequentErrors,
      trendData,
      qcHoursTrend,
      qcHoursDaily: qcHoursDaily.map((d: any) => ({
        date: d._id,
        qcHours: d.qcHours || 0,
        regularHours: d.regularHours || 0
      })),
      recentErrors,
    };
  } catch (error) {
    console.error("Error fetching employee error synopsis:", error);
    return { error: "Error fetching error synopsis" };
  }
};

/**
 * Suggests the next revision number for a cloned task.
 * It matches exact teams and order types within the same project.
 */
export const suggestRevisionNumber = async ({ projectId, teams, orderType }: { projectId: string | mongoose.Types.ObjectId, teams: string[], orderType: string[] }): Promise<number> => {
  try {
    const objectIdProjectId = typeof projectId === 'string' ? new mongoose.Types.ObjectId(projectId) : projectId;
    const teamObjectIds = teams.map(t => new mongoose.Types.ObjectId(t));

    // We query tasks that are in the same project and are explicitly 'Revision' type
    const tasks = await Task.find({
      "project._id": objectIdProjectId,
      taskType: "Revision"
    }, { teams: 1, orderType: 1, revisionNumber: 1 }).lean();

    let maxRev = 0;

    for (const t of tasks) {
      // Fast Set-based array exact equality
      const tTeams = (t.teams || []).map((x: any) => x.toString());
      const pTeams = teams;

      const tOrders = t.orderType || [];
      const pOrders = orderType;

      // Ensure exact matches in length
      if (tTeams.length !== pTeams.length || tOrders.length !== pOrders.length) continue;

      // Check teams containment
      const hasAllTeams = tTeams.every((ts: string) => pTeams.includes(ts));
      // Check orderType containment
      const hasAllOrders = tOrders.every((ot: string) => pOrders.includes(ot));

      if (hasAllTeams && hasAllOrders) {
        if (t.revisionNumber && t.revisionNumber > maxRev) {
          maxRev = t.revisionNumber;
        }
      }
    }

    return maxRev + 1;
  } catch (error) {
    console.error("❌ Error calculating suggested revision number:", error);
    return 1; // Default to 1 on error
  }
};

/**
 * Checks whether a given revision number already exists for the same
 * project + exact teams + exact order types combination.
 */
export const checkRevisionNumberExists = async ({
  projectId,
  teams,
  orderType,
  revisionNumber,
}: {
  projectId: string | mongoose.Types.ObjectId;
  teams: string[];
  orderType: string[];
  revisionNumber: number;
}): Promise<boolean> => {
  try {
    if (!Number.isInteger(revisionNumber) || revisionNumber <= 0) {
      return false;
    }

    const objectIdProjectId =
      typeof projectId === "string" ? new mongoose.Types.ObjectId(projectId) : projectId;

    const tasks = await Task.find(
      {
        "project._id": objectIdProjectId,
        taskType: "Revision",
        revisionNumber,
      },
      { teams: 1, orderType: 1, revisionNumber: 1 }
    ).lean();

    for (const task of tasks) {
      const taskTeams = (task.teams || []).map((teamId: any) => teamId.toString());
      const taskOrderTypes = Array.isArray(task.orderType) ? task.orderType : [];

      if (taskTeams.length !== teams.length || taskOrderTypes.length !== orderType.length) {
        continue;
      }

      const hasExactTeams = taskTeams.every((teamId: string) => teams.includes(teamId));
      const hasExactOrderTypes = taskOrderTypes.every((orderTypeValue: string) =>
        orderType.includes(orderTypeValue)
      );

      if (hasExactTeams && hasExactOrderTypes) {
        return true;
      }
    }

    return false;
  } catch (error) {
    console.error("❌ Error checking revision number availability:", error);
    return false;
  }
};
