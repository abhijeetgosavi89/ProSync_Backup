import mongoose, { Document, Schema } from "mongoose";

// Ticket Comment/Reply
interface ITicketComment {
    _id: mongoose.Types.ObjectId;
    text: string;
    userId: mongoose.Types.ObjectId;
    userName: string;
    userRole: string;
    isInternal: boolean; // Internal notes not visible to requester
    createdAt: Date;
}

// Ticket Attachment
interface ITicketAttachment {
    fileName: string;
    fileUrl: string;
    fileType: string;
    uploadedAt: Date;
}

// Ticket History Event
interface ITicketHistory {
    action: string;
    performedBy: mongoose.Types.ObjectId;
    performedByName?: string;
    details: string;
    timestamp: Date;
}

// Main Ticket Interface
export interface ITicket extends Document {
    ticketNumber: string;
    subject: string;
    description: string;

    // Classification
    category: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    status: 'open' | 'in-progress' | 'pending' | 'resolved' | 'closed';

    // Assignment
    requesterId: mongoose.Types.ObjectId;
    requesterName: string;
    requesterEmail?: string;
    requesterDepartment?: string;

    assigneeId?: mongoose.Types.ObjectId;
    assigneeName?: string;

    // AI Bot Context
    createdByBot: boolean;
    aiSuggestedCategory?: string;
    aiSuggestedSolution?: string;
    wasAiHelpful?: boolean;

    // Communication
    comments: ITicketComment[];
    attachments: ITicketAttachment[];
    history: ITicketHistory[]; // Added History

    // SLA Tracking
    dueDate?: Date;
    firstResponseAt?: Date;
    resolvedAt?: Date;
    closedAt?: Date;

    // Metadata
    createdAt: Date;
    updatedAt: Date;
}

// Comment Schema
const ticketCommentSchema = new Schema<ITicketComment>({
    text: { type: String, required: true, maxlength: 5000 },
    userId: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    isInternal: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, immutable: true }
});

// Attachment Schema
const ticketAttachmentSchema = new Schema<ITicketAttachment>({
    fileName: { type: String, required: true },
    fileUrl: { type: String, required: true },
    fileType: { type: String },
    uploadedAt: { type: Date, default: Date.now }
});

// History Schema
const ticketHistorySchema = new Schema<ITicketHistory>({
    action: { type: String, required: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    performedByName: { type: String },
    details: { type: String },
    timestamp: { type: Date, default: Date.now }
});

// Main Ticket Schema
const ticketSchema = new Schema<ITicket>({
    ticketNumber: { type: String, unique: true },
    subject: { type: String, required: true, maxlength: 200 },
    description: { type: String, required: true, maxlength: 10000 },

    category: { type: String, default: 'General' },
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'urgent'],
        default: 'medium'
    },
    status: {
        type: String,
        enum: ['open', 'in-progress', 'pending', 'resolved', 'closed'],
        default: 'open'
    },

    requesterId: { type: Schema.Types.ObjectId, ref: 'employees', required: true },
    requesterName: { type: String, required: true },
    requesterEmail: { type: String },
    requesterDepartment: { type: String },

    assigneeId: { type: Schema.Types.ObjectId, ref: 'employees' },
    assigneeName: { type: String },

    createdByBot: { type: Boolean, default: false },
    aiSuggestedCategory: { type: String },
    aiSuggestedSolution: { type: String },
    wasAiHelpful: { type: Boolean },

    comments: { type: [ticketCommentSchema], default: [] },
    attachments: { type: [ticketAttachmentSchema], default: [] },
    history: { type: [ticketHistorySchema], default: [] }, // Added History Schema

    dueDate: { type: Date },
    firstResponseAt: { type: Date },
    resolvedAt: { type: Date },
    closedAt: { type: Date },

    createdAt: { type: Date, default: Date.now, immutable: true },
    updatedAt: { type: Date, default: Date.now }
});

// Auto-generate ticket number before save
ticketSchema.pre('save', async function (next) {
    if (!this.ticketNumber) {
        const count = await mongoose.model('Ticket').countDocuments();
        this.ticketNumber = `TICK-${String(count + 1).padStart(4, '0')}`;
    }
    this.updatedAt = new Date();
    next();
});

// Index for efficient queries
// Removed duplicate indices to clear warning
ticketSchema.index({ assigneeId: 1 });
ticketSchema.index({ requesterId: 1 });
ticketSchema.index({ createdAt: -1 });

const Ticket = mongoose.model<ITicket>('Ticket', ticketSchema);
export default Ticket;
