import mongoose from "mongoose";
import ForumPost, { IForumPost } from "../models/forumModel/forumPost.model";
import ForumNotifPrefs from "../models/forumModel/forumNotifPrefs.model";
import Notification from "../models/notificationModel/notification.model";

// ═══════════════════════════════════════════════════════════════
// 💬 Forum Service — Business logic for Feedback & Suggestions
// ═══════════════════════════════════════════════════════════════

// ─── Role helpers ───
const SUPER_ROLES = ["Super", "Super Developer"];
const ADMIN_ROLES = ["Super", "Super Developer", "Admin", "admin"];

function isSuperRole(role: string): boolean {
  return SUPER_ROLES.includes(role);
}

function isAdminOrSuper(role: string): boolean {
  return ADMIN_ROLES.includes(role);
}

// ─── Notification helper ───
async function sendForumNotification(
  recipientId: mongoose.Types.ObjectId | string,
  triggerType: "reply" | "reaction" | "pinned" | "resolved" | "new_post",
  postTitle: string,
  actorName: string,
  postId?: string
) {
  try {
    // Skip if recipient is the actor (don't notify yourself)
    const prefs = await ForumNotifPrefs.findOne({ userId: recipientId });

    // Check per-trigger preference (defaults to true if no prefs doc)
    if (triggerType === "reply" && prefs?.notifyOnReply === false) return;
    if (triggerType === "reaction" && prefs?.notifyOnReaction === false) return;
    if (triggerType === "pinned" && prefs?.notifyOnPinned === false) return;
    if (triggerType === "resolved" && prefs?.notifyOnResolved === false) return;
    // new_post trigger is handled separately via subscribedCategories

    const messages: Record<string, string> = {
      reply: `${actorName} replied to your post "${postTitle}"`,
      reaction: `${actorName} reacted to your post "${postTitle}"`,
      pinned: `Your post "${postTitle}" was pinned by ${actorName}`,
      resolved: `Your post "${postTitle}" was marked as resolved by ${actorName}`,
      new_post: `${actorName} posted in a category you follow: "${postTitle}"`,
    };

    await Notification.create({
      userId: recipientId,
      type: "system",
      title: "Forum",
      message: messages[triggerType] || `Forum activity on "${postTitle}"`,
      read: false,
      metadata: { forumPostId: postId, triggerType },
    });
  } catch (err) {
    console.error("[Forum] Failed to send notification:", err);
  }
}

// ─── Send notifications to category subscribers ───
async function notifyCategorySubscribers(
  category: string,
  postTitle: string,
  actorName: string,
  actorId: string,
  postId: string
) {
  try {
    const subscribers = await ForumNotifPrefs.find({
      subscribedCategories: category,
      userId: { $ne: new mongoose.Types.ObjectId(actorId) },
    });

    for (const sub of subscribers) {
      await sendForumNotification(sub.userId, "new_post", postTitle, actorName, postId);
    }
  } catch (err) {
    console.error("[Forum] Failed to notify category subscribers:", err);
  }
}

// ═══════════════════════════════════════════════════════════════
// CRUD Operations
// ═══════════════════════════════════════════════════════════════

/** List top-level posts with filters and pagination */
export async function listPosts(options: {
  page?: number;
  limit?: number;
  category?: string;
  search?: string;
  sort?: string;
  showHidden?: boolean;
}) {
  const { page = 1, limit = 20, category, search, sort = "latest", showHidden = false } = options;

  const filter: any = { parentId: null };

  if (!showHidden) {
    filter.isHidden = { $ne: true };
  }

  if (category && category !== "all") {
    filter.category = category;
  }

  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: "i" } },
      { content: { $regex: search, $options: "i" } },
      { tags: { $regex: search, $options: "i" } },
    ];
  }

  let sortObj: any = { isPinned: -1, createdAt: -1 };
  if (sort === "mostReplied") {
    sortObj = { isPinned: -1, replyCount: -1, createdAt: -1 };
  } else if (sort === "mostReacted") {
    sortObj = { isPinned: -1 };
  }

  const skip = (page - 1) * limit;

  const [posts, totalCount] = await Promise.all([
    ForumPost.find(filter).sort(sortObj).skip(skip).limit(limit).lean(),
    ForumPost.countDocuments(filter),
  ]);

  // For "mostReacted" sort, we sort in-memory by reactions array length
  let sortedPosts = posts;
  if (sort === "mostReacted") {
    sortedPosts = posts.sort((a: any, b: any) => {
      // Keep pinned at top
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (b.reactions?.length || 0) - (a.reactions?.length || 0);
    });
  }

  return {
    posts: sortedPosts,
    totalCount,
    page,
    limit,
    totalPages: Math.ceil(totalCount / limit),
  };
}

