/**
 * Feedback & Ideas hub — database side: votes, follows, statuses, owner, official response,
 * suggestion → IT task, merge duplicates, similar posts, roadmap and insights.
 * The pure rules live in ./feedback.ts.
 */
import mongoose from "mongoose";
import ForumPost from "../../models/forumModel/forumPost.model";
import ForumNotifPrefs from "../../models/forumModel/forumNotifPrefs.model";
import {
    effectiveStatus, isFeedbackStatus, presentPost, keywords, escapeRx, unionIds,
    notifiesVoters, FORUM_AREAS,
} from "./feedback";

export class FeedbackError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

const oid = (v: any) => new mongoose.Types.ObjectId(String(v));
const isId = (v: any) => /^[a-f0-9]{24}$/i.test(String(v ?? ""));
const nameOf = (u: any) => `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.name || u?.email || "Someone";
const postLabel = (p: any) => `${p.postNumber ? `${p.postNumber} ` : ""}"${String(p.title || "a post").slice(0, 80)}"`;

async function topPost(id: string) {
    if (!isId(id)) throw new FeedbackError(400, "Invalid post id");
    const p: any = await ForumPost.findById(id);
    if (!p || p.parentId) throw new FeedbackError(404, "Post not found");
    return p;
}

/** Notify a set of people (skips the actor; respects "My post resolved / status" preference). */
async function notify(userIds: any[], actorId: any, title: string, message: string, postId: string) {
    try {
        const ids = [...new Set(userIds.map((x) => String(x)).filter((x) => isId(x) && x !== String(actorId)))];
        if (!ids.length) return;
        const off = await ForumNotifPrefs.find({ userId: { $in: ids.map(oid) }, notifyOnResolved: false }).select("userId").lean();
        const muted = new Set(off.map((o: any) => String(o.userId)));
        const { createNotification } = await import("../notificationService");
        await Promise.allSettled(
            ids
                .filter((id) => !muted.has(id))
                .map((userId) =>
                    createNotification({ userId, type: "system", title, message, metadata: { forumPostId: postId, actionUrl: `/super-admin/forum?post=${postId}` } })
                )
        );
    } catch (e) {
        console.error("[feedback] notify failed:", (e as any)?.message || e);
    }
}

// ─── votes & follows ───────────────────────────────────────────────────────────

/** One vote per person; voting also follows the post. Atomic, safe to click twice. */
export async function toggleVote(postId: string, user: any) {
    const p = await topPost(postId);
    const me = oid(user._id);
    const added = await ForumPost.updateOne(
        { _id: p._id, votes: { $ne: me } },
        { $push: { votes: me }, $inc: { voteCount: 1 }, $addToSet: { followers: me } }
    );
    if (!added.modifiedCount) {
        await ForumPost.updateOne({ _id: p._id, votes: me }, { $pull: { votes: me }, $inc: { voteCount: -1 } });
    }
    const fresh: any = await ForumPost.findById(p._id).select("votes voteCount followers").lean();
    // repair a count that drifted (e.g. votes written by an older client)
    const real = (fresh?.votes || []).length;
    if (fresh && fresh.voteCount !== real) await ForumPost.updateOne({ _id: p._id }, { $set: { voteCount: real } });
    return { voteCount: real, hasVoted: (fresh?.votes || []).some((v: any) => String(v) === String(me)) };
}

export async function toggleFollow(postId: string, user: any) {
    const p = await topPost(postId);
    const me = oid(user._id);
    const added = await ForumPost.updateOne({ _id: p._id, followers: { $ne: me } }, { $push: { followers: me } });
    if (!added.modifiedCount) await ForumPost.updateOne({ _id: p._id }, { $pull: { followers: me } });
    return { isFollowing: !!added.modifiedCount };
}

// ─── status, owner, official response ──────────────────────────────────────────

export async function setStatus(postId: string, to: string, note: string | undefined, user: any, opts: { system?: boolean } = {}) {
    if (!isFeedbackStatus(to)) throw new FeedbackError(400, "Unknown status");
    const p = await topPost(postId);
    const from = effectiveStatus(p);
    if (from === to && !note) return presentPost(p.toObject(), user?._id);
    const byName = opts.system ? "ProSync" : nameOf(user);
    const set: any = { status: to, isResolved: to === "Done" };
    set.doneAt = to === "Done" ? p.doneAt || new Date() : null;
    await ForumPost.updateOne(
        { _id: p._id },
        {
            $set: set,
            $push: { statusHistory: { from, to, byId: opts.system ? undefined : user?._id, byName, note: note ? String(note).slice(0, 1000) : undefined, at: new Date() } },
        }
    );
    if (from !== to) {
        const people = [p.authorId, ...(p.followers || []), ...(notifiesVoters(to) ? p.votes || [] : [])];
        notify(people, opts.system ? null : user?._id, "Feedback", `${postLabel(p)} is now ${to}${note ? ` — ${String(note).slice(0, 140)}` : ""}`, String(p._id));
    }
    const fresh = await ForumPost.findById(p._id).lean();
    return presentPost(fresh, user?._id);
}

export async function setOwner(postId: string, ownerId: string | null, user: any) {
    const p = await topPost(postId);
    if (!ownerId) {
        await ForumPost.updateOne({ _id: p._id }, { $set: { ownerId: null, ownerName: "" } });
        return { ownerId: null, ownerName: "" };
    }
    if (!isId(ownerId)) throw new FeedbackError(400, "Invalid owner");
    const Employee = (await import("../../models/employeeModel/employee.model")).default as any;
    const emp: any = await Employee.findById(ownerId).select("firstName lastName email").lean();
    if (!emp) throw new FeedbackError(404, "Employee not found");
    const ownerName = nameOf(emp);
    await ForumPost.updateOne({ _id: p._id }, { $set: { ownerId: emp._id, ownerName }, $addToSet: { followers: emp._id } });
    notify([emp._id], user?._id, "Feedback", `You are now the owner of ${postLabel(p)}`, String(p._id));
    return { ownerId: String(emp._id), ownerName };
}

export async function setOfficialResponse(postId: string, text: string, user: any) {
    const p = await topPost(postId);
    const clean = String(text || "").trim().slice(0, 5000);
    if (!clean) {
        await ForumPost.updateOne({ _id: p._id }, { $unset: { officialResponse: 1 } });
        return { officialResponse: null };
    }
    const officialResponse = { text: clean, byId: user?._id, byName: nameOf(user), at: new Date() };
    await ForumPost.updateOne({ _id: p._id }, { $set: { officialResponse, ...(p.firstResponseAt ? {} : { firstResponseAt: new Date() }) } });
    notify([p.authorId, ...(p.followers || [])], user?._id, "Feedback", `Official response on ${postLabel(p)}`, String(p._id));
    return { officialResponse };
}

/** "Did this solve it?" on a Done post. One answer per person (changing it replaces the old one). */
export async function addReleaseFeedback(postId: string, verdict: string, comment: string | undefined, user: any) {
    const p = await topPost(postId);
    if (effectiveStatus(p) !== "Done") throw new FeedbackError(400, "Feedback can be given once the work is done");
    if (verdict !== "yes" && verdict !== "no") throw new FeedbackError(400, "verdict must be yes or no");
    const uid = String(user?._id || "");
    if (!isId(uid)) throw new FeedbackError(401, "Sign in first");
    const entry = { userId: oid(uid), userName: nameOf(user), verdict, comment: String(comment || "").trim().slice(0, 1000), at: new Date() };
    await ForumPost.updateOne({ _id: p._id }, { $pull: { releaseFeedback: { userId: entry.userId } } });
    await ForumPost.updateOne({ _id: p._id }, { $push: { releaseFeedback: entry } });
    if (verdict === "no") notify([p.authorId, p.ownerId, ...(p.followers || [])].filter(Boolean), user?._id, "Feedback", `${nameOf(user)} says ${postLabel(p)} is not solved yet`, String(p._id));
    const fresh: any = await ForumPost.findById(p._id).select("releaseFeedback").lean();
    return { releaseFeedback: fresh?.releaseFeedback || [] };
}

// Suggestion → System Admin project with versions: see ../it/systemAdminService.ts

// ─── merge duplicates ──────────────────────────────────────────────────────────

export async function mergePost(postId: string, intoId: string, user: any) {
    if (String(postId) === String(intoId)) throw new FeedbackError(400, "A post can't be merged into itself");
    const src = await topPost(postId);
    const dst = await topPost(intoId);
    if (dst.mergedInto) throw new FeedbackError(400, "The main post was itself merged — pick that one");
    if (src.mergedInto) throw new FeedbackError(409, "Already merged");
    const votes = unionIds(dst.votes || [], src.votes || []);
    const followers = unionIds(unionIds(dst.followers || [], src.followers || []), [src.authorId]);
    await ForumPost.updateOne({ _id: dst._id }, { $set: { votes, voteCount: votes.length, followers } });
    await ForumPost.updateOne({ _id: src._id }, { $set: { mergedInto: dst._id } });
    await setStatus(String(src._id), "Declined", `Merged into ${dst.postNumber || "another post"}`, user);
    return { mergedInto: String(dst._id), voteCount: votes.length };
}

// ─── similar, roadmap, insights ────────────────────────────────────────────────

export async function similarPosts(title: string, excludeId: string | undefined, viewerId: any) {
    const words = keywords(title);
    if (!words.length) return [];
    const filter: any = {
        parentId: null,
        isHidden: { $ne: true },
        mergedInto: { $exists: false },
        $or: words.map((w) => ({ title: { $regex: escapeRx(w), $options: "i" } })),
    };
    if (excludeId && isId(excludeId)) filter._id = { $ne: oid(excludeId) };
    const rows: any[] = await ForumPost.find(filter)
        .select("title postNumber category status isResolved voteCount replyCount createdAt isAnonymous authorId authorName authorInitial")
        .limit(40)
        .lean();
    // rank by how many keywords the title shares
    const scored = rows
        .map((r) => ({ r, hits: words.filter((w) => String(r.title || "").toLowerCase().includes(w)).length }))
        .sort((a, b) => b.hits - a.hits || (b.r.voteCount || 0) - (a.r.voteCount || 0))
        .slice(0, 5);
    return scored.map(({ r }) => presentPost(r, viewerId));
}

/** Done posts by month ("What's new"). */
export async function roadmap(months = 6, viewerId: any) {
    const since = new Date();
    since.setMonth(since.getMonth() - Math.min(Math.max(Number(months) || 6, 1), 24));
    // posts resolved before statuses existed have no doneAt: their last update stands in for it
    const doneRaw: any[] = await ForumPost.find({
        parentId: null,
        isHidden: { $ne: true },
        mergedInto: { $exists: false },
        $or: [
            { status: "Done", doneAt: { $gte: since } },
            { status: { $exists: false }, isResolved: true, updatedAt: { $gte: since } },
        ],
    })
        .select("title postNumber category area doneAt updatedAt voteCount isAnonymous authorId authorName authorInitial linkedTaskId status isResolved")
        .limit(300)
        .lean();
    const done = doneRaw
        .map((p) => ({ ...p, doneAt: p.doneAt || p.updatedAt }))
        .sort((a, b) => new Date(b.doneAt).getTime() - new Date(a.doneAt).getTime());
    const upcoming: any[] = await ForumPost.find({ parentId: null, isHidden: { $ne: true }, mergedInto: { $exists: false }, status: { $in: ["Planned", "In progress"] } })
        .sort({ voteCount: -1, createdAt: -1 })
        .select("title postNumber category area status voteCount isAnonymous authorId authorName authorInitial linkedTaskId isResolved createdAt")
        .limit(100)
        .lean();
    return { done: done.map((p) => presentPost(p, viewerId)), upcoming: upcoming.map((p) => presentPost(p, viewerId)) };
}

export async function insights() {
    const base = { parentId: null, isHidden: { $ne: true }, mergedInto: { $exists: false } };
    const since = new Date();
    since.setMonth(since.getMonth() - 12);
    const [byArea, byStatus, response, donePerMonth] = await Promise.all([
        ForumPost.aggregate([{ $match: base }, { $group: { _id: { $ifNull: ["$area", "Not set"] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
        ForumPost.aggregate([
            { $match: base },
            { $group: { _id: { $ifNull: ["$status", { $cond: [{ $eq: ["$isResolved", true] }, "Done", "New"] }] }, count: { $sum: 1 } } },
        ]),
        ForumPost.aggregate([
            { $match: { ...base, firstResponseAt: { $type: "date" } } },
            { $project: { h: { $divide: [{ $subtract: ["$firstResponseAt", "$createdAt"] }, 3_600_000] } } },
            { $group: { _id: null, avgHours: { $avg: "$h" }, n: { $sum: 1 } } },
        ]),
        ForumPost.aggregate([
            { $match: { ...base, $or: [{ status: "Done" }, { status: { $exists: false }, isResolved: true }] } },
            { $addFields: { _done: { $ifNull: ["$doneAt", "$updatedAt"] } } },
            { $match: { _done: { $gte: since } } },
            { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$_done", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } },
            { $sort: { _id: 1 } },
        ]),
    ]);
    return {
        byArea: byArea.map((a: any) => ({ area: a._id, count: a.count })),
        byStatus: Object.fromEntries(byStatus.map((s: any) => [s._id, s.count])),
        avgFirstResponseHours: response[0] ? Math.round(response[0].avgHours * 10) / 10 : null,
        respondedPosts: response[0]?.n || 0,
        donePerMonth: donePerMonth.map((d: any) => ({ month: d._id, count: d.count })),
        areas: FORUM_AREAS,
    };
}
