import moment from "moment-timezone";
import mongoose from "mongoose";
import CustomDigest, {
  ICustomDigest,
  IDigestBlock,
  IDigestSchedule,
} from "../models/customDigestModel/customDigest.model";
import { EmailDigestConfig, EmailDigestLog } from "../models/emailDigestModel/emailDigest.model";
import Employee from "../models/employeeModel/employee.model";
import { sendMail, renderEmailShell } from "./mailer";
import { executeTool } from "./llm/toolRegistry";
import { buildChartSvg, renderChartDataUri } from "./chartRenderService";
import llmGateway from "./llm/llmGateway";
import logger from "../utils/logger";
import { istDateKey } from "../utils/istTime";

/**
 * Custom (user-defined) email digests.
 *
 * Blocks resolve through the same allowlisted `toolRegistry` the AI assistant
 * uses, so a digest can never reach data the assistant couldn't — one data
 * boundary, not two that drift apart.
 *
 * Nothing here runs on its own. `processCustomDigests` is only called by the
 * EMAIL_DIGEST cron job, which is disabled unless explicitly enabled.
 */

const TZ = "Asia/Kolkata";

// ── Block library ─────────────────────────────────────────────────────────

interface BlockDefinition {
  label: string;
  description: string;
  /** Returns rows plus provenance. */
  resolve: (
    params: Record<string, any>,
    range: { from: string; to: string }
  ) => Promise<{ rows: any[]; source: string; columns?: string[] }>;
  /** Chart spec builder, when the block supports `asChart`. */
  chart?: (rows: any[]) => { xKey: string; series: { key: string; label: string }[]; type: string } | null;
}

const SYSTEM_CTX = { userId: "system", userRole: "super" };

/** Thin wrapper so every block reports provenance the same way. */
const viaTool = async (name: string, args: any) => {
  const result = await executeTool(name, args, SYSTEM_CTX);
  const rows = Array.isArray(result.data) ? result.data : result.data?.rows || [];
  return { rows, source: result.source };
};

