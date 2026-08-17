const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function checkTask() {
    try {
        await mongoose.connect(MONGO_URI);
        const taskSchema = new mongoose.Schema({}, { strict: false });
        const Task = mongoose.model('Task', taskSchema);

        const task = await Task.findOne({ "project.projectNumber": "CD27-00004" }).lean();
        if (!task) {
            console.log("❌ Task not found.");
            return;
        }

        console.log("--- Task Details ---");
        console.log("ID:", task._id);
        console.log("Status:", task.draftingStatus);
        console.log("Assigned Date:", task.assignedDate);
        console.log("Due Date (Client):", task.dueDateByClient);
        console.log("Due Date (Internal):", task.dueDate);
        console.log("Completed At (New Field):", task.completedAt);
        console.log("Task Delivery Date:", task.taskDeliveryDate);
        console.log("Modified At:", task.modifiedAt);
        console.log("Updated At (Mongoose):", task.updatedAt);
        console.log("Created At:", task.createdAt);
        
        if (task.taskUpdates) {
            console.log("\n--- Task Updates (Status Changes) ---");
            task.taskUpdates.forEach((upd, i) => {
                if (upd.updateNote && (upd.updateNote.includes("Complete") || upd.updateNote.includes("Status"))) {
                    console.log(`Update ${i}: ${upd.updateDate} - ${upd.updateNote}`);
                }
            });
        }

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}
checkTask();
