import mongoose, { Document, Schema } from "mongoose";

interface IWorkLog extends Document {
    date: Date;
    hours: number;
}

interface IEmployee extends Document {
    _id: mongoose.Types.ObjectId;
    initial: string;
    color: string;
    workType: string;
    workLogs: IWorkLog[];
}

interface ITask extends Document {
    assignedDate: Date;
    projectName: string,
    clientId: mongoose.Types.ObjectId;
    clientName: string;
    draftingStatus: string;
    employee: IEmployee[];
    draftingHours: number;
    recordOwnerName:string,
    recordOwnerId:mongoose.Types.ObjectId,
    createdAt: Date;
    modifiedAt: Date;
    modifiedBy: string;
    status: string;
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
    clientId: { type: Schema.Types.ObjectId, required: true },
    clientName: { type: String, required: true },
    projectName: { type: String, required: true },
    assignedDate: { type: Date, required: true, default: Date.now },
    draftingStatus: { type: String, required: true },
    employee: { type: [employeeSchema], required: true },
    draftingHours: { type: Number, required: true },
    recordOwnerName: { type: String, required: true },
    recordOwnerId: { type: Schema.Types.ObjectId, required: true },
    createdAt: { type: Date, required: true, default: Date.now },
    modifiedAt: { type: Date, required: true, default: Date.now },
    modifiedBy: { type: String, required: false,default:"sytem" },
});

const DevelopementTask = mongoose.model<ITask>('DevelopmentTask', taskSchema);
export default DevelopementTask;
