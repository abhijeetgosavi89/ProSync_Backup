import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";

// Routers
import ReportRouter from "./Report.Router";
import QbReportsRouter from "./qbReports.routes";
import WorkTypeRouter from "../routes/workType.routes";
import UserRouter from "./user.routes";
import ProjectRouter from "./project.routes";
import ClientRouter from "./client.routes";
import ErrorRouter from "./error.routes";
import ErrorCategoryRouter from "./errorCategory.routes";
import NotificationRouter from "./notification.routes";
import TaskRouter from "./task.routes";
import DevelopmentTaskRouter from "./developmentTask.routes";
import TrainingTaskRouter from "./trainingTask.routes";
import ITProjectRouter from "./itProject.routes";
import ITTaskRouter from "./itTask.routes";
import AIRouter from "./ai.routes";
import AuditLogRouter from "./auditLog.routes";
import TimesheetRouter from "./timesheet.routes";
import TaskFlowRouter from "./taskFlow.routes";
import TaskLifecycleRouter from "./taskLifecycle.routes";
import PushRouter from "./push.routes";
import TaskTypeRouter from "./taskType.routes";
import AnalyticsRouter from "./analytics.routes";
import SpecialHolidayRouter from "./specialHolidayV2.routes";
import CoordinatorRouter from "./Coordinator.routes";
import SystemRouter from "./systemRoutes";
import TeamRouter from "./team.routes";
import OrderTypeRouter from "./orderType.routes";
import AppSettingsRouter from "./appSettings.routes";
import EmailDigestRouter from "./emailDigest.routes";
import CustomDigestRouter from "./customDigest.routes";
import RoleRouter from "./role.routes";
import DesignationRouter from "./designation.routes";
import PresenceRouter from "./presenceRouter/presence.route";
import ManagementProjectRouter from "./managementProject.routes";
import CalculationSettingsRouter from "./calculationSettings.routes";
import AIBotRouter from "./aiBot.routes";
import { TicketRouter } from "./ticket.routes";
import SessionRouter from "./session.routes";
import ForumRouter from "./forum.routes";
import BiometricRouter from "./biometric.routes";
import AttendanceRouter from "./attendance.routes";
import DepartmentRouter from "./department.routes";
import SubscriptionRouter from "./subscription.routes";
import InventoryRouter from "./inventory.routes";
import HrRouter from "./hr.routes";
import CoreHrRouter from "./coreHr.routes";
import TaskReviewRouter from "./taskReview.routes";
import SurveyRouter from "./survey.routes";
import QualityRouter from "./quality.routes";
import MaterialRouter from "./material.routes";
import UiPrefsRouter from "./uiPrefs.routes";
import EmployeePhotoRouter from "./employeePhoto.routes";
import QuickbaseRouter from "./quickbase.routes";
import ItCategoryRouter from "./itCategory.routes";
import DueDateReasonRouter from "./dueDateReason.routes";
import ErrorReasonRouter from "./errorReason.routes";
import { reportScopeMiddleware } from "../utils/reportScope";
import CelebrationRouter from "./celebration.routes";

/**
 * 🛣️ Route Registry
 * Central place to register all application routes.
 * Makes server.ts clean and routes easy to find/add/remove.
 */
