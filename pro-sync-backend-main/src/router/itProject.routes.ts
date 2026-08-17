import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
    createITProjectController,
    getAllITProjectsController,
    getActiveITProjectsController,
    updateITProjectController,
    deleteITProjectController,
} from '../controller/itProject.controller';

const router = express.Router();

// Create IT project (Super Admin/Developer only)
router.post(
    '/create',
    requestLoggerMiddleware,
    authMiddleware,
    createITProjectController
);

// Get all IT projects
router.post(
    '/get-all',
    requestLoggerMiddleware,
    authMiddleware,
    getAllITProjectsController
);

// Get active IT projects
router.get(
    '/active',
    requestLoggerMiddleware,
    authMiddleware,
    getActiveITProjectsController
);

// Update IT project
router.put(
    '/update',
    requestLoggerMiddleware,
    authMiddleware,
    updateITProjectController
);

// Delete IT project
router.delete(
    '/delete',
    requestLoggerMiddleware,
    authMiddleware,
    deleteITProjectController
);

export default router;
