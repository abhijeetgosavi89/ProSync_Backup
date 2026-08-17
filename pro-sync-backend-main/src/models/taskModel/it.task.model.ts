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
});

const ITTask = mongoose.model<ITask>('ITTask', itTaskSchema);
export default ITTask;