/** Get a single post with all its replies */
export async function getPostWithReplies(postId: string) {
  const post = await ForumPost.findById(postId).lean();
  if (!post) return null;

  // Increment view count (fire-and-forget)
  ForumPost.updateOne({ _id: postId }, { $inc: { viewCount: 1 } }).exec();

  const replies = await ForumPost.find({ parentId: postId })
    .sort({ createdAt: 1 })
    .lean();

  return { post, replies };
}

/** Create a new top-level post */
export async function createPost(data: {
  title: string;
  content: string;
  category?: string;
  tags?: string[];
  user: any;
  attachments?: any[];
}) {
  const { title, content, category = "General", tags = [], user, attachments = [] } = data;

  const post = await ForumPost.create({
    title,
    content,
    category,
    tags,
    authorId: user._id,
    authorName: user.name || user.firstName || user.email || "Unknown",
    authorRole: user.userRole || "employee",
    authorInitial: (user.name || user.firstName || user.email || "?")[0].toUpperCase(),
    attachments,
  });

  // Notify category subscribers (fire-and-forget)
  notifyCategorySubscribers(
    category,
    title,
    post.authorName,
    String(user._id),
    String(post._id)
  );

  return post;
}

/** Add a reply to a post */
export async function addReply(data: {
  parentId: string;
  content: string;
  user: any;
  attachments?: any[];
}) {
  const { parentId, content, user, attachments = [] } = data;

  const parentPost = await ForumPost.findById(parentId);
  if (!parentPost) throw new Error("Parent post not found");

  const reply = await ForumPost.create({
    parentId: new mongoose.Types.ObjectId(parentId),
    content,
    category: parentPost.category,
    authorId: user._id,
    authorName: user.name || user.firstName || user.email || "Unknown",
    authorRole: user.userRole || "employee",
    authorInitial: (user.name || user.firstName || user.email || "?")[0].toUpperCase(),
    attachments,
  });

  // Increment reply count on parent
  await ForumPost.updateOne({ _id: parentId }, { $inc: { replyCount: 1 } });

  // Notify original author (if different person)
  if (String(parentPost.authorId) !== String(user._id)) {
    sendForumNotification(
      parentPost.authorId,
      "reply",
      parentPost.title || "a post",
      reply.authorName,
      parentId
    );
  }

  return reply;
}

/** Toggle emoji reaction */
export async function toggleReaction(postId: string, emoji: string, user: any) {
  const post = await ForumPost.findById(postId);
  if (!post) throw new Error("Post not found");

  const userId = String(user._id);
  const existingIdx = post.reactions.findIndex(
    (r) => r.emoji === emoji && String(r.userId) === userId
  );

  if (existingIdx >= 0) {
    // Remove reaction
    post.reactions.splice(existingIdx, 1);
  } else {
    // Add reaction
    post.reactions.push({
      emoji,
      userId: user._id,
      userName: user.name || user.firstName || user.email || "Unknown",
    } as any);

    // Notify post author (if different person)
    if (String(post.authorId) !== userId) {
      const topPost = post.parentId
        ? await ForumPost.findById(post.parentId).lean()
        : post;
      sendForumNotification(
        post.authorId,
        "reaction",
        (topPost as any)?.title || "a post",
        user.name || user.firstName || "Someone",
        String(post._id)
      );
    }
  }

  await post.save();
  return post.reactions;
}

/** Edit a post (author only — enforced at controller level) */
export async function editPost(postId: string, updates: { title?: string; content?: string; tags?: string[] }) {
  const updateData: any = { editedAt: new Date() };
  if (updates.title !== undefined) updateData.title = updates.title;
  if (updates.content !== undefined) updateData.content = updates.content;
  if (updates.tags !== undefined) updateData.tags = updates.tags;

  const post = await ForumPost.findByIdAndUpdate(postId, updateData, { new: true }).lean();
  return post;
}

