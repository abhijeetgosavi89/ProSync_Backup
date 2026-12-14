import Employee from "../models/employeeModel/employee.model";
import { projectKindOf, tagProjectKind } from "./it.project.service";
import ITTask from "../models/taskModel/it.task.model";
import { updateEmployeeWorkLogs } from "./developmentTaskServices";
import { invalidateTaskCountCaches } from "./taskServices";
import WebSocketService from "../utils/webSocket";
import moment from "moment";
import mongoose from "mongoose";

export const createITTask = async (
  taskData: any,
  recordOwnerId: any
) => {
  try {
    const checkUser = await Employee.findById(recordOwnerId);
    if (!checkUser) {
      return "User not exist";
    }

    // Validate worklog availability
    const res = await updateEmployeeWorkLogs(taskData.employee, "create", null, "it");

    if (res !== "Worklog updated successfully") {
      console.log("❌ Worklog validation failed:", res);
      return res;
    }

    // Create task
    const task = new ITTask({
      ...taskData,
      createdAt: new Date(),
      modifiedAt: new Date(),
    });

    if (taskData.employee && taskData.employee.length > 0) {
      task.employee = taskData.employee;
      task.markModified("employee");
    }

    await task.save();

    if (!task || !task._id) {
      await rollbackEmployeeWorkLogs(taskData.employee);
      return "Error creating task";
    }

    console.log("✅ IT task created successfully:", task._id);

    await invalidateTaskCountCaches();

    // Broadcast live task event
    WebSocketService.broadcastTaskEvent(
      'task_created',
      { ...(task.toObject ? task.toObject() : task), projectKind: await projectKindOf((task as any).projectId) },
      recordOwnerId?.toString()
    );

    return task._id;
  } catch (error) {
    console.error("Error creating IT task:", error);
    try {
      await rollbackEmployeeWorkLogs(taskData.employee);
    } catch (rollbackError) {
      console.error("Error rolling back worklog:", rollbackError);
    }
    return "Error creating task";
  }
};

export const updateITTask = async (taskData: any, triggeredByUserId?: string) => {
  try {
    if (!taskData._id) {
      return "Task ID is required";
    } else if (taskData._id.length !== 24) {
      return "Invalid Task ID";
    }

    // Validate worklog before updating
    const res = await updateEmployeeWorkLogs(
      taskData.employee,
      "update",
      taskData._id,
      "it"
    );

    if (res !== "Worklog updated successfully") {
      console.log("❌ Worklog validation failed:", res);
      return res;
    }

    // Update the task
    const task = await ITTask.findByIdAndUpdate(
      taskData._id,
      {
        ...taskData,
        modifiedAt: new Date(),
      },
      { new: true }
    );

    if (!task) {
      return "Error updating task";
    }

    console.log("✅ IT task updated successfully:", task._id);

    await invalidateTaskCountCaches();

    // Broadcast live task event
    WebSocketService.broadcastTaskEvent(
      'task_updated',
      { ...(task.toObject ? task.toObject() : task), projectKind: await projectKindOf((task as any).projectId) },
      triggeredByUserId || taskData.recordOwnerId?.toString()
    );
    return task;
  } catch (error) {
    console.error("Error updating IT task:", error);
    return "Error updating task";
  }
};

// Rollback function for worklog restoration
const rollbackEmployeeWorkLogs = async (employees: any[]) => {
  try {
    console.log("🔄 Rolling back worklog changes for IT Task...");

    for (const employee of employees) {
      try {
        if (!employee.workLogs || employee.workLogs.length === 0) continue;

        const empData = await Employee.findById(employee._id);
        if (!empData || !empData.workLog) continue;

        const actualWorklog = empData.workLog;

        employee.workLogs.forEach((taskLog: any) => {
          if (!taskLog.date) return;
          const taskDateStr = moment(taskLog.date).tz('Asia/Kolkata').format('YYYY-MM-DD');

          const logIndex = actualWorklog.findIndex((log: any) => {
            if (!log?.date) return false;
            return moment(log.date).tz('Asia/Kolkata').format('YYYY-MM-DD') === taskDateStr;
          });

          if (logIndex !== -1) {
            const currentHours = parseFloat(String(actualWorklog[logIndex].totalHours || 0));
            const restoredHours = Math.min(9, currentHours + (parseFloat(taskLog.hours) || 0));
            actualWorklog[logIndex].totalHours = restoredHours;
          }
        });

        await Employee.updateOne(
          { _id: employee._id },
          {
            $set: {
              workLog: actualWorklog,
              updatedAt: new Date()
            }
          }
        );
        console.log(`✅ Rolled back worklog for employee ${employee._id}`);
      } catch (error) {
        console.error(`❌ Error rolling back for employee ${employee._id}:`, error);
      }
    }
  } catch (error) {
    console.error("❌ Error in rollback function:", error);
  }
};

export const getITTask = async (taskId: string) => {
  try {
    if (!taskId || taskId.length !== 24) {
      return "Invalid task ID";
    }

    const task = await ITTask.findById(taskId);
    if (!task) {
      return "Task not found";
    }
    return task;
  } catch (error) {
    console.error("Error getting IT task:", error);
    return "Error getting task";
  }
};

