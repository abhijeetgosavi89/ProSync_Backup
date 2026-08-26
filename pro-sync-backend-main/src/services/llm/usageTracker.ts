import mongoose, { Document, Schema } from "mongoose";
import logger from "../../utils/logger";
import { istDateKey, istStartOfDay } from "../../utils/istTime";
import type { IAILimitSettings } from "../../models/aiBotSettingsModel/aiBotSettings.model";

/**
 * Enforces the AI safeguards: per-user and org quotas, cooldowns, duplicate
 * suppression, and the reserve that keeps scheduled digests working.
 *
 * Persisted in Mongo rather than held in memory because PM2 runs the API in
 * cluster mode (`instances: 2`). An in-memory counter would let each worker
 * spend the full org budget independently, doubling actual usage against
 * OpenRouter's hard 1,000/day cap.
 *
 * Counters are keyed by IST day so they roll over at Indian midnight, matching
 * every other date boundary in the app (see utils/istTime.ts).
 */

export type UsageKind = "chat" | "image" | "digest" | "insight";

interface IAiUsage extends Document {
  dateKey: string;
  userId?: mongoose.Types.ObjectId;
  scope: "user" | "org";
  kind: UsageKind;
  count: number;
  lastAt: Date;
  overrides: number;
}

const aiUsageSchema = new Schema<IAiUsage>({
  dateKey: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: "employees" },
  scope: { type: String, enum: ["user", "org"], required: true },
  kind: { type: String, required: true },
  count: { type: Number, default: 0 },
  lastAt: { type: Date, default: Date.now },
  overrides: { type: Number, default: 0 },
});

// One counter row per (day, scope, user, kind). The unique index is what makes
// the atomic $inc upsert below safe across cluster workers.
aiUsageSchema.index({ dateKey: 1, scope: 1, userId: 1, kind: 1 }, { unique: true });
// Counters have no long-term value; drop them after 30 days.
aiUsageSchema.index({ lastAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const AiUsage =
  (mongoose.models.AiUsage as mongoose.Model<IAiUsage>) ||
  mongoose.model<IAiUsage>("AiUsage", aiUsageSchema);

/**
 * Recent queries, for duplicate suppression.
 *
 * Deliberately in-memory and per-worker: this is an optimisation, not a control.
 * A duplicate slipping through on the other worker costs one request; making it
 * durable would cost a DB round-trip on every call.
 */
const recentQueries = new Map<string, { at: number; response: any }>();

const pruneRecent = (windowMs: number) => {
  const cutoff = Date.now() - windowMs;
  for (const [key, entry] of recentQueries) {
    if (entry.at < cutoff) recentQueries.delete(key);
  }
};

const normaliseQuery = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ");

export interface QuotaVerdict {
  allowed: boolean;
  /** Set when blocked — safe to show the user verbatim. */
  reason?: string;
  /** True when a Super could push this through with an explicit override. */
  overridable?: boolean;
  /** Seconds until the block clears, when known. */
  retryAfterSeconds?: number;
  /** Present when a duplicate was suppressed. */
  cachedResponse?: any;
  /** Org budget snapshot, for the banner. */
  usage: { orgUsed: number; orgLimit: number; percentUsed: number; warn: boolean };
}

const countFor = async (
  dateKey: string,
  scope: "user" | "org",
  userId?: string
): Promise<number> => {
  const match: any = { dateKey, scope };
  if (scope === "user") match.userId = new mongoose.Types.ObjectId(userId);
  const rows = await AiUsage.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: "$count" } } },
  ]);
  return rows[0]?.total || 0;
};

/**
 * Decide whether a request may proceed.
 *
 * Ordering matters: cheap local checks (cooldown, duplicates) run before DB
 * lookups, and the digest reserve is evaluated last so its message is the one
 * the user sees when it is the binding constraint.
 */
