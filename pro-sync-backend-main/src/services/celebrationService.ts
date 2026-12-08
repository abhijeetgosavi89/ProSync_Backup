import mongoose from "mongoose";
import Celebration, { ICelebration } from "../models/celebrationModel/celebration.model";
import Employee from "../models/employeeModel/employee.model";
import { sendMail, renderEmailShell } from "./mailer";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): Date {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

function formatDate(d: Date): string {
    return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
}

const TYPE_LABELS: Record<string, string> = {
    birthday: "Birthday",
    work_anniversary: "Work Anniversary",
    appraisal: "Appraisal",
    probation_confirmed: "Probation completed",
    custom: "Event",
};

const TYPE_ICONS: Record<string, string> = {
    birthday: "🎂",
    work_anniversary: "🎉",
    appraisal: "📈",
    probation_confirmed: "🎊",
    custom: "⭐",
};

/**
 * Next occurrence of a recurring date, ignoring the stored year.
 * Returns the date within the current year, or next year if already passed.
 */
function nextOccurrence(date: Date, recurring: boolean, from: Date): Date {
    if (!recurring) return startOfDay(date);
    const src = new Date(date);
    let next = new Date(from.getFullYear(), src.getMonth(), src.getDate());
    if (next < from) next = new Date(from.getFullYear() + 1, src.getMonth(), src.getDate());
    return startOfDay(next);
}

// ─── CRUD ────────────────────────────────────────────────────────────

export async function listCelebrations(filters: {
    type?: string;
    upcomingDays?: number;
    includeInactive?: boolean;
} = {}) {
    const query: any = { isDeleted: false };
    if (!filters.includeInactive) query.isActive = true;
    if (filters.type && filters.type !== "all") query.type = filters.type;

    const items = await Celebration.find(query)
        .populate("employeeId", "firstName lastName email profileImage designation")
        .populate("wishes.senderId", "firstName lastName profileImage")
        .lean({ virtuals: true } as any);

    const today = startOfDay(new Date());

    const withNext = items.map((c: any) => {
        const next = nextOccurrence(c.date, c.recurring, today);
        return {
            ...c,
            nextOccurrence: next,
            daysUntilNext: Math.round((next.getTime() - today.getTime()) / MS_PER_DAY),
        };
    });

    const filtered =
        filters.upcomingDays != null
            ? withNext.filter((c) => c.daysUntilNext >= 0 && c.daysUntilNext <= filters.upcomingDays!)
            : withNext;

    return filtered.sort((a, b) => a.daysUntilNext - b.daysUntilNext);
}

export async function getCelebrationById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    return Celebration.findOne({ _id: id, isDeleted: false })
        .populate("employeeId", "firstName lastName email profileImage designation");
}

export async function createCelebration(data: any, userId?: string) {
    const doc = new Celebration({ ...data, createdBy: userId });
    await doc.save();
    return doc;
}

export async function updateCelebration(id: string, data: any, userId?: string) {
    if (!mongoose.isValidObjectId(id)) return null;

    const existing = await Celebration.findOne({ _id: id, isDeleted: false });
    if (!existing) return null;

    // If the date changed, unlock reminders so the new date alerts this year.
    if (data?.date && new Date(data.date).getTime() !== existing.date.getTime()) {
        existing.reminders.forEach((r) => { r.sentForYear = undefined; });
    }

    Object.assign(existing, data, { updatedBy: userId });
    await existing.save();
    return existing;
}

export async function softDeleteCelebration(id: string, userId?: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    return Celebration.findOneAndUpdate(
        { _id: id, isDeleted: false },
        { isDeleted: true, updatedBy: userId },
        { new: true }
    );
}

/**
 * Create work-anniversary entries from employees who don't have one yet.
 * dateOfJoining already exists and is indexed, so anniversaries need no new
 * data entry — unlike birthdays, which require dateOfBirth to be filled in.
 */
export async function syncWorkAnniversaries(userId?: string): Promise<{ created: number }> {
    const employees = await Employee.find({ isDeleted: false, dateOfJoining: { $ne: null } })
        .select("_id dateOfJoining");

    const existing = await Celebration.find({ type: "work_anniversary", isDeleted: false })
        .select("employeeId");
    const have = new Set(existing.map((c) => String(c.employeeId)));

    const toCreate = employees
        .filter((e) => !have.has(String(e._id)))
        .map((e) => ({
            type: "work_anniversary",
            employeeId: e._id,
            date: e.dateOfJoining,
            recurring: true,
            visibility: "public",
            icon: TYPE_ICONS.work_anniversary,
            createdBy: userId,
        }));

    if (!toCreate.length) return { created: 0 };

    await Celebration.insertMany(toCreate);
    return { created: toCreate.length };
}

/**
 * Sync birthday celebration records for all employees with dateOfBirth configured.
 * If celebration already exists for the employee, keeps date and visibility in sync.
 */
