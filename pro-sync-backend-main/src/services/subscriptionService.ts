import mongoose from "mongoose";
import Subscription, { ISubscription } from "../models/subscriptionModel/subscription.model";
import { sendMail, renderEmailShell } from "./mailer";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): Date {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

function daysBetween(from: Date, to: Date): number {
    return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_PER_DAY);
}

function formatMoney(amount: number, currency: string): string {
    try {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: currency || "INR",
            maximumFractionDigits: 2,
        }).format(amount);
    } catch {
        return `${currency || ""} ${amount.toFixed(2)}`.trim();
    }
}

function formatDate(d: Date): string {
    return new Date(d).toLocaleDateString("en-IN", {
        day: "numeric", month: "short", year: "numeric",
    });
}

// ─── CRUD ────────────────────────────────────────────────────────────

export async function listSubscriptions(filters: {
    status?: string;
    category?: string;
    tag?: string;
    departmentId?: string;
    search?: string;
    page?: number;
    limit?: number;
} = {}) {
    const query: any = { isDeleted: false };

    if (filters.status && filters.status !== "all") query.status = filters.status;
    if (filters.category) query.category = filters.category;
    if (filters.tag) query.tags = filters.tag;
    if (filters.departmentId) query.departmentId = filters.departmentId;
    if (filters.search) {
        query.$or = [
            { name: { $regex: filters.search, $options: "i" } },
            { vendor: { $regex: filters.search, $options: "i" } },
            { category: { $regex: filters.search, $options: "i" } },
        ];
    }

    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(200, Math.max(1, filters.limit || 50));

    const [items, total] = await Promise.all([
        Subscription.find(query)
            .populate("ownerId", "firstName lastName email")
            .populate("departmentId", "name")
            .sort({ renewalDate: 1 })
            .skip((page - 1) * limit)
            .limit(limit),
        Subscription.countDocuments(query),
    ]);

    return { items, total, page, totalPages: Math.ceil(total / limit) || 1 };
}

export async function getSubscriptionById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    return Subscription.findOne({ _id: id, isDeleted: false })
        .populate("ownerId", "firstName lastName email")
        .populate("departmentId", "name");
}

export async function createSubscription(data: any, userId?: string) {
    const payload = { ...data, createdBy: userId };

    // Seed cost history so price changes are traceable from day one.
    if (data?.cost?.amount != null) {
        payload.costHistory = [{ date: new Date(), amount: data.cost.amount, note: "Initial cost" }];
    }

    const sub = new Subscription(payload);
    await sub.save();
    return sub;
}

export async function updateSubscription(id: string, data: any, userId?: string) {
    if (!mongoose.isValidObjectId(id)) return null;

    const existing = await Subscription.findOne({ _id: id, isDeleted: false });
    if (!existing) return null;

    // Record a cost change before overwriting it.
    const newAmount = data?.cost?.amount;
    if (newAmount != null && newAmount !== existing.cost.amount) {
        existing.costHistory.push({
            date: new Date(),
            amount: newAmount,
            note: `Changed from ${existing.cost.amount}`,
        });
    }

    // If the renewal date moved, clear reminder locks so the new cycle alerts.
    if (data?.renewalDate && new Date(data.renewalDate).getTime() !== existing.renewalDate.getTime()) {
        existing.reminders.forEach((r) => { r.sentForRenewalDate = undefined; });
    }

    // Tracked licenses derive seats.used from Inventory assignments — never overwrite it here.
    if ((data?.trackLicenses ?? existing.trackLicenses) && data?.seats) {
        data = { ...data, seats: { ...data.seats, used: existing.seats?.used } };
    }

    Object.assign(existing, data, { updatedBy: userId });
    await existing.save();
    if (existing.trackLicenses) {
        const { recomputeSeatsUsed } = await import("./inventoryService");
        await recomputeSeatsUsed(existing._id);
    }
    return existing;
}

export async function softDeleteSubscription(id: string, userId?: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    return Subscription.findOneAndUpdate(
        { _id: id, isDeleted: false },
        { isDeleted: true, updatedBy: userId },
        { new: true }
    );
}

// ─── Spend analytics ─────────────────────────────────────────────────

