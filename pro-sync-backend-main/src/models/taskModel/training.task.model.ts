import mongoose, { Document, Schema } from "mongoose";

interface IWorkLog extends Document {
    date: Date;
    hours: number;
}

interface IEmployee extends Document {
    _id: mongoose.Types.ObjectId;
    initial: string;
    color: string;
    workType: string,
    workLogs: IWorkLog[];
}

interface ITask extends Document {
    assignedDate: Date,
    taskStatus: string,
    clientId: mongoose.Types.ObjectId;
    clientName: string;
    recordOwnerId: mongoose.Types.ObjectId,
    recordOwnerName: string;
    projectId: mongoose.Types.ObjectId;
    projectName: string;
    employee: IEmployee[];
    draftingHours: number;
    createdAt: Date;
    modifiedAt: Date;
    modifiedBy: string;
    status: string;
    isDeleted: boolean;
}

const workLogSchema = new Schema<IWorkLog>({
    date: { type: Date, required: true },
    hours: { type: Number, required: true },
});

const employeeSchema = new Schema<IEmployee>({
    _id: { type: Schema.Types.ObjectId, required: true },
    initial: { type: String, required: true },
    color: { type: String, required: true },
    workType: { type: String, required: true },
    workLogs: [workLogSchema],
});

const taskSchema = new Schema<ITask>({
    assignedDate: { type: Date, required: true, default: Date.now },
    taskStatus: { type: String, require: true, default: "In Progress" },
    clientId: { type: Schema.Types.ObjectId, required: true },
    clientName: { type: String, required: true },
    projectId: { type: Schema.Types.ObjectId, required: true },
    projectName: { type: String, required: true },
    recordOwnerId: { type: Schema.Types.ObjectId, required: true },
    recordOwnerName: { type: String, required: true },
    employee: { type: [employeeSchema], required: true },
    draftingHours: { type: Number, required: true },
    createdAt: { type: Date, required: true, default: Date.now },
    modifiedAt: { type: Date, required: true, default: Date.now },
    modifiedBy: { type: String, required: false, default: "system" },
    status: { type: String, required: true, default: 'false' },
    isDeleted: { type: Boolean, default: false },
});

const TrainingTask = mongoose.model<ITask>('TrainingTask', taskSchema);
export default TrainingTask;
