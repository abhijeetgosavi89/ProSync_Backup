import mongoose, { Document, Schema } from "mongoose";
import { applyDomainScope } from "../../utils/reportScope";

interface IProject extends Document {
    _id: mongoose.Types.ObjectId;
    projectDate: Date;
    projectName: string;
    projectNumber: string;
    clientName: string;
    clientDepartment?: string;  // Optional for training/management projects
    clientId?: mongoose.Types.ObjectId;  // Optional for training/management projects
    projectType?: string;  // Optional for training/management projects
    taskOwnerName: string;
}

// Enhanced Error interface with rectification tracking
interface IError extends Document {
    _id: mongoose.Types.ObjectId;
    errorName: string;
    errorTypeId: string;
    errorColor: string;
    // Where the error was caught + the reviewer's note (new errors need at least one flag and a comment)
    internal?: boolean;
    external?: boolean;
    comment?: string;
    reasons?: string[]; // picked from Settings → Error Reasons
    // Rectification tracking
    addedBy?: mongoose.Types.ObjectId;
    addedAt?: Date;
    rectified?: boolean;
    rectifiedAt?: Date;
    rectifiedBy?: mongoose.Types.ObjectId;
    rectificationNotes?: string;
    verified?: boolean;
    verifiedAt?: Date;
    verifiedBy?: mongoose.Types.ObjectId;
}

interface IWorkLog extends Document {
    date: Date;
    hours: number;
    qcHours: number;
}

interface IEmployee extends Document {
    _id: mongoose.Types.ObjectId;
    name: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    initial: string;
    color: string;
    employeeErrors: IError[];
    workType: 'Designer' | 'Record Owner' | 'Task Leading' | 'QC Member' | 'QC + Task Leading';
    workLogs: IWorkLog[];
}

// QC Workflow History Entry
interface IQcHistoryEntry extends Document {
    action: 'review_started' | 'error_added' | 'rectification_submitted' | 'rectification_verified' | 'cleared' | 'reopened';
    performedBy: mongoose.Types.ObjectId;
    performedByName?: string;
    performedAt: Date;
    notes?: string;
    errorId?: mongoose.Types.ObjectId;
    employeeId?: mongoose.Types.ObjectId;
}

// Comment interface - immutable comments for task discussions
interface IComment {
    _id: mongoose.Types.ObjectId;
    text: string;
    userId: mongoose.Types.ObjectId;
    userName: string;
    userRole: string;
    mentions: mongoose.Types.ObjectId[]; // Users mentioned via @
    materials?: string[]; // Tagged materials via @material
    createdAt: Date;
}

// QC Workflow subdocument
interface IQcWorkflow extends Document {
    status: 'pending' | 'in_review' | 'errors_found' | 'rectification_pending' | 'cleared';
    reviewerId?: mongoose.Types.ObjectId;
    reviewerName?: string;
    reviewStartedAt?: Date;
    clearedAt?: Date;
    clearedBy?: mongoose.Types.ObjectId;
    clearedByName?: string;
    history: IQcHistoryEntry[];
}

// ═══════════════════════════════════════════════════════════════
// 🔄 TASK LIFECYCLE - 7-stage workflow with acknowledgment tracking
// ═══════════════════════════════════════════════════════════════

// Actual hours logged by employees per task category
interface IActualHourLog {
    _id?: mongoose.Types.ObjectId;
    category: string;              // Matched from orderType.taskCategories or custom
    hours: number;
    date: Date;
    loggedBy: mongoose.Types.ObjectId;
    loggedByName: string;
    notes?: string;
    isCustomCategory: boolean;     // true if employee-created (task-local only)
    createdAt: Date;
    updatedAt: Date;
}

// Employee acknowledgment tracking
interface IAcknowledgment {
    employeeId: mongoose.Types.ObjectId;
    employeeName: string;
    workType: string;
    stage: number;                 // Which stage they acknowledged at
    acknowledgedAt: Date;
    notifiedAt?: Date;
    responseTimeMinutes?: number;  // Auto-calculated: acknowledgedAt - notifiedAt
}

// Stage transition history for timeline + bottleneck analysis
interface IStageHistory {
    stage: number;
    label: string;
    percentage: number;
    enteredAt: Date;
    exitedAt?: Date;
    dwellTimeMinutes?: number;     // Auto-calculated when stage changes
    advancedBy: mongoose.Types.ObjectId;
    advancedByName: string;
    notes?: string;
}