export async function getSubscriptionStats() {
    const subs = await Subscription.find({ isDeleted: false, status: "active" });

    let monthlyTotal = 0;
    const byCategory: Record<string, number> = {};
    const byTag: Record<string, number> = {};
    const byCurrency: Record<string, number> = {};

    for (const s of subs) {
        const monthly = (s as any).monthlyEquivalent || 0;
        monthlyTotal += monthly;

        const cat = s.category || "Uncategorised";
        byCategory[cat] = (byCategory[cat] || 0) + monthly;

        for (const t of s.tags || []) {
            byTag[t] = (byTag[t] || 0) + monthly;
        }

        const cur = s.cost?.currency || "INR";
        byCurrency[cur] = (byCurrency[cur] || 0) + monthly;
    }

    const today = startOfDay(new Date());
    const in90 = new Date(today.getTime() + 90 * MS_PER_DAY);

    const upcoming = subs
        .filter((s) => s.renewalDate >= today && s.renewalDate <= in90)
        .sort((a, b) => a.renewalDate.getTime() - b.renewalDate.getTime());

    // Waste signals: seats bought but unused, and anything with no owner.
    const underutilised = subs.filter(
        (s) => s.seats?.total && s.seats?.used != null && s.seats.used / s.seats.total < 0.6
    );
    const unowned = subs.filter((s) => !s.ownerId);

    // Cancellation windows closing within 14 days — the real deadline.
    const closingWindows = subs.filter((s) => {
        const cancelBy = (s as any).cancelByDate as Date | undefined;
        if (!cancelBy) return false;
        const d = daysBetween(today, cancelBy);
        return d >= 0 && d <= 14;
    });

    return {
        activeCount: subs.length,
        monthlyTotal,
        annualTotal: monthlyTotal * 12,
        byCategory,
        byTag,
        byCurrency,
        upcomingRenewals: upcoming.slice(0, 20),
        underutilisedCount: underutilised.length,
        unownedCount: unowned.length,
        closingWindows,
    };
}

// ─── Reminder dispatch ───────────────────────────────────────────────

function buildRenewalEmail(sub: ISubscription, daysBefore: number) {
    const cancelBy = (sub as any).cancelByDate as Date | undefined;
    const monthly = (sub as any).monthlyEquivalent || 0;

    const urgent = daysBefore <= 7;
    const accent = urgent ? "#dc2626" : "#2563eb";

    const rows: string[] = [
        `<tr><td style="padding:6px 0;color:#64748b;">Vendor</td><td style="padding:6px 0;font-weight:600;">${sub.vendor || "—"}</td></tr>`,
        `<tr><td style="padding:6px 0;color:#64748b;">Renews on</td><td style="padding:6px 0;font-weight:600;">${formatDate(sub.renewalDate)}</td></tr>`,
        `<tr><td style="padding:6px 0;color:#64748b;">Cost</td><td style="padding:6px 0;font-weight:600;">${formatMoney(sub.cost.amount, sub.cost.currency)} / ${sub.cost.billingCycle}</td></tr>`,
        `<tr><td style="padding:6px 0;color:#64748b;">Monthly equivalent</td><td style="padding:6px 0;">${formatMoney(monthly, sub.cost.currency)}</td></tr>`,
        `<tr><td style="padding:6px 0;color:#64748b;">Auto-renew</td><td style="padding:6px 0;">${sub.autoRenew ? "Yes" : "No"}</td></tr>`,
    ];

    if (sub.seats?.total) {
        rows.push(`<tr><td style="padding:6px 0;color:#64748b;">Seats</td><td style="padding:6px 0;">${sub.seats.used ?? "?"} / ${sub.seats.total} used</td></tr>`);
    }
    if (sub.tags?.length) {
        rows.push(`<tr><td style="padding:6px 0;color:#64748b;">Tags</td><td style="padding:6px 0;">${sub.tags.join(", ")}</td></tr>`);
    }

    let warning = "";
    if (sub.autoRenew && cancelBy) {
        const daysToCancel = daysBetween(new Date(), cancelBy);
        warning =
            daysToCancel >= 0
                ? `<div style="margin:16px 0;padding:12px 14px;background:#fef2f2;border-left:4px solid #dc2626;border-radius:4px;">
                     <strong>Cancellation window closes ${formatDate(cancelBy)}</strong> — ${daysToCancel} day(s) left.
                     After that this renews automatically.
                   </div>`
                : `<div style="margin:16px 0;padding:12px 14px;background:#fffbeb;border-left:4px solid #d97706;border-radius:4px;">
                     <strong>The cancellation window has already closed</strong> (${formatDate(cancelBy)}). This will auto-renew.
                   </div>`;
    }

    const bodyHtml = `
      <p style="margin:0 0 12px;"><strong>${sub.name}</strong> renews in <strong>${daysBefore} day(s)</strong>.</p>
      ${warning}
      <table style="width:100%;border-collapse:collapse;font-size:14px;">${rows.join("")}</table>
      ${sub.notes ? `<p style="margin:16px 0 0;color:#475569;"><em>${sub.notes}</em></p>` : ""}
      <p style="margin:20px 0 0;color:#475569;">Review usage and decide whether to renew, renegotiate, downgrade, or cancel.</p>
    `;

    return {
        subject: `${urgent ? "[Action needed] " : ""}${sub.name} renews in ${daysBefore} day(s) — ${formatDate(sub.renewalDate)}`,
        html: renderEmailShell({ title: "Subscription renewal reminder", accent, bodyHtml }),
    };
}

