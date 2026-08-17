const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== Development Tasks ===");
        const devTasks = await Task.find({
            $or: [
                { 'project.projectName': { $regex: /development|dev\b/i } },
                { 'project.projectType': { $regex: /development|dev\b/i } }
            ]
        }).lean();
        console.log("Found dev tasks count:", devTasks.length);
        devTasks.forEach(t => {
            console.log(`- Client: ${t.project?.clientName}, Project: ${t.project?.projectName}, Number: ${t.project?.projectNumber}, ProjectType: ${t.project?.projectType}`);
        });

        console.log("\n=== Ideal / Meeting Tasks ===");
        const idealTasks = await Task.find({
            $or: [
                { 'project.projectName': { $regex: /ideal|meeting|discussion/i } }
            ]
        }).lean();
        console.log("Found ideal/meeting tasks count:", idealTasks.length);
        idealTasks.forEach(t => {
            console.log(`- Client: ${t.project?.clientName}, Project: ${t.project?.projectName}, Number: ${t.project?.projectNumber}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
