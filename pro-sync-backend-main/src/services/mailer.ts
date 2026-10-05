const nodemailer = require("nodemailer");

/**
 * Small mailer used by the alert/reminder features.
 *
 * Deliberately separate from emailService.ts: that module swallows failures in
 * try/catch and returns nothing, which is fine for fire-and-forget onboarding
 * mail but useless here — reminders must record whether they actually sent.
 * Every function below returns an explicit success/failure result.
 */

export interface SendResult {
    success: boolean;
    error?: string;
    messageId?: string;
}

let cachedTransporter: any = null;

export function getTransporter() {
    if (cachedTransporter) return cachedTransporter;

    cachedTransporter = nodemailer.createTransport({
        service: "Gmail",
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    return cachedTransporter;
}

/**
 * Confirm SMTP credentials work. Call once at boot so a misconfigured mailbox
 * surfaces immediately instead of silently failing weeks later when the first
 * renewal reminder is due.
 */
export async function verifyMailer(): Promise<SendResult> {
    try {
        if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
            return { success: false, error: "EMAIL_USER / EMAIL_PASS not configured" };
        }
        await getTransporter().verify();
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Unknown mailer error" };
    }
}

/**
 * Send one email. Never throws — returns a result the caller records.
 */
export async function sendMail(params: {
    to: string[];
    subject: string;
    html: string;
    text?: string;
    attachments?: { filename: string; content: Buffer; contentType?: string }[];
}): Promise<SendResult> {
    const recipients = (params.to || []).filter(Boolean);

    if (!recipients.length) {
        return { success: false, error: "No recipients configured" };
    }

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        return { success: false, error: "EMAIL_USER / EMAIL_PASS not configured" };
    }

    try {
        const info = await getTransporter().sendMail({
            from: `"ProSync" <${process.env.EMAIL_USER}>`,
            to: recipients.join(", "),
            subject: params.subject,
            html: params.html,
            text: params.text,
            ...(params.attachments?.length ? { attachments: params.attachments } : {}),
        });

        return { success: true, messageId: info?.messageId };
    } catch (error: any) {
        return { success: false, error: error?.message || "Unknown send error" };
    }
}

/**
 * Shared HTML shell so reminder emails look like one product.
 * Colours mirror the app's default "ocean" scheme.
 */
export function renderEmailShell(opts: {
    title: string;
    accent?: string;
    bodyHtml: string;
    footerNote?: string;
}): string {
    const accent = opts.accent || "#2563eb";
    return `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
      <div style="background:${accent};padding:20px 24px;">
        <h1 style="margin:0;font-size:18px;color:#ffffff;font-weight:600;">${opts.title}</h1>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.6;">
        ${opts.bodyHtml}
      </div>
      <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        ${opts.footerNote || "Sent automatically by ProSync."}
      </div>
    </div>
  </body>
</html>`.trim();
}
