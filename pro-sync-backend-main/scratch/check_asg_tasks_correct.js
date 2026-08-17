const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function check() {
    try {
        await mongoose.connect(MONGO_URI);
        
        const empId = new mongoose.Types.ObjectId("68ef2524b1dd254953bc6314");
        const dateStr = "2026-05-29";

        // Query with real schemas
        const Task = mongoose.model('Task', new mongoose.Schema({}));
        const ITTask = mongoose.model('ITTask', new mongoose.Schema({}));

        console.log("=== ALL REGULAR TASKS WITH ASG ON MAY 29 ===");
        const regularTasks = await mongoose.connection.collection('tasks').find({
            "employee._id": empId
        }).toArray();

        for (const t of regularTasks) {
            const emp = t.employee.find(e => String(e._id) === String(empId));
            const hasLogToday = emp.workLogs?.some(log => log.date && new Date(log.date).toISOString().split('T')[0] === dateStr);
            if (hasLogToday) {
                console.log(`Regular Task: ${t.project?.projectName} - ${t.orderType} (ID: ${t._id})`);
                console.log("WorkLogs:", JSON.stringify(emp.workLogs, null, 2));
            }
        }

        console.log("\n=== ALL IT TASKS WITH ASG ON MAY 29 ===");
        const itTasks = await mongoose.connection.collection('ittasks').find({
            "employee._id": empId
        }).toArray();

        for (const t of itTasks) {
            const emp = t.employee.find(e => String(e._id) === String(empId));
            const hasLogToday = emp.workLogs?.some(log => log.date && new Date(log.date).toISOString().split('T')[0] === dateStr);
            if (hasLogToday) {
                console.log(`IT Task: ${t.projectName} - ${t.taskName} (ID: ${t._id})`);
                console.log("WorkLogs:", JSON.stringify(emp.workLogs, null, 2));
            }
        }

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}

check();
