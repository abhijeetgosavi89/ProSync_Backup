import { Request, Response } from "express";
import {
    listCelebrations,
    getCelebrationById,
    createCelebration,
    updateCelebration,
    softDeleteCelebration,
    syncWorkAnniversaries,
    syncBirthdays,
    addCelebrationWish,
    processCelebrationReminders,
    getTodaysCelebrations,
} from "../services/celebrationService";

function fail(res: Response, status: number, message: string, extra: any = {}) {
    res.status(status).json({ success: false, message, ...extra });
}

export const getCelebrationsController = async (req: Request, res: Response) => {
    try {
        const { type, upcomingDays, includeInactive } = req.query as any;
        const items = await listCelebrations({
            type,
            upcomingDays: upcomingDays ? parseInt(upcomingDays, 10) : undefined,
            includeInactive: includeInactive === "true",
        });
        res.status(200).json({ success: true, celebrations: items, total: items.length });
    } catch (error: any) {
        console.error("Error listing celebrations:", error?.message, error?.stack);
        fail(res, 500, error?.message || "Could not load celebrations. Please try again.", { error: error?.message, stack: error?.stack });
    }
};

/** Public-safe feed for the home page banner. */
export const getTodaysCelebrationsController = async (_req: Request, res: Response) => {
    try {
        const items = await getTodaysCelebrations();
        res.status(200).json({ success: true, celebrations: items });
    } catch (error: any) {
        console.error("Error fetching today's celebrations:", error?.message, error?.stack);
        fail(res, 500, error?.message || "Could not load today's celebrations.", { error: error?.message, stack: error?.stack });
    }
};

export const getCelebrationByIdController = async (req: Request, res: Response) => {
    try {
        const item = await getCelebrationById(req.params.id);
        if (!item) return fail(res, 404, "Celebration not found. It may have been deleted.");
        res.status(200).json({ success: true, celebration: item });
    } catch (error: any) {
        console.error("Error fetching celebration:", error);
        fail(res, 500, "Could not load this celebration.");
    }
};

export const createCelebrationController = async (req: Request, res: Response) => {
    try {
        const { type, date, employeeId, customLabel } = req.body || {};

        if (!type) return fail(res, 400, "Celebration type is required.", { field: "type" });
        if (!date) return fail(res, 400, "A date is required.", { field: "date" });
        if (isNaN(new Date(date).getTime()))
            return fail(res, 400, "That date is not valid.", { field: "date" });

        // Person-linked types need an employee; custom events need a label.
        if (["birthday", "work_anniversary", "appraisal"].includes(type) && !employeeId)
            return fail(res, 400, `An employee must be selected for a ${type.replace("_", " ")}.`, { field: "employeeId" });
        if (type === "custom" && !customLabel?.trim())
            return fail(res, 400, "A label is required for a custom event.", { field: "customLabel" });

        const item = await createCelebration(req.body, (req as any).user?._id);
        res.status(201).json({ success: true, message: "Celebration created", celebration: item });
    } catch (error: any) {
        console.error("Error creating celebration:", error);
        if (error?.name === "ValidationError") {
            const detail = Object.values(error.errors || {}).map((e: any) => e.message).join(" • ");
            return fail(res, 400, detail || "Some fields are invalid.");
        }
        fail(res, 500, "Could not create the celebration. Please try again.");
    }
};

export const updateCelebrationController = async (req: Request, res: Response) => {
    try {
        if (req.body?.date && isNaN(new Date(req.body.date).getTime()))
            return fail(res, 400, "That date is not valid.", { field: "date" });

        const item = await updateCelebration(req.params.id, req.body, (req as any).user?._id);
        if (!item) return fail(res, 404, "Celebration not found. It may have been deleted.");
        res.status(200).json({ success: true, message: "Celebration updated", celebration: item });
    } catch (error: any) {
        console.error("Error updating celebration:", error);
        if (error?.name === "ValidationError") {
            const detail = Object.values(error.errors || {}).map((e: any) => e.message).join(" • ");
            return fail(res, 400, detail || "Some fields are invalid.");
        }
        fail(res, 500, "Could not update the celebration. Please try again.");
    }
};

export const deleteCelebrationController = async (req: Request, res: Response) => {
    try {
        const item = await softDeleteCelebration(req.params.id, (req as any).user?._id);
        if (!item) return fail(res, 404, "Celebration not found. It may already be deleted.");
        res.status(200).json({ success: true, message: "Celebration deleted" });
    } catch (error: any) {
        console.error("Error deleting celebration:", error);
        fail(res, 500, "Could not delete the celebration. Please try again.");
    }
};

export const getCelebrationAlertHistoryController = async (req: Request, res: Response) => {
    try {
        const item = await getCelebrationById(req.params.id);
        if (!item) return fail(res, 404, "Celebration not found.");

        const history = [...(item.alertHistory || [])].sort(
            (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime()
        );

        res.status(200).json({
            success: true,
            summary: {
                alertsSentCount: item.alertsSentCount || 0,
                alertsFailedCount: item.alertsFailedCount || 0,
                lastAlertAt: item.lastAlertAt,
                lastAlertStatus: item.lastAlertStatus,
                totalAttempts: history.length,
            },
            history,
        });
    } catch (error: any) {
        console.error("Error fetching celebration alert history:", error);
        fail(res, 500, "Could not load alert history.");
    }
};

/** Backfill work anniversaries from dateOfJoining, which already exists. */
export const syncWorkAnniversariesController = async (req: Request, res: Response) => {
    try {
        const result = await syncWorkAnniversaries((req as any).user?._id);
        res.status(200).json({
            success: true,
            message: result.created
                ? `Created ${result.created} work anniversary record(s)`
                : "All employees already have a work anniversary record",
            ...result,
        });
    } catch (error: any) {
        console.error("Error syncing work anniversaries:", error);
        fail(res, 500, "Could not sync work anniversaries.");
    }
};

export const runCelebrationRemindersController = async (_req: Request, res: Response) => {
    try {
        const stats = await processCelebrationReminders();
        res.status(200).json({
            success: true,
            message: `Checked ${stats.checked}: ${stats.sent} sent, ${stats.failed} failed, ${stats.skipped} skipped`,
            stats,
        });
    } catch (error: any) {
        console.error("Error running celebration reminders:", error);
        fail(res, 500, "Could not run reminders. Check the mail configuration.");
    }
};

/** Sync / backfill birthdays from employee dateOfBirth */
export const syncBirthdaysController = async (req: Request, res: Response) => {
    try {
        const result = await syncBirthdays((req as any).user?._id);
        res.status(200).json({
            success: true,
            message: `Birthday sync completed: ${result.created} created, ${result.updated} updated`,
            ...result,
        });
    } catch (error: any) {
        console.error("Error syncing birthdays:", error);
        fail(res, 500, "Could not sync birthdays.");
    }
};

/** Post a birthday wish / greeting */
export const sendCelebrationWishController = async (req: Request, res: Response) => {
    try {
        const { message, emoji } = req.body || {};
        const sender = (req as any).user;

        if (!sender) {
            return fail(res, 401, "You must be logged in to send a wish.");
        }

        const updated = await addCelebrationWish(req.params.id, sender, {
            message: message || "Happy Birthday! 🎉",
            emoji: emoji || "🎉",
        });

        res.status(200).json({
            success: true,
            message: "Wish sent successfully!",
            celebration: updated,
        });
    } catch (error: any) {
        console.error("Error sending celebration wish:", error);
        fail(res, 400, error.message || "Could not send wish.");
    }
};

