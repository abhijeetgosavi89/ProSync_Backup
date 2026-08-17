
const mongoose = require('mongoose');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config();

const projectSchema = new mongoose.Schema({}, { strict: false });
const employeeSchema = new mongoose.Schema({}, { strict: false });
const taskSchema = new mongoose.Schema({
    project: projectSchema,
    employee: [employeeSchema]
}, { strict: false });
const Task = mongoose.model('Task', taskSchema);

async function run() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/prosync');

        const tasks = await Task.find({ isDeleted: false }).limit(2).lean();

        const output = JSON.stringify(tasks, null, 2);
        fs.writeFileSync('c:/Users/StepronTech138/Videos/PROSync/v5/pro-sync-backend-main/task_dump.txt', output);

        console.log("Dump written to task_dump.txt");
    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}
run();
