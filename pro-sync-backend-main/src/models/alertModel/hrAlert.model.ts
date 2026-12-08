import mongoose, { Schema } from "mongoose";

/**
 * One row per HR alert / celebration message, keyed so the same event is only ever announced once
 * (cron re-runs, several server processes). Also the delivery log for Teams: status, attempts, last error.
 */
const hrAlertSchema = new Schema(
    {
        key: { type: String, required: true, unique: true },
        channel: { type: String, enum: ["hr", "celebration", "test"], required: true },
        kind: { type: String, required: true }, // e.g. probation_started, probation_due, document_expiring, celebrations_today
        title: { type: String, required: true },
        text: String,
        icon: String,
        tone: String,
        link: String,
        employeeId: { type: Schema.Types.ObjectId, ref: "employees" },
        /** Groups the alerts raised in one cron run into one Teams card. */
        batchId: String,
        /** Pre-built Teams card for one-off messages (celebrations, decisions). */
        card: Schema.Types.Mixed,
        teams: {
            status: { type: String, enum: ["pending", "sent", "failed", "skipped"], default: "pending" },
            attempts: { type: Number, default: 0 },
            lastError: String,
            sentAt: Date,
            reason: String, // why skipped
        },
        createdBy: { type: Schema.Types.ObjectId, ref: "employees" },
    },
    { timestamps: true, collection: "hr_alerts" }
);
hrAlertSchema.index({ "teams.status": 1, createdAt: -1 });
hrAlertSchema.index({ channel: 1, createdAt: -1 });

export const HrAlert = mongoose.models.HrAlert || mongoose.model("HrAlert", hrAlertSchema);
