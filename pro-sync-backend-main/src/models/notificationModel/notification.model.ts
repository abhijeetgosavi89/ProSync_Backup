import mongoose, { Schema, Document } from "mongoose";

/**
 * 🔔 Notification Model
 * Stores in-app notifications for users
 */

export interface INotification extends Document {
    userId: mongoose.Types.ObjectId;
    type: "error_assigned" | "task_assigned" | "task_due_soon" | "task_overdue" | "task_completed" | "comment_added" | "system" | "task_updated" | "task_status_changed" | "worklog_updated" | "stage_changed" | "task_acknowledged" | "hours_overbudget" | "acknowledgment_reminder" | "bottleneck_warning" | "inventory";
    title: string;
    message: string;
    read: boolean;
    taskId?: mongoose.Types.ObjectId;
    errorId?: mongoose.Types.ObjectId;
    metadata?: Record<string, any>;
    /** Hidden from the list until this moment passes. Null/absent = visible. */
    snoozedUntil?: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            // index: true, // Covered by compound index
        },
        type: {
            type: String,
            enum: [
                "error_assigned",
                "task_assigned",
                "task_due_soon",
                "task_overdue",
                "task_completed",
                "comment_added",
                "system",
                "task_updated",
                "task_status_changed",
                "worklog_updated",
                "stage_changed",
                "task_acknowledged",
                "hours_overbudget",
                "acknowledgment_reminder",
                "bottleneck_warning",
                "inventory",
                "leave",
                "info",
                "warning",
                "error",
                "success"
            ],
            default: "system",
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        message: {
            type: String,
            required: true,
            trim: true,
        },
        read: {
            type: Boolean,
            default: false,
            // index: true - Covered by compound index below
        },
        taskId: {
            type: Schema.Types.ObjectId,
            ref: "Task",
        },
        errorId: {
            type: Schema.Types.ObjectId,
            ref: "Error",
        },
        metadata: {
            type: Schema.Types.Mixed,
        },
        // Snooze rather than dismiss: an unread notification a user isn't ready
        // to act on should come back, not vanish. Storing the moment (not a
        // duration) means it survives restarts and is comparable in a query.
        snoozedUntil: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Compound index for efficient queries
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
// The list query filters on snoozedUntil, so it belongs in an index.
notificationSchema.index({ userId: 1, snoozedUntil: 1, createdAt: -1 });

// Auto-delete old notifications (keep last 100 per user)
notificationSchema.pre("save", async function (next) {
    const UserNotification = mongoose.model("UserNotification");
    const count = await UserNotification.countDocuments({ userId: this.userId });
    if (count > 100) {
        const oldNotifications = await UserNotification.find({ userId: this.userId })
            .sort({ createdAt: 1 })
            .limit(count - 100);
        await UserNotification.deleteMany({
            _id: { $in: oldNotifications.map((n) => n._id) },
        });
    }
    next();
});

// ✅ FIXED: Clear any cached model to avoid schema conflicts
// The old model (SystemNotification from notificatiomModel) uses different fields like employeeId/description
// This ensures we always use the correct schema even if there are import order issues
const MODEL_NAME = "UserNotification";

// Delete cached model if it exists with wrong schema
if (mongoose.models[MODEL_NAME]) {
    delete mongoose.models[MODEL_NAME];
}

const Notification = mongoose.model<INotification>(MODEL_NAME, notificationSchema);

export default Notification;
