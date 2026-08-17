import { Request, Response } from 'express';
import {
    checkDevelopementEmployeeWorkHours,
    createDevelopementTask,
    getCompletedDevelopmentTask,
    getDevelomentTaskCalculation,
} from '../services/developmentTaskServices';

export const createDevelopmentTaskController = async (req: Request, res: Response) => {
    try {
        const { recordOwnerId } = req.body;
        const task = await createDevelopementTask(req.body, recordOwnerId);

        // ✅ Handle user validation
        if (task === "User not exist") {
            res.status(400).json({ message: "User not exist" });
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

        // ✅ Handle task creation error
        else if (task === "Error creating task") {
            res.status(400).json({ message: "Error creating task" });
        }

        // ✅ Handle validation errors
        else if (task === "Id must be of 24 character") {
            res.status(400).json({ message: task });
        } else if (task === "provided project id is not valid") {
            res.status(400).json({ message: task });
        } else if (task === "provided employee id is not valid") {
            res.status(400).json({ message: task });
        } else {
            res
                .status(201)
                .json({ message: "Task created successfully", id: task });
        }
    } catch (error) {
        console.error("Error in creating development task:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getDevelopmentTaskCalculationController = async (req: Request, res: Response) => {
    try {
        const calculation = await getDevelomentTaskCalculation(req.body);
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

export const checkDevelopmentEmployeeHoursController = async (req: Request, res: Response) => {
    try {
        const calculation = await checkDevelopementEmployeeWorkHours(req.body);
        res.status(200).send(calculation);
    } catch (error) {
        console.log(
            "Something went wrong in calculation Developement API ::",
            error
        );
        res
            .status(500)
            .send({ message: "Something went wrong while Getting Work Hours" });
    }
};

export const getCompletedDevelopmentTaskController = async (req: Request, res: Response) => {
    try {
        const tasks = await getCompletedDevelopmentTask();
        if (tasks.message === "Error getting tasks") {
            res.status(404).json({ message: "Error getting tasks" });
        } else if (tasks.message === "No data Found") {
            res.status(204).json({ message: "No data Found" });
        } else if (tasks.noOfRecord) {
            res.status(200).json(tasks);
        } else {
            res.status(500).json({ message: "Internal server error" });
        }
    } catch (error) {
        console.error("Error in fetching of error by get :", error);
        res.status(500).json({ message: "Internal server error" });
    }
};
