import { Request, Response } from 'express';
import Task from '../models/taskModel/task.model';

import {
    createTask,
    deleteLiveTask,
    editTask,
    getAllTasks,
    getCompletedTask,
    COMPLETED_PERIOD_CAP,
    getTaskScheduleMetricsForRange,
    getRecentTaskTeam,
    getTaskByDay,
    getTaskById,
    getUserRecentTasks,
    getUserTasks,
    getUserTaskStats,
    updateTaskQuickLinks,
    addTaskComment,
    getTaskComments,
    getDistinctMaterials,
    deleteTaskComment,
} from '../services/taskServices';
import { canManageCompletedTasks } from '../utils/completedTaskAccess';

/**
 * Checks if task is completed (delivered) and if so, whether the caller may manage it.
 * Only nitin.chalke@stepron.com and it@stepron.com are allowed.
 */
async function checkCompletedTaskAccess(taskId: string, user: any): Promise<{ allowed: boolean; isCompleted: boolean }> {
    const task = await Task.findById(taskId).select('isTaskDelivered draftingStatus').lean();
    if (!task) return { allowed: true, isCompleted: false }; // Let the service handle "not found"

    const isCompleted = (task as any).isTaskDelivered === true
        || (task as any).draftingStatus === 'Completed'
        || (task as any).draftingStatus === 'Delivered';

    if (!isCompleted) return { allowed: true, isCompleted: false };

    const allowed = canManageCompletedTasks(user);
    return { allowed, isCompleted: true };
}


export const createTaskController = async (req: Request, res: Response) => {
    try {
        console.log('📥 createTaskController called with body:', JSON.stringify(req.body, null, 2).substring(0, 500));

        const result = await createTask(req.body, (req as any).user);

        console.log('📤 createTask result:', typeof result === 'string' ? result : `Task ID: ${result}`);

        if (result === "Error creating task") {
            console.error('❌ createTask returned generic error');
            res.status(500).json({ message: "Error creating task" });
        }
        // ✅ Check for hours-related errors (all variations)
        else if (
            typeof result === "string" &&
            (result.includes("can't work more than 9 hours") ||
                result.includes("Exceeds by") ||
                result.includes("only has") ||
                result.includes("hours available") ||
                result.includes("short by"))
        ) {
            res.status(409).json({
                message: result,
                errorType: "HOURS_EXCEEDED",
            });
        } else if (typeof result === "string" && result !== "Error creating task") {
            // Handle other string error messages  
            console.error('❌ createTask returned error string:', result);
            res.status(400).json({ message: result });
        } else {
            res
                .status(201)
                .json({ message: "Task created successfully", id: result });
        }
    } catch (error: any) {
        console.error("❌ Error in creating task controller:", error);
        console.error("   Error Name:", error?.name);
        console.error("   Error Message:", error?.message);
        console.error("   Error Stack:", error?.stack?.substring(0, 500));
        res.status(500).json({
            message: "Internal server error",
            error: error?.message || 'Unknown error',
            details: process.env.NODE_ENV === 'development' ? error?.stack : undefined
        });
    }
};

export const getTodaysTaskController = async (req: Request, res: Response) => {
    try {
        const { date } = req.body;
        const taskByDay = await getTaskByDay(date);
        if (taskByDay === "Error fetching tasks") {
            res.status(400).json({ message: taskByDay });
        }
        res.status(200).json(taskByDay);
    } catch { }
};

