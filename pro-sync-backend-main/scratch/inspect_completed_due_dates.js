const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        console.log("Connecting to:", MONGO_URI);
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        console.log("Fetching some completed tasks...");
        const tasks = await Task.find({ draftingStatus: { $in: ["Completed", "Delivered"] } }).limit(20).lean();
        
        console.log(`Found ${tasks.length} completed tasks.`);
        tasks.forEach(task => {
            console.log("\n--- Task ID:", task._id, "---");
            console.log("Project Number:", task.project?.projectNumber);
            console.log("Project Name:", task.project?.projectName);
            console.log("assignedDate:", task.assignedDate ? task.assignedDate.toISOString() : null);
            console.log("dueDateByClient:", task.dueDateByClient ? task.dueDateByClient.toISOString() : null);
            console.log("dueDate:", task.dueDate ? task.dueDate.toISOString() : null);
            console.log("taskDeliveryDate:", task.taskDeliveryDate ? task.taskDeliveryDate.toISOString() : null);
            console.log("completedAt:", task.completedAt ? task.completedAt.toISOString() : null);
        });
        
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
