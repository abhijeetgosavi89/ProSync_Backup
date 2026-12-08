import { Request, Response } from "express";
import * as forumService from "../services/forumService";
import * as feedback from "../services/forum/feedbackService";
import { FeedbackError } from "../services/forum/feedbackService";
import { canManageFeedback, truthyFlag } from "../services/forum/feedback";

// ═══════════════════════════════════════════════════════════════
// 💬 Forum Controller — Feedback & Suggestions
// ═══════════════════════════════════════════════════════════════

const SUPER_ROLES = ["Super", "Super Developer"];
const ADMIN_ROLES = ["Super", "Super Developer", "Admin", "admin"];

/** GET /forum/posts — List top-level posts */
export async function listPosts(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { page, limit, category, search, sort, status, area, mine, following, topic, client, inbox } = req.query;

    const showHidden = ADMIN_ROLES.includes(user?.userRole);

    const result = await forumService.listPosts({
      page: page ? parseInt(page as string) : 1,
      limit: limit ? parseInt(limit as string) : 20,
      category: category as string,
      search: search as string,
      sort: sort as string,
      showHidden,
      status: status as string,
      area: area as string,
      mine: truthyFlag(mine),
      following: truthyFlag(following),
      viewerId: user?._id ? String(user._id) : undefined,
      topic: topic as string,
      client: client as string,
      inbox: truthyFlag(inbox),
    });

    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("[Forum] listPosts error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** GET /forum/posts/:id — Get single post with replies */
export async function getPost(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const result = await forumService.getPostWithReplies(id, String((req as any).user?._id || ""));
    if (!result) {
      return res.status(404).json({ success: false, message: "Post not found" });
    }
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("[Forum] getPost error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** POST /forum/posts — Create new post */
export async function createPost(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { title, content, category, tags, area, impact, isAnonymous, topic, subTopic, clientId, clientName } = req.body;

    if (!title || !content) {
      return res.status(400).json({ success: false, message: "Title and content are required" });
    }

    // Process uploaded files
    const files = req.files as Express.Multer.File[] | undefined;
    const attachments = (files || []).map((f) => ({
      fileName: f.originalname,
      fileUrl: `/uploads/forum/${f.filename}`,
      fileType: f.mimetype,
      fileSize: f.size,
      uploadedAt: new Date(),
    }));

    const parsedTags = tags ? (typeof tags === "string" ? tags.split(",").map((t: string) => t.trim()).filter(Boolean) : tags) : [];

    const post = await forumService.createPost({
      title,
      content,
      category,
      tags: parsedTags,
      user,
      attachments,
      area,
      impact,
      isAnonymous: truthyFlag(isAnonymous),
      topic,
      subTopic,
      clientId,
      clientName,
    });

    res.status(201).json({ success: true, data: post });
  } catch (error: any) {
    console.error("[Forum] createPost error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** POST /forum/posts/:id/reply — Reply to a post */
export async function replyToPost(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ success: false, message: "Content is required" });
    }

    const files = req.files as Express.Multer.File[] | undefined;
    const attachments = (files || []).map((f) => ({
      fileName: f.originalname,
      fileUrl: `/uploads/forum/${f.filename}`,
      fileType: f.mimetype,
      fileSize: f.size,
      uploadedAt: new Date(),
    }));

    const reply = await forumService.addReply({
      parentId: id,
      content,
      user,
      attachments,
    });

    res.status(201).json({ success: true, data: reply });
  } catch (error: any) {
    console.error("[Forum] replyToPost error:", error);
    if (error.message === "Parent post not found") {
      return res.status(404).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: error.message });
  }
}

/** POST /forum/posts/:id/react — Toggle emoji reaction */
export async function toggleReaction(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const { emoji } = req.body;

    if (!emoji) {
      return res.status(400).json({ success: false, message: "Emoji is required" });
    }

    const reactions = await forumService.toggleReaction(id, emoji, user);
    res.json({ success: true, data: { reactions } });
  } catch (error: any) {
    console.error("[Forum] toggleReaction error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** PUT /forum/posts/:id — Edit own post */
export async function editPost(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const { title, content, tags } = req.body;

    // Verify ownership
    const ForumPost = require("../models/forumModel/forumPost.model").default;
    const existing = await ForumPost.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Post not found" });
    }
    if (String(existing.authorId) !== String(user._id)) {
      return res.status(403).json({ success: false, message: "You can only edit your own posts" });
    }

    const post = await forumService.editPost(id, { title, content, tags });
    res.json({ success: true, data: post });
  } catch (error: any) {
    console.error("[Forum] editPost error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** DELETE /forum/posts/:id — Delete post */
export async function deletePost(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const result = await forumService.deletePost(id, user);
    res.json({ success: true, data: result });
  } catch (error: any) {
    if (error.message === "FORBIDDEN") {
      return res.status(403).json({ success: false, message: "Only the author or Super Admin can delete posts" });
    }
    console.error("[Forum] deletePost error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** PATCH /forum/posts/:id/pin — Toggle pin (Super only) */
export async function togglePin(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!SUPER_ROLES.includes(user?.userRole)) {
      return res.status(403).json({ success: false, message: "Only Super Admin can pin posts" });
    }

    const result = await forumService.togglePin(req.params.id, user);
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("[Forum] togglePin error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** PATCH /forum/posts/:id/resolve — Toggle resolve (Admin/Super) */
export async function toggleResolve(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!ADMIN_ROLES.includes(user?.userRole)) {
      return res.status(403).json({ success: false, message: "Only Admin or Super can resolve posts" });
    }

    const result = await forumService.toggleResolve(req.params.id, user);
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("[Forum] toggleResolve error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** PATCH /forum/posts/:id/hide — Toggle hide (Admin/Super moderation) */
export async function toggleHide(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!ADMIN_ROLES.includes(user?.userRole)) {
      return res.status(403).json({ success: false, message: "Only Admin or Super can moderate posts" });
    }

    const { reason } = req.body;
    const result = await forumService.toggleHide(req.params.id, user, reason);
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("[Forum] toggleHide error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** GET /forum/stats — Forum statistics */
export async function getStats(req: Request, res: Response) {
  try {
    const stats = await forumService.getForumStats();
    res.json({ success: true, data: stats });
  } catch (error: any) {
    console.error("[Forum] getStats error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** GET /forum/notif-prefs — Get user's notification preferences */
export async function getNotifPrefs(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const prefs = await forumService.getNotifPrefs(String(user._id));
    res.json({ success: true, data: prefs });
  } catch (error: any) {
    console.error("[Forum] getNotifPrefs error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

/** PUT /forum/notif-prefs — Update notification preferences */
export async function updateNotifPrefs(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const prefs = await forumService.updateNotifPrefs(String(user._id), req.body);
    res.json({ success: true, data: prefs });
  } catch (error: any) {
    console.error("[Forum] updateNotifPrefs error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}


// ═══════════════════════════════════════════════════════════════
// Feedback & Ideas hub
// ═══════════════════════════════════════════════════════════════

function fail(res: Response, error: any, where: string) {
  if (error instanceof FeedbackError) return res.status(error.status).json({ success: false, message: error.message });
  console.error(`[Forum] ${where} error:`, error);
  return res.status(500).json({ success: false, message: error?.message || "Something went wrong" });
}

/** POST /forum/posts/:id/vote — one vote per person (toggle) */
export async function vote(req: Request, res: Response) {
  try {
    res.json({ success: true, data: await feedback.toggleVote(req.params.id, (req as any).user) });
  } catch (e) { fail(res, e, "vote"); }
}

/** POST /forum/posts/:id/follow — follow / unfollow */
export async function follow(req: Request, res: Response) {
  try {
    res.json({ success: true, data: await feedback.toggleFollow(req.params.id, (req as any).user) });
  } catch (e) { fail(res, e, "follow"); }
}

/** PATCH /forum/posts/:id/status { status, note } — Admin / Super */
export async function setStatus(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!canManageFeedback(user?.userRole)) return res.status(403).json({ success: false, message: "Only Admin or Super can change the status" });
    res.json({ success: true, data: await feedback.setStatus(req.params.id, req.body?.status, req.body?.note, user) });
  } catch (e) { fail(res, e, "setStatus"); }
}

/** PATCH /forum/posts/:id/owner { ownerId } — Admin / Super */
export async function setOwner(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!canManageFeedback(user?.userRole)) return res.status(403).json({ success: false, message: "Only Admin or Super can set the owner" });
    res.json({ success: true, data: await feedback.setOwner(req.params.id, req.body?.ownerId || null, user) });
  } catch (e) { fail(res, e, "setOwner"); }
}

/** PUT /forum/posts/:id/response { text } — official response (empty text removes it) — Admin / Super */
export async function setResponse(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!canManageFeedback(user?.userRole)) return res.status(403).json({ success: false, message: "Only Admin or Super can respond officially" });
    res.json({ success: true, data: await feedback.setOfficialResponse(req.params.id, req.body?.text, user) });
  } catch (e) { fail(res, e, "setResponse"); }
}

/** POST /forum/posts/:id/track-project { projectId? | projectName?, assigneeId?, due?, priority? } — Super: IT project + v1 */
export async function trackProject(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!SUPER_ROLES.includes(user?.userRole)) return res.status(403).json({ success: false, message: "Only Super can track posts as System Admin projects" });
    const sa = await import("../services/it/systemAdminService");
    res.status(201).json({ success: true, data: await sa.trackPostAsProject(req.params.id, req.body || {}, user) });
  } catch (e) { fail(res, e, "trackProject"); }
}

/** POST /forum/posts/:id/versions { title, description?, assigneeId?, due?, priority? } — Super: next version */
export async function newVersion(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!SUPER_ROLES.includes(user?.userRole)) return res.status(403).json({ success: false, message: "Only Super can add versions" });
    const sa = await import("../services/it/systemAdminService");
    res.status(201).json({ success: true, data: await sa.addVersion(req.params.id, req.body || {}, user) });
  } catch (e) { fail(res, e, "newVersion"); }
}

/** GET /forum/posts/:id/project — the tracking project's versions and history (null when not tracked) */
export async function postProject(req: Request, res: Response) {
  try {
    const sa = await import("../services/it/systemAdminService");
    res.json({ success: true, data: await sa.postProject(req.params.id) });
  } catch (e) { fail(res, e, "postProject"); }
}

/** POST /forum/posts/:id/merge { intoId } — Admin / Super */
export async function merge(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!canManageFeedback(user?.userRole)) return res.status(403).json({ success: false, message: "Only Admin or Super can merge posts" });
    res.json({ success: true, data: await feedback.mergePost(req.params.id, req.body?.intoId, user) });
  } catch (e) { fail(res, e, "merge"); }
}

/** GET /forum/similar?title=&exclude= */
export async function similar(req: Request, res: Response) {
  try {
    const data = await feedback.similarPosts(String(req.query.title || ""), req.query.exclude as string, (req as any).user?._id);
    res.json({ success: true, data });
  } catch (e) { fail(res, e, "similar"); }
}

/** GET /forum/roadmap?months=6 */
export async function roadmap(req: Request, res: Response) {
  try {
    res.json({ success: true, data: await feedback.roadmap(Number(req.query.months) || 6, (req as any).user?._id) });
  } catch (e) { fail(res, e, "roadmap"); }
}

/** GET /forum/insights */
export async function insights(_req: Request, res: Response) {
  try {
    res.json({ success: true, data: await feedback.insights() });
  } catch (e) { fail(res, e, "insights"); }
}

/** GET /forum/counts — left-rail counts (all, mine, following, needs response, per status, per topic) */
export async function counts(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    res.json({ success: true, data: await forumService.postCounts(user?._id ? String(user._id) : undefined, ADMIN_ROLES.includes(user?.userRole)) });
  } catch (e) { fail(res, e, "counts"); }
}

/** GET /forum/topics — topics (defaults until a list is saved); ?all=1 includes switched-off ones (managers) */
export async function listTopics(req: Request, res: Response) {
  try {
    const { ForumTopic } = await import("../models/forumModel/forumTopic.model");
    const { DEFAULT_TOPICS } = await import("../services/forum/feedback");
    const all = req.query.all === "1" && canManageFeedback((req as any).user?.userRole);
    const list: any[] = await ForumTopic.find(all ? {} : { isActive: { $ne: false } }).sort({ order: 1, name: 1 }).lean();
    if (!list.length && !(await ForumTopic.estimatedDocumentCount())) {
      return res.json({ success: true, data: { topics: DEFAULT_TOPICS.map((t, i) => ({ ...t, order: i + 1, isActive: true })), defaults: true } });
    }
    res.json({ success: true, data: { topics: list, defaults: false } });
  } catch (e) { fail(res, e, "listTopics"); }
}

/** PUT /forum/topics { topics: [...] } — save the whole list (Admin / Super). Left-out topics are switched off, never deleted. */
export async function saveTopics(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (!canManageFeedback(user?.userRole)) return res.status(403).json({ success: false, message: "Only Admin or Super can edit topics" });
    const input = Array.isArray(req.body?.topics) ? req.body.topics : null;
    if (!input || !input.length || input.length > 40) return res.status(400).json({ success: false, message: "Send 1–40 topics" });
    const clean = (v: unknown, max = 60) => String(v ?? "").trim().slice(0, max);
    const seen = new Set<string>();
    const rows = input.map((t: any, i: number) => ({
      name: clean(t?.name),
      color: /^#[0-9a-f]{6}$/i.test(String(t?.color || "")) ? String(t.color) : "#2563EB",
      order: i + 1,
      subTopics: [...new Set((Array.isArray(t?.subTopics) ? t.subTopics : []).map((x: any) => clean(x)).filter(Boolean))].slice(0, 40),
      needsClient: t?.needsClient === true,
      isActive: t?.isActive !== false,
    }));
    for (const r of rows) {
      if (!r.name) return res.status(400).json({ success: false, message: "Every topic needs a name" });
      if (seen.has(r.name.toLowerCase())) return res.status(400).json({ success: false, message: `"${r.name}" is listed twice` });
      seen.add(r.name.toLowerCase());
    }
    const { ForumTopic } = await import("../models/forumModel/forumTopic.model");
    const by = String(user?.email || user?._id || "");
    await ForumTopic.bulkWrite(rows.map((r: any) => ({ updateOne: { filter: { name: r.name }, update: { $set: { ...r, updatedBy: by, updatedAt: new Date() } }, upsert: true } })));
    await ForumTopic.updateMany({ name: { $nin: rows.map((r: any) => r.name) } }, { $set: { isActive: false, updatedBy: by, updatedAt: new Date() } });
    res.json({ success: true, data: { topics: await ForumTopic.find({}).sort({ order: 1 }).lean() } });
  } catch (e) { fail(res, e, "saveTopics"); }
}

/** GET /forum/releases?months=12 — release log + stats for the Roadmap */
export async function releases(req: Request, res: Response) {
  try {
    const { releaseLog } = await import("../services/it/systemAdminService");
    res.json({ success: true, data: await releaseLog(Number(req.query.months) || 12) });
  } catch (e) { fail(res, e, "releases"); }
}

/** POST /forum/posts/:id/release-feedback { verdict: "yes"|"no", comment? } — "Did this solve it?" */
export async function releaseFeedback(req: Request, res: Response) {
  try {
    res.json({ success: true, data: await feedback.addReleaseFeedback(req.params.id, req.body?.verdict, req.body?.comment, (req as any).user) });
  } catch (e) { fail(res, e, "releaseFeedback"); }
}