export const updateTaskController = async (req: Request, res: Response) => {
    try {
        if (!req.body._id) {
            res.status(400).json({ message: "Task id is missing" });
        } else {
            // 🔒 Gate: Only whitelisted users can edit completed/delivered tasks
            const { allowed, isCompleted } = await checkCompletedTaskAccess(req.body._id, (req as any).user);
            if (!allowed && isCompleted) {
                return res.status(403).json({
                    message: "This task is completed and locked. You do not have permission to edit it.",
                    errorType: "COMPLETED_TASK_LOCKED"
                });
            }

            const result: any = await editTask(req.body._id, req.body, (req as any).user);

            // 📋 Task Review Form gate (required / invalid / not allowed to complete)
            if (result && typeof result === "object" && result.reviewError) {
                return res.status(result.status || 400).json({
                    message: result.message,
                    errorType: result.reviewError,
                    fields: result.fields,
                });
            }

            if (result === "Some fields are missing") {
                res.status(400).json({ message: "Some fields are missing" });
            } else if (result === "Error editing task" || result === "Task not found") {
                res.status(404).json({ message: result });
            } else if (result === "Id must be of 24 character") {
                res.status(400).json({ message: "Task id must be of 24 character" });
            } else if (result === "Error updating employee work logs") {
                res.status(500).json({ message: "Failed to update employee work logs" });
            }
            // ✅ Check for hours-related errors (all variations)
            else if (
                typeof result === "string" &&
                (result.includes("can't work more than 9 hours") ||
                    result.includes("Exceeds by") ||
                    result.includes("only has") ||
                    result.includes("hours available") ||
                    result.includes("short by"))
            ) {
                res.status(409).json({
                    message: result,
                    errorType: "HOURS_EXCEEDED",
                });
            }
            // 🔒 Completed task lock
            else if (typeof result === "string" && result.startsWith("COMPLETED_TASK_LOCKED")) {
                res.status(403).json({
                    message: "This task is completed and locked. You do not have permission to edit it.",
                    errorType: "COMPLETED_TASK_LOCKED"
                });
            } else if (typeof result === "string" && !/^[0-9a-fA-F]{24}$/.test(result)) {
                // Any other string is an unhandled error message, NOT a 24-char ObjectId
                res.status(400).json({ message: result });
            } else {
                res
                    .status(200)
                    .json({ message: "Task updated successfully", id: result });
            }
        }
    } catch (error) {
        console.error("Error in updating task:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getAllTasksController = async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 100;
        const search = (req.query.search as string) || "";
        const quickFilter = (req.query.quickFilter as string) || "all";
        const result = await getAllTasks(page, limit, search, (req as any).user, quickFilter);
        
        if (typeof result === "string") {
            if (result === "Error fetching tasks") {
                return res.status(500).json({ message: "Error fetching tasks" });
            }
            return res.status(404).json({ message: result });
        }
        
        // At this point result is the pagination object
        if (result.tasks && result.tasks.length === 0) {
            return res.status(200).json(result);
        }
        
        return res.status(200).json(result);
    } catch (error) {
        console.error("Error in getAllTasksController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getTaskByIdController = async (req: Request, res: Response) => {
    const { id } = req.params;
    try {
        if (id === "all" || id === "All") {
            const page = parseInt(req.query.page as string) || 1;
            const limit = parseInt(req.query.limit as string) || 100;
            const search = (req.query.search as string) || "";
            const quickFilter = (req.query.quickFilter as string) || "all";
            const result = await getAllTasks(page, limit, search, (req as any).user, quickFilter);
            
            if (typeof result === "string") {
                if (result === "Error fetching tasks") {
                    return res.status(500).json({ message: "Error fetching tasks" });
                }
                return res.status(404).json({ message: result });
            }
            
            if (result.tasks && result.tasks.length === 0) {
                return res.status(200).json(result);
            }
            
            return res.status(200).json(result);
        } else {
            const result = await getTaskById(id);
            if (typeof result === "string") {
                return res.status(400).json({ message: result });
            }
            
            return res.status(200).json(result);
        }
    } catch (error) {
        console.error("Error in getTaskByIdController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getCompletedTaskController = async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const requestedLimit = parseInt(req.query.limit as string) || 100;
        const limit = Math.min(Math.max(requestedLimit, 1), 1000);
        const startDate = typeof req.query.startDate === "string" ? req.query.startDate : undefined;
        const endDate = typeof req.query.endDate === "string" ? req.query.endDate : undefined;
        const search = typeof req.query.search === "string" ? req.query.search : "";
        // Gantt: all completed tasks worked on (or completed/assigned) in a period — not paged.
        const workFrom = typeof req.query.workFrom === "string" ? req.query.workFrom : "";
        const workTo = typeof req.query.workTo === "string" ? req.query.workTo : "";
        const work = workFrom && workTo ? { from: workFrom, to: workTo } : null;

        const result = await getCompletedTask(page, work ? COMPLETED_PERIOD_CAP : limit, startDate, endDate, search, (req as any).user, work);
        
        if (typeof result === "string") {
            // Keep task schedule resilient even if completed aggregation fails.
            // Frontend can still render active tasks and user can continue working.
            console.error("Completed task fetch returned error state:", result);
            return res.status(200).json({
                tasks: [],
                noOfRecord: 0,
                totalCount: 0,
                page,
                limit,
                totalPages: 0,
                hasMore: false,
                message: result,
            });
        }
        
        if (result.tasks && result.tasks.length === 0) {
            return res.status(200).json({
                tasks: [],
                noOfRecord: 0,
                totalCount: result.totalCount || 0,
                page: result.page || page,
                limit: result.limit || limit,
                totalPages: 0,
                hasMore: false,
            });
        }
        
        return res.status(200).json(result);
    } catch (error) {
        console.error("Error in getCompletedTaskController:", error);
        res.status(200).json({
            tasks: [],
            noOfRecord: 0,
            totalCount: 0,
            page: parseInt(req.query.page as string) || 1,
            limit: Math.min(Math.max(parseInt(req.query.limit as string) || 100, 1), 1000),
            totalPages: 0,
            hasMore: false,
            message: "Completed tasks temporarily unavailable",
        });
    }
};

export const getTaskScheduleMetricsForRangeController = async (req: Request, res: Response) => {
    try {
        const { startDate, endDate } = req.body as { startDate?: string; endDate?: string };

        if (!startDate || !endDate) {
            res.status(400).json({ message: "startDate and endDate are required" });
            return;
        }

        const metrics = await getTaskScheduleMetricsForRange(startDate, endDate, (req as any).user);
        if (!metrics) {
            res.status(500).json({ message: "Error fetching task schedule metrics" });
            return;
        }

        res.status(200).json({ message: "Task schedule metrics fetched successfully", metrics });
    } catch (error: any) {
        console.error("Error in getTaskScheduleMetricsForRangeController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const deleteTaskController = async (req: Request, res: Response) => {
    try {
        if (req.body.id) {
            // 🔒 Gate: Only whitelisted users can delete completed/delivered tasks
            const { allowed, isCompleted } = await checkCompletedTaskAccess(req.body.id, (req as any).user);
            if (!allowed && isCompleted) {
                return res.status(403).json({
                    message: "This task is completed and locked. You do not have permission to delete it.",
                    errorType: "COMPLETED_TASK_LOCKED"
                });
            }

            const task = await deleteLiveTask(req.body.id);
            if (task === "Error deleting task") {
                res.status(400).json({ message: "Error deleting task" });
            } else if (task === "Id must be of 24 characters") {
                res.status(400).json({ message: "Task Id must be of 24 characters" });
            } else if (task === "Task not found") {
                res.status(404).json({ message: "Task not found" });
            } else if (
                task.message ===
                "Task deleted successfully and employees' work logs restored"
            ) {
                res
                    .status(200)
                    .json({ message: "Task removed successfully", id: req.body.id });
            } else {
                res.status(500).json({ message: "Internal server error" });
            }
        } else {
            res.status(400).json({ message: "Task id is missing" });
        }
    } catch (error) {
        console.error("Error in removal of task :", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getRecentTaskTeamController = async (req: Request, res: Response) => {
    const { id } = req.params;
    try {
        if (!id) {
            res.status(400).json({ message: "Task id is missing" });
            return;
        }
        if (id.length !== 24) {
            res.status(400).json({ message: "Id must be of 24 character" });
            return;
        }
        const task = await getRecentTaskTeam(id);
        if (task === "No task found for this project") {
            res.status(400).json({ message: "No task found for this project" });
        } else if (task === "Error fetching recent task team") {
            res.status(204).json({ message: "Error fetching recent task team" });
        } else {
            res.status(200).json(task);
        }
    } catch (error) {
        console.error("Error in fetching of error by get :", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getUserTasksController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.body;

        if (!userId) {
            res.status(400).json({ message: "User ID is required" });
        }

        const tasks = await getUserTasks(userId);

        if (tasks === "No tasks found for this user") {
            res.status(404).json({ message: tasks, tasks: [] });
        } else if (tasks === "Error fetching user tasks") {
            res.status(500).json({ message: "Error fetching user tasks" });
        } else if (tasks === "Id must be of 24 character") {
            res.status(400).json({ message: tasks });
        } else if (tasks === "provided user id is not valid") {
            res.status(400).json({ message: tasks });
        } else {
            res.status(200).json({
                message: "User tasks fetched successfully",
                tasks: tasks,
                count: tasks.length,
            });
        }
    } catch (error) {
        console.error("Error in fetching user tasks:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getUserTaskStatsController = async (req: Request, res: Response) => {
    try {
        const { userId, startDate, endDate } = req.body;

        if (!userId) {
            res.status(400).json({ message: "User ID is required" });
            return;
        }

        const stats = await getUserTaskStats(userId, startDate, endDate);

        if (stats === "Error fetching user task stats") {
            res.status(500).json({ message: "Error fetching user task stats" });
        } else if (stats === "Id must be of 24 character") {
            res.status(400).json({ message: stats });
        } else if (stats === "provided user id is not valid") {
            res.status(400).json({ message: stats });
        } else {
            res.status(200).json({
                message: "User task stats fetched successfully",
                stats: stats,
            });
        }
    } catch (error) {
        console.error("Error in fetching user task stats:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getUserRecentTasksController = async (req: Request, res: Response) => {
    try {
        const { userId, limit = 5 } = req.body;

        if (!userId) {
            res.status(400).json({ message: "User ID is required" });
        }

        // Validate MongoDB ObjectID format
        if (!/^[0-9a-fA-F]{24}$/.test(userId)) {
            res.status(400).json({ message: "Id must be of 24 character" });
        }

        const tasks = await getUserRecentTasks(userId, limit);

        if (tasks === "provided user id is not valid") {
            res.status(400).json({ message: tasks });
        } else if (tasks === "No recent tasks found for this user") {
            res.status(200).json({ message: tasks, tasks: [], count: 0 });
        } else if (tasks === "Error fetching user recent tasks") {
            res.status(500).json({ message: tasks });
        } else {
            res.status(200).json({
                message: "User recent tasks fetched successfully",
                tasks,
                count: tasks.length,
            });
        }
    } catch (error) {
        console.error("Error in fetching user recent tasks:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

import { openFolder } from '../services/systemServices';

/**
 * Controller for employees to update task quick links
 * Endpoint: PATCH /task/quick-links
 */
export const updateTaskQuickLinksController = async (req: Request, res: Response) => {
    try {
        const { taskId, logSheetLink, networkSharePath, queryRfi, projectLogSheet } = req.body;
        const user = (req as any).user;

        if (!taskId) {
            res.status(400).json({ message: "Task ID is required" });
            return;
        }

        if (!user?.userId && !user?._id) {
            res.status(401).json({ message: "User authentication required" });
            return;
        }

        const userId = user.userId || user._id;

        const result = await updateTaskQuickLinks(
            taskId,
            userId,
            {
                logSheetLink,
                networkSharePath,
                queryRfi,
                projectLogSheet,
            },
            user
        );

        if (result.error) {
            if (result.error === "Task not found") {
                res.status(404).json({ message: result.error });
            } else if (result.error === "You are not assigned to this task") {
                res.status(403).json({ message: result.error });
            } else if (result.error === "Invalid task ID") {
                res.status(400).json({ message: result.error });
            } else {
                res.status(500).json({ message: result.error });
            }
            return;
        }

        res.status(200).json({
            message: result.message,
            task: result.task,
            changes: result.changes,
        });
    } catch (error) {
        console.error("Error in updateTaskQuickLinksController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const openFolderController = async (req: Request, res: Response) => {
    console.log("Received openFolder request", req.body);
    try {
        const { path } = req.body;
        console.log("Path to open:", path);
        if (!path) {
            console.log("Path is missing");
            res.status(400).json({ message: "Path is required" });
            return;
        }

        await openFolder(path);
        console.log("Folder request processed successfully");
        res.status(200).json({ message: "Folder opened successfully" });
    } catch (error: any) {
        console.error("Error opening folder (Controller):", error);
        res.status(500).json({ message: error || "Failed to open folder" });
    }
};

/**
 * Controller to add a comment to a task
 * Endpoint: POST /task/:taskId/comment
 * All authenticated users can add comments
 */
export const addTaskCommentController = async (req: Request, res: Response) => {
    try {
        const { taskId } = req.params;
        const { text, mentions = [] } = req.body; // mentions is array of user IDs
        const user = (req as any).user;

        if (!taskId) {
            res.status(400).json({ message: "Task ID is required" });
            return;
        }

        if (!text) {
            res.status(400).json({ message: "Comment text is required" });
            return;
        }

        if (!user?.userId && !user?._id) {
            res.status(401).json({ message: "User authentication required" });
            return;
        }

        const userId = user.userId || user._id;
        const userName = user.firstName
            ? `${user.firstName} ${user.lastName || ""}`.trim()
            : user.userName || "User";
        const userRole = user.role || user.userType || "employee";

        const result = await addTaskComment(taskId, userId, userName, userRole, text, mentions);

        if (result.error) {
            if (result.error === "Task not found") {
                res.status(404).json({ message: result.error });
            } else if (result.error === "Invalid task ID") {
                res.status(400).json({ message: result.error });
            } else {
                res.status(400).json({ message: result.error });
            }
            return;
        }

        res.status(201).json({
            message: result.message,
            comment: result.comment,
            totalComments: result.totalComments,
        });
    } catch (error) {
        console.error("Error in addTaskCommentController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

/**
 * Controller to get all comments for a task
 * Endpoint: GET /task/:taskId/comments
 */
export const getTaskCommentsController = async (req: Request, res: Response) => {
    try {
        const { taskId } = req.params;

        if (!taskId) {
            res.status(400).json({ message: "Task ID is required" });
            return;
        }

        const result = await getTaskComments(taskId);

        if (result.error) {
            if (result.error === "Task not found") {
                res.status(404).json({ message: result.error });
            } else {
                res.status(400).json({ message: result.error });
            }
            return;
        }

        res.status(200).json({
            comments: result.comments,
            totalComments: result.totalComments,
        });
    } catch (error) {
        console.error("Error in getTaskCommentsController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

/**
 * Controller to get all distinct material tags across tasks
 * Endpoint: GET /task/materials/distinct
 */
export const getDistinctMaterialsController = async (req: Request, res: Response) => {
    try {
        const materials = await getDistinctMaterials();
        res.status(200).json({ materials });
    } catch (error) {
        console.error("Error in getDistinctMaterialsController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

/**
 * Controller to delete a comment from a task
 * Endpoint: DELETE /task/:taskId/comment/:commentId
 */
export const deleteTaskCommentController = async (req: Request, res: Response) => {
    try {
        const { taskId, commentId } = req.params;
        const currentUser = (req as any).user;

        if (!taskId || !commentId) {
            res.status(400).json({ message: "Task ID and Comment ID are required" });
            return;
        }

        const result = await deleteTaskComment(taskId, commentId, currentUser);

        if (result.error) {
            if (result.error.includes("Unauthorized")) {
                res.status(403).json({ message: result.error });
            } else if (result.error === "Task not found" || result.error === "Comment not found") {
                res.status(404).json({ message: result.error });
            } else {
                res.status(400).json({ message: result.error });
            }
            return;
        }

        res.status(200).json(result);
    } catch (error) {
        console.error("Error in deleteTaskCommentController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

/**
 * Controller to get employees for @mention autocomplete
 * Endpoint: GET /employee/mentions
 * Returns slim employee list for quick autocomplete
 */
export const getEmployeeMentionsController = async (req: Request, res: Response) => {
    try {
        const mongoose = require('mongoose');
        const Employee = mongoose.model('employees');

        // Get active employees with minimal fields for autocomplete
        const employees = await Employee.find(
            { isActive: { $ne: false } }, // Only active employees
            {
                _id: 1,
                firstName: 1,
                lastName: 1,
                name: 1,
                designation: 1,
                role: 1,
                color: 1,
                initial: 1
            }
        )
            .sort({ firstName: 1, lastName: 1 })
            .limit(100) // Limit for performance
            .lean();

        // Format response with name field
        const formattedEmployees = employees.map((emp: any) => ({
            _id: emp._id,
            name: emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
            firstName: emp.firstName,
            lastName: emp.lastName,
            designation: emp.designation,
            role: emp.role,
            color: emp.color,
            initial: emp.initial || (emp.firstName?.charAt(0) || '').toUpperCase()
        }));

        res.status(200).json({
            employees: formattedEmployees,
            count: formattedEmployees.length
        });
    } catch (error) {
        console.error("Error in getEmployeeMentionsController:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

/**
 * Controller to get employee error synopsis for dashboard
 * Endpoint: GET /employee/error-synopsis?period=month
 * Returns aggregated error analytics for the authenticated employee
 */
export const getEmployeeErrorSynopsisController = async (req: Request, res: Response) => {
    try {
        // Get employee ID from authenticated user
        const employeeId = (req as any).user?._id || (req as any).user?.id;

        if (!employeeId) {
            res.status(401).json({ message: "Authentication required" });
            return;
        }

        // Get period from query params (default: month)
        const period = (req.query.period as 'day' | 'week' | 'month' | 'quarter' | 'year') || 'month';

        // Validate period
        const validPeriods = ['day', 'week', 'month', 'quarter', 'year'];
        if (!validPeriods.includes(period)) {
            res.status(400).json({ message: "Invalid period. Must be: day, week, month, quarter, or year" });
            return;
        }

        // Import and call the service
        const { getEmployeeErrorSynopsis } = require('../services/taskServices');
        const result = await getEmployeeErrorSynopsis(employeeId.toString(), period);

        if (result.error) {
            res.status(400).json({ message: result.error });
            return;
        }

        res.status(200).json(result);
    } catch (error) {
        console.error("Error in getEmployeeErrorSynopsisController:", error);
        res.status(500).json({ message: "Internal server error" });
    }

};

export const suggestRevisionNumberController = async (req: Request, res: Response): Promise<void> => {
    try {
        const { projectId, teams, orderType } = req.body;

        if (!projectId || !teams || !orderType) {
            res.status(400).json({ message: "projectId, teams, and orderType are required." });
            return;
        }

        const { suggestRevisionNumber } = require('../services/taskServices');
        const suggestedRev = await suggestRevisionNumber({ projectId, teams, orderType });

        res.status(200).json({ suggestedRevisionNumber: suggestedRev });
    } catch (error: any) {
        console.error("❌ Error in suggestRevisionNumberController:", error);
        res.status(500).json({ message: "Internal server error", error: error?.message });
    }
};

export const checkRevisionNumberAvailabilityController = async (req: Request, res: Response): Promise<void> => {
    try {
        const { projectId, teams, orderType, revisionNumber } = req.body;

        if (!projectId || !teams || !orderType || !revisionNumber) {
            res.status(400).json({ message: "projectId, teams, orderType, and revisionNumber are required." });
            return;
        }

        const { checkRevisionNumberExists } = require('../services/taskServices');
        const exists = await checkRevisionNumberExists({
            projectId,
            teams,
            orderType,
            revisionNumber: Number(revisionNumber),
        });

        res.status(200).json({ exists });
    } catch (error: any) {
        console.error("❌ Error in checkRevisionNumberAvailabilityController:", error);
        res.status(500).json({ message: "Internal server error", error: error?.message });
    }
};
