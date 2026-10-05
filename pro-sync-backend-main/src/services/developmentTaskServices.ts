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

export const updateEmployeeWorkLogs = async (
  employees: any[],
  mode: string,
  taskId?: any,
  taskModel?: string,
  skipHoursValidation: boolean = false
) => {
  try {
    console.log(`⚡ Processing ${employees.length} employees (date-aware bulk mode in IST)`);

    // ========== PHASE 1: Build previous task hours map grouped by employee and date ==========
    // Key: `${employeeId}_${dateString}` (dateString formatted as YYYY-MM-DD in IST)
    const previousTaskHoursMap: Map<string, { hours: number; qcHours: number }> = new Map();

    if (mode === "update" && taskId) {
      let previousTask;
      if (taskModel === "development") {
        const DevelopementTask = (await import("../models/taskModel/developement.task.model")).default;
        previousTask = await DevelopementTask.findById(taskId).lean();
      } else if (taskModel === "it") {
        const ITTask = (await import("../models/taskModel/it.task.model")).default;
        previousTask = await ITTask.findById(taskId).lean();
      } else {
        previousTask = await Task.findById(taskId).lean();
      }

      if (previousTask?.employee) {
        for (const emp of previousTask.employee) {
          const empId = String(emp._id);
          if (emp.workLogs) {
            for (const log of emp.workLogs) {
              if (log.date) {
                const dateStr = moment(log.date).tz('Asia/Kolkata').format('YYYY-MM-DD');
                const key = `${empId}_${dateStr}`;
                const prevHours = parseFloat(String((log as any).hours || 0)) || 0;
                const prevQcHours = parseFloat(String((log as any).qcHours || 0)) || 0;
                previousTaskHoursMap.set(key, { hours: prevHours, qcHours: prevQcHours });
              }
            }
          }
        }
      }
    }

    // ========== PHASE 2: BULK FETCH all employee worklogs in ONE query ==========
    const employeeIds = employees.map(e => new mongoose.Types.ObjectId(e._id));

    // Use readConcern: 'majority' only in production (Atlas), skip for local MongoDB
    const isProduction = process.env.NODE_ENV === 'production';
    const findOptions: any = { projection: { _id: 1, workLog: 1 } };
    if (isProduction) {
      findOptions.readConcern = { level: 'majority' };
    }

    const allEmpData = await Employee.collection.find(
      { _id: { $in: employeeIds } },
      findOptions
    ).toArray();

    // Create a map for quick lookup
    const empDataMap = new Map(allEmpData.map(e => [String(e._id), e]));

    // ========== PHASE 3: Calculate updates for all employees and their respective dates ==========
    const bulkOps: any[] = [];
    const validationErrors: string[] = [];

    for (const employee of employees) {
      const empId = String(employee._id);
      const freshEmpData = empDataMap.get(empId);

      if (!freshEmpData) {
        console.warn(`❌ Employee not found: ${empId}`);
        continue;
      }

      // Collect all unique dates for this employee (both previous logs and new payload logs)
      const uniqueDates = new Set<string>();

      if (employee.workLogs) {
        for (const log of employee.workLogs) {
          if (log.date) {
            uniqueDates.add(moment(log.date).tz('Asia/Kolkata').format('YYYY-MM-DD'));
          }
        }
      }

      for (const key of previousTaskHoursMap.keys()) {
        if (key.startsWith(`${empId}_`)) {
          const dateStr = key.substring(empId.length + 1);
          uniqueDates.add(dateStr);
        }
      }

      // Clone employee's workLog array for safe in-memory updates
      const currentWorkLog: any[] = Array.isArray(freshEmpData.workLog) ? [...freshEmpData.workLog] : [];
      let hasEmpChanges = false;

      for (const dateStr of uniqueDates) {
        const key = `${empId}_${dateStr}`;
        const prev = previousTaskHoursMap.get(key);
        const oldTotal = prev ? (prev.hours + prev.qcHours) : 0;

        // Calculate totalNew for this specific date
        let newHours = 0, newQcHours = 0;
        if (employee.workLogs) {
          const matchedLog = employee.workLogs.find(
            (log: any) => log.date && moment(log.date).tz('Asia/Kolkata').format('YYYY-MM-DD') === dateStr
          );
          if (matchedLog) {
            newHours = parseFloat(matchedLog.hours) || 0;
            newQcHours = parseFloat(matchedLog.qcHours) || 0;
          }
        }
        const totalNew = newHours + newQcHours;
        const netChange = totalNew - oldTotal;

        if (netChange === 0) continue; // No hours changed on this date, skip

        // Find workLog index for this date in the employee's existing logs
        let currentAvailable = 9;
        let existingLogIndex = -1;
        const targetDateIST = moment.tz(dateStr, 'Asia/Kolkata').startOf('day').toDate();

        for (let i = 0; i < currentWorkLog.length; i++) {
          const log = currentWorkLog[i];
          if (log?.date) {
            const logDateStr = moment(log.date).tz('Asia/Kolkata').format('YYYY-MM-DD');
            if (logDateStr === dateStr) {
              existingLogIndex = i;
              currentAvailable = parseFloat(String(log.totalHours || 0));
              break;
            }
          }
        }

        // Calculate updated hours for the worklog entry
        let updatedHours: number;
        if (mode === "update") {
          updatedHours = currentAvailable - netChange;

          // Validation (only if not skipped)
          if (!skipHoursValidation && netChange > 0 && netChange > currentAvailable) {
            validationErrors.push(`Employee ${employee.name} only has ${currentAvailable.toFixed(2)} hours available on ${dateStr} but needs ${netChange.toFixed(2)} more hours`);
            break;
          }
        } else {
          updatedHours = currentAvailable - totalNew;

          if (!skipHoursValidation && totalNew > currentAvailable) {
            validationErrors.push(`Employee ${employee.name} only has ${currentAvailable.toFixed(2)} hours available on ${dateStr} but needs ${totalNew.toFixed(2)} hours`);
            break;
          }
        }

        // Check daily limit (0 <= totalHours <= 9)
        if (!skipHoursValidation && (updatedHours < 0 || updatedHours > 9)) {
          validationErrors.push(`Employee ${employee.name} can't work more than 9 hours in a day on ${dateStr}`);
          break;
        }

        const safeHours = Math.max(0, Math.min(9, updatedHours));
        if (existingLogIndex !== -1) {
          currentWorkLog[existingLogIndex] = {
            ...currentWorkLog[existingLogIndex],
            totalHours: safeHours
          };
          hasEmpChanges = true;
        } else {
          currentWorkLog.push({ date: targetDateIST, totalHours: safeHours });
          hasEmpChanges = true;
        }
      }

      if (validationErrors.length > 0) {
        break; // Stop processing further employees if there's a validation error
      }

      // If updates exist for this employee, prepare the bulk operation (100% collision-free)
      if (hasEmpChanges) {
        bulkOps.push({
          updateOne: {
            filter: { _id: new mongoose.Types.ObjectId(employee._id) },
            update: {
              $set: {
                workLog: currentWorkLog,
                updatedAt: new Date()
              }
            }
          }
        });
      }
    }

    // Return the first validation error if any
    if (validationErrors.length > 0) {
      return validationErrors[0];
    }

    // ========== PHASE 4: Execute BULK WRITE in ONE operation ==========
    if (bulkOps.length > 0) {
      const result = await Employee.collection.bulkWrite(bulkOps, { ordered: false });
      console.log(`⚡ Bulk update completed: ${result.modifiedCount} employees updated`);
    }

    console.log("✅ Worklog update completed successfully\n");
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

    // Get employees from the task
    const employees = task.employee;

    if (employees && employees.length > 0) {
      // Loop through employees and update their work logs
      for (let i = 0; i < employees.length; i++) {
        const taskEmployee = employees[i];
        const taskEmpId = taskEmployee._id;

        const employee = await Employee.findById(taskEmpId);

        if (employee && taskEmployee.workLogs) {
          const actualWorklog = employee.workLog;

          taskEmployee.workLogs.forEach((taskLog: any) => {
            actualWorklog.forEach((log: any) => {
              if (!log.date || !taskLog.date) return;

              // ✅ FIX: Handle both array and direct date formats
              const logDate =
                Array.isArray(log.date) && log.date.length > 0
                  ? log.date[0]
                  : log.date;

              if (
                logDate &&
                new Date(logDate).toISOString().split("T")[0] ===
                new Date(taskLog.date).toISOString().split("T")[0]
              ) {
                // ✅ FIX: Handle totalHours with proper type checking
                if (
                  Array.isArray(log.totalHours) &&
                  log.totalHours.length > 0
                ) {
                  log.totalHours[0] += taskLog.hours || 0;
                } else if (typeof log.totalHours === "number") {
                  log.totalHours += taskLog.hours || 0;
                }
              }
            });
          });

          // Save the updated workLog to the employee
          await employee.save();
        }
      }
    }

    // Proceed with deleting the task
    const deletedTask = await DevelopementTask.findByIdAndDelete(taskId);
    if (!deletedTask) {
      return "Error deleting task";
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
