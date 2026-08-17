const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function check() {
    try {
        await mongoose.connect(MONGO_URI);
        
        const itTaskSchema = new mongoose.Schema({}, { strict: false });
        const ITTask = mongoose.model('ITTask', itTaskSchema);

        const taskSchema = new mongoose.Schema({}, { strict: false });
        const Task = mongoose.model('Task', taskSchema);

        const employeeSchema = new mongoose.Schema({}, { strict: false });
        const Employee = mongoose.model('employees', employeeSchema);

        console.log("=== TARGET IT TASK ===");
        const targetTask = await ITTask.findOne({ taskName: "Prosync Update" }).lean();
        console.log(JSON.stringify(targetTask, null, 2));

        console.log("\n=== ASG EMPLOYEE RECORD ===");
        const asg = await Employee.findById("68ef2524b1dd254953bc6314").lean();
        console.log("Initials:", asg.initials);
        // Find today's workLog in Employee record (May 29)
        const todayLog = asg.workLog?.find(log => {
            if (!log.date) return false;
            const d = new Date(log.date);
            return d.getUTCFullYear() === 2026 && d.getUTCMonth() === 4 && d.getUTCDate() === 29;
        });
        console.log("Today's WorkLog in Employee collection:", todayLog);

        console.log("\n=== ALL TASKS ASSIGNED TO ASG ON MAY 29 ===");
        const dateStr = "2026-05-29";
        
        const regularTasks = await Task.find({
            "employee._id": "68ef2524b1dd254953bc6314"
        }).lean();

        for (const t of regularTasks) {
            const matches = t.employee.find(e => String(e._id) === "68ef2524b1dd254953bc6314" && e.workLogs?.some(log => log.date && new Date(log.date).toISOString().split('T')[0] === dateStr));
            if (matches) {
                console.log(`Regular Task: ${t.project?.projectName} - ${t.orderType} (ID: ${t._id})`);
                console.log("WorkLogs:", JSON.stringify(matches.workLogs, null, 2));
            }
        }

        const itTasks = await ITTask.find({
            "employee._id": "68ef2524b1dd254953bc6314"
        }).lean();

        for (const t of itTasks) {
            const matches = t.employee.find(e => String(e._id) === "68ef2524b1dd254953bc6314" && e.workLogs?.some(log => log.date && new Date(log.date).toISOString().split('T')[0] === dateStr));
            if (matches) {
                console.log(`IT Task: ${t.projectName} - ${t.taskName} (ID: ${t._id})`);
                console.log("WorkLogs:", JSON.stringify(matches.workLogs, null, 2));
            }
        }

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}

check();
