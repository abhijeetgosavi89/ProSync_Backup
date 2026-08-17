import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
    createTrainingTaskController,
    deleteTrainingTaskController,
    getAllTrainingTasksController,
    getCompletedTrainingTaskController,
    getTrainingTaskByIdController,
    getTrainingTaskCalculationController,
    updateTrainingTaskController,
} from '../controller/trainingTask.controller';

const router = express.Router();

// Get all training tasks (without ID)
router.get(
    '/training-task',
    requestLoggerMiddleware,
    authMiddleware,
    getAllTrainingTasksController
);

router.post(
    '/training-task',
    requestLoggerMiddleware,
    authMiddleware,
    createTrainingTaskController
);

router.put(
    '/training-task',
    requestLoggerMiddleware,
    authMiddleware,
    updateTrainingTaskController
);

router.get(
    '/training-task/:id',
    requestLoggerMiddleware,
    authMiddleware,
    getTrainingTaskByIdController
);

router.delete(
    '/training-task',
    requestLoggerMiddleware,
    authMiddleware,
    deleteTrainingTaskController
);

router.post(
    '/training-task-calculation',
    requestLoggerMiddleware,
    authMiddleware,
    getTrainingTaskCalculationController
);

router.get(
    '/completed-training-task',
    requestLoggerMiddleware,
    authMiddleware,
    getCompletedTrainingTaskController
);

export default router;
