import moment from "moment";
import Employee from "../models/employeeModel/employee.model";
import TrainingTask from "../models/taskModel/training.task.model";
import WebSocketService from "../utils/webSocket";
import { updateEmployeeWorkLogs } from "./developmentTaskServices";
import { createSystemNotification } from "./notification.service";
import {
  sendTaskAssignmentPushNotifications,
  sendTaskUpdatePushNotification,
} from "../controller/notification.controller";
// import { createNotification } from "./backup-notificationService";

export const createTrainingTask = async (taskData: any) => {
  try {
    // ✅ STEP 1: Validate worklog availability FIRST (before saving task)
    const res = await updateEmployeeWorkLogs(taskData.employee, "create");

    if (res !== "Worklog updated successfully") {
      console.log("❌ Worklog validation failed:", res);
      return res; // Return specific error message
    }

    // ✅ STEP 2: Only create task if worklog validation passed
    const task = new TrainingTask({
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
      // ✅ ROLLBACK: If task save fails, restore worklog hours
      await rollbackEmployeeWorkLogs(taskData.employee);
      return "Error creating task";
    }

    console.log("✅ Training task created successfully:", task._id);

    // ✅ STEP 3: Extract task ID
    const taskId = String(task._id);

    // ✅ STEP 4: Send notifications (both system and push)
    if (taskData.employee && Array.isArray(taskData.employee)) {
      const employeeIds = taskData.employee.map((emp: any) => emp._id);

      // Send system notifications (in-app)
      taskData.employee.forEach((emp: any) => {
        createSystemNotification({
          employeeId: emp._id,
          title: "New Training Task Assignment",
          description: `You are scheduled on ${taskData.projectName}`,
          type: "task",
          priority: taskData.priority === "urgent" ? "urgent" : "medium",
          actionUrl: `training/taskSchedule/${taskId}`,
        });
      });

      // ✅ Send Firebase push notifications (non-blocking)
      sendTaskAssignmentPushNotifications(
        employeeIds,
        taskData.projectName,
        taskData.priority,
        taskId
      ).catch((error) => {
        console.error("❌ Error sending push notifications:", error);
      });
    }

    // ✅ Push task data via WebSocket for live UI updates
    WebSocketService.broadcastTaskEvent('task_created', task.toObject ? task.toObject() : task);

    return task._id;
  } catch (error) {
    console.error("Error creating training task:", error);
    // ✅ ROLLBACK: Restore worklog hours on any error
    try {
      await rollbackEmployeeWorkLogs(taskData.employee);
    } catch (rollbackError) {
      console.error("Error rolling back worklog:", rollbackError);
    }
    return "Error creating task";
  }
};

// ✅ UPDATE Training Task with Proper Validation & Notifications
export const updateTrainingTask = async (taskData: any) => {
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
      "training" // Pass task model type
    );

    if (res !== "Worklog updated successfully") {
      console.log("❌ Worklog validation failed:", res);
      return res; // Return specific error message
    }

    // ✅ Update the task
    const task = await TrainingTask.findByIdAndUpdate(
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

    console.log("✅ Training task updated successfully:", task._id);

    const taskId = String(task._id);

    // ✅ Send update notifications
    if (taskData.employee && Array.isArray(taskData.employee)) {
      const employeeIds = taskData.employee.map((emp: any) => emp._id);

      // Send system notifications
      taskData.employee.forEach((emp: any) => {
        createSystemNotification({
          employeeId: emp._id,
          title: "Training Task Updated",
          description: `${taskData.projectName} has been modified`,
          type: "task",
          priority: taskData.priority === "urgent" ? "urgent" : "medium",
          actionUrl: `training/taskSchedule/${taskId}`,
        });
      });

      // ✅ Send push notifications for update
      sendTaskUpdatePushNotification(
        employeeIds,
        taskData.projectName,
        "modified",
        taskId
      ).catch((error) => {
        console.error("❌ Error sending update push notifications:", error);
      });
    }

    // ✅ Push updated task via WebSocket for live UI updates
    WebSocketService.broadcastTaskEvent('task_updated', task.toObject ? task.toObject() : task);

    return task;
  } catch (error) {
    console.error("Error updating training task:", error);
    return "Error updating task";
  }
};