export const checkQuota = async (opts: {
  userId: string;
  query?: string;
  kind: UsageKind;
  limits: IAILimitSettings;
  isSuper: boolean;
  override?: boolean;
}): Promise<QuotaVerdict> => {
  const { userId, query, kind, limits, isSuper, override } = opts;
  const dateKey = istDateKey();

  const orgUsed = await countFor(dateKey, "org");
  const percentUsed = limits.orgPerDay ? Math.round((orgUsed / limits.orgPerDay) * 100) : 0;
  const usage = {
    orgUsed,
    orgLimit: limits.orgPerDay,
    percentUsed,
    warn: percentUsed >= limits.warnAtPercent,
  };

  const allow = (): QuotaVerdict => ({ allowed: true, usage });
  const deny = (reason: string, extra: Partial<QuotaVerdict> = {}): QuotaVerdict => ({
    allowed: false,
    reason,
    overridable: isSuper && limits.allowSuperOverride,
    usage,
    ...extra,
  });

  // Duplicate suppression — free, and returns a useful answer rather than an error.
  if (query && limits.duplicateWindowSeconds > 0) {
    const windowMs = limits.duplicateWindowSeconds * 1000;
    pruneRecent(windowMs);
    const key = `${userId}:${normaliseQuery(query)}`;
    const hit = recentQueries.get(key);
    if (hit && Date.now() - hit.at < windowMs) {
      return {
        allowed: false,
        reason: `You asked this within the last ${limits.duplicateWindowSeconds}s — showing the previous answer.`,
        cachedResponse: hit.response,
        usage,
      };
    }
  }

  // An override skips the quota checks below but never the OpenRouter ceiling,
  // and never the digest reserve.
  const usingOverride = Boolean(override && isSuper && limits.allowSuperOverride);

  if (!usingOverride) {
    // Cooldown
    if (limits.cooldownSeconds > 0) {
      const last = await AiUsage.findOne({
        dateKey,
        scope: "user",
        userId: new mongoose.Types.ObjectId(userId),
      })
        .sort({ lastAt: -1 })
        .select("lastAt")
        .lean();

      if (last?.lastAt) {
        const elapsed = (Date.now() - new Date(last.lastAt).getTime()) / 1000;
        if (elapsed < limits.cooldownSeconds) {
          const wait = Math.ceil(limits.cooldownSeconds - elapsed);
          return deny(`Please wait ${wait}s between requests.`, { retryAfterSeconds: wait });
        }
      }
    }

    const userToday = await countFor(dateKey, "user", userId);
    if (userToday >= limits.perUserPerDay) {
      return deny(
        `You've used your ${limits.perUserPerDay} AI requests for today. Resets at midnight IST.`
      );
    }

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const userHourRows = await AiUsage.aggregate([
      {
        $match: {
          scope: "user",
          userId: new mongoose.Types.ObjectId(userId),
          lastAt: { $gte: hourAgo },
        },
      },
      { $group: { _id: null, total: { $sum: "$count" } } },
    ]);
    if ((userHourRows[0]?.total || 0) >= limits.perUserPerHour) {
      return deny(`You've used your ${limits.perUserPerHour} AI requests for this hour.`);
    }
  }

  // The org cap and the digest reserve apply to EVERYONE, override or not.
  // Scheduled digests failing because someone burned the budget interactively is
  // a worse outcome than one blocked query.
  const interactiveCeiling =
    kind === "digest" ? limits.orgPerDay : limits.orgPerDay - limits.digestReserve;

  if (orgUsed >= interactiveCeiling) {
    if (kind !== "digest" && orgUsed < limits.orgPerDay) {
      return {
        allowed: false,
        reason: `The organisation's interactive AI budget for today is used up (${orgUsed}/${interactiveCeiling}). The remaining ${limits.digestReserve} requests are reserved for scheduled reports. Resets at midnight IST.`,
        overridable: false, // deliberately NOT overridable
        usage,
      };
    }
    return {
      allowed: false,
      reason: `The organisation's daily AI limit of ${limits.orgPerDay} is reached. Resets at midnight IST.`,
      overridable: false,
      usage,
    };
  }

  return allow();
};

/** Record a completed request. Call AFTER the model responds, not before. */
export const recordUsage = async (opts: {
  userId: string;
  kind: UsageKind;
  wasOverride?: boolean;
  query?: string;
  response?: any;
}): Promise<void> => {
  const { userId, kind, wasOverride, query, response } = opts;
  const dateKey = istDateKey();

  try {
    // Atomic upserts — safe against concurrent cluster workers.
    await Promise.all([
      AiUsage.findOneAndUpdate(
        { dateKey, scope: "user", userId: new mongoose.Types.ObjectId(userId), kind },
        { $inc: { count: 1, overrides: wasOverride ? 1 : 0 }, $set: { lastAt: new Date() } },
        { upsert: true }
      ),
      AiUsage.findOneAndUpdate(
        { dateKey, scope: "org", userId: null, kind },
        { $inc: { count: 1, overrides: wasOverride ? 1 : 0 }, $set: { lastAt: new Date() } },
        { upsert: true }
      ),
    ]);

    if (query && response) {
      recentQueries.set(`${userId}:${normaliseQuery(query)}`, { at: Date.now(), response });
    }
  } catch (error) {
    // Never fail a successful answer because bookkeeping failed.
    logger.error("[usageTracker] Failed to record usage:", error);
  }
};

/** Dashboard summary: today's usage by scope and kind. */
export const getUsageSummary = async (limits: IAILimitSettings) => {
  const dateKey = istDateKey();

  const [byKind, topUsers, orgTotal] = await Promise.all([
    AiUsage.aggregate([
      { $match: { dateKey, scope: "org" } },
      { $group: { _id: "$kind", count: { $sum: "$count" } } },
    ]),
    AiUsage.aggregate([
      { $match: { dateKey, scope: "user" } },
      { $group: { _id: "$userId", count: { $sum: "$count" }, overrides: { $sum: "$overrides" } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: "employees",
          localField: "_id",
          foreignField: "_id",
          as: "user",
          pipeline: [{ $project: { firstName: 1, lastName: 1, email: 1 } }],
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
    ]),
    countFor(dateKey, "org"),
  ]);

  return {
    dateKey,
    resetsAt: istStartOfDay(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    org: {
      used: orgTotal,
      limit: limits.orgPerDay,
      interactiveLimit: limits.orgPerDay - limits.digestReserve,
      digestReserve: limits.digestReserve,
      percentUsed: limits.orgPerDay ? Math.round((orgTotal / limits.orgPerDay) * 100) : 0,
      warn: limits.orgPerDay
        ? Math.round((orgTotal / limits.orgPerDay) * 100) >= limits.warnAtPercent
        : false,
    },
    byKind,
    topUsers,
  };
};

export { AiUsage };
export default { checkQuota, recordUsage, getUsageSummary };
