import { Schema } from "mongoose";

/**
 * Shared alert-delivery tracking.
 *
 * Used by both subscription renewals and celebration reminders so the two
 * features report status identically. Every send attempt is appended here —
 * successes AND failures — because "did the reminder actually go out?" is the
 * whole point of a reminder system, and a silent failure is worse than none.
 */

export type AlertStatus = "sent" | "failed" | "skipped";

export interface IAlertHistoryEntry {
    /** Which reminder produced this, e.g. 7 or 1 days before. */
    daysBefore: number;
    /** The event date this alert was warning about. */
    targetDate: Date;
    sentAt: Date;
    status: AlertStatus;
    recipients: string[];
    subject?: string;
    /** Populated when status is "failed" — the actual transport error. */
    error?: string;
    /** Populated when status is "skipped" — e.g. no recipients configured. */
    reason?: string;
    /** 1 for the first try, incremented on retry. */
    attempt: number;
}

export const AlertHistoryEntrySchema = new Schema<IAlertHistoryEntry>(
    {
        daysBefore: { type: Number, required: true },
        targetDate: { type: Date, required: true },
        sentAt: { type: Date, required: true, default: Date.now },
        status: {
            type: String,
            enum: ["sent", "failed", "skipped"],
            required: true,
        },
        recipients: [{ type: String }],
        subject: { type: String },
        error: { type: String },
        reason: { type: String },
        attempt: { type: Number, default: 1 },
    },
    { _id: true }
);

/**
 * Fields every alert-capable document carries, so the UI can show current
 * status without walking the whole history array.
 */
export interface IAlertSummary {
    alertsSentCount: number;
    alertsFailedCount: number;
    lastAlertAt?: Date;
    lastAlertStatus?: AlertStatus;
    alertHistory: IAlertHistoryEntry[];
}

export const alertSummaryFields = {
    alertsSentCount: { type: Number, default: 0 },
    alertsFailedCount: { type: Number, default: 0 },
    lastAlertAt: { type: Date },
    lastAlertStatus: {
        type: String,
        enum: ["sent", "failed", "skipped"],
    },
    alertHistory: { type: [AlertHistoryEntrySchema], default: [] },
};
