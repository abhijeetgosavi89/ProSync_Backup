import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import * as taskLifecycleController from '../controller/taskLifecycle.controller';

/**
 * 🔄 Task Lifecycle Routes
 * 
 * Lifecycle Stage Endpoints:
 * - POST /task/:id/acknowledge             - Employee acknowledges task
 * - POST /task/:id/lifecycle/advance        - Advance to next stage
 * - POST /task/:id/lifecycle/revert         - Revert to previous stage (admin)
 * - GET  /task/:id/lifecycle/timeline       - Full stage timeline
 * - GET  /task/:id/lifecycle/status         - Current status (for hover card)
 * - GET  /tasks/bottleneck-analysis         - Bottleneck insights
 * 
 * Actual Hours Endpoints:
 * - POST   /task/:id/actual-hours           - Log hours
 * - PUT    /task/:id/actual-hours/:logId     - Update hours
 * - DELETE /task/:id/actual-hours/:logId     - Delete hours (admin)
 * - GET    /task/:id/actual-hours/summary    - Est vs actual breakdown
 * - GET    /task/:id/actual-hours/categories - Autocomplete categories
 * - POST   /task/:id/actual-hours/category   - Add custom category
 */

const TaskLifecycleRouter = Router();

// ── Lifecycle Stage Routes ──
TaskLifecycleRouter.post(
    '/task/:id/acknowledge',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.acknowledgeTask
);

TaskLifecycleRouter.post(
    '/task/:id/lifecycle/advance',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.advanceStage
);

TaskLifecycleRouter.post(
    '/task/:id/lifecycle/revert',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.revertStage
);

TaskLifecycleRouter.post(
    '/task/:id/lifecycle/nudge',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.nudgePendingAcknowledgments
);

TaskLifecycleRouter.post(
    '/task/:id/lifecycle/nudge/:employeeId',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.nudgeSpecificEmployee
);

TaskLifecycleRouter.get(
    '/task/:id/lifecycle/timeline',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getLifecycleTimeline
);

TaskLifecycleRouter.get(
    '/task/:id/lifecycle/status',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getLifecycleStatus
);

TaskLifecycleRouter.get(
    '/tasks/bottleneck-analysis',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getBottleneckAnalysis
);

// ── Actual Hours Routes ──
TaskLifecycleRouter.post(
    '/task/:id/actual-hours',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.logActualHours
);

TaskLifecycleRouter.put(
    '/task/:id/actual-hours/:logId',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.updateActualHours
);

TaskLifecycleRouter.delete(
    '/task/:id/actual-hours/:logId',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.deleteActualHours
);

TaskLifecycleRouter.get(
    '/task/:id/actual-hours/summary',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getActualHoursSummary
);

TaskLifecycleRouter.get(
    '/task/:id/actual-hours/categories',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getAvailableCategories
);

TaskLifecycleRouter.post(
    '/task/:id/actual-hours/category',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.addCustomCategory
);

// ── Productivity & Analytics Report Routes ──
TaskLifecycleRouter.get(
    '/task/:id/actual-hours/logs',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getAllLogs
);

TaskLifecycleRouter.post(
    '/reports/productivity',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getProductivityReport
);

TaskLifecycleRouter.post(
    '/reports/bottleneck',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getBottleneckReport
);

TaskLifecycleRouter.post(
    '/reports/acknowledgment-analytics',
    authMiddleware,
    requestLoggerMiddleware,
    taskLifecycleController.getAcknowledgmentAnalytics
);

export default TaskLifecycleRouter;
