import mongoose from "mongoose";
import ForumPost, { IForumPost } from "../models/forumModel/forumPost.model";
import ForumNotifPrefs from "../models/forumModel/forumNotifPrefs.model";
import Notification from "../models/notificationModel/notification.model";
import {
  EFFECTIVE_STATUS_EXPR, FORUM_CATEGORIES, IMPACTS, TRACKED_CATEGORIES, isFeedbackStatus, presentPost, sortStage, escapeRx,
  TOPIC_EXPR, CLOSED_STATUSES, needsResponseCutoff,
} from "./forum/feedback";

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
  status?: string;
  area?: string;
  mine?: boolean;
  following?: boolean;
  viewerId?: string;
  topic?: string;
  client?: string;
  inbox?: boolean;
}) {
  const { category, search, sort = "latest", showHidden = false, status, area, mine, following, viewerId, topic, client, inbox } = options;
  const page = Math.max(1, Number(options.page) || 1);
  const limit = Math.min(Math.max(1, Number(options.limit) || 20), 200);

  // merged duplicates live on in their main post
  const filter: any = { parentId: null, mergedInto: { $exists: false } };

  if (!showHidden) {
    filter.isHidden = { $ne: true };
  }

  if (category && category !== "all") {
    filter.category = category;
  }

  if (area && area !== "all") {
    filter.$and = [...(filter.$and || []), { $or: [{ area }, { subTopic: area }] }];
  }
  if (client && client !== "all") filter.clientName = String(client).slice(0, 200);
  if (inbox) {
    filter.firstResponseAt = null;
    filter["officialResponse.text"] = { $exists: false };
    filter.createdAt = { $lte: needsResponseCutoff() };
    filter.category = { $ne: "Kudos" };
  }

  const me = viewerId && mongoose.Types.ObjectId.isValid(viewerId) ? new mongoose.Types.ObjectId(viewerId) : null;
  if (mine && me) filter.authorId = me;
  if (following && me) filter.followers = me;

  if (search) {
    const rx = escapeRx(String(search).slice(0, 100));
    filter.$or = [
      { title: { $regex: rx, $options: "i" } },
      { content: { $regex: rx, $options: "i" } },
      { tags: { $regex: rx, $options: "i" } },
      { postNumber: { $regex: rx, $options: "i" } },
    ];
  }

  const pipeline: any[] = [
    { $match: filter },
    { $addFields: { _effStatus: EFFECTIVE_STATUS_EXPR, _topic: TOPIC_EXPR } },
  ];
  if (inbox) pipeline.push({ $match: { _effStatus: { $nin: CLOSED_STATUSES } } });
  if (topic && topic !== "all") pipeline.push({ $match: { _topic: String(topic) } });
  if (status && status !== "all") {
    const list = String(status).split(",").filter(isFeedbackStatus);
    if (list.length) pipeline.push({ $match: { _effStatus: { $in: list } } });
  }
  const sortBy = sortStage(sort);
  if (sortBy._reactCount) pipeline.push({ $addFields: { _reactCount: { $size: { $ifNull: ["$reactions", []] } } } });
  if (sortBy._score) {
    // same formula as trendingScore(): (votes*2 + replies + 1) / (ageHours + 2)^1.3
    pipeline.push({
      $addFields: {
        _score: {
          $divide: [
            { $add: [{ $multiply: [{ $ifNull: ["$voteCount", 0] }, 2] }, { $ifNull: ["$replyCount", 0] }, 1] },
            { $pow: [{ $add: [{ $divide: [{ $subtract: [new Date(), "$createdAt"] }, 3600000] }, 2] }, 1.3] },
          ],
        },
      },
    });
  }
  pipeline.push(
    { $sort: sortBy },
    { $facet: { posts: [{ $skip: (page - 1) * limit }, { $limit: limit }, { $project: { _effStatus: 0, _topic: 0 } }], total: [{ $count: "n" }] } }
  );

  const [res] = await ForumPost.aggregate(pipeline);
  const totalCount = res?.total?.[0]?.n || 0;

  return {
    posts: (res?.posts || []).map((p: any) => presentPost(p, viewerId)),
    totalCount,
    page,
    limit,
    totalPages: Math.ceil(totalCount / limit),
  };
}

/**
 * Counts for the hub's left rail in one query: all, mine, following, needs response (inbox),
 * per status and per topic. Same visibility rules as the list.
 */
export async function postCounts(viewerId: string | undefined, showHidden: boolean) {
  const match: any = { parentId: null, mergedInto: { $exists: false } };
  if (!showHidden) match.isHidden = { $ne: true };
  const me = viewerId && mongoose.Types.ObjectId.isValid(viewerId) ? new mongoose.Types.ObjectId(viewerId) : null;
  const cutoff = needsResponseCutoff();
  const [r] = await ForumPost.aggregate([
    { $match: match },
    {
      $project: {
        _s: EFFECTIVE_STATUS_EXPR,
        _t: TOPIC_EXPR,
        mine: me ? { $eq: ["$authorId", me] } : { $literal: false },
        following: me ? { $in: [me, { $ifNull: ["$followers", []] }] } : { $literal: false },
        waiting: {
          $and: [
            { $eq: [{ $ifNull: ["$firstResponseAt", null] }, null] },
            { $eq: [{ $ifNull: ["$officialResponse.text", null] }, null] },
            { $lte: ["$createdAt", cutoff] },
            { $ne: ["$category", "Kudos"] },
          ],
        },
      },
    },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              all: { $sum: 1 },
              mine: { $sum: { $cond: ["$mine", 1, 0] } },
              following: { $sum: { $cond: ["$following", 1, 0] } },
              inbox: { $sum: { $cond: [{ $and: ["$waiting", { $not: [{ $in: ["$_s", CLOSED_STATUSES] }] }] }, 1, 0] } },
            },
          },
        ],
        byStatus: [{ $group: { _id: "$_s", n: { $sum: 1 } } }],
        byTopic: [{ $group: { _id: "$_t", n: { $sum: 1 } } }],
      },
    },
  ]);
  const t = r?.totals?.[0] || {};
  return {
    all: t.all || 0,
    mine: t.mine || 0,
    following: t.following || 0,
    inbox: t.inbox || 0,
    byStatus: Object.fromEntries((r?.byStatus || []).map((x: any) => [x._id, x.n])),
    byTopic: Object.fromEntries((r?.byTopic || []).map((x: any) => [x._id, x.n])),
  };
}

