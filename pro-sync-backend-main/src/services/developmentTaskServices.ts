import Employee from "../models/employeeModel/employee.model";
import DevelopementTask from "../models/taskModel/developement.task.model";
import { editUser } from "./userService";
import WebSocketService from "../utils/webSocket";
// import { createNotification } from "./backup-notificationService";
import moment from "moment";
import Task from "../models/taskModel/task.model";
import { createSystemNotification } from "./notification.service";
import mongoose from "mongoose";
import { sendTaskAssignmentPushNotifications, sendTaskUpdatePushNotification } from "../controller/notification.controller";

export const createDevelopementTask = async (
  taskData: any,
  recordOwnerId: any
) => {
  try {
    const checkUser = await Employee.findById(recordOwnerId);
    if (!checkUser) {
      return "User not exist";
    }

    // ✅ STEP 1: Validate worklog availability FIRST
    const res = await updateEmployeeWorkLogs(taskData.employee, "create");

    if (res !== "Worklog updated successfully") {
      console.log("❌ Worklog validation failed:", res);
      return res;
    }

    // ✅ STEP 2: Create task only if worklog validation passed
    const task = new DevelopementTask({
      ...taskData,
      createdAt: new Date(),
      modifiedAt: new Date(),
    });

    // ✅ Mark employee array as modified (if needed)
    if (taskData.employee && taskData.employee.length > 0) {
      task.employee = taskData.employee;
      task.markModified("employee");
    }

    await task.save();

    if (!task || !task._id) {
      // Rollback worklog on failure
      await rollbackEmployeeWorkLogs(taskData.employee);
      return "Error creating task";
    }

    console.log("✅ Development task created successfully:", task._id);

    // ✅ STEP 3: Extract task ID
    const taskId = String(task._id);

    // ✅ STEP 4: Send notifications (both system and push)
    if (taskData.employee && Array.isArray(taskData.employee)) {
      const employeeIds = taskData.employee.map((emp: any) => emp._id);

      // Send system notifications (in-app)
      taskData.employee.forEach((emp: any) => {
        createSystemNotification({
          employeeId: emp._id,
          title: "New Development Task Assignment",
          description: `You are scheduled on ${taskData.projectName}`,
          type: "task",
          priority: taskData.priority === "urgent" ? "urgent" : "medium",
          actionUrl: `development/taskSchedule/${taskId}`,
        });
      });

      // ✅ Send Firebase push notifications (non-blocking)
      sendTaskAssignmentPushNotifications(
        employeeIds,
        taskData.projectName,
        taskData.priority,
        taskId
      ).catch((error: any) => {
        console.error('❌ Error sending push notifications:', error);
      });
    }

    // ✅ Broadcast live task event for real-time UI updates
    WebSocketService.broadcastTaskEvent('task_created', task.toObject ? task.toObject() : task);

    return task._id;
  } catch (error) {
    console.error("Error creating task:", error);
    // Rollback worklog on error
    try {
      await rollbackEmployeeWorkLogs(taskData.employee);
    } catch (rollbackError) {
      console.error("Error rolling back worklog:", rollbackError);
    }
    return "Error creating task";
  }
};

/**
 * Checks an employee's free hours and updates their "hours left" counters for a task save.
 * The counters are recalculated from what is really booked (see ./task/hoursLedger.ts), never patched with deltas:
 *  - every (employee, day) the task touched before or touches now is recalculated — including people removed from it;
 *  - each day is written atomically, so two saves at the same time can't overwrite each other;
 *  - a follow-up recount runs shortly after the save to pick up the stored task and any parallel change.
 * Returns "Worklog updated successfully" or a message the controllers turn into a 400.
 */
export const updateEmployeeWorkLogs = async (
  employees: any[],
  mode: string,
  taskId?: any,
  taskModel?: string,
  skipHoursValidation: boolean = false
) => {
  try {
    const { taskBookings, taskPairs, bookedHours, recomputeCounters, scheduleRecount, findAnyTask, availabilityError } = await import("./task/hoursLedger");
    const payload = Array.isArray(employees) ? employees : [];
    const newHours = taskBookings(payload);
    const previous = mode === "update" && taskId ? await findAnyTask(taskId) : null;
    const prevHours = taskBookings(previous?.employee);
    const pairs = [...taskPairs(payload), ...taskPairs(previous?.employee)];
    const excludeTaskId = mode === "update" ? taskId : undefined;

    if (!skipHoursValidation && newHours.size) {
      const elsewhere = await bookedHours(pairs.map((p) => p.empId), pairs.map((p) => p.day), excludeTaskId);
      const names = new Map<string, string>(payload.map((e: any) => [String(e._id), e.name || `${e.firstName || ""} ${e.lastName || ""}`.trim() || "Employee"]));
      const err = availabilityError(mode, newHours, prevHours, elsewhere, names);
      if (err) return err;
    }

    // Counters = everything booked elsewhere + this task's new hours (people taken off the task count 0 here).
    await recomputeCounters(pairs, { excludeTaskId, hours: newHours });
    scheduleRecount(pairs);
    return "Worklog updated successfully";
  } catch (error) {
    console.error("❌ Error updating employee work logs:", error);
    return "Error updating employee work logs";
  }
};


