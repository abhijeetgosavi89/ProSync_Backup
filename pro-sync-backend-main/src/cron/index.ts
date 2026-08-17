const { CronJob } = require("cron");
import { resetSchedule } from "../services/userService";

import { processScheduledBroadcasts } from "../services/broadcastService";
import { AppSettings } from "../models/appSettingsModel/appSettings.model";
import { syncAllDevices, startAllRealTimeListeners } from "../services/biometricSyncService";
import { recalculateAttendanceForDate, markAbsentForDate } from "../services/attendanceService";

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
