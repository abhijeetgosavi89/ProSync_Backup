const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function migrate() {
    console.log("🚀 Starting completion date backfill migration...");
    
    try {
        await mongoose.connect(MONGO_URI);
        console.log("✅ Connected to MongoDB.");

        const taskSchema = new mongoose.Schema({}, { strict: false });
        const Task = mongoose.model('Task', taskSchema);

        // Find completed tasks that don't have completedAt yet
        const tasks = await Task.find({
            $or: [
                { draftingStatus: { $in: ["Completed", "Delivered"] } },
                { isTaskDelivered: true }
            ]
        });

        console.log(`🔍 Found ${tasks.length} completed tasks. Checking history for accurate completion dates...`);

        let updatedCount = 0;
        let alreadyCorrectCount = 0;

        for (const task of tasks) {
            let earliestCompletion = null;

            // Search taskUpdates for the first "completion" or "delivered" update
            if (task.taskUpdates && Array.isArray(task.taskUpdates)) {
                const completionUpdates = task.taskUpdates
                    .filter(upd => {
                        const typeMatch = upd.updateType && (upd.updateType === 'completion' || upd.updateType === 'delivered');
                        const noteMatch = upd.updateNote && (
                            upd.updateNote.toLowerCase().includes("complete") || 
                            upd.updateNote.toLowerCase().includes("delivered") ||
                            upd.updateNote.toLowerCase().includes("finish")
                        );
                        return typeMatch || noteMatch;
                    })
                    .sort((a, b) => new Date(a.updateDate || a.createdAt || a.receivedAt) - new Date(b.updateDate || b.createdAt || b.receivedAt));

                if (completionUpdates.length > 0) {
                    const firstUpd = completionUpdates[0];
                    earliestCompletion = firstUpd.updateDate || firstUpd.createdAt || firstUpd.receivedAt;
                }
            }

            // Fallback chain if no history found: taskDeliveryDate -> modifiedAt -> updatedAt -> assignedDate
            const finalDate = earliestCompletion || task.taskDeliveryDate || task.modifiedAt || task.updatedAt || task.assignedDate || task.createdAt;

            // Update if different or missing
            if (finalDate && (!task.completedAt || new Date(task.completedAt).getTime() !== new Date(finalDate).getTime())) {
                await Task.updateOne(
                    { _id: task._id },
                    { $set: { completedAt: finalDate } }
                );
                updatedCount++;
            } else {
                alreadyCorrectCount++;
            }

            if ((updatedCount + alreadyCorrectCount) % 100 === 0) {
                console.log(`⏳ Progress: ${updatedCount + alreadyCorrectCount}/${tasks.length} checked...`);
            }
        }

        console.log(`\n✨ Migration completed!`);
        console.log(`✅ Total tasks updated: ${updatedCount}`);
        console.log(`ℹ️ Tasks already correct: ${alreadyCorrectCount}`);

    } catch (error) {
        console.error("❌ Migration failed:", error);
    } finally {
        await mongoose.disconnect();
        console.log("🔌 Disconnected from MongoDB.");
        process.exit(0);
    }
}

migrate();