export async function syncBirthdays(userId?: string): Promise<{ created: number; updated: number }> {
    const employees = await Employee.find({ isDeleted: false, dateOfBirth: { $ne: null } })
        .select("_id dateOfBirth celebrationPreferences firstName lastName");

    const existing = await Celebration.find({ type: "birthday", isDeleted: false });
    const existingByEmpId = new Map(existing.map((c) => [String(c.employeeId), c]));

    let created = 0;
    let updated = 0;
    const toCreate: any[] = [];

    for (const emp of employees) {
        if (!emp.dateOfBirth) continue;
        const empIdStr = String(emp._id);
        const isPublic = emp.celebrationPreferences?.showBirthday !== false;
        const existingCelebration = existingByEmpId.get(empIdStr);
        const birthDate = new Date(emp.dateOfBirth);

        if (!existingCelebration) {
            toCreate.push({
                type: "birthday",
                employeeId: emp._id,
                date: birthDate,
                recurring: true,
                visibility: isPublic ? "public" : "private",
                icon: TYPE_ICONS.birthday,
                createdBy: userId,
            });
            created++;
        } else {
            const existingDate = new Date(existingCelebration.date);
            const shouldBeVis = isPublic ? "public" : "private";

            if (
                existingDate.getMonth() !== birthDate.getMonth() ||
                existingDate.getDate() !== birthDate.getDate() ||
                existingCelebration.visibility !== shouldBeVis
            ) {
                existingCelebration.date = birthDate;
                existingCelebration.visibility = shouldBeVis;
                await existingCelebration.save();
                updated++;
            }
        }
    }

    if (toCreate.length) {
        await Celebration.insertMany(toCreate);
    }

    return { created, updated };
}

/**
 * Add a birthday/celebration wish from a colleague.
 * Sends real-time in-app and WebSocket notification to the celebrant.
 */
export async function addCelebrationWish(
    celebrationId: string,
    sender: { _id: string | mongoose.Types.ObjectId; firstName?: string; lastName?: string; profileImage?: string },
    data: { message: string; emoji?: string }
) {
    if (!mongoose.isValidObjectId(celebrationId)) {
        throw new Error("Invalid celebration ID");
    }

    const senderName = `${sender.firstName || ""} ${sender.lastName || ""}`.trim() || "A colleague";
    const newWish = {
        senderId: new mongoose.Types.ObjectId(sender._id),
        senderName,
        senderImage: sender.profileImage || "",
        message: (data.message || "").trim() || "Happy Birthday! 🎉",
        emoji: data.emoji || "🎉",
        createdAt: new Date(),
    };

    const celebration = await Celebration.findByIdAndUpdate(
        celebrationId,
        { $push: { wishes: newWish } },
        { new: true }
    ).populate("employeeId", "firstName lastName email");

    if (!celebration) {
        throw new Error("Celebration not found");
    }

    // Notify the celebrated employee asynchronously in background (non-blocking)
    if (celebration.employeeId) {
        const celebrantId = String((celebration.employeeId as any)._id || celebration.employeeId);
        if (celebrantId !== String(sender._id)) {
            setImmediate(async () => {
                try {
                    const { createNotification } = await import("./notificationService");
                    await createNotification({
                        userId: celebrantId,
                        type: "system",
                        title: `${newWish.emoji} ${senderName} sent you a birthday wish!`,
                        message: `"${newWish.message}"`,
                        metadata: {
                            celebrationId: celebration._id,
                            senderId: sender._id,
                            type: "celebration_wish",
                        },
                    });
                } catch (notifyErr) {
                    console.error("Failed to send in-app notification for celebration wish:", notifyErr);
                }
            });
        }
    }

    return celebration;
}

// ─── Reminder dispatch ───────────────────────────────────────────────

function buildCelebrationEmail(
    celebration: any,
    daysBefore: number,
    occurrence: Date
) {
    const emp = celebration.employeeId;
    const personName = emp ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim() : null;
    const label = celebration.customLabel || TYPE_LABELS[celebration.type] || "Event";
    const icon = celebration.icon || TYPE_ICONS[celebration.type] || "⭐";

    const who = personName || celebration.customLabel || "Someone";
    const when = daysBefore === 0 ? "today" : daysBefore === 1 ? "tomorrow" : `in ${daysBefore} days`;

    // Years of service is the useful detail for an anniversary.
    let extra = "";
    if (celebration.type === "work_anniversary" && celebration.date) {
        const years = occurrence.getFullYear() - new Date(celebration.date).getFullYear();
        if (years > 0) {
            extra = `<p style="margin:8px 0 0;">This will be <strong>${years} year${years === 1 ? "" : "s"}</strong> with the company.</p>`;
        }
    }

    const bodyHtml = `
      <div style="text-align:center;font-size:40px;line-height:1;margin-bottom:8px;">${icon}</div>
      <p style="margin:0 0 12px;font-size:16px;">
        <strong>${who}</strong>'s ${label.toLowerCase()} is <strong>${when}</strong>
        — ${formatDate(occurrence)}.
      </p>
      ${extra}
      ${emp?.designation ? `<p style="margin:8px 0 0;color:#64748b;">${emp.designation}</p>` : ""}
      ${celebration.notes ? `<p style="margin:16px 0 0;color:#475569;"><em>${celebration.notes}</em></p>` : ""}
      <p style="margin:20px 0 0;color:#475569;">A good moment to plan a message, card, or team celebration.</p>
    `;

    return {
        subject: `${icon} ${who}'s ${label} is ${when} (${formatDate(occurrence)})`,
        html: renderEmailShell({
            title: `${label} reminder`,
            accent: "#7c3aed",
            bodyHtml,
        }),
    };
}

