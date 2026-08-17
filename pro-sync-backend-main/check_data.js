
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

// Minimal Schema Definitions to avoid "Unknown Schema" errors if strict
const projectSchema = new mongoose.Schema({}, { strict: false });
const employeeSchema = new mongoose.Schema({}, { strict: false });
const taskSchema = new mongoose.Schema({
    project: projectSchema,
    employee: [employeeSchema]
}, { strict: false });

const Task = mongoose.model('Task', taskSchema);

async function check() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/prosync');
        console.log("Connected.");

        // Fetch 5 tasks
        const tasks = await Task.find({ isDeleted: false }).limit(5).lean();
        console.log(`Fetched ${tasks.length} tasks.`);

        tasks.forEach((t, i) => {
            console.log(`\n--- Task ${i + 1} ---`);
            console.log("ID:", t._id);
            console.log("Assigned Date:", t.assignedDate);
            console.log("Project Field Type:", typeof t.project);
            console.log("Project Content:", JSON.stringify(t.project, null, 2));
            console.log("Client Name Access:", t.project?.clientName);
            console.log("Employee Array Length:", t.employee?.length);
            if (t.employee?.length) {
                console.log("First Employee WorkLogs:", JSON.stringify(t.employee[0].workLogs, null, 2));
            }
        });

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}
check();
