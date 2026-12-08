/**
 * QuickBase → ProSync automation settings (one document, key "default") and the automation log.
 *
 * Every automation is OFF by default and `dryRun` starts ON, so installing this changes nothing until a
 * Super user switches it on in Settings → Integrations → QuickBase. QuickBase itself is never written to.
 */
import mongoose, { Schema } from "mongoose";
import type { SyncWindow } from "../../services/quickbase/window";

/** One mapping rule: QB Task Type (+ optional Scope keyword) → ProSync department / order type / team. First match wins. */
const MappingRuleSchema = new Schema(
    {
        taskType: { type: String, default: "" },      // regex source, matched case-insensitively against QB "Task Type"
        scope: { type: String, default: "" },         // regex source against QB "Scope" + "Job Name" ("" = any)
        department: { type: String, default: "" },    // project.clientDepartment, e.g. "D01 Estimation"
        orderType: { type: String, default: "" },     // task.orderType[0], e.g. "Drywall Takeoff"
        projectType: { type: String, default: "" },   // project.projectType for auto-created projects
        teamId: { type: String, default: "" },        // task.teams[0]; "" = most frequent team for the order type
    },
    { _id: false }
);

export const DEFAULT_MAPPING = [
    { taskType: "take ?off", scope: "drywall|gwb|gypsum", department: "D01 Estimation", orderType: "Drywall Takeoff", projectType: "Drywall Takeoff", teamId: "6943b408e153470c5eb3ac9c" },
    { taskType: "take ?off", scope: "roof", department: "D01 Estimation", orderType: "Roofing Takeoff", projectType: "TakeOff", teamId: "6943b408e153470c5eb3ac9c" },
    { taskType: "take ?off", scope: "panel count", department: "D01 Estimation", orderType: "Panel Count", projectType: "Panel Count", teamId: "6943b408e153470c5eb3ac9c" },
    { taskType: "take ?off", scope: "module", department: "D01 Estimation", orderType: "Module takeoff", projectType: "TakeOff", teamId: "6943b408e153470c5eb3ac9c" },
    { taskType: "take ?off", scope: "component", department: "D01 Estimation", orderType: "Component Takeoff", projectType: "Component Takeoff", teamId: "6943b408e153470c5eb3ac9c" },
    { taskType: "take ?off", scope: "", department: "D01 Estimation", orderType: "TakeOff", projectType: "TakeOff", teamId: "6943b408e153470c5eb3ac9c" },
    { taskType: "shop", scope: "", department: "D02 Shop Drawing", orderType: "Shop Drawing", projectType: "Shop Drawing", teamId: "6943b5c580b92371d11d75d0" },
    { taskType: "3d", scope: "", department: "D03 Panel 2D layout", orderType: "3D layout", projectType: "Cards", teamId: "6943b65ad97a2d3b3800859e" },
    { taskType: "layout", scope: "", department: "D03 Panel 2D layout", orderType: "Layout", projectType: "Cards", teamId: "6943b65ad97a2d3b3800859e" },
    { taskType: "card", scope: "", department: "D03 Panel 2D layout", orderType: "Cards", projectType: "Cards", teamId: "6943b65ad97a2d3b3800859e" },
];

const QbAutomationSettingsSchema = new Schema(
    {
        key: { type: String, default: "default", unique: true },
        autoAdd: { type: Boolean, default: false },        // Phase 1: new QB tasks → ProSync tasks
        revisions: { type: Boolean, default: false },      // Phase 2: Corrections Required → revision task
        dueDates: { type: Boolean, default: false },       // Phase 2: QB due change → revised due date
        comments: { type: Boolean, default: false },       // Phase 2: new Thermal comments → notifications
        dryRun: { type: Boolean, default: true },          // log what would happen, change nothing
        goLiveDate: { type: Date, default: null },          // only QB tasks created on/after this are imported (null = never)
        clientName: { type: String, default: "Thermal System" },
        clientId: { type: String, default: "68dc8fb83cb0ade4f0a10e00" },
        mapping: { type: [MappingRuleSchema], default: () => DEFAULT_MAPPING },
        reminderHours: { type: Number, default: 2 },       // unassigned auto-added task → one reminder after N hours
        // Working hours of the scheduled sync + automations (outside them nothing is picked from QuickBase).
        syncWindow: {
            type: new Schema({ enabled: { type: Boolean, default: true }, start: { type: String, default: "06:00" }, end: { type: String, default: "18:00" }, timezone: { type: String, default: "Asia/Kolkata" } }, { _id: false }),
            default: () => ({ enabled: true, start: "06:00", end: "18:00", timezone: "Asia/Kolkata" }),
        },
        updatedBy: { type: String, default: "" },
        updatedAt: { type: Date, default: Date.now },
    },
    { collection: "qb_automation_settings", versionKey: false, minimize: false }
);

/** Every decision the automation makes (dry run or real) — shown in Settings and kept for 90 days. */
const QbAutomationLogSchema = new Schema(
    {
        at: { type: Date, default: Date.now },
        action: { type: String, required: true },  // add | project | revision | due | comment | skip | error
        rid: Number,
        dryRun: Boolean,
        ok: { type: Boolean, default: true },
        message: String,
        taskId: { type: String, default: null },
        projectId: { type: String, default: null },
        detail: { type: Schema.Types.Mixed },
    },
    { collection: "qb_automation_log", versionKey: false }
);
QbAutomationLogSchema.index({ at: -1 });
QbAutomationLogSchema.index({ rid: 1, action: 1 });
QbAutomationLogSchema.index({ at: 1 }, { expireAfterSeconds: 90 * 86400 });

export const QbAutomationSettings = mongoose.models.QbAutomationSettings || mongoose.model("QbAutomationSettings", QbAutomationSettingsSchema);
/** A QuickBase task someone deliberately unlinked from a ProSync task: auto-add must not re-create it as a new task. */
const QbUnlinkSchema = new Schema({
    rid: { type: Number, required: true, unique: true },
    taskId: { type: String, default: "" },
    by: { type: String, default: "" },
    at: { type: Date, default: Date.now },
});
export const QbUnlink = mongoose.models.QbUnlink || mongoose.model("QbUnlink", QbUnlinkSchema);

export const QbAutomationLog = mongoose.models.QbAutomationLog || mongoose.model("QbAutomationLog", QbAutomationLogSchema);

export interface QbMappingRule {
    taskType: string;
    scope: string;
    department: string;
    orderType: string;
    projectType: string;
    teamId: string;
}

export interface QbAutomationSettingsDoc {
    autoAdd: boolean;
    revisions: boolean;
    dueDates: boolean;
    comments: boolean;
    dryRun: boolean;
    goLiveDate: Date | null;
    clientName: string;
    clientId: string;
    mapping: QbMappingRule[];
    reminderHours: number;
    syncWindow: SyncWindow;
    updatedBy?: string;
    updatedAt?: Date;
}