/**
 * Fire any celebration reminders due today.
 *
 * Idempotent per year: each reminder stores the year it last fired, so an
 * annual event alerts once per occurrence even if the job runs repeatedly.
 */
export async function processCelebrationReminders(): Promise<{
    checked: number; sent: number; failed: number; skipped: number;
}> {
    const today = startOfDay(new Date());
    const stats = { checked: 0, sent: 0, failed: 0, skipped: 0 };

    const celebrations = await Celebration.find({ isDeleted: false, isActive: true })
        .populate("employeeId", "firstName lastName email designation");

    for (const celebration of celebrations) {
        stats.checked++;

        const occurrence = nextOccurrence(celebration.date, celebration.recurring, today);
        const daysUntil = Math.round((occurrence.getTime() - today.getTime()) / MS_PER_DAY);
        if (daysUntil < 0) continue;

        let modified = false;

        for (const reminder of celebration.reminders) {
            if (!reminder.enabled) continue;
            if (daysUntil !== reminder.daysBefore) continue;

            // Already sent for this occurrence's year?
            if (reminder.sentForYear === occurrence.getFullYear()) continue;

            const recipients = (celebration.alertEmails || []).filter(Boolean);
            const { subject, html } = buildCelebrationEmail(celebration, reminder.daysBefore, occurrence);

            if (!recipients.length) {
                celebration.alertHistory.push({
                    daysBefore: reminder.daysBefore,
                    targetDate: occurrence,
                    sentAt: new Date(),
                    status: "skipped",
                    recipients: [],
                    subject,
                    reason: "No alert emails configured",
                    attempt: 1,
                } as any);
                celebration.lastAlertAt = new Date();
                celebration.lastAlertStatus = "skipped";
                reminder.sentForYear = occurrence.getFullYear();
                stats.skipped++;
                modified = true;
                continue;
            }

            const result = await sendMail({ to: recipients, subject, html });

            celebration.alertHistory.push({
                daysBefore: reminder.daysBefore,
                targetDate: occurrence,
                sentAt: new Date(),
                status: result.success ? "sent" : "failed",
                recipients,
                subject,
                error: result.success ? undefined : result.error,
                attempt: 1,
            } as any);

            celebration.lastAlertAt = new Date();
            celebration.lastAlertStatus = result.success ? "sent" : "failed";

            if (result.success) {
                celebration.alertsSentCount = (celebration.alertsSentCount || 0) + 1;
                // Only lock on success so a transient SMTP outage retries tomorrow.
                reminder.sentForYear = occurrence.getFullYear();
                stats.sent++;
            } else {
                celebration.alertsFailedCount = (celebration.alertsFailedCount || 0) + 1;
                stats.failed++;
            }

            // Dispatch in-app notification to celebrant on the day of event
            if (daysUntil === 0 && celebration.employeeId) {
                try {
                    const empId = String((celebration.employeeId as any)._id || celebration.employeeId);
                    const { createNotification } = await import("./notificationService");
                    if (celebration.type === "birthday") {
                        await createNotification({
                            userId: empId,
                            type: "system",
                            title: "🎂 Happy Birthday from all of us at PROSync!",
                            message: "Wishing you a joyful birthday filled with happiness, good health, and success! Have a wonderful day ahead! 🎉",
                            metadata: { celebrationId: celebration._id, type: "birthday" },
                        });
                    } else if (celebration.type === "work_anniversary") {
                        await createNotification({
                            userId: empId,
                            type: "system",
                            title: "🎉 Happy Work Anniversary!",
                            message: "Thank you for your dedication and contributions to PROSync! Happy work anniversary! 🚀",
                            metadata: { celebrationId: celebration._id, type: "work_anniversary" },
                        });
                    }
                } catch (notifyErr) {
                    console.error("Failed to send celebrant in-app notification:", notifyErr);
                }
            }

            modified = true;
        }

        if (modified) await celebration.save();
    }

    return stats;
}

/** Celebrations happening today — drives the home-page banner. */
export async function getTodaysCelebrations() {
    const all = await listCelebrations({});
    return all.filter((c: any) => c.daysUntilNext === 0 && c.visibility !== "private");
}
