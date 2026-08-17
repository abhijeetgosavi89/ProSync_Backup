import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import * as taskFlowController from '../controller/taskFlow.controller';

/**
 * 🔄 Task Flow Routes - QC Workflow API
 * 
 * Endpoints:
 * - POST /task/:id/qc/start        - Start QC review
 * - POST /task/:id/qc/error        - Add QC error
 * - POST /task/:id/rectify/:errorId - Submit rectification
 * - POST /task/:id/verify/:errorId  - Verify rectification
 * - POST /task/:id/qc/clear        - Clear task
 * - POST /task/:id/reopen          - Reopen task (admin)
 * - GET  /task/:id/flow-history    - Get task timeline
 * - GET  /tasks/insights           - Get task analytics
 */

const TaskFlowRouter = Router();

// QC Workflow Routes
TaskFlowRouter.post(
    '/task/:id/qc/start',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.startQcReview
);

TaskFlowRouter.post(
    '/task/:id/qc/error',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.addQcError
);

TaskFlowRouter.post(
    '/task/:id/rectify/:errorId',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.submitRectification
);

TaskFlowRouter.post(
    '/task/:id/verify/:errorId',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.verifyRectification
);

TaskFlowRouter.post(
    '/task/:id/qc/clear',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.clearTask
);

TaskFlowRouter.post(
    '/task/:id/reopen',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.reopenTask
);

TaskFlowRouter.get(
    '/task/:id/flow-history',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.getTaskFlowHistory
);

TaskFlowRouter.get(
    '/tasks/insights',
    authMiddleware,
    requestLoggerMiddleware,
    taskFlowController.getTaskInsights
);

export default TaskFlowRouter;