export const BLOCK_LIBRARY: Record<string, BlockDefinition> = {
  taskSummary: {
    label: "Task summary",
    description: "Open, overdue and completed counts for the period.",
    resolve: async (params, range) => {
      const { rows, source } = await viaTool("getTaskStats", {
        groupBy: params.groupBy || "status",
        from: range.from,
        to: range.to,
      });
      return { rows, source, columns: ["label", "count"] };
    },
    chart: (rows) =>
      rows.length ? { xKey: "label", series: [{ key: "count", label: "Tasks" }], type: "bar" } : null,
  },

  overdueByAssignee: {
    label: "Overdue tasks by assignee",
    description: "Who is carrying the overdue work.",
    resolve: async (params, range) => {
      const { rows, source } = await viaTool("getTasks", {
        status: "overdue",
        limit: params.limit || 20,
        from: range.from,
        to: range.to,
      });
      return { rows, source };
    },
  },

  teamWorkload: {
    label: "Team workload & capacity",
    description: "Assigned hours against capacity per employee.",
    resolve: async (params, range) => {
      const { rows, source } = await viaTool("getWorkLogs", { from: range.from, to: range.to });
      return { rows, source, columns: ["name", "hours", "qcHours", "daysLogged"] };
    },
    chart: (rows) =>
      rows.length ? { xKey: "name", series: [{ key: "hours", label: "Hours" }], type: "horizontalBar" } : null,
  },

  qcErrors: {
    label: "QC errors & trend",
    description: "Quality issues raised in the period.",
    resolve: async (params, range) => {
      const { rows, source } = await viaTool("getTaskStats", {
        groupBy: "qcStatus",
        from: range.from,
        to: range.to,
      });
      return { rows, source, columns: ["label", "count"] };
    },
    chart: (rows) =>
      rows.length ? { xKey: "label", series: [{ key: "count", label: "Errors" }], type: "bar" } : null,
  },

  attendanceSummary: {
    label: "Attendance summary",
    description: "Present, absent and late counts.",
    resolve: async (_params, range) => {
      const rows = await attendanceRollup(range);
      return { rows, source: `attendanceSummary(${range.from} to ${range.to})`, columns: ["label", "count"] };
    },
    chart: (rows) =>
      rows.length ? { xKey: "label", series: [{ key: "count", label: "Days" }], type: "pie" } : null,
  },

  leaveSummary: {
    label: "Leave taken / upcoming",
    description: "Approved leave overlapping the period.",
    resolve: async (params, range) => {
      const { rows, source } = await viaTool("getLeave", {
        from: range.from,
        to: range.to,
        limit: params.limit || 30,
      });
      return { rows, source };
    },
  },

  timesheetHours: {
    label: "Logged hours",
    description: "Hours logged per employee.",
    resolve: async (_params, range) => {
      const { rows, source } = await viaTool("getWorkLogs", { from: range.from, to: range.to });
      return { rows, source, columns: ["name", "hours", "daysLogged"] };
    },
    chart: (rows) =>
      rows.length ? { xKey: "name", series: [{ key: "hours", label: "Hours" }], type: "horizontalBar" } : null,
  },

  projectStatus: {
    label: "Project status",
    description: "Active projects and their progress.",
    resolve: async (params) => {
      const { rows, source } = await viaTool("getProjects", { limit: params.limit || 25 });
      return { rows, source };
    },
  },

  clientBreakdown: {
    label: "Client-wise breakdown",
    description: "Task volume per client.",
    resolve: async (_params, range) => {
      const { rows, source } = await viaTool("getTaskStats", {
        groupBy: "client",
        from: range.from,
        to: range.to,
      });
      return { rows, source, columns: ["label", "count"] };
    },
    chart: (rows) =>
      rows.length ? { xKey: "label", series: [{ key: "count", label: "Tasks" }], type: "bar" } : null,
  },

  celebrations: {
    label: "Birthdays & anniversaries",
    description: "Upcoming celebrations.",
    resolve: async (_params, range) => {
      const rows = await celebrationRollup(range);
      return { rows, source: `celebrations(${range.from} to ${range.to})` };
    },
  },

  forumPosts: {
    label: "New Features & Suggestions posts",
    description: "Recent posts on the feedback board.",
    resolve: async (params, range) => {
      const rows = await forumRollup(range, params.limit || 10);
      return { rows, source: `forumPosts(${range.from} to ${range.to})` };
    },
  },

  aiNarrative: {
    label: "AI narrative summary",
    description: "A short written summary of the blocks above.",
    // Handled specially in renderDigest — it needs the other blocks' output.
    resolve: async () => ({ rows: [], source: "aiNarrative" }),
  },
};

// ── Rollups that have no tool equivalent ──────────────────────────────────
//
// These read their models directly because the assistant has no tool for them;
// each is a plain count, capped, with no user-supplied query fragments.

