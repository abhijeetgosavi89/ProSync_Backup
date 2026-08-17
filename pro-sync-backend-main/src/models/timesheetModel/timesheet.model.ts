import mongoose, { Schema, Document } from 'mongoose';

/**
 * ⏰ TimeSheet Model - Track employee office hours (Clock-in/Clock-out)
 * 
 * This is SEPARATE from task-based hours:
 * - Task hours = Time logged on specific tasks
 * - TimeSheet hours = Actual office presence hours
 */

export interface ITimeEntry {
    clockIn: Date;
    clockOut?: Date;
    duration?: number; // In minutes
    type: 'regular' | 'overtime' | 'break';
    notes?: string;
    autoClocked: boolean; // True if system auto-clocked, false if manual
    location?: {
        latitude?: number;
        longitude?: number;
        address?: string;
    };
}

export interface ITimeSheet extends Document {
    employeeId: mongoose.Types.ObjectId;
    employeeName: string;

    // Date for this timesheet (one per employee per day)
    date: Date;

    // Multiple entries per day (for breaks, etc.)
    entries: ITimeEntry[];

    // Daily summaries
    totalMinutes: number; // Total worked minutes
    totalBreakMinutes: number;
    regularMinutes: number;
    overtimeMinutes: number;

    // Status
    status: 'active' | 'completed' | 'pending_approval' | 'approved' | 'rejected';
    currentlyClocked: boolean; // Is employee currently clocked in?

    // Approval
    approvedBy?: mongoose.Types.ObjectId;
    approvedAt?: Date;
    approvalNotes?: string;

    // Flags
    isLateArrival: boolean;
    isEarlyDeparture: boolean;
    hasOvertimeFlag: boolean;

    // Expected work hours (from employee settings)
    expectedMinutes: number; // Usually 480 (8 hours)

    createdAt: Date;
    updatedAt: Date;
}

const TimeEntrySchema = new Schema<ITimeEntry>({
    clockIn: { type: Date, required: true },
    clockOut: Date,
    duration: Number,
    type: { type: String, enum: ['regular', 'overtime', 'break'], default: 'regular' },
    notes: String,
    autoClocked: { type: Boolean, default: false },
    location: {
        latitude: Number,
        longitude: Number,
        address: String
    }
}, { _id: true });

const TimeSheetSchema = new Schema<ITimeSheet>({
    employeeId: { type: Schema.Types.ObjectId, required: true, ref: 'Employee', index: true },
    employeeName: { type: String, required: true },

    date: { type: Date, required: true, index: true },

    entries: [TimeEntrySchema],

    totalMinutes: { type: Number, default: 0 },
    totalBreakMinutes: { type: Number, default: 0 },
    regularMinutes: { type: Number, default: 0 },
    overtimeMinutes: { type: Number, default: 0 },

    status: {
        type: String,
        enum: ['active', 'completed', 'pending_approval', 'approved', 'rejected'],
        default: 'active'
    },
    currentlyClocked: { type: Boolean, default: false },

    approvedBy: { type: Schema.Types.ObjectId, ref: 'Employee' },
    approvedAt: Date,
    approvalNotes: String,

    isLateArrival: { type: Boolean, default: false },
    isEarlyDeparture: { type: Boolean, default: false },
    hasOvertimeFlag: { type: Boolean, default: false },

    expectedMinutes: { type: Number, default: 480 } // 8 hours default
}, {
    timestamps: true,
    collection: 'timesheets'
});

// Compound index for unique employee+date combinations
TimeSheetSchema.index({ employeeId: 1, date: 1 }, { unique: true });

// Pre-save middleware to calculate totals
TimeSheetSchema.pre('save', function (next) {
    let totalRegular = 0;
    let totalOvertime = 0;
    let totalBreak = 0;
    let isCurrentlyClocked = false;

    this.entries.forEach(entry => {
        if (entry.clockIn && entry.clockOut) {
            const duration = Math.floor((entry.clockOut.getTime() - entry.clockIn.getTime()) / (1000 * 60));
            entry.duration = duration;

            if (entry.type === 'regular') totalRegular += duration;
            else if (entry.type === 'overtime') totalOvertime += duration;
            else if (entry.type === 'break') totalBreak += duration;
        } else if (entry.clockIn && !entry.clockOut) {
            isCurrentlyClocked = true;
        }
    });

    this.regularMinutes = totalRegular;
    this.overtimeMinutes = totalOvertime;
    this.totalBreakMinutes = totalBreak;
    this.totalMinutes = totalRegular + totalOvertime;
    this.currentlyClocked = isCurrentlyClocked;

    // Check for overtime
    if (this.totalMinutes > this.expectedMinutes) {
        this.hasOvertimeFlag = true;
        this.overtimeMinutes = this.totalMinutes - this.expectedMinutes;
        this.regularMinutes = this.expectedMinutes;
    }

    next();
});

// Virtual for formatted hours
TimeSheetSchema.virtual('formattedTotalHours').get(function () {
    const hours = Math.floor(this.totalMinutes / 60);
    const minutes = this.totalMinutes % 60;
    return `${hours}h ${minutes}m`;
});

export const TimeSheet = mongoose.model<ITimeSheet>('TimeSheet', TimeSheetSchema);
