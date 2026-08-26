const { CronJob } = require("cron");
import { resetSchedule } from "../services/userService";

import { processScheduledBroadcasts } from "../services/broadcastService";
import { AppSettings } from "../models/appSettingsModel/appSettings.model";
import { syncAllDevices, startAllRealTimeListeners } from "../services/biometricSyncService";
import { recalculateAttendanceForDate, markAbsentForDate } from "../services/attendanceService";
import { processSubscriptionReminders, rollForwardRenewals } from "../services/subscriptionService";
import { processCelebrationReminders } from "../services/celebrationService";
import { verifyMailer } from "../services/mailer";
import {
  processDailyDigests,
  processWeeklyDigests,
  processMonthlyDigests,
} from "../services/emailDigestService";
import { processCustomDigests } from "../services/customDigestService";

/**
 * ⏰ Cron Job Scheduler
 * All scheduled tasks in one place for easy management and visibility.
 */

// ──────── Scheduled-job enablement ────────
//
// EVERY scheduled job is OFF unless explicitly switched on.
//
// Fail-safe by design: a job that silently starts running because someone forgot
// a config line is far worse than one that has to be turned on deliberately —
// several of these send email to real staff or write attendance records.
//
// How to enable:
//   CRON_ENABLED=true                     — master switch, required for any job
//   CRON_<NAME>=true                      — then each job individually
//
// Example (.env):
//   CRON_ENABLED=true
//   CRON_DAILY_RESET=true
//   CRON_ATTENDANCE_FINALIZATION=true
//
// ⚠️ Jobs marked DATA-CRITICAL below maintain records the rest of the app reads.
//    Leaving them off is fine while developing, but they must be enabled in
//    production or attendance and schedule data will develop gaps.
type CronJobName =
  | "DAILY_RESET"                 // DATA-CRITICAL: resets the daily schedule
  | "BROADCAST"                   // sends broadcast email
  | "BIOMETRIC_SYNC"              // DATA-CRITICAL: pulls punches from devices
  | "ATTENDANCE_FINALIZATION"     // DATA-CRITICAL: writes attendance records
  | "SUBSCRIPTION_REMINDER"       // sends email
  | "CELEBRATION_REMINDER"        // sends email
  | "EMAIL_DIGEST";               // sends email

const cronMasterEnabled = (): boolean => process.env.CRON_ENABLED === "true";

/** True only when the master switch AND this job's own flag are both on. */
function isCronEnabled(name: CronJobName): boolean {
  if (!cronMasterEnabled()) return false;
  return process.env[`CRON_${name}`] === "true";
}

/**
 * Register a job only if it is enabled, and log the decision either way.
 *
 * Silence about a disabled job is how someone spends an afternoon wondering why
 * digests aren't sending, so every job reports its state at boot.
 */
function registerJob(
  name: CronJobName,
  schedule: string,
  handler: () => Promise<void> | void,
  description: string
): InstanceType<typeof CronJob> | null {
  if (!isCronEnabled(name)) {
    console.log(`⏸️  [CRON] ${name} disabled (set CRON_ENABLED=true and CRON_${name}=true to enable) — ${description}`);
    return null;
  }

  console.log(`▶️  [CRON] ${name} enabled @ "${schedule}" IST — ${description}`);
  return new CronJob(
    schedule,
    async () => {
      try {
        await handler();
      } catch (error) {
        // A throwing cron handler becomes an unhandled rejection and can take
        // the worker down. Contain it here so one bad job can't kill the others.
        console.error(`❌ [CRON] ${name} failed:`, error);
      }
    },
    null,
    true,
    "Asia/Kolkata"
  );
}

// ──────── Cron Utility ────────
function buildCronExpression(minutes: number): string {
  if (minutes <= 0) minutes = 60;
  if (minutes < 1) minutes = 1;
  if (minutes >= 1440) return '0 0 * * *'; // Once daily
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `0 */${hours} * * *`;
  }
  return `*/${minutes} * * * *`;
}

// ──────── Email Polling (DISABLED) ────────
/*
let emailPollJob: InstanceType<typeof CronJob> | null = null;
...
}
*/