/**
 * Fire any subscription reminders due today.
 *
 * Idempotent: each reminder records the renewal date it fired for, so a restart
 * or a second run on the same day cannot double-send.
 */
export async function processSubscriptionReminders(): Promise<{
    checked: number; sent: number; failed: number; skipped: number;
}> {
    const today = startOfDay(new Date());
    const stats = { checked: 0, sent: 0, failed: 0, skipped: 0 };

    const subs = await Subscription.find({ isDeleted: false, status: "active" });

    for (const sub of subs) {
        stats.checked++;
        const daysUntil = daysBetween(today, sub.renewalDate);
        if (daysUntil < 0) continue; // already past

        let modified = false;

        for (const reminder of sub.reminders) {
            if (!reminder.enabled) continue;
            if (daysUntil !== reminder.daysBefore) continue;

            // Already fired for this renewal cycle?
            if (
                reminder.sentForRenewalDate &&
                startOfDay(reminder.sentForRenewalDate).getTime() === startOfDay(sub.renewalDate).getTime()
            ) {
                continue;
            }

            const recipients = (sub.alertEmails || []).filter(Boolean);
            const { subject, html } = buildRenewalEmail(sub, reminder.daysBefore);

            if (!recipients.length) {
                sub.alertHistory.push({
                    daysBefore: reminder.daysBefore,
                    targetDate: sub.renewalDate,
                    sentAt: new Date(),
                    status: "skipped",
                    recipients: [],
                    subject,
                    reason: "No alert emails configured",
                    attempt: 1,
                } as any);
                sub.lastAlertAt = new Date();
                sub.lastAlertStatus = "skipped";
                reminder.sentForRenewalDate = sub.renewalDate;
                stats.skipped++;
                modified = true;
                continue;
            }

            const result = await sendMail({ to: recipients, subject, html });

            sub.alertHistory.push({
                daysBefore: reminder.daysBefore,
                targetDate: sub.renewalDate,
                sentAt: new Date(),
                status: result.success ? "sent" : "failed",
                recipients,
                subject,
                error: result.success ? undefined : result.error,
                attempt: 1,
            } as any);

            sub.lastAlertAt = new Date();
            sub.lastAlertStatus = result.success ? "sent" : "failed";

            if (result.success) {
                sub.alertsSentCount = (sub.alertsSentCount || 0) + 1;
                // Lock only on success, so a transient SMTP failure retries tomorrow
                // rather than silently skipping this reminder entirely.
                reminder.sentForRenewalDate = sub.renewalDate;
                stats.sent++;
            } else {
                sub.alertsFailedCount = (sub.alertsFailedCount || 0) + 1;
                stats.failed++;
            }

            // Dispatch in-app notification for subscription renewal
            try {
                const targetUserId = sub.ownerId || sub.createdBy;
                if (targetUserId) {
                    const { createNotification } = await import("./notificationService");
                    await createNotification({
                        userId: String(targetUserId),
                        type: "system",
                        title: `💳 Renewal Alert: ${sub.name}`,
                        message: `${sub.name} is due for renewal in ${reminder.daysBefore} day(s) on ${formatDate(sub.renewalDate)}. Amount: ${sub.cost?.currency || "INR"} ${sub.cost?.amount}`,
                        metadata: {
                            subscriptionId: sub._id,
                            type: "subscription_renewal",
                        },
                    });
                }
            } catch (notifyErr) {
                console.error("Failed to send in-app notification for subscription reminder:", notifyErr);
            }

            modified = true;
        }

        if (modified) await sub.save();
    }

    return stats;
}

/** Move past-due auto-renewing subscriptions to their next cycle. */
export async function rollForwardRenewals(): Promise<number> {
    const today = startOfDay(new Date());
    const due = await Subscription.find({
        isDeleted: false,
        status: "active",
        autoRenew: true,
        renewalDate: { $lt: today },
    });

    let rolled = 0;

    for (const sub of due) {
        const next = new Date(sub.renewalDate);
        switch (sub.cost.billingCycle) {
            case "monthly": next.setMonth(next.getMonth() + 1); break;
            case "quarterly": next.setMonth(next.getMonth() + 3); break;
            case "half-yearly": next.setMonth(next.getMonth() + 6); break;
            case "annual": next.setFullYear(next.getFullYear() + 1); break;
            default:
                // one-time subscriptions simply expire
                sub.status = "expired";
                await sub.save();
                continue;
        }

        sub.renewalDate = next;
        sub.reminders.forEach((r) => { r.sentForRenewalDate = undefined; });
        await sub.save();
        rolled++;
    }

    return rolled;
}
