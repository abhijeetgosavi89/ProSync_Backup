import { Request, Response } from "express";
import {
    listSubscriptions,
    getSubscriptionById,
    createSubscription,
    updateSubscription,
    softDeleteSubscription,
    getSubscriptionStats,
    processSubscriptionReminders,
} from "../services/subscriptionService";

/**
 * Errors are returned with a specific `message` so the frontend can show the
 * real reason. apicall.js surfaces `data.message` directly.
 */
function fail(res: Response, status: number, message: string, extra: any = {}) {
    res.status(status).json({ success: false, message, ...extra });
}

export const getSubscriptionsController = async (req: Request, res: Response) => {
    try {
        const { status, category, tag, departmentId, search, page, limit } = req.query as any;
        const result = await listSubscriptions({
            status, category, tag, departmentId, search,
            page: page ? parseInt(page, 10) : undefined,
            limit: limit ? parseInt(limit, 10) : undefined,
        });
        res.status(200).json({ success: true, ...result });
    } catch (error: any) {
        console.error("Error listing subscriptions:", error);
        fail(res, 500, "Could not load subscriptions. Please try again.");
    }
};

export const getSubscriptionStatsController = async (_req: Request, res: Response) => {
    try {
        const stats = await getSubscriptionStats();
        res.status(200).json({ success: true, stats });
    } catch (error: any) {
        console.error("Error building subscription stats:", error);
        fail(res, 500, "Could not calculate subscription statistics.");
    }
};

export const getSubscriptionByIdController = async (req: Request, res: Response) => {
    try {
        const sub = await getSubscriptionById(req.params.id);
        if (!sub) return fail(res, 404, "Subscription not found. It may have been deleted.");
        res.status(200).json({ success: true, subscription: sub });
    } catch (error: any) {
        console.error("Error fetching subscription:", error);
        fail(res, 500, "Could not load this subscription.");
    }
};

export const createSubscriptionController = async (req: Request, res: Response) => {
    try {
        const { name, cost, renewalDate } = req.body || {};

        if (!name?.trim()) return fail(res, 400, "Subscription name is required.", { field: "name" });
        if (cost?.amount == null || isNaN(Number(cost.amount)))
            return fail(res, 400, "A valid cost amount is required.", { field: "cost.amount" });
        if (Number(cost.amount) < 0)
            return fail(res, 400, "Cost cannot be negative.", { field: "cost.amount" });
        if (!renewalDate) return fail(res, 400, "Renewal date is required.", { field: "renewalDate" });
        if (isNaN(new Date(renewalDate).getTime()))
            return fail(res, 400, "Renewal date is not a valid date.", { field: "renewalDate" });

        const sub = await createSubscription(req.body, (req as any).user?._id);
        res.status(201).json({ success: true, message: "Subscription created", subscription: sub });
    } catch (error: any) {
        console.error("Error creating subscription:", error);
        if (error?.name === "ValidationError") {
            const detail = Object.values(error.errors || {}).map((e: any) => e.message).join(" • ");
            return fail(res, 400, detail || "Some fields are invalid.");
        }
        fail(res, 500, "Could not create the subscription. Please try again.");
    }
};

export const updateSubscriptionController = async (req: Request, res: Response) => {
    try {
        if (req.body?.cost?.amount != null && Number(req.body.cost.amount) < 0)
            return fail(res, 400, "Cost cannot be negative.", { field: "cost.amount" });

        const sub = await updateSubscription(req.params.id, req.body, (req as any).user?._id);
        if (!sub) return fail(res, 404, "Subscription not found. It may have been deleted.");
        res.status(200).json({ success: true, message: "Subscription updated", subscription: sub });
    } catch (error: any) {
        console.error("Error updating subscription:", error);
        if (error?.name === "ValidationError") {
            const detail = Object.values(error.errors || {}).map((e: any) => e.message).join(" • ");
            return fail(res, 400, detail || "Some fields are invalid.");
        }
        fail(res, 500, "Could not update the subscription. Please try again.");
    }
};

export const deleteSubscriptionController = async (req: Request, res: Response) => {
    try {
        const sub = await softDeleteSubscription(req.params.id, (req as any).user?._id);
        if (!sub) return fail(res, 404, "Subscription not found. It may already be deleted.");
        res.status(200).json({ success: true, message: "Subscription deleted" });
    } catch (error: any) {
        console.error("Error deleting subscription:", error);
        fail(res, 500, "Could not delete the subscription. Please try again.");
    }
};

/** Alert history for one subscription — status, counts, and every attempt. */
export const getSubscriptionAlertHistoryController = async (req: Request, res: Response) => {
    try {
        const sub = await getSubscriptionById(req.params.id);
        if (!sub) return fail(res, 404, "Subscription not found.");

        const history = [...(sub.alertHistory || [])].sort(
            (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime()
        );

        res.status(200).json({
            success: true,
            summary: {
                alertsSentCount: sub.alertsSentCount || 0,
                alertsFailedCount: sub.alertsFailedCount || 0,
                lastAlertAt: sub.lastAlertAt,
                lastAlertStatus: sub.lastAlertStatus,
                totalAttempts: history.length,
            },
            history,
        });
    } catch (error: any) {
        console.error("Error fetching alert history:", error);
        fail(res, 500, "Could not load alert history.");
    }
};

/** Manual trigger, useful for verifying mail config without waiting for cron. */
export const runSubscriptionRemindersController = async (_req: Request, res: Response) => {
    try {
        const stats = await processSubscriptionReminders();
        res.status(200).json({
            success: true,
            message: `Checked ${stats.checked}: ${stats.sent} sent, ${stats.failed} failed, ${stats.skipped} skipped`,
            stats,
        });
    } catch (error: any) {
        console.error("Error running subscription reminders:", error);
        fail(res, 500, "Could not run reminders. Check the mail configuration.");
    }
};