// ──────── Initialize All Cron Jobs ────────
export function initializeCronJobs() {
  if (!cronMasterEnabled()) {
    console.log(
      "⏸️  [CRON] All scheduled jobs are DISABLED (CRON_ENABLED is not \"true\").\n" +
      "         Nothing will run automatically. Set CRON_ENABLED=true plus the\n" +
      "         individual CRON_<NAME>=true flags to schedule jobs."
    );
  }

  // Daily reset at 12 AM IST — DATA-CRITICAL
  registerJob(
    "DAILY_RESET",
    "0 0 * * *",
    async () => {
      console.log("Running daily automation task at 12:00 AM IST...");
      const isDone = await resetSchedule();
      if (isDone === "Success") {
        console.log("Daily automation task completed successfully.");
      } else if (isDone === "Failed to update some users") {
        console.log("Failed to update some users.");
      } else {
        console.log("Something went wrong in the schedule.");
      }
    },
    "resets the daily schedule"
  );

  // Broadcast processor — every minute
  registerJob(
    "BROADCAST",
    "* * * * *",
    async () => {
      const count = await processScheduledBroadcasts();
      if (count > 0) {
        console.log(`📡 Processed ${count} scheduled broadcasts`);
      }
    },
    "sends scheduled broadcast messages"
  );

  // Biometric Attendance Sync — Every 15 minutes
  // const biometricSyncJob = new CronJob(
  //   "*/15 * * * *",
  //   async () => {
  //     try {
  //       console.log("🔄 [BIOMETRIC CRON] Running 15-min attendance sync...");
  //       const syncResult: any = await syncAllDevices();
  //       if (syncResult.totalNewRecords > 0) {
  //         console.log(`📊 [BIOMETRIC CRON] Synced ${syncResult.totalNewRecords} new records. Recalculating attendance...`);
  //         await recalculateAttendanceForDate(new Date());
  //       }
  //     } catch (error) {
  //       console.error("❌ [BIOMETRIC CRON] Error in biometric sync:", error);
  //     }
  //   },
  //   null,
  //   true,
  //   "Asia/Kolkata"
  // );

  // End-of-day attendance finalization — 8:30 PM IST — DATA-CRITICAL
  registerJob(
    "ATTENDANCE_FINALIZATION",
    "30 20 * * *",
    async () => {
      console.log("📊 [ATTENDANCE CRON] Running end-of-day attendance finalization...");
      await recalculateAttendanceForDate(new Date());
      await markAbsentForDate(new Date());
      console.log("✅ [ATTENDANCE CRON] Attendance finalized for today");
    },
    "writes end-of-day attendance records"
  );

  // Subscription renewal reminders — 8:00 AM IST daily.
  // Rolls past-due auto-renewals forward first, so a subscription that renewed
  // overnight is already on its next cycle before reminders are evaluated.
  registerJob(
    "SUBSCRIPTION_REMINDER",
    "0 8 * * *",
    async () => {
      const rolled = await rollForwardRenewals();
      if (rolled > 0) {
        console.log(`🔄 [SUBSCRIPTION CRON] Rolled ${rolled} subscription(s) to next cycle`);
      }

      const stats = await processSubscriptionReminders();
      console.log(
        `💳 [SUBSCRIPTION CRON] Checked ${stats.checked} — ` +
        `${stats.sent} sent, ${stats.failed} failed, ${stats.skipped} skipped`
      );
      if (stats.failed > 0) {
        console.error(
          `⚠️ [SUBSCRIPTION CRON] ${stats.failed} reminder(s) FAILED to send. ` +
          `See each subscription's alertHistory for the error.`
        );
      }
    },
    "sends subscription renewal reminder email"
  );

  // Celebration reminders (birthdays, anniversaries, appraisals) — 7:00 AM IST.
  // Runs before the workday so recipients have time to act on a 1-day notice.
  registerJob(
    "CELEBRATION_REMINDER",
    "0 7 * * *",
    async () => {
      const stats = await processCelebrationReminders();
      console.log(
        `🎉 [CELEBRATION CRON] Checked ${stats.checked} — ` +
        `${stats.sent} sent, ${stats.failed} failed, ${stats.skipped} skipped`
      );
      if (stats.failed > 0) {
        console.error(
          `⚠️ [CELEBRATION CRON] ${stats.failed} reminder(s) FAILED to send. ` +
          `See each celebration's alertHistory for the error.`
        );
      }
    },
    "sends birthday/anniversary reminder email"
  );

  // ── Email digests — hourly, on the hour ────────────────────────────────
  //
  // This job did not exist. `processDailyDigests` / `processWeeklyDigests` were
  // written and exported but never called by anything, so no scheduled digest
  // had ever been sent — users configured them and nothing arrived.
  //
  // HOURLY rather than daily is deliberate: each recipient has their own
  // `dailyDigest.time` (default 08:00) and the processors select the configs
  // whose hour matches now. A once-a-day job would ignore that field entirely
  // and mail everyone at the same moment.
  //
  // Safe to run on every PM2 worker: each processor atomically claims a
  // recipient via `lastSentAt` before sending, so exactly one instance wins.
  //
  // ⚠️ Sends real email to real staff. Verify against a mail sink first.
  registerJob(
    "EMAIL_DIGEST",
    "0 * * * *",
    async () => {
      const [daily, weekly, monthly, custom] = await Promise.all([
        processDailyDigests(),
        processWeeklyDigests(),
        processMonthlyDigests(),
        // User-defined digests. Each is individually disabled by default and
        // cannot be enabled without a test send, so this is a no-op until
        // someone deliberately switches one on.
        processCustomDigests(),
      ]);

      const total = daily.sent + weekly.sent + monthly.sent + custom.sent;
      const failed = daily.failed + weekly.failed + monthly.failed + custom.failed;

      if (total > 0 || failed > 0) {
        console.log(
          `📧 [DIGEST CRON] sent ${total} (daily ${daily.sent}, weekly ${weekly.sent}, ` +
          `monthly ${monthly.sent}, custom ${custom.sent} across ${custom.digests} digest(s))` +
          (failed > 0 ? ` — ${failed} FAILED` : "")
        );
      }
    },
    "sends daily/weekly/monthly and user-defined email digests"
  );

  // Surface a broken mailbox at boot rather than when the first reminder is due.
  verifyMailer().then((result) => {
    if (result.success) {
      console.log("✅ [MAILER] SMTP credentials verified");
    } else {
      console.error(
        `⚠️ [MAILER] SMTP verification FAILED: ${result.error}. ` +
        `Subscription and celebration reminders will not send until this is fixed.`
      );
    }
  });

  // Start configurable polling jobs
  // startEmailCron(); // DISABLED

  // Start real-time biometric listeners after DB connection settles
  // setTimeout(async () => {
  //   try {
  //     await startAllRealTimeListeners();
  //   } catch (error) {
  //     console.error("❌ [BIOMETRIC RT] Failed to start real-time listeners:", error);
  //   }
  // }, 10000);

  console.log("✅ [CRON] All scheduled jobs initialized");
}