export const getTrainingTask = async (taskId: string) => {
  try {
    const task = await TrainingTask.findById(taskId);
    if (!task) {
      return "Error getting task";
    }
    return task;
  } catch (error) {
    console.error("Error getting task:", error);
    return "Error getting task";
  }
};

export const getTrainingTasks = async () => {
  try {
    // const tasks = await TrainingTask.find({});
    const tasks = await TrainingTask.aggregate([
      {
        $match: { isDeleted: false }, // Only active tasks
      },
      {
        $group: {
          _id: { clientName: "$clientName" },
          tasks: { $push: "$$ROOT" }, // Pushes entire task document into the tasks array
        },
      },
      {
        $project: {
          _id: 0,
          clientName: "$_id.clientName",
          tasks: 1, // Includes the tasks array
        },
      },
      {
        $sort: { clientName: -1 }, // Sort by clientName in descending order
      },
    ]);
    if (!tasks) {
      return "Error getting tasks";
    }
    return { tasks, noOfRecord: tasks.length };
  } catch (error) {
    console.error("Error getting tasks:", error);
    return "Error getting tasks";
  }
};

// export const deleteTrainingTask = async (taskId: string) => {
//     try {
//         if (!taskId) {
//             return "Task ID is required";
//         } else if (taskId.length !== 24) {
//             return "Id must be of 24 character";
//         }
//         const isTask = await TrainingTask.findById(taskId);
//         if (!isTask) {
//             return "Task not found";
//         }
//         const task = await TrainingTask.findByIdAndDelete(taskId);
//         if (!task) {
//             return "Error deleting task";
//         }
//         return "Task deleted successfully";
//     } catch (error) {
//         console.error("Error deleting task:", error);
//         return "Error deleting task";
//     }
// };

// export const getTrainingTaskCalculation = async (body: any) => {
//     try {

//         const calculation = await TrainingTask.aggregate([
//             {
//                 $unwind: "$employee"
//             },
//             {
//                 $unwind: "$employee.workLogs"
//             },
//             {
//                 $facet: {
//                     totalHoursByDate: [
//                         {
//                             $group: {
//                                 _id: {
//                                     date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }  // Group by formatted date
//                                 },
//                                 totalDraftingHours: { $sum: "$employee.workLogs.hours" }
//                             }
//                         },
//                         {
//                             $project: {
//                                 _id: 0,
//                                 date: "$_id.date",
//                                 totalDraftingHours: 1
//                             }
//                         },
//                         {
//                             $sort: { "date": 1 }  // Sort by date ascending
//                         }
//                     ],
//                     ClientHoursByDate: [
//                         {
//                             $group: {
//                                 _id: {
//                                     clientName: "$clientName",
//                                     date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }  // Format date
//                                 },
//                                 draftingHours: { $sum: "$employee.workLogs.hours" }  // Sum drafting hours
//                             }
//                         },
//                         {
//                             $group: {
//                                 _id: "$_id.clientName",
//                                 dates: {
//                                     $push: {
//                                         date: "$_id.date",
//                                         draftingHours: "$draftingHours"
//                                     }
//                                 }
//                             }
//                         },
//                         {
//                             $addFields: {
//                                 totalDraftingHours: {
//                                     $sum: {
//                                         $map: {
//                                             input: "$dates",
//                                             as: "d",
//                                             in: "$$d.draftingHours"
//                                         }
//                                     }
//                                 }
//                             }
//                         },
//                         {
//                             $project: {
//                                 _id: 0,
//                                 clientName: "$_id",
//                                 dates: 1,
//                                 totalDraftingHours: 1
//                             }
//                         },
//                         {
//                             $sort: { "clientName": 1 }  // Sort clients alphabetically
//                         }
//                     ]
//                 }
//             }
//         ]);

//         if (calculation.length <= 0) {
//             return {
//                 message: "No data Found"
//             }
//         } else {
//             return {
//                 noOfRecords: calculation.length,
//                 calculation
//             }
//         }
//     } catch (error) {
//         console.error("Error Getting Trainings Calculation:", error);
//         return {
//             message: "Something went wrong while Getting Calculation task"
//         };
//     }
// }

