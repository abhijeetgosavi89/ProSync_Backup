import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import requestLoggerMiddleware from '../middleware/requestLogger';
import {
    createProjectController,
    deleteProjectController,
    getAllLiveProjectsV2Controller,
    getProjectByIdController,
    updateProjectController,
    linkProjectsController,
    unlinkProjectsController,
    getLinkedProjectsController,
} from '../controller/project.controller';

const router = express.Router();

router.post(
    '/project',
    authMiddleware,
    requestLoggerMiddleware,
    createProjectController
);

router.put(
    '/project',
    authMiddleware,
    requestLoggerMiddleware,
    updateProjectController
);

router.delete(
    '/project',
    authMiddleware,
    requestLoggerMiddleware,
    deleteProjectController
);

router.get(
    '/project/:id',
    authMiddleware,
    requestLoggerMiddleware,
    getProjectByIdController
);

router.post(
    '/project/get-all-projects-v2',
    authMiddleware,
    requestLoggerMiddleware,
    getAllLiveProjectsV2Controller
);

// Project Linking Routes
router.post(
    '/project/link',
    authMiddleware,
    requestLoggerMiddleware,
    linkProjectsController
);

router.post(
    '/project/unlink',
    authMiddleware,
    requestLoggerMiddleware,
    unlinkProjectsController
);

router.get(
    '/project/:id/linked',
    authMiddleware,
    requestLoggerMiddleware,
    getLinkedProjectsController
);

export default router;
