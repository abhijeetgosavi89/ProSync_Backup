const { CronJob } = require("cron");
import { resetSchedule } from "../services/userService";

import { processScheduledBroadcasts } from "../services/broadcastService";
import { AppSettings } from "../models/appSettingsModel/appSettings.model";
import { syncAllDevices, startAllRealTimeListeners } from "../services/biometricSyncService";
import { recalculateAttendanceForDate, markAbsentForDate } from "../services/attendanceService";
import { processSubscriptionReminders, rollForwardRenewals } from "../services/subscriptionService";
import { processCelebrationReminders } from "../services/celebrationService";
import { verifyMailer } from "../services/mailer";

/**
 * ⏰ Cron Job Scheduler
 * All scheduled tasks in one place for easy management and visibility.
 */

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
  // Daily reset at 12 AM IST
  const dailyResetJob = new CronJob(
    "0 0 * * *",
    async () => {
      try {
        console.log("Running daily automation task at 12:00 AM IST...");
        const isDone = await resetSchedule();
        if (isDone === "Success") {
          console.log("Daily automation task completed successfully.");
        } else if (isDone === "Failed to update some users") {
          console.log("Failed to update some users.");
        } else {
          console.log("Something went wrong in the schedule.");
        }
      } catch (error) {
        console.error("Error running daily automation task:", error);
      }
    },
    null,
    true,
    "Asia/Kolkata"
  );



  // Broadcast processor — every minute
  const broadcastJob = new CronJob(
    "* * * * *",
    async () => {
      try {
        const count = await processScheduledBroadcasts();
        if (count > 0) {
          console.log(`📡 Processed ${count} scheduled broadcasts`);
        }
      } catch (error) {
        console.error("Error processing scheduled broadcasts:", error);
      }
    },
    null,
    true,
    "Asia/Kolkata"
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

  // End-of-day attendance finalization — 8:30 PM IST
  const attendanceFinalizationJob = new CronJob(
    "30 20 * * *",
    async () => {
      try {
        console.log("📊 [ATTENDANCE CRON] Running end-of-day attendance finalization...");
        await recalculateAttendanceForDate(new Date());
        await markAbsentForDate(new Date());
        console.log("✅ [ATTENDANCE CRON] Attendance finalized for today");
      } catch (error) {
        console.error("❌ [ATTENDANCE CRON] Error in attendance finalization:", error);
      }
    },
    null,
    true,
    "Asia/Kolkata"
  );

  // Subscription renewal reminders — 8:00 AM IST daily.
  // Rolls past-due auto-renewals forward first, so a subscription that renewed
  // overnight is already on its next cycle before reminders are evaluated.
  const subscriptionReminderJob = new CronJob(
    "0 8 * * *",
    async () => {
      try {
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
      } catch (error) {
        console.error("❌ [SUBSCRIPTION CRON] Error processing renewal reminders:", error);
      }
    },
    null,
    true,
    "Asia/Kolkata"
  );

  // Celebration reminders (birthdays, anniversaries, appraisals) — 7:00 AM IST.
  // Runs before the workday so recipients have time to act on a 1-day notice.
  const celebrationReminderJob = new CronJob(
    "0 7 * * *",
    async () => {
      try {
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
      } catch (error) {
        console.error("❌ [CELEBRATION CRON] Error processing celebration reminders:", error);
      }
    },
    null,
    true,
    "Asia/Kolkata"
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
