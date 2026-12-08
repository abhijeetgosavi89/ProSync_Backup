/**
 * Feedback & Ideas topics (Settings → Feedback Topics). Reading never creates documents: while the
 * collection is empty, DEFAULT_TOPICS (services/forum/feedback.ts) are shown until someone saves the list.
 */
import mongoose, { Schema } from "mongoose";

const ForumTopicSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 60 },
        color: { type: String, default: "#2563EB" },
        order: { type: Number, default: 0 },
        subTopics: { type: [String], default: [] },
        needsClient: { type: Boolean, default: false }, // posts under this topic pick a client
        isActive: { type: Boolean, default: true },
        updatedBy: { type: String, default: "" },
        updatedAt: { type: Date, default: Date.now },
    },
    { collection: "forum_topics", versionKey: false }
);
ForumTopicSchema.index({ name: 1 }, { unique: true });

export const ForumTopic = mongoose.models.ForumTopic || mongoose.model("ForumTopic", ForumTopicSchema);
