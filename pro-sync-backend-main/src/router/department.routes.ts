import express, { RequestHandler } from 'express';
import { departmentController } from '../controller/departmentController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = express.Router();

/**
 * Department Routes
 * 
 * Base path when mounted: /department
 */

// GET /department - Get all departments
router.get(
    '/',
    authMiddleware as RequestHandler,
    departmentController.getAllDepartments as RequestHandler
);

// POST /department/get-all - Get all departments (for compatibility with PostCall)
router.post(
    '/get-all',
    authMiddleware as RequestHandler,
    departmentController.getAllDepartments as RequestHandler
);

// GET /department/:id - Get single department
router.get(
    '/:id',
    authMiddleware as RequestHandler,
    departmentController.getDepartmentById as RequestHandler
);

// POST /department - Create new department
router.post(
    '/',
    authMiddleware as RequestHandler,
    departmentController.createDepartment as RequestHandler
);

// PUT /department/:id - Update department
router.put(
    '/:id',
    authMiddleware as RequestHandler,
    departmentController.updateDepartment as RequestHandler
);

// DELETE /department/:id - Delete department
router.delete(
    '/:id',
    authMiddleware as RequestHandler,
    departmentController.deleteDepartment as RequestHandler
);

export default router;
