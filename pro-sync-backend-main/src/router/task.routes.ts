import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
    createTaskController,
    deleteTaskController,
    getCompletedTaskController,
    getRecentTaskTeamController,
    getTaskByIdController,
    getTodaysTaskController,
    getUserRecentTasksController,
    getUserTasksController,
    getUserTaskStatsController,
    updateTaskController,
    getAllTasksController,
    getTaskScheduleMetricsForRangeController,
    openFolderController,
    updateTaskQuickLinksController,
    addTaskCommentController,
    getTaskCommentsController,
    getEmployeeMentionsController,
    getEmployeeErrorSynopsisController,
    suggestRevisionNumberController,
    checkRevisionNumberAvailabilityController,
} from '../controller/task.controller';

const router = express.Router();

router.get(
    '/task',
    requestLoggerMiddleware,
    authMiddleware,
    getAllTasksController
);

router.post(
    '/task',
    requestLoggerMiddleware,
    authMiddleware,
    createTaskController
);

router.post(
    '/todays-task',
    requestLoggerMiddleware,
    authMiddleware,
    getTodaysTaskController
);

router.put(
    '/task',
    requestLoggerMiddleware,
    authMiddleware,
    updateTaskController
);

router.get(
    '/task/:id',
    requestLoggerMiddleware,
    authMiddleware,
    getTaskByIdController
);

router.get(
    '/completed-live-task',
    requestLoggerMiddleware,
    authMiddleware,
    getCompletedTaskController
);

router.post(
    '/task/schedule-metrics',
    requestLoggerMiddleware,
    authMiddleware,
    getTaskScheduleMetricsForRangeController
);

router.delete(
    '/task',
    requestLoggerMiddleware,
    authMiddleware,
    deleteTaskController
);

router.get(
    '/project-prev-live-task-team/:id',
    requestLoggerMiddleware,
    authMiddleware,
    getRecentTaskTeamController
);

router.post(
    '/user-tasks',
    requestLoggerMiddleware,
    authMiddleware,
    getUserTasksController
);

router.post(
    '/user-task-stats',
    requestLoggerMiddleware,
    authMiddleware,
    getUserTaskStatsController
);

router.post(
    '/user-recent-tasks',
    requestLoggerMiddleware,
    authMiddleware,
    getUserRecentTasksController
);

router.post(
    '/open-folder',
    requestLoggerMiddleware,
    openFolderController
);

// Employee endpoint to update task quick links (with audit logging)
router.patch(
    '/task/quick-links',
    requestLoggerMiddleware,
    authMiddleware,
    updateTaskQuickLinksController
);

// Task Comments - immutable, all authenticated users can add
router.post(
    '/task/:taskId/comment',
    requestLoggerMiddleware,
    authMiddleware,
    addTaskCommentController
);

router.get(
    '/task/:taskId/comments',
    requestLoggerMiddleware,
    authMiddleware,
    getTaskCommentsController
);

// Employee mentions - for @mention autocomplete in comments
router.get(
    '/employee/mentions',
    requestLoggerMiddleware,
    authMiddleware,
    getEmployeeMentionsController
);

// Employee error synopsis - for error analytics dashboard
router.get(
    '/employee/error-synopsis',
    requestLoggerMiddleware,
    authMiddleware,
    getEmployeeErrorSynopsisController
);

// Suggest revision number for cloning
router.post(
    '/task/suggest-revision',
    requestLoggerMiddleware,
    authMiddleware,
    suggestRevisionNumberController
);

router.post(
    '/task/check-revision-availability',
    requestLoggerMiddleware,
    authMiddleware,
    checkRevisionNumberAvailabilityController
);

export default router;
