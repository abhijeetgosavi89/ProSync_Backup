import mongoose, { Document, Schema } from "mongoose";

// ═══════════════════════════════════════════════════════════════
// 🔔 Forum Notification Preferences — Per-user toggle settings
// ═══════════════════════════════════════════════════════════════

export interface IForumNotifPrefs extends Document {
  userId: mongoose.Types.ObjectId;
  notifyOnReply: boolean;
  notifyOnReaction: boolean;
  notifyOnPinned: boolean;
  notifyOnResolved: boolean;
  subscribedCategories: string[];
}

const forumNotifPrefsSchema = new Schema<IForumNotifPrefs>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "employees",
      required: true,
      unique: true,
    },
    notifyOnReply: { type: Boolean, default: true },
    notifyOnReaction: { type: Boolean, default: true },
    notifyOnPinned: { type: Boolean, default: true },
    notifyOnResolved: { type: Boolean, default: true },
    subscribedCategories: { type: [String], default: [] },
  },
  { timestamps: true }
);

const ForumNotifPrefs = mongoose.model<IForumNotifPrefs>(
  "ForumNotifPrefs",
  forumNotifPrefsSchema
);
export default ForumNotifPrefs;