export const getITTasks = async () => {
  try {
    const tasks = await ITTask.aggregate([
      {
        $match: { taskStatus: { $ne: "Completed" } },
      },
      {
        $group: {
          _id: { projectName: "$projectName" },
          tasks: { $push: "$$ROOT" },
        },
      },
      {
        $project: {
          _id: 0,
          projectName: "$_id.projectName",
          tasks: 1,
        },
      },
      {
        $sort: { projectName: 1 },
      },
    ]);

    if (!tasks || tasks.length === 0) {
      return "No data";
    }

    await tagProjectKind(tasks);
    return { tasks, noOfRecord: tasks.length };
  } catch (error) {
    console.error("Error getting IT tasks:", error);
    return "Error getting IT tasks";
  }
};

export const deleteITTask = async (taskId: string, triggeredByUserId?: string) => {
  try {
    const normalizedTaskId = taskId?.toString?.()?.trim() || "";
    if (normalizedTaskId.length !== 24) {
      return "Id must be of 24 characters";
    }

    const task = await ITTask.findById(normalizedTaskId);
    if (!task) {
      return "Task not found";
    }

    if (task.employee && task.employee.length > 0) {
      for (const taskEmployee of task.employee) {
        try {
          const employee = await Employee.findById(taskEmployee._id);
          if (!employee || !taskEmployee.workLogs?.length || !employee.workLog) continue;

          const actualWorklog = employee.workLog;

          taskEmployee.workLogs.forEach((taskLog: any) => {
            if (!taskLog.date) return;
            const taskDateStr = moment(taskLog.date).tz('Asia/Kolkata').format('YYYY-MM-DD');

            const logIndex = actualWorklog.findIndex((log: any) => {
              if (!log?.date) return false;
              return moment(log.date).tz('Asia/Kolkata').format('YYYY-MM-DD') === taskDateStr;
            });

            if (logIndex !== -1) {
              const currentTotal = parseFloat(String(actualWorklog[logIndex].totalHours || 0));
              const restoredHours = Math.min(9, currentTotal + (parseFloat(taskLog.hours) || 0));
              actualWorklog[logIndex].totalHours = restoredHours;
            }
          });

          await Employee.updateOne(
            { _id: taskEmployee._id },
            {
              $set: {
                workLog: actualWorklog,
                updatedAt: new Date()
              }
            }
          );
        } catch (employeeRestoreError) {
          console.error(
            `Error restoring hours for employee ${taskEmployee._id}:`,
            employeeRestoreError
          );
        }
      }
    }

    const deletedTask = await ITTask.findByIdAndDelete(normalizedTaskId);
    if (!deletedTask) {
      return "Error deleting task";
    }

    await invalidateTaskCountCaches();

    WebSocketService.broadcastTaskEvent(
      'task_deleted',
      { _id: normalizedTaskId, taskName: deletedTask.taskName },
      triggeredByUserId
    );
    return {
      message: "Task deleted successfully and employees' work logs restored",
    };
  } catch (error) {
    console.error("Error deleting IT task:", error);
    return "Error deleting task";
  }
};

export const getCompletedITTasks = async () => {
  try {
    const tasks = await ITTask.aggregate([
      {
        $match: { taskStatus: "Completed" },
      },
      {
        $group: {
          _id: { projectName: "$projectName" },
          tasks: { $push: "$$ROOT" },
        },
      },
      {
        $project: {
          _id: 0,
          projectName: "$_id.projectName",
          tasks: 1,
        },
      },
    ]);

    if (!tasks || tasks.length <= 0) {
      return {
        message: "No data Found",
      };
    } else {
      await tagProjectKind(tasks);
      return {
        noOfRecord: tasks.length,
        tasks,
      };
    }
  } catch (error) {
    console.error("Error getting completed IT tasks:", error);
    return {
      message: "Error getting tasks",
    };
  }
};

export const getITTaskCalculation = async (body: any) => {
  try {
    const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = body;
    let matchCondition: any = {};

    if (startMonth && endMonth) {
      const year = startYear || moment().year();
      const startDate = moment().year(year).month(startMonth - 1).startOf("month").toDate();
      const endDate = moment().year(year).month(endMonth - 1).endOf("month").toDate();
      matchCondition.assignedDate = { $gte: startDate, $lte: endDate };
    } else if (startYear && endYear) {
      const startDate = moment().year(startYear).startOf("year").toDate();
      const endDate = moment().year(endYear).endOf("year").toDate();
      matchCondition.assignedDate = { $gte: startDate, $lte: endDate };
    } else if (startWeek && endWeek) {
      const year = startYear || moment().year();
      const startDate = moment().year(year).week(startWeek).startOf("week").toDate();
      const endDate = moment().year(year).week(endWeek).endOf("week").toDate();
      matchCondition.assignedDate = { $gte: startDate, $lte: endDate };
    }

    const calculation = await ITTask.aggregate([
      ...(Object.keys(matchCondition).length > 0 ? [{ $match: matchCondition }] : []),
      { $unwind: "$employee" },
      { $unwind: "$employee.workLogs" },
      {
        $facet: {
          totalHoursByDate: [
            {
              $group: {
                _id: {
                  date: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$employee.workLogs.date",
                      timezone: "Asia/Kolkata",
                    },
                  },
                },
                totalDraftingHours: { $sum: "$employee.workLogs.hours" },
              },
            },
            {
              $project: {
                _id: 0,
                date: "$_id.date",
                totalDraftingHours: 1,
              },
            },
            { $sort: { date: 1 } },
          ],
        },
      },
    ]);

    return {
      message: "IT data retrieved successfully",
      calculation,
    };
  } catch (error) {
    console.error("Error getting IT task calculations:", error);
    return {
      message: "Something went wrong while getting calculation",
    };
  }
};
