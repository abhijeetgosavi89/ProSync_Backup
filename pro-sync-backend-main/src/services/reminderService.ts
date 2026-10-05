import mongoose from "mongoose";
import Employee from "../models/employeeModel/employee.model";
import { createNotification } from "./notificationService";
import { sendMail, renderEmailShell } from "./mailer";

export interface DualReminderResult {
    inAppSuccess: boolean;
    emailSuccess: boolean;
    recipientEmail?: string;
    notificationId?: string;
    emailMessageId?: string;
    error?: string;
}

/**
 * 🔔 Send Dual-Channel Reminder (In-App Notification + Real-time WebSocket + Email)
 */
export async function sendDualReminder(params: {
    userId: string;
    email?: string;
    title: string;
    message: string;
    taskId?: string;
    reminderType?: string;
    metadata?: Record<string, any>;
}): Promise<DualReminderResult> {
    const { userId, title, message, taskId, reminderType = "reminder", metadata } = params;

    let inAppSuccess = false;
    let emailSuccess = false;
    let recipientEmail = params.email;
    let notificationId: string | undefined;
    let emailMessageId: string | undefined;
    let errorMessage: string | undefined;

    // 1. Dispatch In-App Notification (DB record + WebSocket Realtime Event + Web Push)
    try {
        const notif = await createNotification({
            userId,
            type: "acknowledgment_reminder",
            title,
            message,
            taskId,
            metadata: {
                ...metadata,
                reminderType,
                sentAt: new Date().toISOString(),
            },
        });
        inAppSuccess = true;
        notificationId = notif._id?.toString();
    } catch (err: any) {
        console.error("❌ [DualReminder] Failed to create in-app notification:", err?.message || err);
        errorMessage = err?.message || "Failed to create in-app notification";
    }

    // 2. Resolve recipient email if not provided
    if (!recipientEmail && userId && mongoose.Types.ObjectId.isValid(userId)) {
        try {
            const emp = await Employee.findById(userId).select("email firstName lastName name").lean();
            if (emp?.email) {
                recipientEmail = emp.email;
            }
        } catch (dbErr) {
            console.error("❌ [DualReminder] Error looking up employee email:", dbErr);
        }
    }

    // 3. Dispatch Email via SMTP
    if (recipientEmail) {
        try {
            const emailHtml = renderEmailShell({
                title: `🔔 ${title}`,
                accent: "#3b82f6",
                bodyHtml: `
                    <div style="font-size: 15px; color: #1e293b; line-height: 1.6;">
                        <p style="margin-top: 0; font-size: 16px; font-weight: 600; color: #0f172a;">
                            ${title}
                        </p>
                        <p style="margin: 12px 0; padding: 14px 18px; background: #f8fafc; border-left: 4px solid #3b82f6; border-radius: 6px; color: #334155; font-size: 14px;">
                            ${message.replace(/\n/g, "<br />")}
                        </p>
                        ${
                            taskId
                                ? `<p style="margin-top: 20px;">
                                    <a href="${process.env.APP_PUBLIC_URL || 'http://localhost:3000'}/employee" 
                                       style="display: inline-block; padding: 10px 20px; background-color: #3b82f6; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 13px;">
                                        View in ProSync Dashboard
                                    </a>
                                   </p>`
                                : ""
                        }
                    </div>
                `,
                footerNote: `This automated reminder was sent by ProSync at ${new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })} IST.`,
            });

            const emailResult = await sendMail({
                to: [recipientEmail],
                subject: `🔔 [ProSync Alert] ${title}`,
                html: emailHtml,
                text: `${title}\n\n${message}`,
            });

            if (emailResult.success) {
                emailSuccess = true;
                emailMessageId = emailResult.messageId;
                console.log(`✉️ [DualReminder] Email delivered to ${recipientEmail} (msgId: ${emailMessageId})`);
            } else {
                console.warn(`⚠️ [DualReminder] Email failed to send to ${recipientEmail}:`, emailResult.error);
                if (!errorMessage) errorMessage = emailResult.error;
            }
        } catch (mailErr: any) {
            console.error("❌ [DualReminder] Exception sending email:", mailErr);
            if (!errorMessage) errorMessage = mailErr?.message || "Email send exception";
        }
    } else {
        console.warn(`⚠️ [DualReminder] No recipient email found for user ${userId}; email skipped.`);
    }

    return {
        inAppSuccess,
        emailSuccess,
        recipientEmail,
        notificationId,
        emailMessageId,
        error: errorMessage,
    };
}

/**
 * ⏰ Schedule a test reminder to alert in X seconds/minutes
 */
export function scheduleTestReminder(params: {
    userId: string;
    email?: string;
    title: string;
    message: string;
    delaySeconds: number;
    taskId?: string;
}): { scheduled: boolean; willFireAt: Date; delaySeconds: number } {
    const { delaySeconds = 0 } = params;
    const willFireAt = new Date(Date.now() + Math.max(0, delaySeconds) * 1000);

    if (delaySeconds <= 0) {
        // Immediate dispatch
        setImmediate(async () => {
            await sendDualReminder(params);
        });
    } else {
        // Delayed dispatch
        setTimeout(async () => {
            console.log(`⏰ [Timer] Firing scheduled test reminder for user ${params.userId}...`);
            await sendDualReminder(params);
        }, delaySeconds * 1000);
    }

    return {
        scheduled: true,
        willFireAt,
        delaySeconds,
    };
}