// Current lifecycle stage snapshot
interface ITaskLifecycleStage {
    stage: number;                 // 1-7
    label: string;
    percentage: number;            // 0, 15, 40, 60, 75, 95, 100
    updatedAt: Date;
    updatedBy: mongoose.Types.ObjectId;
    updatedByName: string;
}

interface ITask extends Document {
    logSheetLink: string;
    networkSharePath: string;
    assignedDate: Date;
    project: IProject;
    taskType: string;
    scheduleType: string;
    priority: string;
    orderType: any;
    draftingStatus: string;
    qCStatus: string;
    dueDateByClient: Date;
    revisedDueDate?: Date | null;
    dueDateHistory?: any[];
    taskDeliveryDate: Date;
    isTaskDelivered: boolean;
    queryRfi: boolean;
    projectLogSheet: boolean;
    difficultyLevel: 'Easy' | 'Moderate' | 'Complex';
    employee: IEmployee[];
    draftingHours: number;
    qcHours: number;
    totalErrorCount: number;
    errorConfirmed: boolean; // New: for mandatory error confirmation
    createdBy: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
    updatedBy: mongoose.Types.ObjectId;
    status: string;
    completedAt: Date;
    coordinatorId: mongoose.Types.ObjectId;
    coordinator2Id: mongoose.Types.ObjectId;
    // QC Workflow tracking
    qcWorkflow?: IQcWorkflow;
    revisionNumber?: number;
    revisionCategory?: string;
    teams: mongoose.Types.ObjectId[];
    // Tagged materials from comments/task
    materials?: string[];
    // Comments - immutable discussion thread
    comments: IComment[];
    // ── Task Lifecycle & Actual Hours ──
    taskLifecycleStage?: ITaskLifecycleStage;
    acknowledgments?: IAcknowledgment[];
    stageHistory?: IStageHistory[];
    actualHourLogs?: IActualHourLog[];
    estimatedTotalHours?: number;  // Sum from orderType.taskCategories[].defaultHours
    qb?: any;  // QuickBase link — see qbLinkSchema
    taskNo?: number | null;  // QuickBase task number (Record ID#) for Thermal tasks; optional
    domain?: 'design' | 'it';
    title?: string;
    itCategory?: string;
    itSubCategory?: string;
    subTasks?: any[];
    migratedFrom?: string;
}

const projectSchema = new Schema<IProject>({
    _id: { type: Schema.Types.ObjectId, required: true },
    projectDate: { type: Date, default: Date.now },
    projectName: { type: String, required: true },
    projectNumber: { type: String, required: true },
    clientName: { type: String, required: true },
    clientDepartment: { type: String, default: '' },
    clientId: { type: Schema.Types.ObjectId, ref: "clients" },
    projectType: { type: String, default: 'General' },
    taskOwnerName: { type: String, default: '' }
});

/** Link from a ProSync task to the QuickBase task it came from (see services/quickbase/automation.ts). */
const qbLinkSchema = new Schema({
    rid: { type: Number, required: true },          // QuickBase Record ID#
    cycle: { type: Number, default: 0 },            // 0 = original request, 1+ = corrections round
    cycleKey: { type: String, default: '' },        // what started this round (idempotency for auto revisions)
    source: { type: String, enum: ['auto', 'backfill', 'manual'], default: 'manual' },
    jobName: String,
    billingNumber: String,
    taskType: String,
    scope: String,
    status: String,                                 // last QuickBase status seen
    due: { type: Date, default: null },             // last QuickBase due date applied
    estHours: { type: Number, default: null },
    coordinator: String,                            // Thermal coordinator (client side)
    coordinator2: String,
    branch: String,                                 // QuickBase "Coordinator - Department" code
    resource: String,                               // QuickBase "Assigned BIM Resource" (suggestion only)
    teamLead: String,
    linkedAt: { type: Date, default: Date.now },
    lastSyncedAt: Date,
    seenAt: { type: Date, default: null },          // first opened by a Super user (clears the NEW highlight)
    lastCommentAt: { type: Date, default: null },
    remindedAt: { type: Date, default: null },      // "still unassigned" reminder sent
}, { _id: false });

/** IT sub-task (IT tasks only): a checklist item with its own person, status and due date. */
const subTaskSchema = new Schema({
    title: { type: String, required: true, trim: true, maxlength: 300 },
    category: { type: String, default: '' },
    subCategory: { type: String, default: '' },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'employees', default: null },
    assigneeName: { type: String, default: '' },
    status: { type: String, enum: ['Open', 'In Progress', 'Done'], default: 'Open' },
    due: { type: Date, default: null },
    hours: { type: Number, default: 0, min: 0 },
    doneAt: { type: Date, default: null },
}, { _id: true });

