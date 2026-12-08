import mongoose, { Schema, Document } from 'mongoose';

/**
 * 📋 AuditLog Model - Comprehensive change tracking for Tasks and Projects
 * 
 * Captures:
 * - All CRUD operations
 * - Field-level changes with before/after values
 * - User who made the change
 * - Timestamp with timezone
 * - IP address and user agent
 */

export interface IFieldChange {
    field: string;
    fieldLabel?: string;
    previousValue: any;
    newValue: any;
    changeType: 'added' | 'modified' | 'removed';
}

export interface IAuditLog extends Document {
    // Core identifiers
    entityType: 'task' | 'project' | 'employee' | 'leave' | 'client' | 'error' | 'timesheet' | 'inventory' | 'other';
    entityId: mongoose.Types.ObjectId;
    entityName?: string; // e.g., Project name, Task number

    // Action details
    action: 'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS_CHANGE' | 'ASSIGNMENT' | 'CLOCK_IN' | 'CLOCK_OUT' | 'RESTORE' | 'ARCHIVE' | 'COMMENT' | 'ERROR_ADDED' | 'ERROR_REMOVED' | 'QC_REVIEW_STARTED' | 'ERROR_RECTIFIED' | 'RECTIFICATION_VERIFIED' | 'QC_CLEARED' | 'TASK_REOPENED' | 'EMAIL_LINKED' | 'EMAIL_UPDATE_DELETED' | 'STAGE_CHANGE' | 'TASK_ACKNOWLEDGED' | 'ACTUAL_HOURS_LOGGED' | 'ACTUAL_HOURS_UPDATED' | 'CATEGORY_ADDED_BY_EMPLOYEE' | 'PROJECT_LINKED' | 'PROJECT_UNLINKED' | 'PII_REVEAL' | 'DOCUMENT_DOWNLOAD' | 'LETTER_ISSUED' | 'POLICY_PUBLISHED' | 'TASK_REVIEW_SUBMITTED' | 'TASK_REVIEW_FORM_EDITED' | 'TASK_REVIEW_SUPERSEDED' | 'COMPLETED_TASK_OVERRIDE_EDIT' | 'CLIENT_REVIEW_FORM_TOGGLED' | 'SURVEY_ACCESS_CHANGED' | 'SURVEY_TEMPLATE_SAVED' | 'SURVEY_LAUNCHED' | 'SURVEY_PAIRS_CHANGED' | 'SURVEY_EXTENDED' | 'SURVEY_REMINDED' | 'SURVEY_CLOSED' | 'SURVEY_RELEASED' | 'SURVEY_EXPORTED' | 'SURVEY_RESTORED' | 'SURVEY_DELETED' | 'PROBATION_CONFIRM' | 'PROBATION_EXTEND' | 'PROBATION_TERMINATE' | 'PROBATION_NOT_APPLICABLE';
    actionDescription: string; // Human readable description

    // Changes
    changes: IFieldChange[];
    previousState?: Record<string, any>; // Full snapshot before change
    newState?: Record<string, any>; // Full snapshot after change

    // User who made the change
    userId: mongoose.Types.ObjectId;
    userName: string;
    userEmail: string;
    userRole?: string;

    // Request metadata
    ipAddress?: string;
    userAgent?: string;
    requestMethod?: string;
    requestUrl?: string;

    // Additional context
    metadata?: {
        projectId?: mongoose.Types.ObjectId;
        projectName?: string;
        clientId?: mongoose.Types.ObjectId;
        clientName?: string;
        taskId?: mongoose.Types.ObjectId;
        relatedEntities?: Array<{
            type: string;
            id: mongoose.Types.ObjectId;
            name?: string;
        }>;
        notes?: string;
        reason?: string; // e.g., reason for status change
        clonedFrom?: mongoose.Types.ObjectId;
        clonedFromProject?: string;
    };

    // Timestamps
    createdAt: Date;
}

const FieldChangeSchema = new Schema<IFieldChange>({
    field: { type: String, required: true },
    fieldLabel: String,
    previousValue: Schema.Types.Mixed,
    newValue: Schema.Types.Mixed,
    changeType: { type: String, enum: ['added', 'modified', 'removed'], required: true }
}, { _id: false });

