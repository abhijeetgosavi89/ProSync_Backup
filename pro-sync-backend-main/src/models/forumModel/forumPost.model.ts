import mongoose, { Document, Schema } from "mongoose";

// ═══════════════════════════════════════════════════════════════
// 📋 ForumPost Model — Feedback & Suggestions Forum
// Supports top-level posts and threaded replies via parentId
// ═══════════════════════════════════════════════════════════════

interface IAttachment {
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  uploadedAt: Date;
}

interface IReaction {
  emoji: string;
  userId: mongoose.Types.ObjectId;
  userName: string;
}

export interface IForumPost extends Document {
  postNumber: string;
  parentId?: mongoose.Types.ObjectId | null;
  title?: string;
  content: string;
  category: string;
  tags: string[];
  authorId: mongoose.Types.ObjectId;
  authorName: string;
  authorRole: string;
  authorInitial: string;
  attachments: IAttachment[];
  reactions: IReaction[];
  isPinned: boolean;
  isResolved: boolean;
  isHidden: boolean;
  hiddenBy?: mongoose.Types.ObjectId;
  hiddenReason?: string;
  replyCount: number;
  viewCount: number;
  editedAt?: Date;
  // ── Feedback & Ideas hub (all optional; old posts derive their status from isResolved) ──
  status?: string;
  statusHistory?: { from?: string; to: string; byId?: mongoose.Types.ObjectId; byName?: string; note?: string; at: Date }[];
  doneAt?: Date | null;
  ownerId?: mongoose.Types.ObjectId | null;
  ownerName?: string;
  votes?: mongoose.Types.ObjectId[];
  voteCount?: number;
  followers?: mongoose.Types.ObjectId[];
  area?: string;
  topic?: string;
  subTopic?: string;
  clientId?: mongoose.Types.ObjectId | null;
  clientName?: string;
  impact?: string;
  isAnonymous?: boolean;
  releaseFeedback?: { userId: mongoose.Types.ObjectId; userName?: string; verdict: "yes" | "no"; comment?: string; at: Date }[];
  officialResponse?: { text: string; byId?: mongoose.Types.ObjectId; byName?: string; at: Date } | null;
  linkedTaskId?: mongoose.Types.ObjectId | null;
  linkedTaskTitle?: string;
  linkedProjectId?: mongoose.Types.ObjectId | null; // System Admin project tracking this post (itprojects)
  linkedProjectName?: string;
  mergedInto?: mongoose.Types.ObjectId | null;
  firstResponseAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSchema = new Schema<IAttachment>(
  {
    fileName: { type: String, required: true },
    fileUrl: { type: String, required: true },
    fileType: { type: String, default: "unknown" },
    fileSize: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const reactionSchema = new Schema<IReaction>(
  {
    emoji: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
    userName: { type: String, required: true },
  },
  { _id: false }
);

const forumPostSchema = new Schema<IForumPost>(
  {
    postNumber: { type: String, unique: true, sparse: true },
    parentId: { type: Schema.Types.ObjectId, ref: "ForumPost", default: null },
    title: { type: String, maxlength: 200, trim: true },
    content: { type: String, required: true, maxlength: 10000, trim: true },
    category: {
      type: String,
      enum: ["Feedback", "Suggestion", "Bug Report", "Question", "General", "Kudos", "Tool Request"],
      default: "General",
    },
    tags: { type: [String], default: [] },
    authorId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
    authorName: { type: String, required: true, trim: true },
    authorRole: { type: String, default: "employee" },
    authorInitial: { type: String, default: "?" },
    attachments: { type: [attachmentSchema], default: [] },
    reactions: { type: [reactionSchema], default: [] },
    isPinned: { type: Boolean, default: false },
    isResolved: { type: Boolean, default: false },
    isHidden: { type: Boolean, default: false },
    hiddenBy: { type: Schema.Types.ObjectId, ref: "employees" },
    hiddenReason: { type: String, trim: true },
    replyCount: { type: Number, default: 0 },
    viewCount: { type: Number, default: 0 },
    editedAt: { type: Date },
    // ── Feedback & Ideas hub ──
    status: {
      type: String,
      enum: ["New", "Under review", "Planned", "In progress", "Done", "Declined"],
      required: false,
    },
    statusHistory: {
      type: [
        new Schema(
          {
            from: { type: String },
            to: { type: String, required: true },
            byId: { type: Schema.Types.ObjectId, ref: "employees" },
            byName: { type: String },
            note: { type: String, maxlength: 1000 },
            at: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: undefined,
    },
    doneAt: { type: Date, default: undefined },
    ownerId: { type: Schema.Types.ObjectId, ref: "employees", default: undefined },
    ownerName: { type: String, trim: true },
    votes: { type: [Schema.Types.ObjectId], default: undefined, select: true },
    voteCount: { type: Number, default: 0 },
    followers: { type: [Schema.Types.ObjectId], default: undefined },
    area: { type: String, trim: true, maxlength: 60 },          // old: ProSync module (now topic "ProSync" + subTopic)
    topic: { type: String, trim: true, maxlength: 60 },          // Settings → Feedback Topics
    subTopic: { type: String, trim: true, maxlength: 60 },
    clientId: { type: Schema.Types.ObjectId, ref: "clients", default: undefined },
    clientName: { type: String, trim: true, maxlength: 200 },
    impact: { type: String, enum: ["Low", "Medium", "High"], required: false },
    isAnonymous: { type: Boolean, default: false },
    /** "Did this solve it?" answers once the post is Done (one per person). */
    releaseFeedback: {
      type: [
        new Schema(
          {
            userId: { type: Schema.Types.ObjectId, ref: "employees", required: true },
            userName: { type: String, maxlength: 120 },
            verdict: { type: String, enum: ["yes", "no"], required: true },
            comment: { type: String, maxlength: 1000, default: "" },
            at: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: undefined,
    },
    officialResponse: {
      type: new Schema(
        {
          text: { type: String, required: true, maxlength: 5000 },
          byId: { type: Schema.Types.ObjectId, ref: "employees" },
          byName: { type: String },
          at: { type: Date, default: Date.now },
        },
        { _id: false }
      ),
      default: undefined,
    },
    linkedTaskId: { type: Schema.Types.ObjectId, ref: "Task", default: undefined },
    linkedTaskTitle: { type: String },
    linkedProjectId: { type: Schema.Types.ObjectId, ref: "ITProject", default: undefined },
    linkedProjectName: { type: String },
    mergedInto: { type: Schema.Types.ObjectId, ref: "ForumPost", default: undefined },
    firstResponseAt: { type: Date, default: undefined },
  },
  {
    timestamps: true,
  }
);

// Auto-generate post number before save (only for top-level posts)
forumPostSchema.pre("save", async function (next) {
  if (!this.postNumber && !this.parentId) {
    let nextNum = 1;
    let isUnique = false;
    const ForumPostModel = mongoose.model("ForumPost");

    // Find the latest post by creation date to get the highest post number
    const lastPost = await ForumPostModel.findOne({
      parentId: null,
      postNumber: { $exists: true }
    })
    .sort({ createdAt: -1 })
    .exec();

    if (lastPost && lastPost.postNumber) {
      const match = lastPost.postNumber.match(/FORUM-(\d+)/);
      if (match) {
        nextNum = parseInt(match[1], 10) + 1;
      }
    }

    // Loop to ensure uniqueness against any race conditions or gaps left by deleted posts
    while (!isUnique) {
      const candidate = `FORUM-${String(nextNum).padStart(4, "0")}`;
      const existing = await ForumPostModel.findOne({ postNumber: candidate });
      if (!existing) {
        this.postNumber = candidate;
        isUnique = true;
      } else {
        nextNum++;
      }
    }
  }
  next();
});

// Indexes for efficient queries
forumPostSchema.index({ parentId: 1, createdAt: 1 });
forumPostSchema.index({ category: 1, createdAt: -1 });
forumPostSchema.index({ authorId: 1 });
forumPostSchema.index({ isPinned: -1, createdAt: -1 });
forumPostSchema.index({ isHidden: 1 });
forumPostSchema.index({ status: 1, parentId: 1 }, { sparse: true });
forumPostSchema.index({ linkedTaskId: 1 }, { sparse: true });
forumPostSchema.index({ linkedProjectId: 1 }, { sparse: true });
forumPostSchema.index({ doneAt: -1 }, { sparse: true });

const ForumPost = mongoose.model<IForumPost>("ForumPost", forumPostSchema);
export default ForumPost;
