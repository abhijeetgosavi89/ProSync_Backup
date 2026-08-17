import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
    checkDevelopmentEmployeeHoursController,
    createDevelopmentTaskController,
    getCompletedDevelopmentTaskController,
    getDevelopmentTaskCalculationController,
} from '../controller/developmentTask.controller';

const router = express.Router();

router.post(
    '/development-task',
    requestLoggerMiddleware,
    authMiddleware,
    createDevelopmentTaskController
);

router.post(
    '/developement-task-calculation',
    requestLoggerMiddleware,
    authMiddleware,
    getDevelopmentTaskCalculationController
);

router.post(
    '/development-employee-hours',
    requestLoggerMiddleware,
    authMiddleware,
    checkDevelopmentEmployeeHoursController
);

router.get(
    '/completed-development-task',
    requestLoggerMiddleware,
    authMiddleware,
    getCompletedDevelopmentTaskController
);

export default router;
