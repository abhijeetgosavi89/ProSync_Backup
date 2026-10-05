import mongoose, { Document, Schema } from "mongoose";
import {
    alertSummaryFields,
    IAlertSummary,
} from "../shared/alertHistory.schema";

/**
 * Company software / SaaS subscriptions — what we pay for, when it renews,
 * and who needs to be warned before it does.
 */

export type BillingCycle = "monthly" | "quarterly" | "half-yearly" | "annual" | "one-time";
export type SubscriptionStatus = "active" | "cancelled" | "expired";
export type LicenseType = "per_user" | "per_device" | "site" | "concurrent";

export interface ISubscriptionReminder {
    daysBefore: number;
    enabled: boolean;
    /** Set once fired for the current renewal cycle; cleared on renewal roll-forward. */
    sentForRenewalDate?: Date;
}

export interface ISubscription extends Document, IAlertSummary {
    name: string;
    vendor?: string;
    category?: string;
    description?: string;

    cost: {
        amount: number;
        currency: string;
        billingCycle: BillingCycle;
    };

    startDate?: Date;
    renewalDate: Date;
    autoRenew: boolean;
    /**
     * Notice period required to cancel. The real deadline is
     * renewalDate - cancellationNoticeDays, which is what actually traps
     * companies into unwanted renewals.
     */
    cancellationNoticeDays: number;

    ownerId?: mongoose.Types.ObjectId;
    departmentId?: mongoose.Types.ObjectId;
    tags: string[];

    seats: {
        total?: number;
        used?: number;
    };

    /**
     * When on, seats are handed out to employees through Inventory → Licenses
     * and `seats.used` is derived from active LicenseAssignments, not typed in.
     */
    trackLicenses: boolean;
    licenseType: LicenseType;
    productKey?: string;

    /** Where renewal alerts go. Free-form so finance/shared inboxes work. */
    alertEmails: string[];
    reminders: ISubscriptionReminder[];

    status: SubscriptionStatus;
    notes?: string;

    costHistory: { date: Date; amount: number; note?: string }[];

    isDeleted: boolean;
    createdBy?: mongoose.Types.ObjectId;
    updatedBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;

    /** Virtuals */
    monthlyEquivalent?: number;
    cancelByDate?: Date;
    daysUntilRenewal?: number;
}

const subscriptionSchema = new Schema<ISubscription>(
    {
        name: {
            type: String,
            required: [true, "Subscription name is required"],
            trim: true,
        },
        vendor: { type: String, trim: true },
        category: { type: String, trim: true },
        description: { type: String, trim: true },

        cost: {
            amount: {
                type: Number,
                required: [true, "Cost amount is required"],
                min: [0, "Cost cannot be negative"],
            },
            currency: { type: String, default: "INR", uppercase: true, trim: true },
            billingCycle: {
                type: String,
                enum: ["monthly", "quarterly", "half-yearly", "annual", "one-time"],
                default: "annual",
            },
        },

        startDate: { type: Date },
        renewalDate: {
            type: Date,
            required: [true, "Renewal date is required"],
        },
        autoRenew: { type: Boolean, default: true },
        cancellationNoticeDays: {
            type: Number,
            default: 0,
            min: [0, "Notice period cannot be negative"],
        },

        ownerId: { type: Schema.Types.ObjectId, ref: "employees" },
        departmentId: { type: Schema.Types.ObjectId, ref: "Department" },
        tags: [{ type: String, trim: true }],

        seats: {
            total: { type: Number, min: 0 },
            used: { type: Number, min: 0 },
        },

        trackLicenses: { type: Boolean, default: false },
        licenseType: {
            type: String,
            enum: ["per_user", "per_device", "site", "concurrent"],
            default: "per_user",
        },
        // Never returned by default queries — keys are secrets.
        productKey: { type: String, trim: true, select: false },

        alertEmails: [{ type: String, trim: true, lowercase: true }],

        reminders: {
            type: [
                new Schema<ISubscriptionReminder>(
                    {
                        daysBefore: { type: Number, required: true, min: 0 },
                        enabled: { type: Boolean, default: true },
                        sentForRenewalDate: { type: Date },
                    },
                    { _id: true }
                ),
            ],
            // Industry-standard cadence: enough warning to negotiate, plus a
            // final nudge before the cancellation window closes.
            default: () => [
                { daysBefore: 90, enabled: true },
                { daysBefore: 60, enabled: true },
                { daysBefore: 30, enabled: true },
                { daysBefore: 7, enabled: true },
            ],
        },

        status: {
            type: String,
            enum: ["active", "cancelled", "expired"],
            default: "active",
        },
        notes: { type: String, trim: true },

        costHistory: [
            {
                date: { type: Date, default: Date.now },
                amount: { type: Number, required: true },
                note: { type: String, trim: true },
            },
        ],

        isDeleted: { type: Boolean, default: false },
        createdBy: { type: Schema.Types.ObjectId, ref: "employees" },
        updatedBy: { type: Schema.Types.ObjectId, ref: "employees" },

        ...alertSummaryFields,
    },
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

/** Normalise every cycle to a monthly figure so mixed cycles are comparable. */
subscriptionSchema.virtual("monthlyEquivalent").get(function (this: ISubscription) {
    const amount = this.cost?.amount || 0;
    switch (this.cost?.billingCycle) {
        case "monthly": return amount;
        case "quarterly": return amount / 3;
        case "half-yearly": return amount / 6;
        case "annual": return amount / 12;
        case "one-time": return 0; // not recurring spend
        default: return amount;
    }
});

/** The date by which you must act to avoid an unwanted renewal. */
subscriptionSchema.virtual("cancelByDate").get(function (this: ISubscription) {
    if (!this.renewalDate) return undefined;
    const d = new Date(this.renewalDate);
    d.setDate(d.getDate() - (this.cancellationNoticeDays || 0));
    return d;
});

subscriptionSchema.virtual("daysUntilRenewal").get(function (this: ISubscription) {
    if (!this.renewalDate) return undefined;
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const renewal = new Date(this.renewalDate); renewal.setHours(0, 0, 0, 0);
    return Math.round((renewal.getTime() - today.getTime()) / MS_PER_DAY);
});

subscriptionSchema.index({ renewalDate: 1, status: 1 });
subscriptionSchema.index({ isDeleted: 1, status: 1 });
subscriptionSchema.index({ tags: 1 });
subscriptionSchema.index({ departmentId: 1 });
subscriptionSchema.index({ name: "text", vendor: "text", category: "text" });

const Subscription = mongoose.model<ISubscription>("Subscription", subscriptionSchema);
export default Subscription;
