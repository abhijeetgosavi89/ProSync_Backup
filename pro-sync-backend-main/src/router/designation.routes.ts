import express, { RequestHandler } from 'express';
import { designationController } from '../controller/designationController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = express.Router();

/**
 * Designation Routes
 * 
 * Base path when mounted: /designation
 */

// GET /designation - Get all designations
router.get(
    '/',
    authMiddleware as RequestHandler,
    designationController.getAllDesignations as RequestHandler
);

// GET /designation/stats - Get designation statistics for dashboard
router.get(
    '/stats',
    authMiddleware as RequestHandler,
    designationController.getDesignationStats as RequestHandler
);

// POST /designation/seed - Seed default designations
router.post(
    '/seed',
    authMiddleware as RequestHandler,
    designationController.seedDefaults as RequestHandler
);

// GET /designation/:id - Get single designation
router.get(
    '/:id',
    authMiddleware as RequestHandler,
    designationController.getDesignationById as RequestHandler
);

// POST /designation - Create new designation
router.post(
    '/',
    authMiddleware as RequestHandler,
    designationController.createDesignation as RequestHandler
);

// PUT /designation/:id - Update designation
router.put(
    '/:id',
    authMiddleware as RequestHandler,
    designationController.updateDesignation as RequestHandler
);

// DELETE /designation/:id - Delete designation (soft delete)
router.delete(
    '/:id',
    authMiddleware as RequestHandler,
    designationController.deleteDesignation as RequestHandler
);

export default router;