// Enhanced error schema with rectification tracking
const errorSchema = new Schema<IError>({
    _id: { type: Schema.Types.ObjectId, required: true },
    errorTypeId: { type: String, required: true },
    errorColor: { type: String, required: true },
    internal: { type: Boolean, default: false },
    external: { type: Boolean, default: false },
    comment: { type: String, trim: true, maxlength: 1000 },
    reasons: { type: [String], default: [] },
    // QC tracking fields
    addedBy: { type: Schema.Types.ObjectId, ref: 'employees' },
    addedAt: { type: Date, default: Date.now },
    // Rectification tracking
    rectified: { type: Boolean, default: false },
    rectifiedAt: { type: Date },
    rectifiedBy: { type: Schema.Types.ObjectId, ref: 'employees' },
    rectificationNotes: { type: String },
    // Verification tracking
    verified: { type: Boolean, default: false },
    verifiedAt: { type: Date },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'employees' }
});

const workLogSchema = new Schema<IWorkLog>({
    date: { type: Date, required: true },
    hours: { type: Number, required: true, min: [0, "Hours cannot be negative"] },
    qcHours: { type: Number, required: true, min: [0, "QC Hours cannot be negative"] },
});

const employeeSchema = new Schema({
    _id: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    firstName: { type: String },
    lastName: { type: String },
    username: { type: String },
    initial: { type: String, required: true },
    color: { type: String, required: true },
    workType: { type: String, required: true },
    employeeErrors: [errorSchema],
    workLogs: [workLogSchema],
});

// QC History Entry schema
const qcHistorySchema = new Schema<IQcHistoryEntry>({
    action: {
        type: String,
        required: true,
        enum: ['review_started', 'error_added', 'rectification_submitted', 'rectification_verified', 'cleared', 'reopened']
    },
    performedBy: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    performedByName: { type: String },
    performedAt: { type: Date, default: Date.now },
    notes: { type: String },
    errorId: { type: Schema.Types.ObjectId },
    employeeId: { type: Schema.Types.ObjectId, ref: 'employees' }
});

// QC Workflow schema
const qcWorkflowSchema = new Schema<IQcWorkflow>({
    status: {
        type: String,
        enum: ['pending', 'in_review', 'errors_found', 'rectification_pending', 'cleared'],
        default: 'pending'
    },
    reviewerId: { type: Schema.Types.ObjectId, ref: 'employees' },
    reviewerName: { type: String },
    reviewStartedAt: { type: Date },
    clearedAt: { type: Date },
    clearedBy: { type: Schema.Types.ObjectId, ref: 'employees' },
    clearedByName: { type: String },
    history: [qcHistorySchema]
});


// Comment schema - immutable, no deletion allowed
const commentSchema = new Schema<IComment>({
    text: { type: String, required: true, maxlength: 2000 },
    userId: { type: Schema.Types.ObjectId, ref: 'employees', required: true, immutable: true },
    userName: { type: String, required: true, immutable: true },
    userRole: { type: String, required: true, immutable: true },
    mentions: [{ type: Schema.Types.ObjectId, ref: 'employees', immutable: true }],
    materials: [{ type: String, trim: true }],
    createdAt: { type: Date, default: Date.now, immutable: true }
});

// ═══════════════════════════════════════════════════════════════
// 🔄 TASK LIFECYCLE SCHEMAS
// ═══════════════════════════════════════════════════════════════

const actualHourLogSchema = new Schema<IActualHourLog>({
    category: { type: String, required: true },
    hours: { type: Number, required: true, min: [0, 'Hours cannot be negative'] },
    date: { type: Date, required: true },
    loggedBy: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    loggedByName: { type: String, required: true },
    notes: { type: String },
    isCustomCategory: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, immutable: true },
    updatedAt: { type: Date, default: Date.now }
});

const acknowledgmentSchema = new Schema<IAcknowledgment>({
    employeeId: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    employeeName: { type: String, required: true },
    workType: { type: String, required: true },
    stage: { type: Number, required: true, min: 1, max: 7 },
    acknowledgedAt: { type: Date, default: Date.now },
    notifiedAt: { type: Date },
    responseTimeMinutes: { type: Number }
}, { _id: false });

