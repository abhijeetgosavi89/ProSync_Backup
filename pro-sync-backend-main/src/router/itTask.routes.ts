import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
  createITTaskController,
  updateITTaskController,
  deleteITTaskController,
  getITTasksController,
  getCompletedITTasksController,
  getITTaskCalculationController,
  getITTaskByIdController,
} from '../controller/itTask.controller';

const router = express.Router();

router.post(
  '/it-task',
  requestLoggerMiddleware,
  authMiddleware,
  createITTaskController
);

router.put(
  '/it-task',
  requestLoggerMiddleware,
  authMiddleware,
  updateITTaskController
);

router.delete(
  '/it-task',
  requestLoggerMiddleware,
  authMiddleware,
  deleteITTaskController
);

router.get(
  '/it-task/all',
  requestLoggerMiddleware,
  authMiddleware,
  getITTasksController
);

router.get(
  '/it-task/:id',
  requestLoggerMiddleware,
  authMiddleware,
  getITTaskByIdController
);

router.get(
  '/completed-it-task',
  requestLoggerMiddleware,
  authMiddleware,
  getCompletedITTasksController
);

router.post(
  '/it-task-calculation',
  requestLoggerMiddleware,
  authMiddleware,
  getITTaskCalculationController
);

export default router;
