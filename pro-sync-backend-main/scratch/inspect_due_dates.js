const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        console.log("Fetching active tasks with draftingStatus: In Progress...");
        const tasks = await Task.find({ draftingStatus: "In Progress" }).limit(5).lean();
        
        tasks.forEach(task => {
            console.log("\n--- Task ID:", task._id, "---");
            console.log("Project Number:", task.project?.projectNumber);
            console.log("Project Name:", task.project?.projectName);
            console.log("dueDateByClient:", task.dueDateByClient, typeof task.dueDateByClient);
            console.log("dueDate:", task.dueDate, typeof task.dueDate);
            console.log("assignedDate:", task.assignedDate, typeof task.assignedDate);
        });
        
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