const stageHistorySchema = new Schema<IStageHistory>({
    stage: { type: Number, required: true, min: 1, max: 7 },
    label: { type: String, required: true },
    percentage: { type: Number, required: true },
    enteredAt: { type: Date, required: true, default: Date.now },
    exitedAt: { type: Date },
    dwellTimeMinutes: { type: Number },
    advancedBy: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    advancedByName: { type: String, required: true },
    notes: { type: String }
}, { _id: false });

const taskLifecycleStageSchema = new Schema<ITaskLifecycleStage>({
    stage: { type: Number, required: true, min: 1, max: 7, default: 1 },
    label: { type: String, required: true, default: 'Assigned – Awaiting Acknowledgment' },
    percentage: { type: Number, required: true, default: 0 },
    updatedAt: { type: Date, default: Date.now },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'employees' },
    updatedByName: { type: String }
}, { _id: false });

const taskSchema = new Schema<ITask>({
    logSheetLink: { type: String, require: false },
    networkSharePath: { type: String, required: false, default: "" },
    assignedDate: { type: Date, required: true, default: Date.now },
    project: { type: projectSchema, required: true },
    taskType: { type: String, required: true },
    scheduleType: { type: String, required: true, enum: ['live', 'development', 'training'], default: 'live' },
    priority: { type: String, required: true },
    orderType: { type: Array, required: true },
    draftingStatus: { type: String, required: true },
    qCStatus: { type: String, required: true },
    dueDateByClient: { type: Date, required: false, default: null },
    // Original deadline stays in dueDateByClient; later changes go here (see services/task/revisedDue.ts).
    revisedDueDate: { type: Date, required: false, default: null },
    dueDateHistory: {
        type: [{
            _id: false,
            from: { type: Date, default: null },
            to: { type: Date, default: null },
            by: { type: Schema.Types.ObjectId, ref: 'employees', default: null },
            byName: { type: String, default: '' },
            at: { type: Date, default: Date.now },
            reason: { type: String, default: '' },
            kind: { type: String, default: 'revision' },
        }],
        default: [],
    },
    taskDeliveryDate: { type: Date, required: false, default: null },
    completedAt: { type: Date, required: false, default: null },
    isTaskDelivered: { type: Boolean, required: false, default: false },
    queryRfi: { type: Boolean, required: true, default: false },
    projectLogSheet: { type: Boolean, required: true, default: false },
    difficultyLevel: { type: String, required: true, enum: ['Easy', 'Moderate', 'Complex'] },
    employee: { type: [employeeSchema], required: true },
    draftingHours: { type: Number, required: true },
    totalErrorCount: { type: Number, required: true },
    errorConfirmed: { type: Boolean, required: false, default: false }, // Mandatory error confirmation
    qcHours: { type: Number, required: true },
    coordinatorId: { type: Schema.Types.ObjectId, required: false, ref: 'coordinators' }, // Changed from "Coordinator" to match registration name "coordinators"
    coordinator2Id: { type: Schema.Types.ObjectId, required: false, ref: 'coordinators' }, // Changed from "Coordinator" to match registration name "coordinators"
    revisionNumber: { type: Number, required: false },
    revisionCategory: { type: String, required: false }, // "RWK By Co.", "RWK By Client", "RWK By Designer"
    teams: [{ type: Schema.Types.ObjectId, ref: 'Team' }],
    // Tagged materials from comments
    materials: [{ type: String, trim: true }],
    // Comments - immutable discussion thread
    comments: { type: [commentSchema], default: [] },
    // QC Workflow tracking
    qcWorkflow: { type: qcWorkflowSchema, default: () => ({ status: 'pending', history: [] }) },
    // ── Task Lifecycle & Actual Hours ──
    taskLifecycleStage: {
        type: taskLifecycleStageSchema,
        default: () => ({
            stage: 1,
            label: 'Assigned – Awaiting Acknowledgment',
            percentage: 0,
            updatedAt: new Date()
        })
    },
    acknowledgments: { type: [acknowledgmentSchema], default: [] },
    stageHistory: { type: [stageHistorySchema], default: [] },
    actualHourLogs: { type: [actualHourLogSchema], default: [] },
    estimatedTotalHours: { type: Number, default: 0 },
    // QuickBase link (Thermal Systems BIM Manager). Optional — absent on every task not linked to QuickBase.
    // Written only by services/quickbase/automation.ts and the link endpoints; see that file for the rules.
    qb: { type: qbLinkSchema, required: false, default: undefined },
    // Thermal Systems: the QuickBase task number. Optional (older tasks have none); revisions share their original's number.
    taskNo: { type: Number, required: false, default: undefined, index: true, sparse: true },
    // Which team's work this is. "it" = IT department task (same engine as design; reports leave it out
    // unless "Include IT work" is on — see utils/reportScope.ts). Absent on all older tasks = design.
    domain: { type: String, enum: ['design', 'it'], required: false, default: undefined },
    title: { type: String, required: false, trim: true, maxlength: 300 },   // IT: the task name
    itCategory: { type: String, required: false },                          // IT: category (also orderType[0])
    itSubCategory: { type: String, required: false },
    subTasks: { type: [subTaskSchema], default: undefined },
    migratedFrom: { type: String, required: false },                        // "it_tasks:<id>" after the IT move
    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true
    },
    updatedAt: {
        type: Date,
        default: Date.now
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: "employees",
        required: [true, 'Creator is required'],
        immutable: true
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: "employees",
        required: [true, 'Updater is required']
    }
});

