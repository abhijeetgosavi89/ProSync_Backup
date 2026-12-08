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

// Version timeline + history of a System Admin project (Super Admin/Developer only)
router.get(
    '/:id/timeline',
    authMiddleware,
    async (req: express.Request, res: express.Response) => {
        const user = (req as any).user;
        if (!['Super', 'Super Developer'].includes(user?.userRole)) {
            res.status(403).json({ message: 'Access Denied' });
            return;
        }
        try {
            const { projectTimeline } = await import('../services/it/systemAdminService');
            res.json(await projectTimeline(String(req.params.id)));
        } catch (e: any) {
            res.status(e?.status || 500).json({ message: e?.status ? e.message : 'Could not load the project timeline' });
        }
    }
);

export default router;
