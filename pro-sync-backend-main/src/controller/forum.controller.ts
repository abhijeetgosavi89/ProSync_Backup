import { Request, Response } from "express";
import * as forumService from "../services/forumService";

// ═══════════════════════════════════════════════════════════════
// 💬 Forum Controller — Feedback & Suggestions
// ═══════════════════════════════════════════════════════════════

const SUPER_ROLES = ["Super", "Super Developer"];
const ADMIN_ROLES = ["Super", "Super Developer", "Admin", "admin"];

/** GET /forum/posts — List top-level posts */
export async function listPosts(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { page, limit, category, search, sort } = req.query;

    const showHidden = ADMIN_ROLES.includes(user?.userRole);

    const result = await forumService.listPosts({
      page: page ? parseInt(page as string) : 1,
      limit: limit ? parseInt(limit as string) : 20,
      category: category as string,
      search: search as string,
      sort: sort as string,
      showHidden,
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
    const result = await forumService.getPostWithReplies(id);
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
    const { title, content, category, tags } = req.body;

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
