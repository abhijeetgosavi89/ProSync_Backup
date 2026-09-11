import express, { RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import {
    getCelebrationsController,
    getTodaysCelebrationsController,
    getCelebrationByIdController,
    createCelebrationController,
    updateCelebrationController,
    deleteCelebrationController,
    getCelebrationAlertHistoryController,
    syncWorkAnniversariesController,
    syncBirthdaysController,
    sendCelebrationWishController,
    runCelebrationRemindersController,
} from "../controller/celebration.controller";

const router = express.Router();

const adminOnly = authorizeRoles(
    "Super",
    "Super Developer",
    "admin",
    "Admin"
) as RequestHandler;

/**
 * Reads are open to any authenticated user — the home-page banner needs them,
 * and the service already filters out `visibility: "private"` entries.
 * Writes are admin-only.
 */

router.get(
    "/celebrations/today",
    authMiddleware as RequestHandler,
    requestLoggerMiddleware,
    getTodaysCelebrationsController as RequestHandler
);

router.get(
    "/celebrations",
    authMiddleware as RequestHandler,
    requestLoggerMiddleware,
    getCelebrationsController as RequestHandler
);

router.get(
    "/celebrations/:id",
    authMiddleware as RequestHandler,
    requestLoggerMiddleware,
    getCelebrationByIdController as RequestHandler
);

router.get(
    "/celebrations/:id/alert-history",
    authMiddleware as RequestHandler,
    adminOnly,
    requestLoggerMiddleware,
    getCelebrationAlertHistoryController as RequestHandler
);

router.post(
    "/celebrations",
    authMiddleware as RequestHandler,
    adminOnly,
    requestLoggerMiddleware,
    createCelebrationController as RequestHandler
);

router.post(
    "/celebrations/sync-anniversaries",
    authMiddleware as RequestHandler,
    adminOnly,
    requestLoggerMiddleware,
    syncWorkAnniversariesController as RequestHandler
);

router.post(
    "/celebrations/sync-birthdays",
    authMiddleware as RequestHandler,
    adminOnly,
    requestLoggerMiddleware,
    syncBirthdaysController as RequestHandler
);

router.post(
    "/celebrations/:id/wish",
    authMiddleware as RequestHandler,
    requestLoggerMiddleware,
    sendCelebrationWishController as RequestHandler
);

router.post(
    "/celebrations/run-reminders",
    authMiddleware as RequestHandler,
    adminOnly,
    requestLoggerMiddleware,
    runCelebrationRemindersController as RequestHandler
);

router.put(
    "/celebrations/:id",
    authMiddleware as RequestHandler,
    adminOnly,
    requestLoggerMiddleware,
    updateCelebrationController as RequestHandler
);

router.delete(
    "/celebrations/:id",
    authMiddleware as RequestHandler,
    adminOnly,
    requestLoggerMiddleware,
    deleteCelebrationController as RequestHandler
);

export default router;
