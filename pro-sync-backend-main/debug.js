
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

// Define minimal Schemas to allow fetching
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
        console.log("Connected.");

        const count = await Task.countDocuments({ isDeleted: false });
        console.log("Active Tasks Count:", count);

        const oneTask = await Task.findOne({ isDeleted: false }).lean();
        if (oneTask) {
            console.log("Sample Task ID:", oneTask._id);
            console.log("Project Data:", JSON.stringify(oneTask.project, null, 2));
            console.log("Employee Data (First):", JSON.stringify(oneTask.employee?.[0], null, 2));
            if (oneTask.employee?.[0]?.workLogs) {
                console.log("WorkLog Sample:", oneTask.employee[0].workLogs[0]);
            }
        } else {
            console.log("No active tasks found.");
        }

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}
run();
