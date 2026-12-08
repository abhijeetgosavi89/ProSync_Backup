/**
 * Feedback & Ideas hub — pure rules (unit tested in scripts/tests/forumFeedback.test.ts).
 *
 * Old posts have no `status`: theirs is derived from isResolved (Done / New), so nothing existing changes.
 * isResolved is kept in step with Done, so older screens still show "Resolved" correctly.
 */
export const FEEDBACK_STATUSES = ["New", "Under review", "Planned", "In progress", "Done", "Declined"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FORUM_CATEGORIES = ["Feedback", "Suggestion", "Bug Report", "Question", "General", "Kudos", "Tool Request"];

/** Labels shown for the stored types (stored values never change, so old posts keep working). */
export const TYPE_LABELS: Record<string, string> = {
    Suggestion: "Idea",
    "Bug Report": "Bug / Problem",
    Feedback: "Feedback",
    Question: "Question",
    "Tool Request": "Tool / Purchase request",
    Kudos: "Kudos",
    General: "Other",
};

/**
 * Topics (Settings → Feedback Topics). Old posts have only `area` (a ProSync module): their topic is
 * "ProSync" with the module as sub-topic; posts with neither are "Other".
 */
export const DEFAULT_TOPICS = [
    { name: "ProSync", color: "#2563EB", subTopics: ["Task Schedule", "Reports", "Attendance", "Leave", "Employees", "Projects", "Quality Hub", "Dashboard", "Notifications", "QuickBase", "Material Library", "Mobile", "Other"], needsClient: false },
    { name: "Office & Facilities", color: "#0EA5E9", subTopics: ["Seating", "Pantry", "Cleaning", "Electricity / AC", "Security", "Other"], needsClient: false },
    { name: "IT & Tools", color: "#8B5CF6", subTopics: ["Software request", "Hardware", "Access", "Licences", "Network", "Other"], needsClient: false },
    { name: "Client & Projects", color: "#F59E0B", subTopics: ["Quality", "Turnaround", "Communication", "Standards", "Other"], needsClient: true },
    { name: "Process & Workflow", color: "#10B981", subTopics: [], needsClient: false },
    { name: "HR & People", color: "#EC4899", subTopics: [], needsClient: false },
    { name: "Training & Knowledge", color: "#14B8A6", subTopics: [], needsClient: false },
    { name: "Other", color: "#64748B", subTopics: [], needsClient: false },
];

/** A post's topic (derived for old posts). */
export function topicOf(p: { topic?: string | null; area?: string | null } | null | undefined): { topic: string; subTopic: string } {
    if (p?.topic) return { topic: String(p.topic), subTopic: String((p as any).subTopic || "") };
    if (p?.area) return { topic: "ProSync", subTopic: String(p.area) };
    return { topic: "Other", subTopic: "" };
}

/** Mongo expression for the same rule as topicOf (list filters and counts). */
export const TOPIC_EXPR = {
    $ifNull: ["$topic", { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$area", ""] } }, 0] }, "ProSync", "Other"] }],
};

/**
 * "Needs response": no reply from anyone but the author (and no official response) after 2 working days.
 * Working days are Mon–Sat (Sunday off). Returns the latest createdAt that is already overdue.
 */
export function needsResponseCutoff(now: Date = new Date(), workingDays = 2): Date {
    const d = new Date(now.getTime());
    let left = workingDays;
    while (left > 0) {
        d.setTime(d.getTime() - 86_400_000);
        if (d.getUTCDay() !== 0) left--; // Sunday doesn't count
    }
    return d;
}

/** Statuses that are finished — nothing to respond to. */
export const CLOSED_STATUSES = ["Done", "Declined"];
export const FORUM_AREAS = [
    "Task Schedule", "Reports", "Attendance", "Leave", "Employees", "Projects", "Quality Hub",
    "Dashboard", "Notifications", "QuickBase", "Material Library", "Mobile", "Other",
];
export const IMPACTS = ["Low", "Medium", "High"];

/** Categories that get a status workflow from the start. */
export const TRACKED_CATEGORIES = ["Suggestion", "Bug Report", "Tool Request"];

export const SUPER_ROLES = ["Super", "Super Developer"];
export const ADMIN_ROLES = ["Super", "Super Developer", "Admin", "admin"];

export const isFeedbackStatus = (s: unknown): s is FeedbackStatus => FEEDBACK_STATUSES.includes(s as any);

/** A post's status, derived for old posts. */
export function effectiveStatus(p: { status?: string | null; isResolved?: boolean } | null | undefined): FeedbackStatus {
    if (p && isFeedbackStatus(p.status)) return p.status;
    return p?.isResolved ? "Done" : "New";
}

/** Who may move a post between statuses / answer officially / merge. */
export const canManageFeedback = (role: unknown) => ADMIN_ROLES.includes(String(role || ""));

/** Mongo expression for the same rule as effectiveStatus (used in list aggregations). */
export const EFFECTIVE_STATUS_EXPR = {
    $ifNull: ["$status", { $cond: [{ $eq: ["$isResolved", true] }, "Done", "New"] }],
};

/**
 * Trending score: votes and replies, fading with age (hours). Pure so it can be tested;
 * the list aggregation uses the same formula.
 */
export function trendingScore(votes: number, replies: number, createdAt: Date | string, now: Date = new Date()) {
    const hours = Math.max(0, (now.getTime() - new Date(createdAt).getTime()) / 3_600_000);
    return (votes * 2 + replies + 1) / Math.pow(hours + 2, 1.3);
}

/** Sort stage for the list. Pinned posts always first. */
export function sortStage(sort: unknown): Record<string, 1 | -1> {
    switch (String(sort || "")) {
        case "top":
            return { isPinned: -1, voteCount: -1, createdAt: -1 };
        case "trending":
            return { isPinned: -1, _score: -1, createdAt: -1 };
        case "mostReplied":
            return { isPinned: -1, replyCount: -1, createdAt: -1 };
        case "mostReacted":
            return { isPinned: -1, _reactCount: -1, createdAt: -1 };
        default: // latest / newest
            return { isPinned: -1, createdAt: -1 };
    }
}

const idStr = (v: any) => (v == null ? "" : String(v?._id ?? v));

/**
 * What a viewer sees of a post: anonymous posts never show their author (Super included);
 * the vote and follower lists are replaced by the viewer's own flags.
 */
export function presentPost(p: any, viewerId: unknown, opts: { anonymousAuthorId?: string } = {}) {
    if (!p) return p;
    const me = idStr(viewerId);
    const out: any = { ...p };
    const votes: any[] = Array.isArray(p.votes) ? p.votes : [];
    const followers: any[] = Array.isArray(p.followers) ? p.followers : [];
    out.voteCount = typeof p.voteCount === "number" ? p.voteCount : votes.length;
    out.hasVoted = !!me && votes.some((v) => idStr(v) === me);
    out.isFollowing = !!me && followers.some((v) => idStr(v) === me);
    out.followerCount = followers.length;
    delete out.votes;
    delete out.followers;
    delete out._score;
    delete out._reactCount;
    out.effectiveStatus = effectiveStatus(p);
    const t = topicOf(p);
    out.topic = t.topic;
    out.subTopic = t.subTopic;
    const authorId = idStr(p.authorId);
    out.isMine = !!me && authorId === me;
    // a reply by the author of an anonymous post is anonymous too
    const anonymous = p.isAnonymous === true || (!!opts.anonymousAuthorId && authorId === opts.anonymousAuthorId);
    if (anonymous) {
        out.authorId = null;
        out.authorName = "Anonymous";
        out.authorInitial = "?";
        out.authorRole = "";
    }
    return out;
}

const STOP = new Set(["with", "that", "this", "from", "have", "when", "there", "please", "should", "would", "could", "into", "about", "need", "page", "prosync"]);
/** Words used to find posts similar to a title being typed. */
export function keywords(title: unknown, max = 6): string[] {
    const words = String(title || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP.has(w));
    return [...new Set(words)].slice(0, max);
}

export const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Union of two id lists (merge duplicates: votes and followers move to the main post). */
export function unionIds(a: any[] = [], b: any[] = []) {
    const seen = new Set<string>();
    const out: any[] = [];
    for (const x of [...a, ...b]) {
        const k = idStr(x);
        if (!k || seen.has(k)) continue;
        seen.add(k);
        out.push(x);
    }
    return out;
}

/** IT sub-category for a post turned into a ProSync development task. */
export function itSubCategoryFor(category: unknown) {
    if (category === "Bug Report") return "Bug";
    if (category === "Suggestion") return "Feature";
    return "Improvement";
}

/** Status changes that tell voters too (not just author + followers). */
export const notifiesVoters = (to: string) => to === "Done" || to === "Planned";

/** "true" / "1" / true from a form or query string. */
export const truthyFlag = (v: unknown) => v === true || v === "true" || v === "1" || v === 1 || v === "on";