/** Delete a post — soft (hide) for author, hard for super roles */
export async function deletePost(postId: string, user: any) {
  const post = await ForumPost.findById(postId);
  if (!post) throw new Error("Post not found");

  const isAuthor = String(post.authorId) === String(user._id);
  const isSuper = isSuperRole(user.userRole);

  if (!isAuthor && !isSuper) {
    throw new Error("FORBIDDEN");
  }

  if (isSuper) {
    // Hard delete — cascade replies
    await ForumPost.deleteMany({ $or: [{ _id: postId }, { parentId: postId }] });
    return { deleted: true, hard: true };
  } else {
    // Soft delete — hide
    post.isHidden = true;
    post.hiddenBy = user._id;
    post.hiddenReason = "Deleted by author";
    await post.save();
    return { deleted: true, hard: false };
  }
}

/** Toggle pin (super only — enforced at controller level) */
export async function togglePin(postId: string, user: any) {
  const post = await ForumPost.findById(postId);
  if (!post) throw new Error("Post not found");

  post.isPinned = !post.isPinned;
  await post.save();

  // Notify author if pinned (not unpinned)
  if (post.isPinned && String(post.authorId) !== String(user._id)) {
    sendForumNotification(
      post.authorId,
      "pinned",
      post.title || "a post",
      user.name || user.firstName || "Admin",
      String(post._id)
    );
  }

  return { isPinned: post.isPinned };
}

/** Toggle resolved (admin/super — enforced at controller level) */
export async function toggleResolve(postId: string, user: any) {
  const post = await ForumPost.findById(postId);
  if (!post) throw new Error("Post not found");

  post.isResolved = !post.isResolved;
  await post.save();

  // Notify author if resolved (not unresolved)
  if (post.isResolved && String(post.authorId) !== String(user._id)) {
    sendForumNotification(
      post.authorId,
      "resolved",
      post.title || "a post",
      user.name || user.firstName || "Admin",
      String(post._id)
    );
  }

  return { isResolved: post.isResolved };
}

/** Toggle hide (admin/super moderation — enforced at controller level) */
export async function toggleHide(postId: string, user: any, reason?: string) {
  const post = await ForumPost.findById(postId);
  if (!post) throw new Error("Post not found");

  post.isHidden = !post.isHidden;
  if (post.isHidden) {
    post.hiddenBy = user._id;
    post.hiddenReason = reason || "Hidden by moderator";
  } else {
    post.hiddenBy = undefined;
    post.hiddenReason = undefined;
  }
  await post.save();

  return { isHidden: post.isHidden };
}

/** Get forum stats */
export async function getForumStats() {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  const [totalPosts, activeToday, resolvedCount, topContributors] = await Promise.all([
    ForumPost.countDocuments({ parentId: null, isHidden: { $ne: true } }),
    ForumPost.countDocuments({
      parentId: null,
      isHidden: { $ne: true },
      createdAt: { $gte: todayStart },
    }),
    ForumPost.countDocuments({ parentId: null, isResolved: true, isHidden: { $ne: true } }),
    ForumPost.aggregate([
      { $match: { isHidden: { $ne: true } } },
      { $group: { _id: "$authorId", name: { $first: "$authorName" }, initial: { $first: "$authorInitial" }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]),
  ]);

  return { totalPosts, activeToday, resolvedCount, topContributors };
}

/** Get notification preferences */
export async function getNotifPrefs(userId: string) {
  let prefs = await ForumNotifPrefs.findOne({ userId }).lean();
  if (!prefs) {
    // Return defaults
    return {
      userId,
      notifyOnReply: true,
      notifyOnReaction: true,
      notifyOnPinned: true,
      notifyOnResolved: true,
      subscribedCategories: [],
    };
  }
  return prefs;
}

/** Update notification preferences */
export async function updateNotifPrefs(userId: string, updates: Partial<{
  notifyOnReply: boolean;
  notifyOnReaction: boolean;
  notifyOnPinned: boolean;
  notifyOnResolved: boolean;
  subscribedCategories: string[];
}>) {
  const prefs = await ForumNotifPrefs.findOneAndUpdate(
    { userId },
    { $set: updates },
    { upsert: true, new: true }
  ).lean();
  return prefs;
}
