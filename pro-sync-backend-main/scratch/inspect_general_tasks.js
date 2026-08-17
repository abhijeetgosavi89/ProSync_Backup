const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== All Tasks for Client: General ===");
        const tasks = await Task.find({ 'project.clientName': 'General' }).lean();
        tasks.forEach(t => {
            console.log(`- ProjectName: ${t.project?.projectName}, ProjectNumber: ${t.project?.projectNumber}, ProjectType: ${t.project?.projectType}, TaskType: ${t.taskType}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
