import mongoose, { Document, Schema } from "mongoose";

interface IWorkLog extends Document {
    date: Date;
    hours: number;
}

interface IEmployee extends Document {
    _id: mongoose.Types.ObjectId;
    name?: string;
    firstName?: string;
    lastName?: string;
    initial: string;
    color: string;
    workType: string;
    workLogs: IWorkLog[];
}

interface ITask extends Document {
    projectId: mongoose.Types.ObjectId;
    projectName: string;
    taskName: string;
    assignedDate: Date;
    taskStatus: string;
    employee: IEmployee[];
    draftingHours: number;
    recordOwnerId: mongoose.Types.ObjectId;
    recordOwnerName: string;
    createdAt: Date;
    modifiedAt: Date;
    modifiedBy: string;
    // System Admin additions (all optional; older IT tasks simply don't have them)
    category?: string;
    subCategory?: string;
    subTasks?: any[];
    linkedTo?: { kind: "office" | "client"; clientId?: mongoose.Types.ObjectId | null; clientName?: string };
    priority?: string;
    dueDate?: Date | null;
    description?: string;
    version?: number | null;
    sourcePostId?: mongoose.Types.ObjectId | null;
    completedAt?: Date | null;
}

const workLogSchema = new Schema<IWorkLog>({
    date: { type: Date, required: true },
    hours: { type: Number, required: true },
});

const employeeSchema = new Schema<IEmployee>({
    _id: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: false },
    firstName: { type: String, required: false },
    lastName: { type: String, required: false },
    initial: { type: String, required: true },
    color: { type: String, required: true },
    workType: { type: String, required: true },
    workLogs: [workLogSchema],
});

/** Checklist item inside a System Admin task. */
const itSubTaskSchema = new Schema({
    title: { type: String, required: true, trim: true, maxlength: 300 },
    category: { type: String, default: "" },
    subCategory: { type: String, default: "" },
    assigneeId: { type: Schema.Types.ObjectId, ref: "employees", default: null },
    assigneeName: { type: String, default: "" },
    status: { type: String, enum: ["Open", "In Progress", "Done"], default: "Open" },
    due: { type: Date, default: null },
    hours: { type: Number, default: 0, min: 0 },
    doneAt: { type: Date, default: null },
}, { _id: true });

const itTaskSchema = new Schema<ITask>({
    projectId: { type: Schema.Types.ObjectId, required: true, ref: "ITProject" },
    projectName: { type: String, required: true },
    taskName: { type: String, required: true },
    assignedDate: { type: Date, required: true, default: Date.now },
    taskStatus: { type: String, required: true, default: "Not Started" },
    employee: { type: [employeeSchema], required: true },
    draftingHours: { type: Number, required: true, default: 0 },
    recordOwnerId: { type: Schema.Types.ObjectId, required: true, ref: "employees" },
    recordOwnerName: { type: String, required: true },
    createdAt: { type: Date, required: true, default: Date.now },
    modifiedAt: { type: Date, required: true, default: Date.now },
    modifiedBy: { type: String, required: false, default: "system" },
    // ── System Admin (optional) ──
    category: { type: String, default: undefined },
    subCategory: { type: String, default: undefined },
    subTasks: { type: [itSubTaskSchema], default: undefined },
    linkedTo: {
        type: new Schema({
            kind: { type: String, enum: ["office", "client"], default: "office" },
            clientId: { type: Schema.Types.ObjectId, ref: "clients", default: null },
            clientName: { type: String, default: "" },
        }, { _id: false }),
        default: undefined,
    },
    priority: { type: String, default: undefined },
    dueDate: { type: Date, default: undefined },
    description: { type: String, default: undefined, maxlength: 5000 },
    version: { type: Number, default: undefined },            // v1, v2… when the task is a version of a tracked suggestion
    sourcePostId: { type: Schema.Types.ObjectId, ref: "ForumPost", default: undefined },
    completedAt: { type: Date, default: undefined },
});
itTaskSchema.index({ sourcePostId: 1, version: 1 }, { sparse: true });
itTaskSchema.index({ projectId: 1, version: 1 });

const ITTask = mongoose.model<ITask>('ITTask', itTaskSchema);
export default ITTask;