const attendanceRollup = async (range: { from: string; to: string }) => {
  try {
    const Attendance = mongoose.models.Attendance;
    if (!Attendance) return [];
    const rows = await Attendance.aggregate([
      { $match: { date: { $gte: new Date(range.from), $lte: new Date(`${range.to}T23:59:59.999Z`) } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { _id: 0, label: { $ifNull: ["$_id", "Unknown"] }, count: 1 } },
      { $sort: { count: -1 } },
      { $limit: 20 },
    ]);
    return rows;
  } catch (error: any) {
    logger.warn(`[customDigest] attendance rollup failed: ${error?.message}`);
    return [];
  }
};

const celebrationRollup = async (range: { from: string; to: string }) => {
  try {
    const Celebration = mongoose.models.Celebration;
    if (!Celebration) return [];
    return await Celebration.find({
      date: { $gte: new Date(range.from), $lte: new Date(`${range.to}T23:59:59.999Z`) },
    })
      .select("type employeeName date")
      .limit(50)
      .lean();
  } catch (error: any) {
    logger.warn(`[customDigest] celebration rollup failed: ${error?.message}`);
    return [];
  }
};

const forumRollup = async (range: { from: string; to: string }, limit: number) => {
  try {
    const Forum = mongoose.models.ForumPost || mongoose.models.Forum;
    if (!Forum) return [];
    return await Forum.find({
      createdAt: { $gte: new Date(range.from), $lte: new Date(`${range.to}T23:59:59.999Z`) },
    })
      .select("title status createdAt")
      .sort({ createdAt: -1 })
      .limit(Math.min(limit, 50))
      .lean();
  } catch (error: any) {
    logger.warn(`[customDigest] forum rollup failed: ${error?.message}`);
    return [];
  }
};

// ── Scheduling ────────────────────────────────────────────────────────────

/**
 * Next run for a schedule, in IST.
 *
 * Always strictly after `from`, so a digest that has just sent cannot re-fire
 * within the same tick.
 */
export const computeNextRun = (schedule: IDigestSchedule, from: Date = new Date()): Date | null => {
  const tz = schedule.timezone || TZ;
  const [hour, minute] = String(schedule.time || "09:00")
    .split(":")
    .map((n) => parseInt(n, 10) || 0);

  const base = moment.tz(from, tz);

  switch (schedule.frequency) {
    case "daily": {
      let next = base.clone().hour(hour).minute(minute).second(0).millisecond(0);
      if (!next.isAfter(base)) next.add(1, "day");
      return next.toDate();
    }
    case "weekly": {
      const target = typeof schedule.dayOfWeek === "number" ? schedule.dayOfWeek : 1;
      let next = base.clone().day(target).hour(hour).minute(minute).second(0).millisecond(0);
      if (!next.isAfter(base)) next.add(1, "week");
      return next.toDate();
    }
    case "monthly": {
      const target = schedule.dayOfMonth || 1;
      let next = base.clone().startOf("month");
      // Clamp: "the 31st" in February means the last day, not a rollover into March.
      next.date(Math.min(target, next.daysInMonth()));
      next.hour(hour).minute(minute).second(0).millisecond(0);
      if (!next.isAfter(base)) {
        next = base.clone().add(1, "month").startOf("month");
        next.date(Math.min(target, next.daysInMonth()));
        next.hour(hour).minute(minute).second(0).millisecond(0);
      }
      return next.toDate();
    }
    case "custom-cron":
      // Parsed by the cron library at claim time; we can't compute it here
      // without pulling in a parser, so leave it unset and let the tick match.
      return null;
    default:
      return null;
  }
};

/** The window of data a digest covers, derived from its frequency. */
const periodRange = (digest: ICustomDigest): { from: string; to: string; label: string } => {
  const now = moment.tz(TZ);
  const to = now.clone();
  let from: moment.Moment;
  let label: string;

  switch (digest.schedule.frequency) {
    case "daily":
      from = now.clone().subtract(1, "day");
      label = "Last 24 hours";
      break;
    case "monthly":
      from = now.clone().subtract(1, "month");
      label = "Last month";
      break;
    default:
      from = now.clone().subtract(7, "days");
      label = "Last 7 days";
  }

  return { from: from.format("YYYY-MM-DD"), to: to.format("YYYY-MM-DD"), label };
};

// ── Rendering ─────────────────────────────────────────────────────────────

const esc = (v: any): string =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Table-based, inline-CSS markup — Outlook has no flexbox or grid. */
const renderTable = (rows: any[], columns?: string[]): string => {
  if (!rows.length) {
    return `<p style="margin:0;color:#64748b;font-style:italic;">No data for this period.</p>`;
  }

  const cols = columns?.length ? columns : Object.keys(rows[0]).slice(0, 6);

  const head = cols
    .map(
      (c) =>
        `<th align="left" style="padding:8px 10px;background:#f1f5f9;border-bottom:1px solid #e2e8f0;font-size:12px;color:#475569;text-transform:capitalize;">${esc(c)}</th>`
    )
    .join("");

  const body = rows
    .slice(0, 25)
    .map((row, i) => {
      const cells = cols
        .map(
          (c) =>
            `<td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:13px;">${esc(
              typeof row[c] === "number" ? Math.round(row[c] * 100) / 100 : row[c]
            )}</td>`
        )
        .join("");
      return `<tr style="background:${i % 2 ? "#fbfdff" : "#ffffff"};">${cells}</tr>`;
    })
    .join("");

  const more =
    rows.length > 25
      ? `<p style="margin:8px 0 0;font-size:12px;color:#64748b;">…and ${rows.length - 25} more rows.</p>`
      : "";

  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${more}`;
};

export interface RenderedDigest {
  subject: string;
  html: string;
  blocks: { title: string; source: string; rowCount: number; error?: string }[];
}

/**
 * Render a digest to email HTML.
 *
 * Blocks fail independently: one broken aggregation produces an inline notice
 * in its own section rather than an empty email or a thrown error.
 */
export const renderDigest = async (digest: ICustomDigest): Promise<RenderedDigest> => {
  const range = periodRange(digest);
  const sections: string[] = [];
  const meta: RenderedDigest["blocks"] = [];
  const narrativeInput: string[] = [];

  const enabledBlocks = digest.content.filter((b) => b.enabled);

  for (const block of enabledBlocks) {
    if (block.blockType === "aiNarrative") continue; // handled after the rest

    const def = BLOCK_LIBRARY[block.blockType];
    const title = block.title || def?.label || block.blockType;

    if (!def) {
      meta.push({ title, source: "unknown", rowCount: 0, error: "Unknown block type" });
      continue;
    }

    try {
      const { rows, source, columns } = await def.resolve(block.params || {}, range);

      let visual = "";
      if (block.asChart && digest.format.includeCharts && def.chart) {
        const spec = def.chart(rows);
        if (spec) {
          const chart = { ...spec, data: rows, title } as any;
          const dataUri = digest.format.chartsAsImages ? await renderChartDataUri(chart) : null;
          // PNG rendering needs a headless browser and can legitimately fail on
          // a slim server. Fall back to inline SVG rather than emitting a broken
          // <img>; most modern clients render it, and the table follows anyway.
          visual = dataUri
            ? `<img src="${dataUri}" alt="${esc(title)}" style="max-width:100%;display:block;margin:0 0 12px;" />`
            : buildChartSvg(chart);
        }
      }

      sections.push(
        `<div style="margin:0 0 28px;">
           <h2 style="margin:0 0 10px;font-size:15px;color:#0f172a;">${esc(title)}</h2>
           ${visual}
           ${renderTable(rows, columns)}
           <p style="margin:6px 0 0;font-size:11px;color:#94a3b8;">Source: ${esc(source)}</p>
         </div>`
      );

      meta.push({ title, source, rowCount: rows.length });
      narrativeInput.push(`${title}: ${JSON.stringify(rows.slice(0, 15))}`);
    } catch (error: any) {
      // Visible, not silent. A section that says it failed is far better than
      // one that quietly renders as empty and reads as "nothing happened".
      sections.push(
        `<div style="margin:0 0 28px;">
           <h2 style="margin:0 0 10px;font-size:15px;color:#0f172a;">${esc(title)}</h2>
           <p style="margin:0;padding:10px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#b91c1c;font-size:13px;">
             This section could not be generated: ${esc(error?.message || "unknown error")}
           </p>
         </div>`
      );
      meta.push({ title, source: "error", rowCount: 0, error: error?.message });
    }
  }

  // AI narrative last, so it can summarise everything above it.
  const wantsNarrative =
    digest.aiSummary?.enabled || enabledBlocks.some((b) => b.blockType === "aiNarrative");

  if (wantsNarrative && narrativeInput.length) {
    try {
      const result = await llmGateway.complete({
        purpose: "narrative",
        userId: String(digest.ownerId),
        isSuper: true,
        kind: "digest",
        messages: [
          {
            role: "system",
            content:
              "You summarise operational reports for a management email. Write 3-5 short sentences, " +
              `${digest.aiSummary?.tone || "concise and factual"} in tone. ` +
              "Use ONLY the figures provided — never estimate, extrapolate or invent a number. " +
              "If the data is too sparse to draw a conclusion, say so plainly.",
          },
          { role: "user", content: narrativeInput.join("\n\n") },
        ],
      });

      sections.unshift(
        `<div style="margin:0 0 28px;padding:14px 16px;background:#f8fafc;border-left:3px solid #2563eb;border-radius:4px;">
           <h2 style="margin:0 0 8px;font-size:14px;color:#1e40af;">Summary</h2>
           <p style="margin:0;font-size:13px;line-height:1.6;">${esc(result.content)}</p>
           <p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">Written by ${esc(result.model)} from the figures below.</p>
         </div>`
      );
    } catch (error: any) {
      // The narrative is a nicety. Losing it must not cost the recipient the
      // actual data, so this failure is logged and skipped, not surfaced.
      logger.warn(`[customDigest] narrative failed for "${digest.name}": ${error?.message}`);
    }
  }

  const html = renderEmailShell({
    title: digest.name,
    bodyHtml:
      `<p style="margin:0 0 20px;color:#64748b;font-size:13px;">${esc(range.label)} · ${esc(range.from)} to ${esc(range.to)}</p>` +
      (sections.join("") || `<p style="color:#64748b;">This digest has no enabled content blocks.</p>`),
    footerNote: `ProSync digest "${esc(digest.name)}" · all times IST. Manage or unsubscribe in Notifications settings.`,
  });

  return {
    subject: `${digest.name} — ${moment.tz(TZ).format("MMM DD, YYYY")}`,
    html,
    blocks: meta,
  };
};

// ── Recipients ────────────────────────────────────────────────────────────

/** Resolve to a de-duplicated address list, honouring global unsubscribe. */
export const resolveRecipients = async (digest: ICustomDigest): Promise<string[]> => {
  const or: any[] = [];
  if (digest.recipients.roles?.length) {
    or.push({ userRole: { $in: digest.recipients.roles.map((r) => new RegExp(`^${r}$`, "i")) } });
  }
  if (digest.recipients.userIds?.length) or.push({ _id: { $in: digest.recipients.userIds } });
  if (digest.recipients.departments?.length) {
    or.push({ department: { $in: digest.recipients.departments } });
  }

  const emails = new Set<string>();

  if (or.length) {
    // Employees are soft-deleted via `isDeleted`; there is no `status` field.
    // Filtering on a field that doesn't exist matched nobody, so a role-based
    // digest would have silently resolved to zero recipients.
    const users = await Employee.find({ $or: or, isDeleted: { $ne: true } })
      .select("_id email")
      .lean();

    // Someone who unsubscribed from everything must not be pulled back in by a
    // role- or department-based digest they never opted into.
    const unsubscribed = await EmailDigestConfig.find({
      userId: { $in: users.map((u: any) => u._id) },
      globalUnsubscribe: true,
    })
      .select("userId")
      .lean();

    const blocked = new Set(unsubscribed.map((c: any) => String(c.userId)));
    users.forEach((u: any) => {
      if (u.email && !blocked.has(String(u._id))) emails.add(String(u.email).toLowerCase());
    });
  }

  (digest.recipients.externalEmails || []).forEach((e) => {
    if (e && e.includes("@")) emails.add(e.toLowerCase());
  });

  return [...emails];
};

// ── Sending ───────────────────────────────────────────────────────────────

/** Render without sending. Records the preview so `enabled` can be validated. */
export const previewDigest = async (digestId: string): Promise<RenderedDigest & { recipientCount: number }> => {
  const digest = await CustomDigest.findById(digestId);
  if (!digest) throw new Error("Digest not found");

  const rendered = await renderDigest(digest);
  const recipients = await resolveRecipients(digest);

  await CustomDigest.updateOne({ _id: digest._id }, { $set: { lastPreviewedAt: new Date() } });

  return { ...rendered, recipientCount: recipients.length };
};

/** Send to one address only — the gate that must pass before enabling. */
export const sendTestDigest = async (digestId: string, toEmail: string) => {
  const digest = await CustomDigest.findById(digestId);
  if (!digest) throw new Error("Digest not found");
  if (!toEmail || !toEmail.includes("@")) throw new Error("A valid test recipient email is required");

  const rendered = await renderDigest(digest);
  const result = await sendMail({
    to: [toEmail],
    subject: `[TEST] ${rendered.subject}`,
    html: rendered.html,
  });

  if (!result.success) throw new Error(result.error || "Test send failed");

  await CustomDigest.updateOne({ _id: digest._id }, { $set: { lastTestSentAt: new Date() } });

  return { sentTo: toEmail, blocks: rendered.blocks };
};

/**
 * Atomic per-period claim.
 *
 * PM2 runs `instances: 2`; both workers tick the same cron at the same second.
 * Without this, every recipient gets the digest twice. The claim is the write
 * itself — if `lastClaimedPeriod` already equals this period, no document
 * matches and the second worker does nothing.
 */
const claimDigest = async (digestId: mongoose.Types.ObjectId, periodKey: string): Promise<boolean> => {
  const claimed = await CustomDigest.findOneAndUpdate(
    { _id: digestId, lastClaimedPeriod: { $ne: periodKey } },
    { $set: { lastClaimedPeriod: periodKey, lastRunAt: new Date() } },
    { new: true }
  );
  return Boolean(claimed);
};

/** Send one digest to its full recipient list. */
export const sendDigest = async (digest: ICustomDigest): Promise<{ sent: number; failed: number }> => {
  const recipients = await resolveRecipients(digest);

  if (!recipients.length) {
    await CustomDigest.updateOne(
      { _id: digest._id },
      { $set: { lastRunStatus: "failed", lastRunMessage: "No recipients resolved" } }
    );
    logger.warn(`[customDigest] "${digest.name}" has no recipients — nothing sent`);
    return { sent: 0, failed: 0 };
  }

  const rendered = await renderDigest(digest);
  let sent = 0;
  let failed = 0;

  // One message per recipient rather than a shared To: — a digest listing staff
  // names should not also disclose the full distribution list.
  for (const email of recipients) {
    const result = await sendMail({ to: [email], subject: rendered.subject, html: rendered.html });
    if (result.success) sent++;
    else {
      failed++;
      logger.warn(`[customDigest] "${digest.name}" → ${email} failed: ${result.error}`);
    }

    await EmailDigestLog.create({
      userId: digest.ownerId,
      email,
      digestType: "instant",
      subject: rendered.subject,
      templateUsed: `custom:${digest.name}`,
      delivered: result.success,
      deliveredAt: result.success ? new Date() : undefined,
      bounced: !result.success,
      bounceReason: result.success ? undefined : result.error,
    }).catch(() => {
      /* logging must never break sending */
    });
  }

  await CustomDigest.updateOne(
    { _id: digest._id },
    {
      $set: {
        lastRunStatus: failed === 0 ? "success" : sent > 0 ? "partial" : "failed",
        lastRunMessage: `${sent} sent, ${failed} failed`,
        nextRunAt: computeNextRun(digest.schedule),
      },
    }
  );

  logger.info(`[customDigest] "${digest.name}": ${sent} sent, ${failed} failed`);
  return { sent, failed };
};

/**
 * Scheduler tick. Called ONLY by the EMAIL_DIGEST cron job.
 *
 * Selects enabled digests that are due, claims each atomically, and sends.
 * A digest with no `nextRunAt` is skipped rather than treated as due — an
 * unscheduled digest firing immediately is exactly the surprise this design
 * is meant to avoid.
 */
export const processCustomDigests = async (): Promise<{ sent: number; failed: number; digests: number }> => {
  const now = new Date();
  const due = await CustomDigest.find({ enabled: true, nextRunAt: { $ne: null, $lte: now } });

  let sent = 0;
  let failed = 0;
  let processed = 0;

  for (const digest of due) {
    const periodKey = `${digest.schedule.frequency}:${istDateKey(now)}:${digest.schedule.time}`;

    if (!(await claimDigest(digest._id as mongoose.Types.ObjectId, periodKey))) {
      logger.info(`[customDigest] "${digest.name}" already claimed by another worker — skipping`);
      continue;
    }

    processed++;
    try {
      const result = await sendDigest(digest);
      sent += result.sent;
      failed += result.failed;
    } catch (error: any) {
      failed++;
      logger.error(`[customDigest] "${digest.name}" failed: ${error?.message}`);
      await CustomDigest.updateOne(
        { _id: digest._id },
        {
          $set: {
            lastRunStatus: "failed",
            lastRunMessage: error?.message || "Unknown error",
            nextRunAt: computeNextRun(digest.schedule),
          },
        }
      );
    }
  }

  return { sent, failed, digests: processed };
};

// ── Sample digests ────────────────────────────────────────────────────────

/**
 * Three worked examples, seeded DISABLED and unscheduled.
 *
 * They exist so the block library and schedule options are visible without
 * anyone having to build a digest from an empty form. None of them will send:
 * `enabled` is false and `nextRunAt` is unset, and enabling requires a test
 * send first.
 */
export const SAMPLE_DIGESTS = [
  {
    name: "Daily Standup (sample)",
    description: "Open tasks, today's deadlines and blockers. Mon-Fri morning.",
    schedule: { frequency: "daily" as const, time: "08:00", timezone: TZ },
    content: [
      { blockType: "taskSummary" as const, enabled: true, asChart: true, params: { groupBy: "status" } },
      { blockType: "overdueByAssignee" as const, enabled: true, params: { limit: 15 } },
      { blockType: "leaveSummary" as const, enabled: true, params: { limit: 10 } },
    ],
    aiSummary: { enabled: false, tone: "brief and direct" },
  },
  {
    name: "Weekly Management (sample)",
    description: "Completion rate, overdue by team, QC trend and capacity.",
    schedule: { frequency: "weekly" as const, time: "09:00", dayOfWeek: 1, timezone: TZ },
    content: [
      { blockType: "taskSummary" as const, enabled: true, asChart: true, params: { groupBy: "status" } },
      { blockType: "teamWorkload" as const, enabled: true, asChart: true },
      { blockType: "qcErrors" as const, enabled: true, asChart: true },
      { blockType: "overdueByAssignee" as const, enabled: true, params: { limit: 20 } },
    ],
    aiSummary: { enabled: true, tone: "concise and factual" },
  },
  {
    name: "Monthly Executive (sample)",
    description: "Client breakdown, attendance and month-over-month movement.",
    schedule: { frequency: "monthly" as const, time: "10:00", dayOfMonth: 1, timezone: TZ },
    content: [
      { blockType: "clientBreakdown" as const, enabled: true, asChart: true },
      { blockType: "taskSummary" as const, enabled: true, asChart: true, params: { groupBy: "status" } },
      { blockType: "attendanceSummary" as const, enabled: true, asChart: true },
      { blockType: "projectStatus" as const, enabled: true },
      { blockType: "timesheetHours" as const, enabled: true },
    ],
    aiSummary: { enabled: true, tone: "executive summary" },
  },
];

/** Idempotent: creates only the samples that don't already exist. */
export const seedSampleDigests = async (ownerId: string): Promise<{ created: number }> => {
  let created = 0;

  for (const sample of SAMPLE_DIGESTS) {
    const exists = await CustomDigest.findOne({ name: sample.name, isSample: true });
    if (exists) continue;

    await CustomDigest.create({
      ...sample,
      ownerId,
      createdBy: ownerId,
      isSample: true,
      enabled: false,
      nextRunAt: null,
      recipients: { roles: [], userIds: [], departments: [], externalEmails: [] },
      format: { includeCharts: true, chartsAsImages: true, attachPdf: false, attachExcel: false },
    });
    created++;
  }

  return { created };
};

export default {
  BLOCK_LIBRARY,
  computeNextRun,
  renderDigest,
  resolveRecipients,
  previewDigest,
  sendTestDigest,
  sendDigest,
  processCustomDigests,
  seedSampleDigests,
  SAMPLE_DIGESTS,
};
