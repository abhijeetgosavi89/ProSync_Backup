import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
    createManagementProjectController,
    getAllManagementProjectsController,
    getActiveManagementProjectsController,
    updateManagementProjectController,
    deleteManagementProjectController,
} from '../controller/managementProject.controller';

const router = express.Router();

/**
 * Management Project Routes
 * - Create, Update, Delete: Super Admin only (enforced in controller)
 * - Get All, Get Active: All authenticated admins
 */

// Create management project (Super Admin only)
router.post(
    '/create',
    requestLoggerMiddleware,
    authMiddleware,
    createManagementProjectController
);

// Get all management projects (paginated, searchable)
router.post(
    '/get-all',
    requestLoggerMiddleware,
    authMiddleware,
    getAllManagementProjectsController
);

// Get active management projects (for dropdowns)
router.get(
    '/active',
    requestLoggerMiddleware,
    authMiddleware,
    getActiveManagementProjectsController
);

// Update management project (Super Admin only)
router.put(
    '/update',
    requestLoggerMiddleware,
    authMiddleware,
    updateManagementProjectController
);

// Delete management project (Super Admin only)
router.delete(
    '/delete',
    requestLoggerMiddleware,
    authMiddleware,
    deleteManagementProjectController
);

export default router;
