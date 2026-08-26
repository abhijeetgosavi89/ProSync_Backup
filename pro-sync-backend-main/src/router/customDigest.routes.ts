import { Router, Request, Response } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireSuperRole } from "../middleware/requireSuperRole";
import CustomDigest, { DIGEST_BLOCK_TYPES } from "../models/customDigestModel/customDigest.model";
import {
  BLOCK_LIBRARY,
  computeNextRun,
  previewDigest,
  sendTestDigest,
  sendDigest,
  resolveRecipients,
  seedSampleDigests,
} from "../services/customDigestService";
import Employee from "../models/employeeModel/employee.model";
import logger from "../utils/logger";

const router = Router();

// Authoring a digest means mailing staff on a schedule — Super only.
router.use(authMiddleware, requireSuperRole);

/** Block library for the builder UI. */
router.get("/blocks", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    blocks: DIGEST_BLOCK_TYPES.map((type) => ({
      blockType: type,
      label: BLOCK_LIBRARY[type]?.label || type,
      description: BLOCK_LIBRARY[type]?.description || "",
      supportsChart: Boolean(BLOCK_LIBRARY[type]?.chart),
    })),
  });
});

router.get("/", async (_req: Request, res: Response) => {
  try {
    // The Employee schema has firstName/lastName, not a single `name`, and the
    // model is registered as "employees" — not "Employee".
    const digests = await CustomDigest.find()
      .populate("ownerId", "firstName lastName email")
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, digests });
  } catch (error: any) {
    logger.error("List custom digests failed:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get("/:id", async (req: Request, res: Response) => {
  try {
    const digest = await CustomDigest.findById(req.params.id).lean();
    if (!digest) {
      res.status(404).json({ success: false, message: "Digest not found" });
      return;
    }
    res.status(200).json({ success: true, digest });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/", async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?._id;

    const digest = await CustomDigest.create({
      ...req.body,
      ownerId: req.body.ownerId || userId,
      createdBy: userId,
      // Creation never schedules. `enabled` is refused by the model until a test
      // send has happened, and nextRunAt stays unset until it is enabled.
      enabled: false,
      nextRunAt: null,
    });

    res.status(201).json({ success: true, digest });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

router.put("/:id", async (req: Request, res: Response) => {
  try {
    const digest = await CustomDigest.findById(req.params.id);
    if (!digest) {
      res.status(404).json({ success: false, message: "Digest not found" });
      return;
    }

    // Assign then save (rather than findByIdAndUpdate) so the pre-validate
    // guard — test-send required before enabling — actually runs.
    Object.assign(digest, req.body, { createdBy: digest.createdBy, ownerId: digest.ownerId });

    // Recompute the schedule whenever it is enabled or its timing changed.
    digest.nextRunAt = (digest.enabled && computeNextRun(digest.schedule)) || undefined;

    // An enabled digest with no computable next run would sit there looking
    // active and never send — the worst kind of failure, because nothing reports
    // it. `custom-cron` is the only frequency that reaches this today.
    if (digest.enabled && !digest.nextRunAt) {
      res.status(400).json({
        success: false,
        message:
          `The "${digest.schedule.frequency}" frequency cannot be scheduled yet, so this digest would never send. ` +
          `Use daily, weekly or monthly.`,
      });
      return;
    }

    await digest.save();
    res.status(200).json({ success: true, digest });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const deleted = await CustomDigest.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404).json({ success: false, message: "Digest not found" });
      return;
    }
    res.status(200).json({ success: true, message: `Deleted "${deleted.name}"` });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * Enable / disable.
 *
 * Separate from PUT so the UI can make this a deliberate switch, and so the
 * failure message ("send a test first") is attached to the action that caused it.
 */
router.post("/:id/toggle", async (req: Request, res: Response) => {
  try {
    const digest = await CustomDigest.findById(req.params.id);
    if (!digest) {
      res.status(404).json({ success: false, message: "Digest not found" });
      return;
    }

    digest.enabled = Boolean(req.body?.enabled);
    digest.nextRunAt = (digest.enabled && computeNextRun(digest.schedule)) || undefined;

    // An enabled digest with no computable next run would sit there looking
    // active and never send — the worst kind of failure, because nothing reports
    // it. `custom-cron` is the only frequency that reaches this today.
    if (digest.enabled && !digest.nextRunAt) {
      res.status(400).json({
        success: false,
        message:
          `The "${digest.schedule.frequency}" frequency cannot be scheduled yet, so this digest would never send. ` +
          `Use daily, weekly or monthly.`,
      });
      return;
    }

    await digest.save();

    res.status(200).json({
      success: true,
      digest,
      message: digest.enabled
        ? `Enabled. Next run ${digest.nextRunAt ? digest.nextRunAt.toISOString() : "on the next matching tick"}. Note this only sends if the EMAIL_DIGEST cron job is enabled.`
        : "Disabled. No further sends.",
    });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

/** Render without sending. */
router.post("/:id/preview", async (req: Request, res: Response) => {
  try {
    const result = await previewDigest(req.params.id);
    res.status(200).json({ success: true, ...result });
  } catch (error: any) {
    logger.error("Digest preview failed:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/** Send to one address. Required before a digest can be enabled. */
router.post("/:id/test", async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?._id;
    let to = req.body?.email;

    if (!to) {
      const user = await Employee.findById(userId).select("email").lean();
      to = (user as any)?.email;
    }

    const result = await sendTestDigest(req.params.id, to);
    res.status(200).json({ success: true, ...result, message: `Test digest sent to ${result.sentTo}` });
  } catch (error: any) {
    logger.error("Digest test send failed:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

/** Who would receive this, without sending anything. */
router.get("/:id/recipients", async (req: Request, res: Response) => {
  try {
    const digest = await CustomDigest.findById(req.params.id);
    if (!digest) {
      res.status(404).json({ success: false, message: "Digest not found" });
      return;
    }
    const recipients = await resolveRecipients(digest);
    res.status(200).json({ success: true, count: recipients.length, recipients });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * Send now, to everyone.
 *
 * Requires an explicit `confirm: true` in the body. This mails real staff, and
 * a mis-click on a button labelled "Run" should not do that.
 */
router.post("/:id/run", async (req: Request, res: Response) => {
  try {
    if (req.body?.confirm !== true) {
      res.status(400).json({
        success: false,
        message: "This sends the digest to every resolved recipient. Re-send with { confirm: true } to proceed.",
      });
      return;
    }

    const digest = await CustomDigest.findById(req.params.id);
    if (!digest) {
      res.status(404).json({ success: false, message: "Digest not found" });
      return;
    }

    const result = await sendDigest(digest);
    res.status(200).json({ success: true, ...result });
  } catch (error: any) {
    logger.error("Digest manual run failed:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/** Create the three worked examples, disabled and unscheduled. */
router.post("/seed-samples", async (req: Request, res: Response) => {
  try {
    const result = await seedSampleDigests((req as any).user?._id);
    res.status(200).json({
      success: true,
      ...result,
      message: `${result.created} sample digest(s) created — all disabled, none scheduled.`,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