export const updateDevelopementTask = async (taskData: any) => {
  try {
    if (!taskData._id) {
      return "Task ID is required";
    } else if (taskData._id.length !== 24) {
      return "Invalid Task ID";
    }

    // ✅ Validate worklog before updating
    const res = await updateEmployeeWorkLogs(
      taskData.employee,
      "update",
      taskData._id,
      "development"
    );

    if (res !== "Worklog updated successfully") {
      console.log("❌ Worklog validation failed:", res);
      return res;
    }

    // ✅ Update the task
    const task = await DevelopementTask.findByIdAndUpdate(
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

    console.log("✅ Development task updated successfully:", task._id);

    const taskId = String(task._id);

    // ✅ Send update notifications
    if (taskData.employee && Array.isArray(taskData.employee)) {
      const employeeIds = taskData.employee.map((emp: any) => emp._id);

      // Send system notifications
      taskData.employee.forEach((emp: any) => {
        createSystemNotification({
          employeeId: emp._id,
          title: "Development Task Updated",
          description: `${taskData.projectName} has been modified`,
          type: "task",
          priority: taskData.priority === "urgent" ? "urgent" : "medium",
          actionUrl: `development/taskSchedule/${taskId}`,
        });
      });

      // ✅ Send push notifications for update
      sendTaskUpdatePushNotification(
        employeeIds,
        taskData.projectName,
        'modified',
        taskId
      ).catch((error: any) => {
        console.error('❌ Error sending update push notifications:', error);
      });
    }

    // ✅ Broadcast live task event for real-time UI updates
    WebSocketService.broadcastTaskEvent('task_updated', task.toObject ? task.toObject() : task);
    return task;
  } catch (error) {
    console.error("Error updating task:", error);
    return "Error updating task";
  }
};

// ✅ Rollback function for worklog restoration
const rollbackEmployeeWorkLogs = async (employees: any[]) => {
  try {
    console.log("🔄 Rolling back worklog changes...");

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
            (sum: number, log: any) => sum + (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0),
            0
          );
        }

        // Find today's worklog
        const empData = await Employee.findById(employee._id);
        if (!empData) continue;

        const todayLogIndex = empData.workLog?.findIndex((log: any) => {
          if (!log.date) return false;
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
          return logDateUTC.getTime() === utcToday.getTime();
        });

        if (todayLogIndex !== undefined && todayLogIndex !== -1) {
          const currentHours = parseFloat(String(empData.workLog[todayLogIndex].totalHours || 0));
          const restoredHours = currentHours + totalHours;

          await Employee.updateOne(
            { _id: employee._id },
            {
              $set: {
                [`workLog.${todayLogIndex}.totalHours`]: Math.min(9, restoredHours),
                updatedAt: new Date()
              },
            }
          );
        }

        console.log(`✅ Rolled back worklog for employee ${employee._id}`);
      } catch (error) {
        console.error(`❌ Error rolling back for employee ${employee._id}:`, error);
      }
    }

    console.log("✅ Worklog rollback completed");
  } catch (error) {
    console.error("❌ Error in rollback function:", error);
  }
};

export const getDevelopementTask = async (taskId: string) => {
  try {
    if (!taskId || taskId.length !== 24) {
      return "Invalid task ID";
    }

    const task = await DevelopementTask.findById(taskId);
    if (!task) {
      return "Task not found";
    }
    return task;
  } catch (error) {
    console.error("Error getting task:", error);
    return "Error getting task";
  }
};

export const getDevelopementTasks = async () => {
  try {
    const tasks = await DevelopementTask.aggregate([
      {
        $match: { draftingStatus: { $ne: "Completed" } },
      },
      {
        $group: {
          _id: { clientName: "$clientName" },
          tasks: { $push: "$$ROOT" },
        },
      },
      {
        $project: {
          _id: 0,
          clientName: "$_id.clientName",
          tasks: 1,
        },
      },
      {
        $sort: { clientName: -1 },
      },
    ]);

    if (!tasks || tasks.length === 0) {
      return "No data";
    }

    return { tasks, noOfRecord: tasks.length };
  } catch (error) {
    console.error("Error getting tasks:", error);
    return "Error getting tasks";
  }
};

export const deleteDevelopementTask = async (taskId: string) => {
  try {
    if (!taskId || taskId.length !== 24) {
      return "Invalid task ID";
    }

    const isTask = await DevelopementTask.findById(taskId);
    if (!isTask) {
      return "Task not found";
    }

    const task = await DevelopementTask.findByIdAndDelete(taskId);
    if (!task) {
      return "Error deleting task";
    }
    // Give the hours back on the days they were booked: recalculate those counters from what is still booked.
    try {
      const { recomputeCounters, taskPairs } = await import("./task/hoursLedger");
      await recomputeCounters(taskPairs((isTask.toObject ? isTask.toObject() : isTask).employee));
    } catch (e) {
      console.error("[hoursLedger] recount after delete failed:", e);
    }

    // ✅ Broadcast live task deletion for real-time UI updates
    WebSocketService.broadcastTaskEvent('task_deleted', { _id: taskId });
    return "Task deleted successfully";
  } catch (error) {
    console.error("Error deleting task:", error);
    return "Error deleting task";
  }
};

