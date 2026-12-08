import { Request, Response } from 'express';
import ITTask from '../models/taskModel/it.task.model';
import { canManageCompletedTasks } from '../utils/completedTaskAccess';
import {
  createITTask,
  updateITTask,
  deleteITTask,
  getITTasks,
  getCompletedITTasks,
  getITTaskCalculation,
  getITTask,
} from '../services/it.task.service';
import { applyITExtras, ITValidationError } from '../services/it/systemAdmin';

/** A tracked Feedback post follows its versions (Planned → In progress → Done). Never blocks the save. */
const syncLinkedPost = (taskId: unknown) => {
  import('../services/it/systemAdminService')
    .then((m) => m.onITTaskChanged(String(taskId)))
    .catch((e) => console.error('[system-admin] post sync failed', e));
};

const isSuperUser = (user: any): boolean => {
  return user?.userRole === 'Super' ||
    user?.userRole === 'Super Developer' ||
    user?.role === 'super-admin';
};

export const createITTaskController = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!isSuperUser(user)) {
      res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
      return;
    }

    try {
      applyITExtras(req.body);
    } catch (e) {
      if (e instanceof ITValidationError) {
        res.status(400).json({ message: e.message });
        return;
      }
      throw e;
    }
    if (req.body.taskStatus === 'Completed') req.body.completedAt = new Date();
    const { recordOwnerId } = req.body;
    const task = await createITTask(req.body, recordOwnerId);

    if (task === "User not exist") {
      res.status(400).json({ message: "User not exist" });
    } else if (task === "Employee can't work more than 9 hours in a day") {
      res.status(409).json({
        message: "One or more employees would exceed the 9-hour daily work limit",
      });
    } else if (typeof task === "string" && task.startsWith("Employee")) {
      res.status(409).json({
        message: task,
        error: "WORKLOG_INSUFFICIENT_HOURS",
      });
    } else if (task === "Error creating task") {
      res.status(400).json({ message: "Error creating task" });
    } else {
      res.status(201).json({ message: "Task created successfully", id: task });
      if (req.body.sourcePostId) syncLinkedPost(task);
    }
  } catch (error) {
    console.error("Error in creating IT task:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const updateITTaskController = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!isSuperUser(user)) {
      res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
      return;
    }

    try {
      applyITExtras(req.body);
    } catch (e) {
      if (e instanceof ITValidationError) {
        res.status(400).json({ message: e.message });
        return;
      }
      throw e;
    }
    const taskId = req.body._id;
    if (taskId) {
      const existingTask = await ITTask.findById(taskId).select('taskStatus').lean();
      const isCompleted = existingTask?.taskStatus === 'Completed';
      if (req.body.taskStatus !== undefined) {
        if (req.body.taskStatus === 'Completed' && !isCompleted) req.body.completedAt = new Date();
        else if (req.body.taskStatus !== 'Completed' && isCompleted) req.body.completedAt = null;
      }
      if (isCompleted && !canManageCompletedTasks(user)) {
        res.status(403).json({
          message: 'This task is completed and locked. You do not have permission to edit it.',
          errorType: 'COMPLETED_TASK_LOCKED',
        });
        return;
      }
    }

    const task = await updateITTask(req.body, user?._id?.toString());

    if (typeof task === "string") {
      res.status(400).json({ message: task });
    } else {
      res.status(200).json({ message: "Task updated successfully", id: task._id });
      if ((task as any).sourcePostId) syncLinkedPost(task._id);
    }
  } catch (error) {
    console.error("Error in updating IT task:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const deleteITTaskController = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!isSuperUser(user)) {
      res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
      return;
    }

    const rawId = req.body?.id ?? req.body?._id ?? req.query?.id;
    const id = typeof rawId === "string" ? rawId.trim() : rawId?.toString?.()?.trim?.();

    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      res.status(400).json({ message: "Valid task id is required" });
      return;
    }

    const existingTask: any = await ITTask.findById(id).select('taskStatus sourcePostId').lean();
    if (!existingTask) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const isCompleted = existingTask.taskStatus === 'Completed';
    if (isCompleted && !canManageCompletedTasks(user)) {
      res.status(403).json({
        message: 'This task is completed and locked. You do not have permission to delete it.',
        errorType: 'COMPLETED_TASK_LOCKED',
      });
      return;
    }

    const result = await deleteITTask(id, user?._id?.toString());

    if (typeof result === "string") {
      res.status(400).json({ message: result });
    } else {
      res.status(200).json(result);
      if (existingTask.sourcePostId) {
        import('../services/it/systemAdminService')
          .then((m) => m.syncPostFromVersions(String(existingTask.sourcePostId)))
          .catch((e) => console.error('[system-admin] post sync failed', e));
      }
    }
  } catch (error) {
    console.error("Error in deleting IT task:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getITTasksController = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!isSuperUser(user)) {
      res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
      return;
    }

    const result = await getITTasks();
    if (result === "No data") {
      res.status(200).json({ tasks: [], noOfRecord: 0 });
    } else if (typeof result === "string") {
      res.status(400).json({ message: result });
    } else {
      res.status(200).json(result);
    }
  } catch (error) {
    console.error("Error in getting IT tasks:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getCompletedITTasksController = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!isSuperUser(user)) {
      res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
      return;
    }

    const tasks = await getCompletedITTasks();
    if (tasks.message === "Error getting tasks") {
      res.status(404).json({ message: "Error getting tasks" });
    } else if (tasks.message === "No data Found") {
      res.status(200).json({ tasks: [], noOfRecord: 0 });
    } else {
      res.status(200).json(tasks);
    }
  } catch (error) {
    console.error("Error in completed IT tasks:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getITTaskCalculationController = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!isSuperUser(user)) {
      res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
      return;
    }

    const calculation = await getITTaskCalculation(req.body);
    res.status(200).send(calculation);
  } catch (error) {
    console.error("Error in IT task calculation:", error);
    res.status(500).send({ message: "Something went wrong while calculating" });
  }
};

export const getITTaskByIdController = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!isSuperUser(user)) {
      res.status(403).json({ message: 'Access Denied: Only Super Admin/Developer can perform this action' });
      return;
    }

    const { id } = req.params;
    const task = await getITTask(id);

    if (task === "Invalid task ID") {
      res.status(400).json({ message: "Invalid task ID" });
    } else if (task === "Task not found") {
      res.status(404).json({ message: "Task not found" });
    } else if (typeof task === "string") {
      res.status(400).json({ message: task });
    } else {
      res.status(200).json(task);
    }
  } catch (error) {
    console.error("Error in getITTaskByIdController:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
