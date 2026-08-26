import mongoose, { Document, Schema } from "mongoose";

/**
 * User-defined email digests.
 *
 * Distinct from `EmailDigestConfig` (which is per-user opt-in to the three
 * built-in daily/weekly/monthly digests). A CustomDigest is authored by a Super
 * admin: they choose the recipients, the content blocks and the schedule.
 *
 * Design rules that matter:
 *
 *  - `enabled` defaults to FALSE and cannot be flipped on until the digest has
 *    been previewed AND test-sent at least once (`lastTestSentAt`). Nobody
 *    should discover a broken digest by mailing forty people.
 *  - `lastClaimedPeriod` is the cluster-safe send lock. PM2 runs two instances;
 *    both tick the same cron, so without an atomic claim every recipient gets
 *    the mail twice.
 *  - All times are IST. The schedule fields are stored as plain numbers rather
 *    than a Date so that "09:00 Monday" doesn't drift with DST or server locale.
 */

export type DigestFrequency = "daily" | "weekly" | "monthly" | "custom-cron";

/** Every block maps to an existing aggregation — see customDigestService. */
export const DIGEST_BLOCK_TYPES = [
  "taskSummary",
  "overdueByAssignee",
  "teamWorkload",
  "qcErrors",
  "attendanceSummary",
  "leaveSummary",
  "timesheetHours",
  "projectStatus",
  "clientBreakdown",
  "celebrations",
  "forumPosts",
  "aiNarrative",
] as const;

export type DigestBlockType = (typeof DIGEST_BLOCK_TYPES)[number];

export interface IDigestBlock {
  blockType: DigestBlockType;
  /** Shown as the section heading; falls back to the block's default label. */
  title?: string;
  /** Block-specific options, e.g. `{ limit: 10, teamId: '...' }`. */
  params?: Record<string, any>;
  /** Render this block as a chart rather than a table, where supported. */
  asChart?: boolean;
  enabled: boolean;
}

export interface IDigestRecipients {
  roles: string[];
  userIds: mongoose.Types.ObjectId[];
  departments: string[];
  externalEmails: string[];
}

export interface IDigestSchedule {
  frequency: DigestFrequency;
  /** "HH:mm", IST. */
  time: string;
  /** 0 = Sunday … 6 = Saturday. Weekly only. */
  dayOfWeek?: number;
  /** 1-31; clamped to the last day of short months. Monthly only. */
  dayOfMonth?: number;
  /** Five-field expression. `custom-cron` only. */
  cronExpression?: string;
  timezone: string;
}

export interface IDigestFormat {
  includeCharts: boolean;
  /** Charts as PNG (email-safe) rather than inline SVG. */
  chartsAsImages: boolean;
  attachPdf: boolean;
  attachExcel: boolean;
}

export interface ICustomDigest extends Document {
  name: string;
  description?: string;
  ownerId: mongoose.Types.ObjectId;
  recipients: IDigestRecipients;
  content: IDigestBlock[];
  schedule: IDigestSchedule;
  format: IDigestFormat;
  aiSummary: { enabled: boolean; tone: string };
  enabled: boolean;
  isSample: boolean;
  lastRunAt?: Date;
  nextRunAt?: Date;
  lastTestSentAt?: Date;
  lastPreviewedAt?: Date;
  /** Cluster-safe send lock — the period key most recently claimed. */
  lastClaimedPeriod?: string;
  lastRunStatus?: "success" | "partial" | "failed";
  lastRunMessage?: string;
  createdBy: mongoose.Types.ObjectId;
}

const BlockSchema = new Schema<IDigestBlock>(
  {
    blockType: { type: String, enum: DIGEST_BLOCK_TYPES, required: true },
    title: { type: String, trim: true },
    params: { type: Schema.Types.Mixed, default: {} },
    asChart: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const CustomDigestSchema = new Schema<ICustomDigest>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500 },
    ownerId: { type: Schema.Types.ObjectId, ref: "employees", required: true },

    recipients: {
      roles: { type: [String], default: [] },
      userIds: [{ type: Schema.Types.ObjectId, ref: "employees" }],
      departments: { type: [String], default: [] },
      externalEmails: { type: [String], default: [] },
    },

    content: { type: [BlockSchema], default: [] },

    schedule: {
      frequency: {
        type: String,
        enum: ["daily", "weekly", "monthly", "custom-cron"],
        default: "weekly",
      },
      time: { type: String, default: "09:00" },
      dayOfWeek: { type: Number, min: 0, max: 6, default: 1 },
      dayOfMonth: { type: Number, min: 1, max: 31, default: 1 },
      cronExpression: { type: String },
      timezone: { type: String, default: "Asia/Kolkata" },
    },

    format: {
      includeCharts: { type: Boolean, default: true },
      chartsAsImages: { type: Boolean, default: true },
      attachPdf: { type: Boolean, default: false },
      attachExcel: { type: Boolean, default: false },
    },

    aiSummary: {
      enabled: { type: Boolean, default: false },
      tone: { type: String, default: "concise and factual" },
    },

    // Defaults to OFF, deliberately. Creating a digest must never start sending
    // mail; enabling it is a separate, explicit act.
    enabled: { type: Boolean, default: false },

    // Marks the three shipped examples so the UI can label them and so a reset
    // can restore them without touching anything the user authored.
    isSample: { type: Boolean, default: false },

    lastRunAt: { type: Date },
    nextRunAt: { type: Date },
    lastTestSentAt: { type: Date },
    lastPreviewedAt: { type: Date },
    lastClaimedPeriod: { type: String },
    lastRunStatus: { type: String, enum: ["success", "partial", "failed"] },
    lastRunMessage: { type: String },

    createdBy: { type: Schema.Types.ObjectId, ref: "employees", required: true },
  },
  { timestamps: true }
);

// The scheduler's only query: enabled digests that are due.
CustomDigestSchema.index({ enabled: 1, nextRunAt: 1 });
CustomDigestSchema.index({ ownerId: 1 });

/**
 * Guard rail enforced at the model layer, not just in the UI.
 *
 * A digest cannot be enabled until it has been test-sent. Putting this in a
 * pre-validate hook means it holds for every path — REST, script, seed — rather
 * than only the one screen that happens to check.
 */
CustomDigestSchema.pre("validate", function (next) {
  if (this.enabled && !this.lastTestSentAt) {
    return next(
      new Error(
        "Send a test email before enabling this digest, so you can see exactly what recipients will get."
      )
    );
  }
  if (this.enabled && !this.content.some((b) => b.enabled)) {
    return next(new Error("A digest needs at least one enabled content block."));
  }
  next();
});

const CustomDigest = mongoose.model<ICustomDigest>("CustomDigest", CustomDigestSchema);

export default CustomDigest;