export const getDevelomentTaskCalculation = async (body: any) => {
  try {
    const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } =
      body;
    let matchCondition: any = {
      isDeleted: false,
    };

    // Add date filtering logic with timezone consideration
    if (startMonth && endMonth) {
      const year = startYear || moment().year();
      const startDate = moment()
        .year(year)
        .month(startMonth - 1)
        .startOf("month")
        .toDate();
      const endDate = moment()
        .year(year)
        .month(endMonth - 1)
        .endOf("month")
        .toDate();
      matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
    } else if (startYear && endYear) {
      const startDate = moment().year(startYear).startOf("year").toDate();
      const endDate = moment().year(endYear).endOf("year").toDate();
      matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
    } else if (startWeek && endWeek) {
      const year = startYear || moment().year();
      const startDate = moment()
        .year(year)
        .week(startWeek)
        .startOf("week")
        .toDate();
      const endDate = moment().year(year).week(endWeek).endOf("week").toDate();
      matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
    }

    const calculation = await DevelopementTask.aggregate([
      ...(Object.keys(matchCondition).length > 1
        ? [{ $match: matchCondition }]
        : []),
      {
        $unwind: "$employee",
      },
      {
        $unwind: "$employee.workLogs",
      },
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
            {
              $sort: { date: 1 },
            },
          ],
          ClientHoursByDate: [
            {
              $group: {
                _id: {
                  clientName: "$clientName",
                  date: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$employee.workLogs.date",
                      timezone: "Asia/Kolkata",
                    },
                  },
                },
                draftingHours: { $sum: "$employee.workLogs.hours" },
              },
            },
            {
              $group: {
                _id: "$_id.clientName",
                dates: {
                  $push: {
                    date: "$_id.date",
                    draftingHours: "$draftingHours",
                  },
                },
              },
            },
            {
              $addFields: {
                totalDraftingHours: {
                  $sum: {
                    $map: { input: "$dates", as: "d", in: "$$d.draftingHours" },
                  },
                },
              },
            },
            {
              $project: {
                _id: 0,
                clientName: "$_id",
                dates: 1,
                totalDraftingHours: 1,
              },
            },
            {
              $sort: { clientName: 1 },
            },
          ],
        },
      },
    ]);

    if (calculation.length <= 0) {
      return {
        message: "No development data found",
      };
    } else {
      return {
        message: "Development data retrieved successfully",
        noOfRecords: calculation.length,
        calculation,
      };
    }
  } catch (error) {
    console.error("Error Getting Development Calculation:", error);
    return {
      message: "Something went wrong while getting development calculation",
    };
  }
};

// ✅ FIXED: deleteDevelopmentTask with proper type handling
export const deleteDevelopmentTask = async (taskId: string) => {
  try {
    // Validate the taskId length
    if (taskId.length !== 24) {
      return "Id must be of 24 characters";
    }

    // Find the task
    const task = await DevelopementTask.findById(taskId);
    if (!task) {
      return "Task not found";
    }

    const affectedEmployees = (task.toObject ? task.toObject() : task).employee || [];

    // Proceed with deleting the task
    const deletedTask = await DevelopementTask.findByIdAndDelete(taskId);
    if (!deletedTask) {
      return "Error deleting task";
    }
    // Give the hours back on the days they were booked: recalculate those counters from what is still booked.
    try {
      const { recomputeCounters, taskPairs } = await import("./task/hoursLedger");
      await recomputeCounters(taskPairs(affectedEmployees));
    } catch (e) {
      console.error("[hoursLedger] recount after delete failed:", e);
    }

    // ✅ broadcastToAll removed — no longer needed

    // Return the success message
    return {
      message: "Task deleted successfully and employees' work logs restored",
    };
  } catch (error) {
    console.error("Error deleting task:", error);
    return "Error deleting task";
  }
};

export const getCompletedDevelopmentTask = async () => {
  try {
    const tasks = await DevelopementTask.aggregate([
      {
        $match: { draftingStatus: "Completed" },
      },
      {
        $group: {
          _id: { clientName: "$clientName" },
          tasks: { $push: "$$ROOT" },
        },
      },
      {
        $project: {
          _id: 0,
          clientName: "$_id.clientName",
          tasks: 1,
        },
      },
    ]);

    if (!tasks || tasks.length <= 0) {
      return {
        message: "No data Found",
      };
    } else {
      return {
        noOfRecord: tasks.length,
        tasks,
      };
    }
  } catch (error) {
    console.error("Error getting tasks:", error);
    return {
      message: "Error getting tasks",
    };
  }
};

export const checkDevelopementEmployeeWorkHours = async (body: any) => {
  try {
    // Implementation for checking employee work hours
    // Add your logic here
    return "Feature to be implemented";
  } catch (error) {
    console.error("Error checking employee work hours:", error);
    return "Error checking employee work hours";
  }
};