// ========== PERFORMANCE INDEXES ==========
// Optimized for 100 concurrent users

// Index for employee lookup (most common query pattern)
// Covered by compound index { 'employee._id': 1, assignedDate: -1 }

// Index for date-based filtering
taskSchema.index({ assignedDate: -1 });
taskSchema.index({ 'qb.rid': 1 }, { sparse: true });
taskSchema.index({ domain: 1, draftingStatus: 1 }, { sparse: true });
// Reports leave IT tasks out unless includeIT is asked for (read queries inside report requests only).
applyDomainScope(taskSchema);

// Index for status filtering + sort (getAllTasks / getCompletedTask hot paths)
taskSchema.index({ draftingStatus: 1, createdAt: -1 });
taskSchema.index({ draftingStatus: 1, updatedAt: -1 });
taskSchema.index({ draftingStatus: 1, completedAt: -1 });
taskSchema.index({ qCStatus: 1 });

// Compound indexes for common filter combinations
taskSchema.index({ 'project.projectNumber': 1, draftingStatus: 1 });
taskSchema.index({ 'employee._id': 1, assignedDate: -1 });

// Index for delivered status filtering
taskSchema.index({ isTaskDelivered: 1, updatedAt: -1 });
taskSchema.index({ isTaskDelivered: 1 });

// ✅ Additional indexes for performance optimization
taskSchema.index({ 'employee._id': 1, draftingStatus: 1 }); // Employee + status filter
taskSchema.index({ 'project.clientId': 1, dueDateByClient: 1 }); // Client + due date
taskSchema.index({ 'employee.workLogs.date': 1 }); // Date range queries on worklogs
taskSchema.index({ 'project.clientName': 1, assignedDate: -1 }); // Optimization for "Group by Client" view
taskSchema.index({ dueDateByClient: 1 }); // Due date sorting/filtering
taskSchema.index({ scheduleType: 1, draftingStatus: 1 }); // Live/dev/training tab filter
taskSchema.index({ teams: 1, draftingStatus: 1 }); // Optimized team filtering
taskSchema.index({ coordinatorId: 1 }); // Coordinator filtering
taskSchema.index({ createdAt: -1 }); // Recent tasks sort

// ✅ Task Lifecycle indexes
taskSchema.index({ 'taskLifecycleStage.stage': 1 }); // Stage-based filtering
taskSchema.index({ 'stageHistory.enteredAt': -1 }); // Timeline queries
taskSchema.index({ 'actualHourLogs.loggedBy': 1, 'actualHourLogs.date': -1 }); // Employee hour queries
taskSchema.index({ 'acknowledgments.employeeId': 1 }); // Acknowledgment lookups

// ✅ Revision & advanced query indexes
taskSchema.index({ taskType: 1, revisionNumber: 1 }); // Revision sequence lookup
taskSchema.index({ 'project._id': 1, draftingStatus: 1, assignedDate: -1 }); // Project-scoped task listing
taskSchema.index({ coordinator2Id: 1 }); // Secondary coordinator filtering

const Task = mongoose.model<ITask>('Task', taskSchema);
export default Task;

// Export interfaces for use in services
export {
    ITask, IEmployee, IError, IQcWorkflow, IQcHistoryEntry, IComment,
    IActualHourLog, IAcknowledgment, IStageHistory, ITaskLifecycleStage
};