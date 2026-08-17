import { Request, Response } from 'express';
import {
    createTrainingTask,
    deleteTrainingTask,
    getCompletedTrainingTask,
    getTrainingTask,
    getTrainingTaskCalculation,
    getTrainingTasks,
    updateTrainingTask,
} from '../services/trainingTaskService';

export const createTrainingTaskController = async (req: Request, res: Response) => {
    try {
        const task = await createTrainingTask(req.body);

        // ✅ Handle task creation error
        if (task === "Error creating task") {
            res.status(400).json({ message: "Error creating task" });
        }

        // ✅ Handle general worklog error
        else if (task === "Employee can't work more than 9 hours in a day") {
            res.status(409).json({
                message:
                    "One or more employees would exceed the 9-hour daily work limit",
            });
        }

        // ✅ Handle specific employee shortage errors (from updateEmployeeWorkLogs)
        else if (typeof task === "string" && task.startsWith("Employee")) {
            res.status(409).json({
                message: task,
                error: "WORKLOG_INSUFFICIENT_HOURS",
            });
        }

        // ✅ Handle validation errors
        else if (task === "Id must be of 24 character") {
            res.status(400).json({ message: task });
        } else if (task === "provided project id is not valid") {
            res.status(400).json({ message: task });
        } else if (task === "provided employee id is not valid") {
            res.status(400).json({ message: task });
        } else if (task === "provided client id is not valid") {
            res.status(400).json({ message: task });
        } else if (task === "provided error id is not valid") {
            res.status(400).json({ message: task });
        } else {
            // ✅ Success response
            res.status(201).json({
                message: "Task added successfully",
                taskId: task,
            });
        }
    } catch (error) {
        console.error("Error in adding training task:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Get all training tasks (without ID parameter)
export const getAllTrainingTasksController = async (req: Request, res: Response) => {
    try {
        const tasks = await getTrainingTasks();
        if (tasks === "Error getting tasks") {
            res.status(500).json({ message: "Error getting tasks" });
        } else if (tasks.noOfRecord && tasks.noOfRecord > 0) {
            res.status(200).json(tasks);
        } else {
            res.status(200).json({ tasks: [], noOfRecord: 0 });
        }
    } catch (error) {
        console.error("Error in fetching all training tasks:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateTrainingTaskController = async (req: Request, res: Response) => {
    try {
        if (!req.body._id) {
            res.status(400).json({ message: "Task id is missing" });
        } else {
            const task = await updateTrainingTask(req.body);

            // ✅ Handle task validation errors
            if (task === "Task ID is required") {
                res.status(400).json({ message: "Task ID is required" });
            } else if (task === "Invalid Task ID") {
                res.status(400).json({ message: "Task id must be of 24 character" });
            } else if (task === "Error updating task") {
                res.status(400).json({ message: "Error updating task" });
            }

            // ✅ Handle general worklog error
            else if (task === "Employee can't work more than 9 hours in a day") {
                res.status(409).json({
                    message:
                        "One or more employees would exceed the 9-hour daily work limit",
                });
            }

            // ✅ Handle specific employee shortage errors
            else if (typeof task === "string" && task.startsWith("Employee")) {
                res.status(409).json({
                    message: task,
                    error: "WORKLOG_INSUFFICIENT_HOURS",
                });
            } else {
                // ✅ Success response
                res.status(200).json({
                    message: "Task updated successfully",
                    id: task,
                });
            }
        }
    } catch (error) {
        console.error("Error in updating training task:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getTrainingTaskByIdController = async (req: Request, res: Response) => {
    const { id } = req.params;
    try {
        if (id === "all" || id === "All") {
            const tasks = await getTrainingTasks();
            if (tasks === "Error getting tasks") {
                res.status(404).json({ message: "Error getting tasks" });
            } else if (tasks.noOfRecord) {
                res.status(200).json(tasks);
            } else {
                res.status(204).json({ message: "No data" });
            }
        } else {
            const task = await getTrainingTask(id);
            if (task === "Error getting task") {
                res.status(404).json({ message: "Error getting task" });
            } else {
                res.status(200).json(task);
            }
        }
    } catch (error) {
        console.error("Error in fetching task :", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const deleteTrainingTaskController = async (req: Request, res: Response) => {
    try {
        if (req.body.id) {
            const task = await deleteTrainingTask(req.body.id);
            if (task === "Error deleting task") {
                res.status(400).json({ message: "Error deleting task" });
            } else if (task === "Id must be of 24 characters") {
                res.status(400).json({ message: "Task Id must be of 24 characters" });
            } else if (task === "Task not found") {
                res.status(404).json({ message: "Task not found" });
            } else if (task === "Employees not found for this task") {
                res.status(200).json({
                    message: "Employee not found for this task",
                    id: req.body.id,
                });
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

export const getTrainingTaskCalculationController = async (req: Request, res: Response) => {
    try {
        const calculation = await getTrainingTaskCalculation(req.body);
        if (calculation.message === "No data Found") {
            res.status(204).send({ message: calculation.message });
        } else if (
            calculation.message ===
            "Something went wrong while Getting Calculation task"
        ) {
            res.status(500).send({ message: calculation.message });
        } else if (calculation.noOfRecords) {
            res.status(200).send(calculation);
        } else {
            res
                .status(500)
                .send({ message: "Something went wrong while calculating" });
        }
    } catch (error) {
        console.log(
            "Something went wrong in calculation Developement API ::",
            error
        );
        res
            .status(500)
            .send({ message: "Something went wrong while calculating" });
    }
};

export const getCompletedTrainingTaskController = async (req: Request, res: Response) => {
    try {
        const tasks = await getCompletedTrainingTask();
        if (tasks === "Error getting tasks") {
            res.status(404).json({ message: "Error getting tasks" });
        } else if (tasks === "No Task Found") {
            res.status(204).json({ message: "No Task Found" });
        } else if (tasks.noOfRecord) {
            res.status(200).json(tasks);
        } else {
            res.status(204).json({ message: "No data" });
        }
    } catch (error) {
        console.error("Error in fetching task :", error);
        res.status(500).json({ message: "Internal server error" });
    }
};
