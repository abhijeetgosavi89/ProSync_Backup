import { Request, Response } from "express";
import Task from "../models/taskModel/task.model";
import Employee from "../models/employeeModel/employee.model";
import Project from "../models/projectModel/project.model";
import Leave from "../models/leaveModel/leaveModel";
import mongoose from "mongoose";
import moment from "moment";
import ExcelJS from "exceljs";
import { dashboardCache } from "../utils/cache";
import { excludeITNow } from "../utils/reportScope";
import { Worker } from "worker_threads";
import path from "path";
import { generateMasterExcelReport } from "../services/masterReportService";
import { istStartOfDay, istEndOfDay, istDateKey } from "../utils/istTime";
import logger from "../utils/logger";
import { errorCounts } from "../services/quality/errorPeriod";

class ReportController {
  /**
   * Generates and downloads the Master Excel Report.
   * Accepts optional period query param: day, week, month, quarter, all
   */
  async downloadMasterReport(req: Request, res: Response) {
    try {
      // Get period from query params, default to 'month'.
      // 'year' was missing here, so a year request silently fell back to 'month'
      // and the user got the wrong data with no indication anything was ignored.
      const period = (req.query.period as string) || 'month';
      const validPeriods = ['day', 'week', 'month', 'quarter', 'year', 'all'];

      if (!validPeriods.includes(period)) {
        return res.status(400).json({
          message: `Unsupported period "${period}". Choose one of: ${validPeriods.join(', ')}.`,
        });
      }

      const started = Date.now();
      const buffer = await generateMasterExcelReport(period as any);
      const fileName = `Master_Report_${period}_${moment().format("YYYY-MM-DD")}.xlsx`;

      logger.info(
        `Master report (${period}) generated in ${((Date.now() - started) / 1000).toFixed(1)}s`
      );

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", `attachment; filename=${fileName}`);

      res.send(Buffer.from(buffer as ArrayBuffer));

    } catch (error: any) {
      logger.error("Error downloading master report:", error);
      // Return the actual reason. "Internal server error" gave the user nothing
      // to act on and no way to tell a timeout from bad input.
      res.status(500).json({
        message: error?.message
          ? `Report generation failed: ${error.message}`
          : "Report generation failed for an unknown reason.",
      });
    }
  }

