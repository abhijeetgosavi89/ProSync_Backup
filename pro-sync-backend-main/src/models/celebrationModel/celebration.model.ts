import mongoose, { Document, Schema } from "mongoose";
import {
    alertSummaryFields,
    IAlertSummary,
} from "../shared/alertHistory.schema";

/**
 * Celebrations: birthdays, work anniversaries, appraisals and custom events.
 *
 * Birthdays and anniversaries recur annually, so reminders are matched on
 * day-and-month rather than the stored year.
 */

export type CelebrationType =
    | "birthday"
    | "work_anniversary"
    | "appraisal"
    | "probation_confirmed"
    | "custom";

export type CelebrationVisibility = "public" | "team" | "private";

export interface ICelebrationReminder {
    daysBefore: number;
    enabled: boolean;
    /** Year this reminder last fired, so an annual event sends once per year. */
    sentForYear?: number;
}

export interface ICelebrationWish {
    _id?: mongoose.Types.ObjectId;
    senderId: mongoose.Types.ObjectId;
    senderName: string;
    senderImage?: string;
    message: string;
    emoji?: string;
    createdAt: Date;
}

export interface ICelebration extends Document, IAlertSummary {
    type: CelebrationType;
    employeeId?: mongoose.Types.ObjectId;
    customLabel?: string;
    /** For recurring events only day+month are significant. */
    date: Date;
    recurring: boolean;
    visibility: CelebrationVisibility;

    icon?: string;
    animationStyle?: string;

    /** Where reminder emails go — e.g. HR or the team lead. */
    alertEmails: string[];
    reminders: ICelebrationReminder[];

    /** Wishes posted by colleagues */
    wishes?: ICelebrationWish[];

    isActive: boolean;
    isDeleted: boolean;
    notes?: string;

    createdBy?: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;

    /** Virtuals */
    nextOccurrence?: Date;
    daysUntilNext?: number;
}

const celebrationSchema = new Schema<ICelebration>(
    {
        type: {
            type: String,
            enum: ["birthday", "work_anniversary", "appraisal", "probation_confirmed", "custom"],
            required: [true, "Celebration type is required"],
        },
        employeeId: { type: Schema.Types.ObjectId, ref: "employees" },
        customLabel: { type: String, trim: true },

        date: { type: Date, required: [true, "Celebration date is required"] },
        recurring: { type: Boolean, default: true },

        visibility: {
            type: String,
            enum: ["public", "team", "private"],
            default: "public",
        },

        icon: { type: String },
        animationStyle: { type: String, default: "confetti" },

        wishes: [
            {
                senderId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
                senderName: { type: String, required: true },
                senderImage: { type: String },
                message: { type: String, required: true, trim: true },
                emoji: { type: String, default: "🎉" },
                createdAt: { type: Date, default: Date.now },
            },
        ],

        alertEmails: [{ type: String, trim: true, lowercase: true }],

        reminders: {
            type: [
                new Schema<ICelebrationReminder>(
                    {
                        daysBefore: { type: Number, required: true, min: 0 },
                        enabled: { type: Boolean, default: true },
                        sentForYear: { type: Number },
                    },
                    { _id: true }
                ),
            ],
            // One week ahead (time to arrange something) and one day ahead.
            default: () => [
                { daysBefore: 7, enabled: true },
                { daysBefore: 1, enabled: true },
            ],
        },

        isActive: { type: Boolean, default: true },
        isDeleted: { type: Boolean, default: false },
        notes: { type: String, trim: true },

        createdBy: { type: Schema.Types.ObjectId, ref: "employees" },
        updatedBy: { type: Schema.Types.ObjectId, ref: "employees" },

        ...alertSummaryFields,
    },
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

/** Next time this event comes round (this year, or next if already passed). */
celebrationSchema.virtual("nextOccurrence").get(function (this: ICelebration) {
    if (!this.date) return undefined;
    const today = new Date(); today.setHours(0, 0, 0, 0);

    if (!this.recurring) return this.date;

    const src = new Date(this.date);
    let next = new Date(today.getFullYear(), src.getMonth(), src.getDate());
    if (next < today) next = new Date(today.getFullYear() + 1, src.getMonth(), src.getDate());
    return next;
});

celebrationSchema.virtual("daysUntilNext").get(function (this: ICelebration) {
    const next = (this as any).nextOccurrence as Date | undefined;
    if (!next) return undefined;
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return Math.round((next.getTime() - today.getTime()) / MS_PER_DAY);
});

celebrationSchema.index({ type: 1, isActive: 1, isDeleted: 1 });
celebrationSchema.index({ employeeId: 1, type: 1 });
celebrationSchema.index({ date: 1 });

const Celebration = mongoose.model<ICelebration>("Celebration", celebrationSchema);
export default Celebration;