export const getTrainingTaskCalculation = async (body: any) => {
  try {
    const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } =
      body;
    let matchCondition: any = {
      isDeleted: false,
    };

    // ✅ IMPROVED: Add date filtering logic with timezone consideration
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

    const calculation = await TrainingTask.aggregate([
      // ✅ ADD: Apply match condition if date filters are provided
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
                  // ✅ FIXED: Added timezone parameter
                  date: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$employee.workLogs.date",
                      timezone: "Asia/Kolkata", // Your timezone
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
                  // ✅ FIXED: Added timezone parameter
                  date: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$employee.workLogs.date",
                      timezone: "Asia/Kolkata", // Your timezone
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
                    $map: {
                      input: "$dates",
                      as: "d",
                      in: "$$d.draftingHours",
                    },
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
        message: "No training data found",
      };
    } else {
      return {
        message: "Training data retrieved successfully",
        noOfRecords: calculation.length,
        calculation,
      };
    }
  } catch (error) {
    console.error("Error Getting Training Calculation:", error);
    return {
      message: "Something went wrong while getting training calculation",
    };
  }
};

export const deleteTrainingTask = async (taskId: string) => {
  try {
    // Validate the taskId length
    if (taskId.length !== 24) {
      return "Id must be of 24 characters";
    }

    // Find the task
    const task = await TrainingTask.findById(taskId);
    if (!task) {
      return "Task not found";
    }

    // Loop through each employee associated with the task
    const employees = task.employee;

    if (!employees || employees.length === 0) {
      return "Employees not found for this task";
    }

    // Loop through employees and update their work logs
    for (let i = 0; i < employees.length; i++) {
      const taskEmployee = employees[i];
      const taskEmpId = taskEmployee._id;

      const employee = await Employee.findById(taskEmpId);

      if (employee) {
        const actualWorklog = employee.workLog;

        taskEmployee.workLogs.forEach((taskLog: any) => {
          actualWorklog.forEach((log: any) => {
            if (
              log.date[0].toISOString().split("T")[0] ===
              taskLog.date.toISOString().split("T")[0]
            ) {
              log.totalHours[0] += taskLog.hours;
            }
          });
        });

        // Save the updated workLog to the employee
        await employee.save();
      }
    }

    // Proceed with deleting the task
    const deletedTask = await TrainingTask.findByIdAndDelete(taskId);
    if (!deletedTask) {
      return "Error deleting task";
    }
    // ✅ Push delete event via WebSocket for live UI updates
    WebSocketService.broadcastTaskEvent('task_deleted', { _id: taskId });

    // Return the success message
    return {
      message: "Task deleted successfully and employees' work logs restored",
    };
  } catch (error) {
    console.error("Error deleting task:", error);
    return "Error deleting task";
  }
};

export const getCompletedTrainingTask = async () => {
  try {
    const task = await TrainingTask.aggregate([
      {
        $match: {
          taskStatus: "Completed",
          isDeleted: false
        },
      },
      {
        $group: {
          _id: { clientName: "$clientName" },
          tasks: { $push: "$$ROOT" }, // Pushes entire task document into the tasks array
        },
      },
      {
        $project: {
          _id: 0,
          clientName: "$_id.clientName",
          tasks: 1, // Includes the tasks array
        },
      },
    ]);
    if (!task) {
      return "No Task Found";
    }
    if (task.length <= 0) {
      return "No Task Found";
    }
    return {
      task,
      noOfRecord: task.length,
    };
  } catch (error) {
    console.error("Error Getting task:", error);
    return "Error getting tasks";
  }
};

// ✅ Rollback function for worklog restoration
const rollbackEmployeeWorkLogs = async (employees: any[]) => {
  try {
    console.log("🔄 Rolling back worklog changes for training task...");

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
              sum +
              (parseFloat(log.hours) || 0) +
              (parseFloat(log.qcHours) || 0),
            0
          );
        }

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
          const currentHours = parseFloat(
            String(empData.workLog[todayLogIndex].totalHours || 0)
          );
          const restoredHours = currentHours + totalHours;

          await Employee.updateOne(
            { _id: employee._id },
            {
              $set: {
                [`workLog.${todayLogIndex}.totalHours`]: Math.min(
                  9,
                  restoredHours
                ),
                updatedAt: new Date(),
              },
            }
          );

          console.log(`✅ Rolled back worklog for employee ${employee._id}`);
        }
      } catch (error) {
        console.error(
          `❌ Error rolling back for employee ${employee._id}:`,
          error
        );
      }
    }

    console.log("✅ Worklog rollback completed for training task");
  } catch (error) {
    console.error("❌ Error in rollback function:", error);
  }
};
