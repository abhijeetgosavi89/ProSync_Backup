/**
 * Local copy of the Quickbase "New BIM Manager" app. Written only by the Quickbase
 * sync (services/quickbase/syncService.ts); nothing here is ever sent back to Quickbase.
 *
 *   qb_records   one document per Quickbase record, every table, every data field (keyed by field id)
 *   qb_fields    field definitions per table (label, type) so `f` can be read by name
 *   qb_comments  each entry of the append-only log fields (History/Checks, Internal Communication, ...)
 *   qb_changes   feed of new / changed / deleted records detected by the sync
 *   qb_sync_state  per-table progress + the global run lock
 */
import mongoose, { Schema } from "mongoose";

const QbRecordSchema = new Schema(
    {
        table: { type: String, required: true },
        rid: { type: Number, required: true },
        f: { type: Schema.Types.Mixed, default: {} }, // field id → typed value
        dateCreated: Date,
        dateModified: Date,
        parents: { type: Schema.Types.Mixed, default: {} }, // e.g. { tasks: 15610 } from "Related Task"
        task: { type: Schema.Types.Mixed }, // tasks table only: named copy of the main fields
        search: { type: String }, // tasks table only: lower-case job / billing / project / scope text
        firstSeenAt: Date,
        syncedAt: Date,
        deletedAt: { type: Date, default: null },
    },
    { collection: "qb_records", minimize: false, versionKey: false }
);
QbRecordSchema.index({ table: 1, rid: 1 }, { unique: true });
QbRecordSchema.index({ table: 1, dateModified: -1 });
QbRecordSchema.index({ table: 1, dateCreated: -1 });
QbRecordSchema.index({ "parents.tasks": 1, table: 1 }, { sparse: true });
QbRecordSchema.index({ "parents.task_documents": 1, table: 1 }, { sparse: true });
QbRecordSchema.index({ table: 1, "task.status": 1 });

const QbFieldSchema = new Schema(
    {
        table: { type: String, required: true },
        dbid: String,
        fid: { type: Number, required: true },
        label: String,
        type: String,
        mode: String,
        appendOnly: Boolean,
        parentTable: String,
        stored: Boolean, // false for button / link fields the sync skips
        updatedAt: Date,
    },
    { collection: "qb_fields", versionKey: false }
);
QbFieldSchema.index({ table: 1, fid: 1 }, { unique: true });

const QbCommentSchema = new Schema(
    {
        hash: { type: String, required: true },
        table: { type: String, required: true },
        rid: { type: Number, required: true },
        fid: Number,
        field: String, // field label, e.g. "History/Checks"
        at: Date, // null when the stamp couldn't be read
        stamp: String,
        author: String,
        text: String,
        firstSeenAt: Date,
        deletedAt: { type: Date, default: null }, // entry no longer in the Quickbase log
    },
    { collection: "qb_comments", versionKey: false }
);
QbCommentSchema.index({ hash: 1 }, { unique: true });
QbCommentSchema.index({ table: 1, rid: 1, at: -1 });
QbCommentSchema.index({ firstSeenAt: -1 });

const QbChangeSchema = new Schema(
    {
        table: { type: String, required: true },
        rid: { type: Number, required: true },
        kind: { type: String, enum: ["created", "updated", "deleted"], required: true },
        detectedAt: { type: Date, default: Date.now },
        dateModified: Date,
        changes: [{ _id: false, fid: Number, label: String, from: Schema.Types.Mixed, to: Schema.Types.Mixed }],
        newComments: { type: Number, default: 0 },
        summary: String, // e.g. "Lincoln Truman - Fins · AP300 System"
    },
    { collection: "qb_changes", versionKey: false }
);
QbChangeSchema.index({ table: 1, rid: 1, detectedAt: -1 });
// Keep a year of change history.
QbChangeSchema.index({ detectedAt: 1 }, { expireAfterSeconds: 365 * 24 * 3600, name: "ttl_detectedAt" });

const QbSyncStateSchema = new Schema(
    {
        key: { type: String, required: true }, // table key, or "__global__"
        dbid: String,
        label: String,
        // Incremental watermark: next run fetches records modified after (watermark − overlap).
        watermark: Date,
        initialized: { type: Boolean, default: false }, // first full copy finished
        // In-progress pass, so a restart resumes instead of starting over.
        pass: { since: Date, startedAt: Date, lastRid: Number, kind: String },
        lastRunAt: Date,
        lastSuccessAt: Date,
        lastError: String,
        lastErrorAt: Date,
        lastFetched: Number,
        localCount: Number,
        remoteCount: Number,
        lastReconcileAt: Date,
        lastOpenRefreshAt: Date,
        // Global lock (key "__global__" only)
        lockOwner: String,
        lockUntil: Date,
        lastRun: Schema.Types.Mixed,
    },
    { collection: "qb_sync_state", versionKey: false }
);
QbSyncStateSchema.index({ key: 1 }, { unique: true });

export const QbRecord = mongoose.models.QbRecord || mongoose.model("QbRecord", QbRecordSchema);
export const QbField = mongoose.models.QbField || mongoose.model("QbField", QbFieldSchema);
export const QbComment = mongoose.models.QbComment || mongoose.model("QbComment", QbCommentSchema);
export const QbChange = mongoose.models.QbChange || mongoose.model("QbChange", QbChangeSchema);
export const QbSyncState = mongoose.models.QbSyncState || mongoose.model("QbSyncState", QbSyncStateSchema);