export function registerRoutes(app: express.Application) {
  // Reports exclude IT tasks unless includeIT=1 (see utils/reportScope.ts). Read-only scoping, report paths only.
  app.use(["/report", "/api/report", "/quality/employees", "/api/quality/employees", "/analytics", "/api/analytics"], reportScopeMiddleware);

  // ─── User & Auth ───
  app.use(UserRouter);

  // ─── Real-time Presence ───
  app.use('/presence', PresenceRouter);
  app.use('/api/presence', PresenceRouter);




  // ─── Work Types (dual mount for proxy/non-proxy) ───
  app.use("/api", WorkTypeRouter);
  app.use("/", WorkTypeRouter);

  // ─── Projects ───
  app.use(ProjectRouter);
  app.use('/management-project', ManagementProjectRouter);
  app.use('/it-project', ITProjectRouter);

  // ─── Calculation Settings ───
  app.use("/calculation-settings", CalculationSettingsRouter);

  // ─── AI Bot & Chat ───
  // Dual-mount: /api/ai-bot for direct calls, /ai-bot for Next.js proxied calls
  // (Next.js proxy strips /api prefix: /api/ai-bot/settings → /ai-bot/settings)
  app.use("/api/ai-bot", AIBotRouter);
  app.use("/ai-bot", AIBotRouter);
  // Mounted at /api only. The Next.js proxy maps /api/:path* → backend /:path*,
  // so frontend callers must write "api/ai/..." (which arrives as /api/ai/...).
  // Do NOT add a second mount at "/" to accommodate shorter call paths: this
  // router applies authMiddleware + requireSuperRole at router level, and a "/"
  // mount would run that chain over every request in the app.
  app.use("/api", AIRouter);

  // ─── Custom (user-defined) email digests ───
  // Dual-mounted for the same proxy reason as AI Bot above; the Super-role
  // guard lives inside the router, so both paths are covered.
  app.use("/api/custom-digest", CustomDigestRouter);
  app.use("/custom-digest", CustomDigestRouter);

  // ─── Tickets ───
  app.use("/api/tickets", TicketRouter);
  app.use("/tickets", TicketRouter);

  // ─── Session Management ───
  app.use("/api/sessions", SessionRouter);
  app.use("/sessions", SessionRouter);

  // ─── Forum ───
  app.use("/api/forum", ForumRouter);
  app.use("/forum", ForumRouter);


  // ─── Biometric & Attendance ───
  app.use("/api/biometric", BiometricRouter);
  app.use("/api/attendance", AttendanceRouter);

  // ─── Clients ───
  app.use(ClientRouter);

  // ─── Errors ───
  app.use(ErrorRouter);
  app.use(ErrorCategoryRouter);

  // ─── Reports ───
  app.use(ReportRouter);
  app.use(QbReportsRouter); // Estimate vs Actual + Client SLA (QuickBase)

  // ─── Roles ───
  app.use("/role", RoleRouter);

  // ─── Tasks ───
  app.use(TaskReviewRouter);
  app.use(SurveyRouter);
  app.use("/api", SurveyRouter);
  app.use(QualityRouter);
  app.use("/api", QualityRouter);
  app.use(MaterialRouter);
  app.use("/api", MaterialRouter);
  app.use(UiPrefsRouter);
  app.use("/api", UiPrefsRouter);
  app.use(EmployeePhotoRouter);
  app.use("/api", EmployeePhotoRouter);
  app.use(QuickbaseRouter);
  app.use(ItCategoryRouter);
  app.use("/api", ItCategoryRouter);
  app.use(DueDateReasonRouter);
  app.use("/api", DueDateReasonRouter);
  app.use(ErrorReasonRouter);
  app.use("/api", ErrorReasonRouter);
  app.use("/api", QuickbaseRouter);
  app.use("/api", TaskReviewRouter);
  app.use(TaskRouter);
  app.use(DevelopmentTaskRouter);
  app.use(TrainingTaskRouter);
  app.use(ITTaskRouter);

  // ─── Task Flow & Lifecycle ───
  app.use(TaskFlowRouter);
  app.use(TaskLifecycleRouter);

  // ─── Audit Logs ───
  app.use('/audit-logs', AuditLogRouter);

  // ─── Timesheets ───
  app.use('/timesheet', TimesheetRouter);

  // ─── Push Notifications ───
  app.use('/push', PushRouter);

  // ─── Task Types ───
  app.use('/task-types', TaskTypeRouter);

  // ─── Analytics ───
  app.use('/analytics', AnalyticsRouter);

  // ─── Special Holidays ───
  app.use(SpecialHolidayRouter);

  // ─── Email Digest ───
  app.use("/email-digest", EmailDigestRouter);

  // ─── Coordinators ───
  app.use(CoordinatorRouter);

  // ─── System ───
  app.use(SystemRouter);
  app.use("/system", SystemRouter);

  // ─── Notifications ───
  app.use(NotificationRouter);

  // ─── Teams & Order Types (v1 prefix) ───
  app.use("/v1", TeamRouter);
  app.use("/v1", OrderTypeRouter);

  // ─── Designations & Departments ───
  app.use("/designation", DesignationRouter);
  app.use("/department", DepartmentRouter);
  app.use("/api/department", DepartmentRouter);

  // ─── App Settings ───
  app.use(AppSettingsRouter);

  // ─── Subscriptions (Super Admin only — gating lives in the router) ───
  app.use(SubscriptionRouter);
  app.use("/api", SubscriptionRouter);

  // ─── Inventory (Super Developer only; /inventory/my for everyone) ───
  app.use(InventoryRouter);
  app.use("/api", InventoryRouter);

  // ─── HR (private records, onboarding, shifts; access checked per route) ───
  app.use(HrRouter);
  app.use("/api", HrRouter);
  app.use(CoreHrRouter);
  app.use("/api", CoreHrRouter);

  // ─── Celebrations (reads authenticated, writes admin-only) ───
  app.use(CelebrationRouter);
  app.use("/api", CelebrationRouter);

  // ─── Duplicate mount for non-API prefix (backward compat) ───
  app.use("/biometric", BiometricRouter);
  app.use("/attendance", AttendanceRouter);

  console.log("✅ [ROUTES] All routes registered successfully");
}