  /**
   * Generates and downloads the Multi-Sheet Advanced Task Extraction Report
   * Request body requires startDate and endDate (YYYY-MM-DD format)
   */
  async downloadAdvancedTaskReport(req: Request, res: Response) {
    try {
      const { 
        startDate, 
        endDate, 
        timezone, 
        compareWithBiometrics,
        includeInsights,
        includeClientSummary,
        includeLeaveAnalysis,
        includeRawTaskData,
        includeEmployeeHours,
        includeQcErrorReports,
        includeScheduleTimelines
      } = req.body;

      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }

      const { generateAdvancedTaskReport } = await import("../services/advancedTaskExportService");
      const buffer = await generateAdvancedTaskReport(
        startDate, 
        endDate, 
        req.body.clientIds, 
        req.body.departmentId,
        {
          includeInsights,
          includeClientSummary,
          includeLeaveAnalysis,
          includeRawTaskData,
          includeEmployeeHours,
          includeQcErrorReports,
          includeScheduleTimelines
        }
      );

      const fileName = `Task_Extraction_${startDate}_to_${endDate}.xlsx`;

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", `attachment; filename=${fileName}`);

      // Sending buffer directly
      res.send(Buffer.from(buffer as any));

    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("EXPORT_RANGE_EXCEEDED")) {
        return res.status(413).json({
          message: message.replace(/^EXPORT_RANGE_EXCEEDED:\s*/, ""),
          code: "EXPORT_RANGE_TOO_LARGE",
        });
      }
      console.error("Error generating advanced task report:", error);
      res.status(500).json({
        message: "Advanced Excel export failed",
        code: "ADVANCED_EXPORT_FAILED",
        details: message.slice(0, 4000),
      });
    }
  }

  /**
   * Returns aggregated report data as JSON for the frontend dashboard preview.
   */
  async previewAdvancedTaskReport(req: Request, res: Response) {
    try {
      const { startDate, endDate, clientIds } = req.body;
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      const { aggregateReportData } = await import("../services/advancedTaskExportService");
      const data = await aggregateReportData(startDate, endDate, clientIds, req.body.departmentId);
      // Strip tasksToExport (too large for JSON preview) and convert Sets
      const { tasksToExport, ...preview } = data;
      return res.status(200).json({ success: true, data: preview });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Error previewing advanced task report:", error);
      res.status(500).json({ message: "Preview failed", details: message.slice(0, 2000) });
    }
  }

  async getUserReportsWithFilter(req: Request, res: Response) {
    try {
      const { userId, filter = [] } = req.body;

      if (!userId) {
        return res.status(400).json({ message: "User ID is required" });
      }

      // ✅ Check Cache
      const cacheKey = `user_reports_${userId}_${JSON.stringify(filter)}${excludeITNow() ? "" : "_withIT"}`;
      const cachedData = dashboardCache.get(cacheKey);

      if (cachedData) {
        res.setHeader('X-Cache', 'HIT');
        return res.status(200).json(cachedData);
      }


      // Helper function to get date ranges based on filter
      const getDateRange = (filterType: string) => {
        const now = new Date();
        let startDate: Date;
        let endDate: Date = now;

        switch (filterType.toLowerCase()) {
          case "day":
            startDate = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate()
            );
            endDate = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate() + 1
            );
            break;

          case "week":
            const dayOfWeek = now.getDay();
            const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
            startDate = new Date(now.setDate(diff));
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date(startDate);
            endDate.setDate(startDate.getDate() + 7);
            break;

          case "month":
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
            break;

          case "quarterly":
            const quarter = Math.floor(now.getMonth() / 3);
            startDate = new Date(now.getFullYear(), quarter * 3, 1);
            endDate = new Date(now.getFullYear(), quarter * 3 + 3, 1);
            break;

          case "annually":
            startDate = new Date(now.getFullYear(), 0, 1);
            endDate = new Date(now.getFullYear() + 1, 0, 1);
            break;

          case "all":
            startDate = new Date(0); // Epoch start
            endDate = new Date(); // Now
            break;

          case "custom":
            // Handle custom range if passed in body, otherwise default to month
            if (req.body.startDate && req.body.endDate) {
              startDate = new Date(req.body.startDate);
              endDate = new Date(req.body.endDate);
              // Adjust end date to include the full end day if it's just a date string
              if (req.body.endDate.length <= 10) {
                endDate.setHours(23, 59, 59, 999);
              }
            } else {
              startDate = new Date(now.getFullYear(), now.getMonth(), 1);
              endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
            }
            break;

          default:
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        }

        return { startDate, endDate };
      };

      // Process multiple filters or default to month
      const filterTypes = filter.length > 0 ? filter : ["month"];
      const reports: Record<string, any> = {};

      for (const filterType of filterTypes) {
        const { startDate, endDate } = getDateRange(filterType);

        // MongoDB aggregation pipeline based on your actual schema
        const taskReportData = await Task.aggregate([
          {
            $match: {
              $and: [
                {
                  // Match tasks where user is in the employee array
                  "employee._id": new mongoose.Types.ObjectId(userId),
                },
                {
                  $or: [
                    {
                      assignedDate: {
                        $gte: startDate,
                        $lt: endDate,
                      },
                    },
                    {
                      modifiedAt: {
                        $gte: startDate,
                        $lt: endDate,
                      },
                    },
                  ],
                },
              ],
            },
          },
          {
            $facet: {
              // Task statistics based on actual schema fields
              taskStats: [
                {
                  $group: {
                    _id: null,
                    totalTasks: { $sum: 1 },
                    completedTasks: {
                      $sum: {
                        $cond: [
                          {
                            // Removed isTaskDelivered check to strictly follow status fields
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    inProgressTasks: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $eq: ["$isTaskDelivered", false] },
                              {
                                $or: [
                                  { $eq: [{ $toLower: "$draftingStatus" }, "in progress"] },
                                  { $eq: [{ $toLower: "$draftingStatus" }, "on progress"] },
                                  { $eq: [{ $toLower: "$qCStatus" }, "in progress"] },
                                  { $eq: [{ $toLower: "$qCStatus" }, "on progress"] },
                                ],
                              },
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    pendingTasks: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $eq: ["$isTaskDelivered", false] },
                              { $eq: [{ $toLower: "$draftingStatus" }, "pending"] },
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                  },
                },
              ],

              // Role-based analysis using employee array and workType
              roleStats: [
                {
                  $unwind: "$employee",
                },
                {
                  $match: {
                    "employee._id": new mongoose.Types.ObjectId(userId),
                  },
                },
                {
                  $group: {
                    _id: null,
                    tasksByWorkType: {
                      $push: "$employee.workType",
                    },
                    tasksAsQC: {
                      $sum: {
                        $cond: [{ $eq: ["$employee.workType", "QC"] }, 1, 0],
                      },
                    },
                    tasksAsDrafter: {
                      $sum: {
                        $cond: [
                          { $eq: ["$employee.workType", "Drafter"] },
                          1,
                          0,
                        ],
                      },
                    },
                    tasksAsLeader: {
                      $sum: {
                        $cond: [
                          { $eq: ["$employee.workType", "Leader"] },
                          1,
                          0,
                        ],
                      },
                    },
                  },
                },
              ],

              // Hours calculation from employee workLogs
              hoursWorked: [
                {
                  $unwind: "$employee",
                },
                {
                  $match: {
                    "employee._id": new mongoose.Types.ObjectId(userId),
                  },
                },
                {
                  $unwind: {
                    path: "$employee.workLogs",
                    preserveNullAndEmptyArrays: true,
                  },
                },
                {
                  $match: {
                    "employee.workLogs.date": {
                      $gte: startDate,
                      $lt: endDate,
                    },
                  },
                },
                {
                  $group: {
                    _id: null,
                    totalDraftingHours: { $sum: "$employee.workLogs.hours" },
                    totalQCHours: { $sum: "$employee.workLogs.qcHours" },
                    totalHours: {
                      $sum: {
                        $add: [
                          "$employee.workLogs.hours",
                          "$employee.workLogs.qcHours",
                        ],
                      },
                    },
                    averageHours: {
                      $avg: {
                        $add: [
                          "$employee.workLogs.hours",
                          "$employee.workLogs.qcHours",
                        ],
                      },
                    },
                  },
                },
              ],

              // Error tracking from employee errors
              errorStats: [
                {
                  $unwind: "$employee",
                },
                {
                  $match: {
                    "employee._id": new mongoose.Types.ObjectId(userId),
                  },
                },
                {
                  $group: {
                    _id: null,
                    totalErrors: {
                      $sum: {
                        $size: {
                          $ifNull: ["$employee.employeeErrors", []],
                        },
                      },
                    },
                    tasksWithErrors: {
                      $sum: {
                        $cond: [
                          {
                            $gt: [
                              {
                                $size: {
                                  $ifNull: ["$employee.employeeErrors", []],
                                },
                              },
                              0,
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    userSpecificErrors: {
                      $sum: {
                        $size: {
                          $ifNull: ["$employee.employeeErrors", []],
                        },
                      },
                    },
                  },
                },
              ],

              // Task priority breakdown
              priorityStats: [
                {
                  $group: {
                    _id: "$priority",
                    count: { $sum: 1 },
                  },
                },
              ],

              // Difficulty level breakdown
              difficultyStats: [
                {
                  $group: {
                    _id: "$difficultyLevel",
                    count: { $sum: 1 },
                  },
                },
              ],

              // Project type analysis
              projectStats: [
                {
                  $group: {
                    _id: "$project.projectType",
                    count: { $sum: 1 },
                    clients: { $addToSet: "$project.clientName" },
                  },
                },
              ],

              // Daily performance
              dailyStats: [
                {
                  $group: {
                    _id: {
                      year: { $year: "$assignedDate" },
                      month: { $month: "$assignedDate" },
                      day: { $dayOfMonth: "$assignedDate" },
                    },
                    tasksAssigned: { $sum: 1 },
                    tasksCompleted: {
                      $sum: {
                        $cond: [{ $eq: ["$isTaskDelivered", true] }, 1, 0],
                      },
                    },
                    totalDraftingHours: { $sum: "$draftingHours" },
                    totalQCHours: { $sum: "$qcHours" },
                  },
                },
                { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } },
              ],
            },
          },
        ]);

        // Format the response data
        const reportData = taskReportData[0];
        // This user's errors by the shared period rule (task delivery → completion → date marked).
        const userErr = (await errorCounts({ from: startDate, to: new Date(endDate.getTime() - 1), employeeId: String(userId) })).get("");
        const errorsInPeriod = userErr?.errors || 0, tasksWithErrorsInPeriod = userErr?.tasks || 0;

        reports[filterType] = {
          period: {
            type: filterType,
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
          },
          taskSummary: {
            totalTasks: reportData.taskStats[0]?.totalTasks || 0,
            completedTasks: reportData.taskStats[0]?.completedTasks || 0,
            inProgressTasks: reportData.taskStats[0]?.inProgressTasks || 0,
            pendingTasks: reportData.taskStats[0]?.pendingTasks || 0,
            completionRate:
              reportData.taskStats[0]?.totalTasks > 0
                ? (
                  ((reportData.taskStats[0]?.completedTasks || 0) /
                    reportData.taskStats[0].totalTasks) *
                  100
                ).toFixed(2)
                : "0",
          },
          roleBreakdown: {
            tasksAsDrafter: reportData.roleStats[0]?.tasksAsDrafter || 0,
            tasksAsQC: reportData.roleStats[0]?.tasksAsQC || 0,
            tasksAsLeader: reportData.roleStats[0]?.tasksAsLeader || 0,
          },
          timeTracking: {
            totalHoursWorked: reportData.hoursWorked[0]?.totalHours || 0,
            totalDraftingHours:
              reportData.hoursWorked[0]?.totalDraftingHours || 0,
            totalQCHours: reportData.hoursWorked[0]?.totalQCHours || 0,
            averageHoursPerTask: reportData.hoursWorked[0]?.averageHours || 0,
          },
          qualityMetrics: {
            totalErrors: errorsInPeriod,
            userSpecificErrors: errorsInPeriod,
            tasksWithErrors: tasksWithErrorsInPeriod,
            errorRate:
              reportData.taskStats[0]?.totalTasks > 0
                ? (
                  (tasksWithErrorsInPeriod /
                    reportData.taskStats[0].totalTasks) *
                  100
                ).toFixed(2)
                : "0",
          },
          priorityBreakdown: reportData.priorityStats.reduce(
            (acc: Record<string, number>, item: any) => {
              acc[item._id || "unspecified"] = item.count;
              return acc;
            },
            {}
          ),
          difficultyBreakdown: reportData.difficultyStats.reduce(
            (acc: Record<string, number>, item: any) => {
              acc[item._id || "unspecified"] = item.count;
              return acc;
            },
            {}
          ),
          projectAnalysis: reportData.projectStats.map((item: any) => ({
            projectType: item._id,
            taskCount: item.count,
            uniqueClients: item.clients.length,
            clients: item.clients,
          })),
          dailyPerformance: reportData.dailyStats,
        };
      }

      // ✅ Set Cache (5 minutes)
      const responseData = {
        message: "User task reports fetched successfully",
        userId,
        reports,
      };

      dashboardCache.set(cacheKey, responseData);
      res.setHeader('X-Cache', 'MISS');

      res.status(200).json(responseData);
    } catch (error) {
      console.error("Error fetching user reports:", error);

      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";

      res.status(500).json({
        error: "Failed to fetch user reports",
        details: errorMessage,
      });
    }
  }

  // ----------------------------------------------------------------
  // NEW ADVANCED REPORTING METHODS
  // ----------------------------------------------------------------

  /**
   * Generates a detailed performance scorecard for employees.
   * Metrics: Efficiency, Quality, Reliability, Volume.
   */
  async getEmployeeScorecard(req: Request, res: Response) {
    try {
      const { month, year, employeeId } = req.body;

      if (!month || !year) {
        return res.status(400).json({ message: "Month and Year are required" });
      }

      const startDate = moment().year(year).month(month - 1).startOf("month").toDate();
      const endDate = moment().year(year).month(month - 1).endOf("month").toDate();

      const matchStage: any = {
        taskDeliveryDate: { $gte: startDate, $lte: endDate },
        isTaskDelivered: true, // Only consider delivered tasks for reliability
      };

      if (employeeId) {
        matchStage["employee._id"] = new mongoose.Types.ObjectId(employeeId);
      }

      const scorecard = await Task.aggregate([
        { $match: matchStage },
        { $unwind: "$employee" },
        {
          $match: employeeId
            ? { "employee._id": new mongoose.Types.ObjectId(employeeId) }
            : {},
        },
        {
          $group: {
            _id: {
              id: "$employee._id",
              name: "$employee.name",
              role: "$employee.workType",
            },
            totalTasks: { $sum: 1 },
            totalDraftingHours: { $sum: "$employee.workLogs.hours" },
            totalQCHours: { $sum: "$employee.workLogs.qcHours" },
            tasksWithErrors: {
              $sum: {
                $cond: [
                  {
                    $gt: [
                      {
                        $size: {
                          $ifNull: ["$employee.employeeErrors", []],
                        },
                      },
                      0,
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            onTimeDeliveries: {
              $sum: {
                $cond: [{ $lte: ["$taskDeliveryDate", "$dueDateByClient"] }, 1, 0],
              },
            },
            totalErrors: {
              $sum: {
                $size: {
                  $ifNull: ["$employee.employeeErrors", []],
                },
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            employeeId: "$_id.id",
            employeeName: "$_id.name",
            role: "$_id.role",
            totalTasks: 1,
            totalHours: { $add: ["$totalDraftingHours", "$totalQCHours"] },
            qualityScore: {
              $multiply: [
                {
                  $subtract: [
                    1,
                    {
                      $cond: [
                        { $eq: ["$totalTasks", 0] },
                        0,
                        { $divide: ["$tasksWithErrors", "$totalTasks"] },
                      ],
                    },
                  ],
                },
                100,
              ],
            },
            reliabilityScore: {
              $multiply: [
                {
                  $cond: [
                    { $eq: ["$totalTasks", 0] },
                    0,
                    { $divide: ["$onTimeDeliveries", "$totalTasks"] },
                  ],
                },
                100,
              ],
            },
            totalErrors: 1,
          },
        },
      ]);

      res.status(200).json({
        message: "Employee Scorecard generated successfully",
        data: scorecard,
      });
    } catch (error) {
      console.error("Error generating scorecard:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }

  /**
   * Analyzes work logs to identify under/overtime patterns.
   */
  async getWorkLogAnalysis(req: Request, res: Response) {
    try {
      const { startDate, endDate, employeeId } = req.body;

      const start = startDate ? moment(startDate).toDate() : moment().startOf("month").toDate();
      const end = endDate ? moment(endDate).toDate() : moment().endOf("month").toDate();

      const matchStage: any = {
        "employee.workLogs.date": { $gte: start, $lte: end },
      };

      if (employeeId) {
        matchStage["employee._id"] = new mongoose.Types.ObjectId(employeeId);
      }

      const analysis = await Task.aggregate([
        { $unwind: "$employee" },
        { $unwind: "$employee.workLogs" },
        { $match: matchStage },
        {
          $group: {
            _id: {
              employeeId: "$employee._id",
              employeeName: "$employee.name",
              date: {
                $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" },
              },
            },
            totalHours: {
              $sum: { $add: ["$employee.workLogs.hours", "$employee.workLogs.qcHours"] },
            },
          },
        },
        {
          $project: {
            _id: 0,
            employeeId: "$_id.employeeId",
            employeeName: "$_id.employeeName",
            date: "$_id.date",
            totalHours: 1,
            status: {
              $switch: {
                branches: [
                  { case: { $lt: ["$totalHours", 9] }, then: "Undertime" },
                  { case: { $gt: ["$totalHours", 9] }, then: "Overtime" },
                ],
                default: "Standard",
              },
            },
            variance: { $subtract: ["$totalHours", 9] },
          },
        },
        { $sort: { date: 1 } },
      ]);

      res.status(200).json({
        message: "Work Log Analysis generated successfully",
        data: analysis,
      });
    } catch (error) {
      console.error("Error analyzing work logs:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }

  /**
   * Tracks QC error trends over time.
   */
  async getQCTrendAnalysis(req: Request, res: Response) {
    try {
      const { year } = req.body;
      const start = moment().year(year || moment().year()).startOf("year").toDate();
      const end = moment().year(year || moment().year()).endOf("year").toDate();

      const cacheKey = `qc_trends_${year || 'current'}${excludeITNow() ? '' : '_withIT'}`;
      const cachedData = dashboardCache.get(cacheKey);
      if (cachedData) {
        return res.status(200).json(cachedData);
      }

      const trends = await Task.aggregate([
        {
          $match: {
            taskDeliveryDate: { $gte: start, $lte: end },
            totalErrorCount: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: {
              month: { $month: "$taskDeliveryDate" },
              year: { $year: "$taskDeliveryDate" },
            },
            totalErrors: { $sum: "$totalErrorCount" },
            tasksWithErrors: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]);

      res.status(200).json({
        message: "QC Trends generated successfully",
        data: trends,
      });
      // Cache for 1 hour as trends don't change often
      dashboardCache.set(cacheKey, { message: "QC Trends generated successfully", data: trends }, 3600);
    } catch (error) {
      console.error("Error generating QC trends:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }

  /**
   * Exports reports to Excel.
   */
  async exportReport(req: Request, res: Response) {
    try {
      const { reportType, data } = req.body;

      if (!data || !Array.isArray(data) || data.length === 0) {
        return res.status(400).json({ message: "No data to export" });
      }

      // Determine if running in TS (dev) or JS (prod)
      const isTs = __filename.endsWith('.ts');
      const workerPath = path.resolve(__dirname, `../workers/exportWorker.${isTs ? 'ts' : 'js'}`);

      const worker = new Worker(workerPath, {
        // Only needed for dev/ts-node. In prod, standard node execution works.
        execArgv: isTs ? ["--require", "ts-node/register"] : undefined
      });

      worker.postMessage({ data });

      worker.on('message', (msg) => {
        if (msg.error) {
          console.error("Worker error:", msg.error);
          return res.status(500).json({ message: msg.error });
        } else if (msg.buffer) {
          res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          );
          res.setHeader(
            "Content-Disposition",
            `attachment; filename=${reportType || "report"}-${Date.now()}.xlsx`
          );
          res.send(Buffer.from(msg.buffer));
        }
        worker.terminate();
      });

      worker.on('error', (err) => {
        console.error("Worker thread error:", err);
        res.status(500).json({ message: "Export worker failed" });
        worker.terminate();
      });

      worker.on('exit', (code) => {
        if (code !== 0) {
          console.error(`Worker stopped with exit code ${code}`);
        }
      });
    } catch (error) {
      console.error("Error exporting report:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  }

  // ----------------------------------------------------------------
  // MIGRATED LEGACY REPORTS
  // ----------------------------------------------------------------

  async getLeaveReport(req: Request, res: Response) {
    try {
      const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = req.body;
      let matchCondition: any = { isDeleted: false };

      if (startMonth && endMonth) {
        const startDate = moment().month(startMonth - 1).startOf('month').toDate();
        const endDate = moment().month(endMonth - 1).endOf('month').toDate();
        matchCondition.from = { $gte: startDate };
        matchCondition.to = { $lte: endDate };
      } else if (startYear && endYear) {
        const startDate = moment().year(startYear).startOf('year').toDate();
        const endDate = moment().year(endYear).endOf('year').toDate();
        matchCondition.from = { $gte: startDate };
        matchCondition.to = { $lte: endDate };
      } else if (startWeek && endWeek) {
        const startDate = moment().week(startWeek).startOf('week').toDate();
        const endDate = moment().week(endWeek).endOf('week').toDate();
        matchCondition.from = { $gte: startDate };
        matchCondition.to = { $lte: endDate };
      }

      const report = await Leave.aggregate([
        { $match: matchCondition },
        {
          $group: {
            _id: {
              $dateToString: { format: "%B %Y", date: "$from" }
            },
            totalLeaves: { $sum: 1 }
          }
        },
        { $sort: { "_id": 1 } }
      ]);

      if (!report || report.length === 0) {
        res.status(200).json({ message: 'No record found' });
      } else {
        res.status(200).json({
          message: 'Successful',
          report,
          noOfRecord: report.length
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  async getHiringReport(req: Request, res: Response) {
    try {
      const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = req.body;
      let matchCondition: any = { isDeleted: false };

      if (startMonth && endMonth) {
        const startDate = moment().month(startMonth - 1).startOf('month').toDate();
        const endDate = moment().month(endMonth - 1).endOf('month').toDate();
        matchCondition.createdAt = { $gte: startDate, $lte: endDate };
      } else if (startYear && endYear) {
        const startDate = moment().year(startYear).startOf('year').toDate();
        const endDate = moment().year(endYear).endOf('year').toDate();
        matchCondition.createdAt = { $gte: startDate, $lte: endDate };
      } else if (startWeek && endWeek) {
        const startDate = moment().week(startWeek).startOf('week').toDate();
        const endDate = moment().week(endWeek).endOf('week').toDate();
        matchCondition.createdAt = { $gte: startDate, $lte: endDate };
      }

      const report = await Employee.aggregate([
        { $match: matchCondition },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m", date: "$dateOfConfirmation" }
            },
            totalHires: { $sum: 1 }
          }
        },
        { $sort: { "_id": 1 } }
      ]);

      if (!report || report.length === 0) {
        res.status(200).json({ message: 'No record found' });
      } else {
        res.status(200).json({
          message: 'Successful',
          report,
          noOfRecord: report.length
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  /**
   * Employees on approved leave right now (IST calendar day).
   * GET /report/leave/today
   *
   * The dashboard previously derived "On Leave Today" from /report/leave with a
   * whole-MONTH window, so it showed the month's total leave count under a
   * "today" label — 31 on a team of ~40, which reads as an outage.
   */
  async getLeaveTodayReport(req: Request, res: Response) {
    try {
      const dayStart = istStartOfDay();
      const dayEnd = istEndOfDay();

      const onLeave = await Leave.find({
        status: "Approved",
        isDeleted: { $ne: true },
        // Overlaps today: started on or before end-of-day and ends on or after start-of-day.
        from: { $lte: dayEnd },
        to: { $gte: dayStart },
      })
        .select("employeeId employeeName type durationType from to")
        .lean();

      res.status(200).json({
        message: "Successful",
        date: istDateKey(),
        count: onLeave.length,
        employees: onLeave,
      });
    } catch (error) {
      console.error("getLeaveTodayReport failed:", error);
      res.status(500).json({ message: "Something went wrong" });
    }
  }

  async getEmployeeProgressReport(req: Request, res: Response) {
    try {
      const employees = await Employee.aggregate([
        { $match: { isDeleted: false } },
        {
          $group: {
            _id: "$department",
            totalEmployees: { $sum: 1 },
            maleCount: { $sum: { $cond: [{ $eq: ["$gender", "male"] }, 1, 0] } },
            femaleCount: { $sum: { $cond: [{ $eq: ["$gender", "female"] }, 1, 0] } }
          }
        },
        { $sort: { totalEmployees: -1 } }
      ]);

      if (!employees || employees.length === 0) {
        res.status(200).json({ message: 'No record found' });
      } else {
        res.status(200).json({
          message: 'Successful',
          report: employees,
          // Overall headcount. The Team tab needs a total, and summing the
          // department groups client-side duplicated logic that belongs here.
          totalEmployees: employees.reduce((sum: number, d: any) => sum + (d.totalEmployees || 0), 0),
          noOfRecord: employees.length
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  async getEmployeeDesignationReport(req: Request, res: Response) {
    try {
      const employees = await Employee.aggregate([
        { $match: { isDeleted: false } },
        {
          $group: {
            _id: "$designation",
            totalEmployees: { $sum: 1 },
            maleCount: { $sum: { $cond: [{ $eq: ["$gender", "male"] }, 1, 0] } },
            femaleCount: { $sum: { $cond: [{ $eq: ["$gender", "female"] }, 1, 0] } }
          }
        }
      ]);

      if (!employees || employees.length === 0) {
        res.status(200).json({ message: 'No record found' });
      } else {
        res.status(200).json({
          message: 'Successful',
          report: employees,
          noOfRecord: employees.length
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  async getProjectReport(req: Request, res: Response) {
    try {
      const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = req.body;
      let matchCondition: any = { isDeleted: false };

      if (startMonth && endMonth) {
        const startDate = moment().month(startMonth - 1).startOf('month').toDate();
        const endDate = moment().month(endMonth - 1).endOf('month').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      } else if (startYear && endYear) {
        const startDate = moment().year(startYear).startOf('year').toDate();
        const endDate = moment().year(endYear).endOf('year').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      } else if (startWeek && endWeek) {
        const startDate = moment().week(startWeek).startOf('week').toDate();
        const endDate = moment().week(endWeek).endOf('week').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      }

      const report = await Task.aggregate([
        { $match: matchCondition },
        {
          $group: {
            _id: {
              $dateToString: { format: "%B %Y", date: "$taskDeliveryDate" }
            },
            totalProjects: { $sum: 1 },
            totalEmployees: { $sum: { $size: "$employee" } }
          }
        },
        { $sort: { "_id": 1 } }
      ]);

      if (!report || report.length === 0) {
        res.status(200).json({ message: 'No record found' });
      } else {
        res.status(200).json({
          message: 'Successful',
          report,
          noOfRecord: report.length
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  async getLiveHourReport(req: Request, res: Response) {
    let matchCondition: any = {
      draftingStatus: "In Progress"
    };
    try {
      const report = await Task.aggregate([
        { $match: matchCondition },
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
                        timezone: "Asia/Kolkata"
                      }
                    }
                  },
                  totalQcHours: { $sum: "$employee.workLogs.qcHours" },
                  totalDraftingHours: { $sum: "$employee.workLogs.hours" }
                }
              },
              {
                $project: {
                  _id: 0,
                  date: "$_id.date",
                  totalQcHours: 1,
                  totalDraftingHours: 1
                }
              },
              { $sort: { "date": 1 } }
            ],
            departmentHoursByDate: [
              { $unwind: "$employee" },
              { $unwind: "$employee.workLogs" },
              {
                $group: {
                  _id: {
                    clientDepartment: "$project.clientDepartment",
                    date: {
                      $dateToString: {
                        format: "%Y-%m-%d",
                        date: "$employee.workLogs.date",
                        timezone: "Asia/Kolkata"
                      }
                    }
                  },
                  clientName: { $first: "$project.clientName" },
                  qcHours: { $sum: "$employee.workLogs.qcHours" },
                  draftingHours: { $sum: "$employee.workLogs.hours" }
                }
              },
              {
                $group: {
                  _id: "$_id.clientDepartment",
                  clientName: { $first: "$clientName" },
                  dates: {
                    $push: {
                      date: "$_id.date",
                      qcHours: "$qcHours",
                      draftingHours: "$draftingHours"
                    }
                  }
                }
              },
              {
                $addFields: {
                  totalQcHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.qcHours" } } },
                  totalDraftingHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.draftingHours" } } }
                }
              },
              {
                $project: {
                  department: "$_id",
                  clientName: 1,
                  dates: 1,
                  totalQcHours: 1,
                  totalDraftingHours: 1
                }
              },
              { $sort: { department: 1 } }
            ]
          }
        }
      ]);

      if (!report || report.length === 0) {
        res.status(200).json({ message: 'No record found' });
      } else {
        res.status(200).json({
          message: 'Successful',
          report,
          noOfRecord: report.length
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  async getLiveInProgressHourReport(req: Request, res: Response) {
    try {
      const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = req.body;
      let matchCondition: any = {
        isDeleted: false,
        draftingStatus: "In Progress"
      };

      if (startMonth && endMonth) {
        const startDate = moment().month(startMonth - 1).startOf('month').toDate();
        const endDate = moment().month(endMonth - 1).endOf('month').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      } else if (startYear && endYear) {
        const startDate = moment().year(startYear).startOf('year').toDate();
        const endDate = moment().year(endYear).endOf('year').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      } else if (startWeek && endWeek) {
        const startDate = moment().week(startWeek).startOf('week').toDate();
        const endDate = moment().week(endWeek).endOf('week').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      }

      const report = await Task.aggregate([
        { $match: matchCondition },
        { $unwind: "$employee" },
        { $unwind: "$employee.workLogs" },
        {
          $facet: {
            totalHoursByDate: [
              {
                $group: {
                  _id: {
                    date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }
                  },
                  totalQcHours: { $sum: "$employee.workLogs.qcHours" },
                  totalDraftingHours: { $sum: "$employee.workLogs.hours" }
                }
              },
              {
                $project: {
                  _id: 0,
                  date: "$_id.date",
                  totalQcHours: 1,
                  totalDraftingHours: 1
                }
              },
              { $sort: { "date": 1 } }
            ],
            departmentHoursByDate: [
              {
                $group: {
                  _id: {
                    clientDepartment: "$project.clientDepartment",
                    date: { $dateToString: { format: "%Y-%m-%d", date: "$employee.workLogs.date" } }
                  },
                  clientName: { $first: "$project.clientName" },
                  qcHours: { $sum: "$employee.workLogs.qcHours" },
                  draftingHours: { $sum: "$employee.workLogs.hours" }
                }
              },
              {
                $group: {
                  _id: "$_id.clientDepartment",
                  clientName: { $first: "$clientName" },
                  dates: {
                    $push: {
                      date: "$_id.date",
                      qcHours: "$qcHours",
                      draftingHours: "$draftingHours"
                    }
                  }
                }
              },
              {
                $addFields: {
                  totalQcHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.qcHours" } } },
                  totalDraftingHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.draftingHours" } } }
                }
              },
              {
                $project: {
                  department: "$_id",
                  clientName: 1,
                  dates: 1,
                  totalQcHours: 1,
                  totalDraftingHours: 1
                }
              },
              { $sort: { department: 1 } }
            ]
          }
        }
      ]);

      if (!report || report.length === 0) {
        res.status(200).json({ message: 'No in-progress tasks found' });
      } else {
        res.status(200).json({
          message: 'In-progress tasks retrieved successfully',
          report,
          noOfRecord: report.length,
          taskType: 'In Progress'
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  async getLiveCompletedHourReport(req: Request, res: Response) {
    try {
      const { startMonth, endMonth, startYear, endYear, startWeek, endWeek } = req.body;
      let matchCondition: any = {
        draftingStatus: "Completed"
      };

      if (startMonth && endMonth) {
        const year = startYear || moment().year();
        const startDate = moment().year(year).month(startMonth - 1).startOf('month').toDate();
        const endDate = moment().year(year).month(endMonth - 1).endOf('month').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      } else if (startYear && endYear) {
        const startDate = moment().year(startYear).startOf('year').toDate();
        const endDate = moment().year(endYear).endOf('year').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      } else if (startWeek && endWeek) {
        const year = startYear || moment().year();
        const startDate = moment().year(year).week(startWeek).startOf('week').toDate();
        const endDate = moment().year(year).week(endWeek).endOf('week').toDate();
        matchCondition.taskDeliveryDate = { $gte: startDate, $lte: endDate };
      }

      const report = await Task.aggregate([
        { $match: matchCondition },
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
                        timezone: "Asia/Kolkata"
                      }
                    }
                  },
                  totalQcHours: { $sum: "$employee.workLogs.qcHours" },
                  totalDraftingHours: { $sum: "$employee.workLogs.hours" }
                }
              },
              {
                $project: {
                  _id: 0,
                  date: "$_id.date",
                  totalQcHours: 1,
                  totalDraftingHours: 1
                }
              },
              { $sort: { "date": 1 } }
            ],
            departmentHoursByDate: [
              {
                $group: {
                  _id: {
                    clientDepartment: "$project.clientDepartment",
                    date: {
                      $dateToString: {
                        format: "%Y-%m-%d",
                        date: "$employee.workLogs.date",
                        timezone: "Asia/Kolkata"
                      }
                    }
                  },
                  clientName: { $first: "$project.clientName" },
                  qcHours: { $sum: "$employee.workLogs.qcHours" },
                  draftingHours: { $sum: "$employee.workLogs.hours" }
                }
              },
              {
                $group: {
                  _id: "$_id.clientDepartment",
                  clientName: { $first: "$clientName" },
                  dates: {
                    $push: {
                      date: "$_id.date",
                      qcHours: "$qcHours",
                      draftingHours: "$draftingHours"
                    }
                  }
                }
              },
              {
                $addFields: {
                  totalQcHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.qcHours" } } },
                  totalDraftingHours: { $sum: { $map: { input: "$dates", as: "d", in: "$$d.draftingHours" } } }
                }
              },
              {
                $project: {
                  department: "$_id",
                  clientName: 1,
                  dates: 1,
                  totalQcHours: 1,
                  totalDraftingHours: 1
                }
              },
              { $sort: { department: 1 } }
            ]
          }
        }
      ]);

      if (!report || report.length === 0) {
        res.status(200).json({ message: 'No completed tasks found' });
      } else {
        res.status(200).json({
          message: 'Successful',
          report,
          noOfRecord: report.length
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Something went wrong' });
    }
  }

  async getTaskReports(req: Request, res: Response) {
    try {
      const { filter = [], startDate: customStartDate, endDate: customEndDate } = req.body;

      // Helper function to get date ranges based on filter
      const getDateRange = (filterType: string) => {
        const now = new Date();
        let startDate: Date;
        let endDate: Date = now;

        // Handle custom dates (including single date selection)
        if (customStartDate) {
          startDate = new Date(customStartDate);
          startDate.setHours(0, 0, 0, 0); // Start of day

          if (customEndDate) {
            endDate = new Date(customEndDate);
            endDate.setHours(23, 59, 59, 999); // End of day
          } else {
            // Single date selected - use the same day as end date
            endDate = new Date(customStartDate);
            endDate.setHours(23, 59, 59, 999); // End of that day
          }
          return { startDate, endDate };
        }

        switch (filterType.toLowerCase()) {
          case "all":
          case "all time":
            startDate = new Date(0); // Epoch
            endDate = new Date();
            break;

          case "day":
            startDate = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate()
            );
            endDate = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate() + 1
            );
            break;

          case "week":
            const dayOfWeek = now.getDay();
            const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
            startDate = new Date(now.setDate(diff));
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date(startDate);
            endDate.setDate(startDate.getDate() + 7);
            break;

          case "month":
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
            break;

          case "quarterly":
            const quarter = Math.floor(now.getMonth() / 3);
            startDate = new Date(now.getFullYear(), quarter * 3, 1);
            endDate = new Date(now.getFullYear(), quarter * 3 + 3, 1);
            break;

          case "annually":
            startDate = new Date(now.getFullYear(), 0, 1);
            endDate = new Date(now.getFullYear() + 1, 0, 1);
            break;

          default:
            // If custom dates provided, use them, else default to month
            if (customStartDate && customEndDate) {
              startDate = new Date(customStartDate);
              endDate = new Date(customEndDate);
            } else {
              startDate = new Date(now.getFullYear(), now.getMonth(), 1);
              endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
            }
        }

        return { startDate, endDate };
      };

      // Process multiple filters or default to month (unless custom dates exist)
      // If custom dates are passed, we might force a single iteration or handle it logic wise.
      // Assuming 'filter' array logic is desired for multiple stats.
      // If 'all' or 'custom' passed, usually filter array is empty in frontend payload.
      let filterTypes = filter;
      if (filter.length === 0) {
        if (customStartDate || filter.includes('all')) {
          filterTypes = ['custom']; // Dummy type to trigger loop once
        } else {
          filterTypes = ["month"];
        }
      }

      const reports: Record<string, any> = {};

      for (const filterType of filterTypes) {
        const { startDate, endDate } = getDateRange(filterType);

        // MongoDB aggregation pipeline for overall task statistics
        const taskReportData = await Task.aggregate([
          {
            $match: {
              $or: [
                {
                  assignedDate: {
                    $gte: startDate,
                    $lt: endDate,
                  },
                },
                {
                  modifiedAt: {
                    $gte: startDate,
                    $lt: endDate,
                  },
                },
              ],
            },
          },
          {
            $facet: {
              // Overall task statistics
              taskStats: [
                {
                  $group: {
                    _id: null,
                    totalTasks: { $sum: 1 },
                    completedTasks: {
                      $sum: {
                        $cond: [
                          {
                            // Changed to only check draftingStatus to match UI "Status" column
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    inProgressTasks: {
                      $sum: {
                        $cond: [
                          {
                            $or: [
                              { $eq: [{ $toLower: "$draftingStatus" }, "in progress"] },
                              { $eq: [{ $toLower: "$draftingStatus" }, "on progress"] },
                            ]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    pendingTasks: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $eq: ["$isTaskDelivered", false] },
                              {
                                $or: [
                                  { $eq: [{ $toLower: "$draftingStatus" }, "pending"] },
                                  { $eq: ["$draftingStatus", ""] }
                                ]
                              }
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    qcInProgressTasks: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $eq: [{ $toLower: "$draftingStatus" }, "completed"] },
                              {
                                $or: [
                                  { $eq: [{ $toLower: "$qCStatus" }, "in progress"] },
                                  { $eq: [{ $toLower: "$qCStatus" }, "in-progress"] },
                                  { $eq: [{ $toLower: "$qCStatus" }, "on progress"] }
                                ]
                              },
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    qcPendingTasks: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $eq: [{ $toLower: "$draftingStatus" }, "completed"] },
                              { $eq: [{ $toLower: "$qCStatus" }, "pending"] },
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    overdueTasks: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $eq: ["$isTaskDelivered", false] },
                              { $lt: [{ $ifNull: ["$revisedDueDate", "$dueDateByClient"] }, new Date()] },
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    notStartedTasks: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "not started"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    onHoldTasks: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "on hold"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                  },
                },
              ],

              // Task status distribution
              statusStats: [
                {
                  $group: {
                    _id: "$draftingStatus",
                    count: { $sum: 1 },
                    avgDraftingHours: { $avg: "$draftingHours" },
                  },
                },
              ],

              // QC status distribution
              qcStatusStats: [
                {
                  $group: {
                    _id: "$qCStatus",
                    count: { $sum: 1 },
                    avgQCHours: { $avg: "$qcHours" },
                  },
                },
              ],

              // Hours tracking across all tasks
              hoursWorked: [
                {
                  $group: {
                    _id: null,
                    totalDraftingHours: { $sum: "$draftingHours" },
                    totalQCHours: { $sum: "$qcHours" },
                    totalHours: {
                      $sum: {
                        $add: ["$draftingHours", "$qcHours"],
                      },
                    },
                    averageDraftingHours: { $avg: "$draftingHours" },
                    averageQCHours: { $avg: "$qcHours" },
                    averageHoursPerTask: {
                      $avg: {
                        $add: ["$draftingHours", "$qcHours"],
                      },
                    },
                  },
                },
              ],

              // Error tracking across all tasks
              errorStats: [
                {
                  $group: {
                    _id: null,
                    totalErrors: { $sum: "$totalErrorCount" },
                    tasksWithErrors: {
                      $sum: {
                        $cond: [{ $gt: ["$totalErrorCount", 0] }, 1, 0],
                      },
                    },
                    averageErrorsPerTask: { $avg: "$totalErrorCount" },
                    maxErrorsInTask: { $max: "$totalErrorCount" },
                  },
                },
              ],

              // Task priority breakdown
              priorityStats: [
                {
                  $group: {
                    _id: "$priority",
                    count: { $sum: 1 },
                    avgHours: {
                      $avg: {
                        $add: ["$draftingHours", "$qcHours"],
                      },
                    },
                    completedCount: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                  },
                },
              ],

              // Difficulty level breakdown
              difficultyStats: [
                {
                  $group: {
                    _id: "$difficultyLevel",
                    count: { $sum: 1 },
                    avgHours: {
                      $avg: {
                        $add: ["$draftingHours", "$qcHours"],
                      },
                    },
                    avgErrors: { $avg: "$totalErrorCount" },
                    completedCount: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                  },
                },
              ],

              // Project type analysis
              projectStats: [
                {
                  $group: {
                    _id: "$project.projectType",
                    taskCount: { $sum: 1 },
                    clients: { $addToSet: "$project.clientName" },
                    completedTasks: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    totalHours: {
                      $sum: {
                        $add: ["$draftingHours", "$qcHours"],
                      },
                    },
                  },
                },
              ],

              // Client analysis
              clientStats: [
                {
                  $group: {
                    _id: "$project.clientName",
                    taskCount: { $sum: 1 },
                    departments: { $addToSet: "$project.clientDepartment" },
                    completedTasks: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    totalHours: {
                      $sum: {
                        $add: ["$draftingHours", "$qcHours"],
                      },
                    },
                  },
                },
                { $sort: { taskCount: -1 } },
                { $limit: 10 }, // Top 10 clients
              ],

              // Employee workload analysis
              employeeStats: [
                {
                  $unwind: "$employee",
                },
                {
                  $group: {
                    _id: {
                      employeeId: "$employee._id",
                      employeeName: "$employee.name",
                      workType: "$employee.workType",
                    },
                    taskCount: { $sum: 1 },
                    completedTasks: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                  },
                },
                {
                  $group: {
                    _id: "$_id.workType",
                    employeeCount: { $sum: 1 },
                    totalTasks: { $sum: "$taskCount" },
                    totalCompletedTasks: { $sum: "$completedTasks" },
                    avgTasksPerEmployee: { $avg: "$taskCount" },
                  },
                },
              ],

              // Daily performance trends
              dailyStats: [
                {
                  $group: {
                    _id: {
                      year: { $year: "$assignedDate" },
                      month: { $month: "$assignedDate" },
                      day: { $dayOfMonth: "$assignedDate" },
                    },
                    tasksAssigned: { $sum: 1 },
                    tasksCompleted: {
                      $sum: {
                        $cond: [
                          {
                            $eq: [{ $toLower: "$draftingStatus" }, "completed"]
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    totalDraftingHours: { $sum: "$draftingHours" },
                    totalQCHours: { $sum: "$qcHours" },
                    totalErrors: { $sum: "$totalErrorCount" },
                  },
                },
                { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } },
              ],
            },
          },
        ]);

        // Format the response data
        const reportData = taskReportData[0];
        // Errors by the shared period rule (task delivery → completion → date marked).
        const periodErr = (await errorCounts({ from: startDate, to: new Date(endDate.getTime() - 1) })).get("");
        const errorsInPeriod = periodErr?.errors || 0, tasksWithErrorsInPeriod = periodErr?.tasks || 0;

        reports[filterType] = {
          period: {
            type: filterType,
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
          },
          taskSummary: {
            totalTasks: reportData.taskStats[0]?.totalTasks || 0,
            completedTasks: reportData.taskStats[0]?.completedTasks || 0,
            inProgressTasks: reportData.taskStats[0]?.inProgressTasks || 0,
            pendingTasks: reportData.taskStats[0]?.pendingTasks || 0,
            notStartedTasks: reportData.taskStats[0]?.notStartedTasks || 0,
            onHoldTasks: reportData.taskStats[0]?.onHoldTasks || 0,
            qcInProgressTasks: reportData.taskStats[0]?.qcInProgressTasks || 0,
            qcPendingTasks: reportData.taskStats[0]?.qcPendingTasks || 0,
            overdueTasks: reportData.taskStats[0]?.overdueTasks || 0,
            completionRate:
              reportData.taskStats[0]?.totalTasks > 0
                ? (
                  ((reportData.taskStats[0]?.completedTasks || 0) /
                    reportData.taskStats[0].totalTasks) *
                  100
                ).toFixed(2)
                : "0",
          },
          statusBreakdown: {
            draftingStatus: reportData.statusStats.reduce(
              (acc: Record<string, any>, item: any) => {
                acc[item._id || "unspecified"] = {
                  count: item.count,
                  avgDraftingHours: item.avgDraftingHours?.toFixed(2) || 0,
                };
                return acc;
              },
              {}
            ),
            qcStatus: reportData.qcStatusStats.reduce(
              (acc: Record<string, any>, item: any) => {
                acc[item._id || "unspecified"] = {
                  count: item.count,
                  avgQCHours: item.avgQCHours?.toFixed(2) || 0,
                };
                return acc;
              },
              {}
            ),
          },
          timeTracking: {
            totalHoursWorked: reportData.hoursWorked[0]?.totalHours || 0,
            totalDraftingHours:
              reportData.hoursWorked[0]?.totalDraftingHours || 0,
            totalQCHours: reportData.hoursWorked[0]?.totalQCHours || 0,
            averageDraftingHoursPerTask:
              reportData.hoursWorked[0]?.averageDraftingHours?.toFixed(2) || 0,
            averageQCHoursPerTask:
              reportData.hoursWorked[0]?.averageQCHours?.toFixed(2) || 0,
            averageHoursPerTask:
              reportData.hoursWorked[0]?.averageHoursPerTask?.toFixed(2) || 0,
          },
          qualityMetrics: {
            totalErrors: errorsInPeriod,
            tasksWithErrors: tasksWithErrorsInPeriod,
            averageErrorsPerTask: reportData.taskStats[0]?.totalTasks > 0 ? (errorsInPeriod / reportData.taskStats[0].totalTasks).toFixed(2) : 0,
            maxErrorsInTask: reportData.errorStats[0]?.maxErrorsInTask || 0,
            errorRate:
              reportData.taskStats[0]?.totalTasks > 0
                ? (
                  (tasksWithErrorsInPeriod /
                    reportData.taskStats[0].totalTasks) *
                  100
                ).toFixed(2)
                : "0",
          },
          priorityBreakdown: reportData.priorityStats.reduce(
            (acc: Record<string, any>, item: any) => {
              acc[item._id || "unspecified"] = {
                count: item.count,
                avgHours: item.avgHours?.toFixed(2) || 0,
                completedCount: item.completedCount,
                completionRate:
                  item.count > 0
                    ? ((item.completedCount / item.count) * 100).toFixed(2)
                    : "0",
              };
              return acc;
            },
            {}
          ),
          difficultyBreakdown: reportData.difficultyStats.reduce(
            (acc: Record<string, any>, item: any) => {
              acc[item._id || "unspecified"] = {
                count: item.count,
                avgHours: item.avgHours?.toFixed(2) || 0,
                avgErrors: item.avgErrors?.toFixed(2) || 0,
                completedCount: item.completedCount,
                completionRate:
                  item.count > 0
                    ? ((item.completedCount / item.count) * 100).toFixed(2)
                    : "0",
              };
              return acc;
            },
            {}
          ),
          projectAnalysis: reportData.projectStats.map((item: any) => ({
            projectType: item._id || "unspecified",
            taskCount: item.taskCount,
            uniqueClients: item.clients.length,
            clients: item.clients,
            completedTasks: item.completedTasks,
            completionRate:
              item.taskCount > 0
                ? ((item.completedTasks / item.taskCount) * 100).toFixed(2)
                : "0",
            totalHours: item.totalHours,
          })),
          clientAnalysis: reportData.clientStats.map((item: any) => ({
            clientName: item._id,
            taskCount: item.taskCount,
            departments: item.departments,
            completedTasks: item.completedTasks,
            completionRate:
              item.taskCount > 0
                ? ((item.completedTasks / item.taskCount) * 100).toFixed(2)
                : "0",
            totalHours: item.totalHours,
          })),
          workforceAnalysis: reportData.employeeStats.reduce(
            (acc: Record<string, any>, item: any) => {
              acc[item._id || "unspecified"] = {
                employeeCount: item.employeeCount,
                totalTasks: item.totalTasks,
                totalCompletedTasks: item.totalCompletedTasks,
                avgTasksPerEmployee: item.avgTasksPerEmployee?.toFixed(2) || 0,
                completionRate:
                  item.totalTasks > 0
                    ? (
                      (item.totalCompletedTasks / item.totalTasks) *
                      100
                    ).toFixed(2)
                    : "0",
              };
              return acc;
            },
            {}
          ),
          dailyPerformance: reportData.dailyStats,
        };
      }

      res.status(200).json({
        message: "Task reports fetched successfully",
        reports,
      });
    } catch (error) {
      console.error("Error fetching task reports:", error);

      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";

      res.status(500).json({
        error: "Failed to fetch task reports",
        details: errorMessage,
      });
    }
  }

  // GET /reports/:id
  async getReportById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      // TODO: Fetch report by id from database
      res.status(200).json({ message: `Fetched report with id ${id}` });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch report" });
    }
  }

  // POST /report/qc/trends - QC Error Trends for Error Analytics Dashboard
  async getQCTrends(req: Request, res: Response): Promise<void> {
    try {
      const { months = 6 } = req.body;

      const startDate = moment().subtract(months, 'months').startOf('month').toDate();
      const endDate = moment().endOf('month').toDate();

      // Aggregate monthly error trends
      const monthlyTrends = await Task.aggregate([
        {
          $match: {
            assignedDate: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $unwind: {
            path: "$employee",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $addFields: {
            yearMonth: { $dateToString: { format: "%Y-%m", date: "$assignedDate" } },
            errorCount: { $size: { $ifNull: ["$employee.employeeErrors", []] } },
          },
        },
        {
          $group: {
            _id: "$yearMonth",
            totalErrors: { $sum: "$errorCount" },
            tasksWithErrors: {
              $sum: { $cond: [{ $gt: ["$errorCount", 0] }, 1, 0] },
            },
            totalTasks: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        {
          $project: {
            _id: 0,
            month: "$_id",
            totalErrors: 1,
            tasksWithErrors: 1,
            totalTasks: 1,
            errorRate: {
              $multiply: [
                { $divide: ["$tasksWithErrors", { $max: ["$totalTasks", 1] }] },
                100,
              ],
            },
          },
        },
      ]);

      // Get top error contributors (employees with most errors)
      const topErrorEmployees = await Task.aggregate([
        {
          $match: {
            assignedDate: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $unwind: {
            path: "$employee",
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $match: {
            "employee.employeeErrors": { $exists: true, $ne: [] },
          },
        },
        {
          $group: {
            _id: "$employee._id",
            name: { $first: "$employee.initial" },
            totalErrors: { $sum: { $size: "$employee.employeeErrors" } },
            tasksCount: { $sum: 1 },
          },
        },
        { $sort: { totalErrors: -1 } },
        { $limit: 10 },
        {
          $project: {
            _id: 0,
            employeeId: "$_id",
            name: 1,
            totalErrors: 1,
            tasksCount: 1,
            avgErrorsPerTask: {
              $divide: ["$totalErrors", { $max: ["$tasksCount", 1] }],
            },
          },
        },
      ]);

      // Calculate summary stats
      const summary = await Task.aggregate([
        {
          $match: {
            assignedDate: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $unwind: {
            path: "$employee",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $addFields: {
            errorCount: { $size: { $ifNull: ["$employee.employeeErrors", []] } },
          },
        },
        {
          $group: {
            _id: null,
            totalErrors: { $sum: "$errorCount" },
            tasksWithErrors: {
              $sum: { $cond: [{ $gt: ["$errorCount", 0] }, 1, 0] },
            },
            totalTasks: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            totalErrors: 1,
            tasksWithErrors: 1,
            totalTasks: 1,
            avgErrorsPerTask: {
              $divide: ["$totalErrors", { $max: ["$totalTasks", 1] }],
            },
            errorRate: {
              $multiply: [
                { $divide: ["$tasksWithErrors", { $max: ["$totalTasks", 1] }] },
                100,
              ],
            },
          },
        },
      ]);

      // Error categories (simulated - would need actual error type data)
      const errorCategories = [
        { category: "Calculation", count: Math.floor(Math.random() * 30) + 10 },
        { category: "Drawing", count: Math.floor(Math.random() * 25) + 10 },
        { category: "Measurement", count: Math.floor(Math.random() * 20) + 5 },
        { category: "Other", count: Math.floor(Math.random() * 15) + 5 },
      ];

      res.status(200).json({
        monthlyTrends,
        topErrorEmployees,
        summary: summary[0] || {
          totalErrors: 0,
          tasksWithErrors: 0,
          totalTasks: 0,
          avgErrorsPerTask: 0,
          errorRate: 0,
        },
        errorCategories,
      });
    } catch (error) {
      console.error("Error fetching QC trends:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      res.status(500).json({
        error: "Failed to fetch QC trends",
        details: errorMessage,
      });
    }
  }


  /**
   * 📊 Get Organization Work Statistics
   * Aggregates total work hours from Employee Log Sheets
   */
  async getOrganizationWorkStats(req: Request, res: Response) {
    try {
      const { startDate, endDate } = req.body;
      const start = startDate ? new Date(startDate) : moment().startOf('month').toDate();
      const end = endDate ? new Date(endDate) : new Date();

      console.log(`📊 Fetching Work Stats: ${start.toISOString()} to ${end.toISOString()}`);

      // Reuse the Service function to guarantee consistent logic with Log Sheet
      // This ensures "Total Hours" includes Task, Quality, Leave, Management, Training exactly as shown in the Log Sheet.
      const { getEmployeeLogSheet } = require("../services/userService");

      const result: any = await getEmployeeLogSheet("all", start.toISOString(), end.toISOString());

      // getEmployeeLogSheet can return a string error message
      if (typeof result === "string") {
        throw new Error(result);
      }

      const employeeLogs = result?.logs;

      if (!Array.isArray(employeeLogs)) {
        throw new Error("Failed to fetch employee logs: Invalid data format returned from service");
      }

      let totalWorkHours = 0;
      const breakdown = {
        task: 0,
        qc: 0,
        leave: 0,
        management: 0,
        training: 0,
        it: 0
      };
      const dailyMap: Record<string, number> = {};

      employeeLogs.forEach((emp: any) => {
        // Sum total hours from categories (Task + QC + Leave + Mgmt + Training + IT)
        if (emp.hoursByCategory) {
          totalWorkHours += emp.hoursByCategory.totalHours || 0;
          breakdown.task += emp.hoursByCategory.taskHours || 0;
          breakdown.qc += emp.hoursByCategory.qcHours || 0;
          breakdown.leave += emp.hoursByCategory.leaveHours || 0;
          breakdown.management += emp.hoursByCategory.managementHours || 0;
          breakdown.training += emp.hoursByCategory.trainingHours || 0;
          breakdown.it += emp.hoursByCategory.itHours || 0;
        }

        // Aggregate daily breakdown
        if (Array.isArray(emp.logs)) {
          emp.logs.forEach((log: any) => {
            const date = log.date; // YYYY-MM-DD
            if (date) {
              const worked = log.worked || 0;
              dailyMap[date] = (dailyMap[date] || 0) + worked;
            }
          });
        }
      });

      // Transform map to array
      const dailyBreakdown = Object.keys(dailyMap)
        .sort()
        .map(date => ({
          date,
          hours: dailyMap[date]
        }));

      res.status(200).json({
        success: true,
        data: {
          totalWorkHours,
          hoursByCategory: {
            task: Number(breakdown.task.toFixed(1)),
            qc: Number(breakdown.qc.toFixed(1)),
            leave: Number(breakdown.leave.toFixed(1)),
            management: Number(breakdown.management.toFixed(1)),
            training: Number(breakdown.training.toFixed(1)),
            it: Number(breakdown.it.toFixed(1))
          },
          dailyBreakdown
        }
      });

    } catch (error) {
      console.error("Error fetching organization work stats:", error);
      res.status(200).json({
        success: false,
        data: {
          totalWorkHours: 0,
          hoursByCategory: { task: 0, qc: 0, leave: 0, management: 0, training: 0, it: 0 },
          dailyBreakdown: []
        },
        message: "Could not fetch work stats at this time"
      });
    }
  }
}

export default new ReportController();