const AuditLogSchema = new Schema<IAuditLog>({
    entityType: {
        type: String,
        required: true,
        enum: ['task', 'project', 'employee', 'leave', 'client', 'error', 'timesheet', 'inventory', 'other']
        // index: true - Covered by compound index below
    },
    entityId: {
        type: Schema.Types.ObjectId,
        required: true
        // index: true - Covered by compound index below
    },
    entityName: String,

    action: {
        type: String,
        required: true,
        enum: ['CREATE', 'UPDATE', 'DELETE', 'STATUS_CHANGE', 'ASSIGNMENT', 'CLOCK_IN', 'CLOCK_OUT', 'RESTORE', 'ARCHIVE', 'COMMENT', 'ERROR_ADDED', 'ERROR_REMOVED', 'QC_REVIEW_STARTED', 'ERROR_RECTIFIED', 'RECTIFICATION_VERIFIED', 'QC_CLEARED', 'TASK_REOPENED', 'EMAIL_LINKED', 'EMAIL_UPDATE_DELETED', 'STAGE_CHANGE', 'TASK_ACKNOWLEDGED', 'ACTUAL_HOURS_LOGGED', 'ACTUAL_HOURS_UPDATED', 'CATEGORY_ADDED_BY_EMPLOYEE', 'PROJECT_LINKED', 'PROJECT_UNLINKED', 'PII_REVEAL', 'DOCUMENT_DOWNLOAD', 'LETTER_ISSUED', 'POLICY_PUBLISHED', 'TASK_REVIEW_SUBMITTED', 'TASK_REVIEW_FORM_EDITED', 'TASK_REVIEW_SUPERSEDED', 'COMPLETED_TASK_OVERRIDE_EDIT', 'CLIENT_REVIEW_FORM_TOGGLED', 'SURVEY_ACCESS_CHANGED', 'SURVEY_TEMPLATE_SAVED', 'SURVEY_LAUNCHED', 'SURVEY_PAIRS_CHANGED', 'SURVEY_EXTENDED', 'SURVEY_REMINDED', 'SURVEY_CLOSED', 'SURVEY_RELEASED', 'SURVEY_EXPORTED', 'SURVEY_RESTORED', 'SURVEY_DELETED', 'PROBATION_CONFIRM', 'PROBATION_EXTEND', 'PROBATION_TERMINATE', 'PROBATION_NOT_APPLICABLE']
        // index: true - Covered by compound index below
    },
    actionDescription: { type: String, required: true },

    changes: [FieldChangeSchema],
    previousState: Schema.Types.Mixed,
    newState: Schema.Types.Mixed,

    userId: { type: Schema.Types.ObjectId, required: false, ref: 'Employee' }, // Covered by compound index
    userName: { type: String, required: true },
    userEmail: { type: String, required: true },
    userRole: String,

    ipAddress: String,
    userAgent: String,
    requestMethod: String,
    requestUrl: String,

    metadata: {
        projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
        projectName: String,
        clientId: { type: Schema.Types.ObjectId, ref: 'client' },
        clientName: String,
        taskId: { type: Schema.Types.ObjectId, ref: 'Task' },
        relatedEntities: [{
            type: String,
            id: Schema.Types.ObjectId,
            name: String
        }],
        notes: String,
        reason: String,
        clonedFrom: Schema.Types.ObjectId,
        clonedFromProject: String
    },

    createdAt: { type: Date, default: Date.now } // Covered by compound indexes and TTL index
}, {
    timestamps: false, // We only need createdAt, not updatedAt
    collection: 'auditlogs'
});

// Compound indexes for common queries
AuditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
AuditLogSchema.index({ userId: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ 'metadata.projectId': 1, createdAt: -1 });
AuditLogSchema.index({ 'metadata.taskId': 1, createdAt: -1 });
AuditLogSchema.index({ entityId: 1, createdAt: -1 }); // ✅ Fast per-task/entity history lookup
AuditLogSchema.index({ 'changes.field': 1, createdAt: -1 }); // ✅ Fast search by specific field change

// Auto-cleanup: Keep only last 6 months of logs
AuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 15552000 }); // 180 days

// ✅ FIXED: Clear cached model to ensure schema changes (like userId optional) are applied
const MODEL_NAME = 'AuditLog';
if (mongoose.models[MODEL_NAME]) {
    delete mongoose.models[MODEL_NAME];
}

export const AuditLog = mongoose.model<IAuditLog>(MODEL_NAME, AuditLogSchema);
