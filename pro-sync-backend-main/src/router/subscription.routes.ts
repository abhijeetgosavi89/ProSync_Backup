import express, { RequestHandler } from "express";
import { authMiddleware, authorizeRoles } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import {
    getSubscriptionsController,
    getSubscriptionStatsController,
    getSubscriptionByIdController,
    createSubscriptionController,
    updateSubscriptionController,
    deleteSubscriptionController,
    getSubscriptionAlertHistoryController,
    runSubscriptionRemindersController,
} from "../controller/subscription.controller";

const router = express.Router();

/**
 * Subscriptions are Super-Admin only.
 *
 * They expose company financials — vendor contracts, spend, renewal terms —
 * so every route below is gated. authorizeRoles already bypasses for the
 * 'Super' and 'Super Developer' roles, and denies everyone else with a 403.
 */
const superAdminOnly = authorizeRoles("Super", "Super Developer") as RequestHandler;

router.use("/subscriptions", authMiddleware as RequestHandler, superAdminOnly);

router.get(
    "/subscriptions",
    requestLoggerMiddleware,
    getSubscriptionsController as RequestHandler
);

router.get(
    "/subscriptions/stats",
    requestLoggerMiddleware,
    getSubscriptionStatsController as RequestHandler
);

router.post(
    "/subscriptions/run-reminders",
    requestLoggerMiddleware,
    runSubscriptionRemindersController as RequestHandler
);

router.get(
    "/subscriptions/:id",
    requestLoggerMiddleware,
    getSubscriptionByIdController as RequestHandler
);

router.get(
    "/subscriptions/:id/alert-history",
    requestLoggerMiddleware,
    getSubscriptionAlertHistoryController as RequestHandler
);

router.post(
    "/subscriptions",
    requestLoggerMiddleware,
    createSubscriptionController as RequestHandler
);

router.put(
    "/subscriptions/:id",
    requestLoggerMiddleware,
    updateSubscriptionController as RequestHandler
);

router.delete(
    "/subscriptions/:id",
    requestLoggerMiddleware,
    deleteSubscriptionController as RequestHandler
);

export default router;