/** Get a single post with all its replies */
export async function getPostWithReplies(postId: string, viewerId?: string) {
  if (!mongoose.Types.ObjectId.isValid(postId)) return null;
  const raw: any = await ForumPost.findById(postId).lean();
  if (!raw) return null;

  // Increment view count (fire-and-forget)
  ForumPost.updateOne({ _id: postId }, { $inc: { viewCount: 1 } }).exec();

  const rawReplies = await ForumPost.find({ parentId: postId })
    .sort({ createdAt: 1 })
    .lean();

  // the author of an anonymous post stays anonymous in the replies too
  const anonymousAuthorId = raw.isAnonymous ? String(raw.authorId) : undefined;
  const post: any = presentPost(raw, viewerId);
  const replies = rawReplies.map((r: any) => presentPost(r, viewerId, { anonymousAuthorId }));

  // linked IT task (title + status), and the main post when this one was merged
  if (raw.linkedTaskId) {
    try {
      const Task = (await import("../models/taskModel/task.model")).default as any;
      const t: any = await Task.findById(raw.linkedTaskId).select("title draftingStatus project.projectNumber completedAt").lean();
      post.linkedTask = t ? { _id: String(t._id), title: t.title, status: t.draftingStatus, projectNumber: t.project?.projectNumber, completedAt: t.completedAt } : null;
    } catch {
      /* the task lookup is optional */
    }
  }
  if (raw.mergedInto) {
    const m: any = await ForumPost.findById(raw.mergedInto).select("title postNumber").lean();
    post.mergedIntoPost = m ? { _id: String(m._id), title: m.title, postNumber: m.postNumber } : null;
  }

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
  area?: string;
  impact?: string;
  isAnonymous?: boolean;
  topic?: string;
  subTopic?: string;
  clientId?: string;
  clientName?: string;
}) {
  const { title, content, tags = [], user, attachments = [] } = data;
  const topic = data.topic ? String(data.topic).trim().slice(0, 60) : undefined;
  const subTopic = topic && data.subTopic ? String(data.subTopic).trim().slice(0, 60) : undefined;
  const clientName = data.clientName ? String(data.clientName).trim().slice(0, 200) : undefined;
  const clientId = clientName && data.clientId && mongoose.Types.ObjectId.isValid(String(data.clientId)) ? String(data.clientId) : undefined;
  const category = FORUM_CATEGORIES.includes(String(data.category)) ? String(data.category) : "General";
  const area = data.area ? String(data.area).trim().slice(0, 60) : undefined;
  const impact = IMPACTS.includes(String(data.impact)) ? String(data.impact) : undefined;
  // anonymous only for Feedback (ideas and bugs need someone to talk to)
  const isAnonymous = category === "Feedback" && data.isAnonymous === true;

  const post = await ForumPost.create({
    title,
    content,
    category,
    tags,
    ...(area ? { area } : {}),
    ...(topic ? { topic } : {}),
    ...(subTopic ? { subTopic } : {}),
    ...(clientName ? { clientName } : {}),
    ...(clientId ? { clientId } : {}),
    ...(impact ? { impact } : {}),
    isAnonymous,
    ...(TRACKED_CATEGORIES.includes(category) ? { status: "New" } : {}),
    voteCount: 0,
    followers: [user._id],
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
    isAnonymous ? "Someone" : post.authorName,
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

  // Increment reply count on parent. The first reply by someone else is the "first response";
  // replying follows the post.
  const isOtherPerson = String(parentPost.authorId) !== String(user._id);
  await ForumPost.updateOne(
    { _id: parentId },
    {
      $inc: { replyCount: 1 },
      $addToSet: { followers: user._id },
      ...(isOtherPerson && !(parentPost as any).firstResponseAt ? { $set: { firstResponseAt: new Date() } } : {}),
    }
  );

  // Followers (not the author, who is told below, and not the replier) hear about it too
  const followerIds: string[] = ((parentPost as any).followers || [])
    .map((f: any) => String(f))
    .filter((f: string) => f !== String(user._id) && f !== String(parentPost.authorId));
  for (const f of [...new Set(followerIds)].slice(0, 200)) {
    sendForumNotification(f, "reply", parentPost.title || "a post", reply.authorName, parentId);
  }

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
  // keep the Feedback status in step (Done <-> back to the last open status)
  const p: any = post;
  const prevStatus = isFeedbackStatus(p.status) ? p.status : post.isResolved ? "New" : "Done";
  const lastOpen = [...(p.statusHistory || [])].reverse().find((h: any) => h.to !== "Done")?.to;
  const nextStatus = post.isResolved ? "Done" : isFeedbackStatus(lastOpen) ? lastOpen : "Under review";
  p.status = nextStatus;
  p.doneAt = post.isResolved ? new Date() : null;
  p.statusHistory = [...(p.statusHistory || []), { from: prevStatus, to: nextStatus, byId: user?._id, byName: user?.name || user?.firstName || "Admin", at: new Date() }];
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
      { $match: { isHidden: { $ne: true }, isAnonymous: { $ne: true } } },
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
