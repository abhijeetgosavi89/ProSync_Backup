import { Request, Response } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import ReportController from "../controller/Report.Controller";
import { generateDailySchedulingReport, previewDailySchedulingReport } from "../controller/customReport.controller";


const ReportRouter = require("express").Router();

ReportRouter.post(
  "/report/user/task",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getUserReportsWithFilter
);
ReportRouter.post(
  "/report/task/task-report",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getTaskReports
);

// ----------------------------------------------------------------
// NEW ADVANCED REPORTING ROUTES
// ----------------------------------------------------------------

ReportRouter.post(
  "/report/employee/scorecard",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getEmployeeScorecard
);

ReportRouter.post(
  "/report/worklog/analysis",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getWorkLogAnalysis
);

ReportRouter.post(
  "/report/worklog/organization",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getOrganizationWorkStats
);

ReportRouter.post(
  "/report/qc/trends",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getQCTrends
);

ReportRouter.post(
  "/report/export",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.exportReport
);

ReportRouter.get(
  "/report/download-master",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.downloadMasterReport
);

ReportRouter.post(
  "/report/download-advanced-tasks",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.downloadAdvancedTaskReport
);

ReportRouter.post(
  "/report/preview-advanced-tasks",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.previewAdvancedTaskReport
);

// ----------------------------------------------------------------
// MIGRATED LEGACY REPORT ROUTES
// ----------------------------------------------------------------

ReportRouter.post(
  "/report/leave",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getLeaveReport
);

ReportRouter.get(
  "/report/leave/today",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getLeaveTodayReport
);

ReportRouter.post(
  "/report/hiring",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getHiringReport
);

ReportRouter.get(
  "/report/employee/progress",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getEmployeeProgressReport
);

ReportRouter.get(
  "/report/employee/designation",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getEmployeeDesignationReport
);

ReportRouter.post(
  "/report/project",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getProjectReport
);

ReportRouter.post(
  "/report/live/hours",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getLiveHourReport
);

ReportRouter.post(
  "/report/live/hours/inprogress",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getLiveInProgressHourReport
);

ReportRouter.post(
  "/report/live/hours/completed",
  authMiddleware,
  requestLoggerMiddleware,
  ReportController.getLiveCompletedHourReport
);



ReportRouter.get(
  "/report/custom/daily-scheduling/download",
  authMiddleware,
  requestLoggerMiddleware,
  generateDailySchedulingReport
);

ReportRouter.post(
  "/report/custom/daily-scheduling/preview",
  authMiddleware,
  requestLoggerMiddleware,
  previewDailySchedulingReport
);


export default ReportRouter;
