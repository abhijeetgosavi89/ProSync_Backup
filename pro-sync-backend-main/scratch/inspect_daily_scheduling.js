const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        const Leave = mongoose.model('leaves', new mongoose.Schema({}, { strict: false }));
        const Client = mongoose.model('clients', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== Clients ===");
        const clients = await Task.distinct('project.clientName');
        console.log("Distinct Clients count:", clients.length);
        console.log("Clients:", clients);

        console.log("\n=== 2bn Projects/Tasks ===");
        const twoBnTasks = await Task.find({
            $or: [
                { 'project.projectName': { $regex: /2bn|2BN/i } },
                { 'project.clientName': { $regex: /2bn|2BN/i } },
                { 'project.projectNumber': { $regex: /2bn|2BN/i } }
            ]
        }).limit(5).lean();
        console.log("Found 2bn tasks count:", await Task.countDocuments({
            $or: [
                { 'project.projectName': { $regex: /2bn|2BN/i } },
                { 'project.clientName': { $regex: /2bn|2BN/i } },
                { 'project.projectNumber': { $regex: /2bn|2BN/i } }
            ]
        }));
        twoBnTasks.forEach(t => {
            console.log(`- Project: ${t.project?.projectName}, Client: ${t.project?.clientName}, Number: ${t.project?.projectNumber}`);
        });

        console.log("\n=== PM / General Tasks ===");
        const pmTasks = await Task.find({
            $or: [
                { 'project.projectName': { $regex: /PM|General/i } },
                { 'project.projectNumber': { $regex: /PM|General/i } },
                { 'taskType': { $regex: /PM|General/i } }
            ]
        }).limit(5).lean();
        console.log("PM Tasks count:", await Task.countDocuments({
            $or: [
                { 'project.projectName': { $regex: /PM|General/i } },
                { 'project.projectNumber': { $regex: /PM|General/i } },
                { 'taskType': { $regex: /PM|General/i } }
            ]
        }));
        pmTasks.forEach(t => {
            console.log(`- Project: ${t.project?.projectName}, Client: ${t.project?.clientName}, Number: ${t.project?.projectNumber}, TaskType: ${t.taskType}, ScheduleType: ${t.scheduleType}`);
        });

        console.log("\n=== Distinct Schedule/Project Types ===");
        console.log("Distinct scheduleType:", await Task.distinct('scheduleType'));
        console.log("Distinct projectType:", await Task.distinct('project.projectType'));
        console.log("Distinct taskType:", await Task.distinct('taskType'));

        console.log("\n=== Leaves ===");
        const leaveTypes = await Leave.distinct('type');
        console.log("Leave types:", leaveTypes);
        const emergencyLeaves = await Leave.find({}).limit(3).lean();
        console.log("Sample leaves:", emergencyLeaves);

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
