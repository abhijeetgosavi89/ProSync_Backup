const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        const now = new Date();
        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);
        
        console.log("todayStart:", todayStart);
        
        const dueDateNormalizedExpr = { $ifNull: ["$dueDateByClient", "$dueDate"] };
        
        // Find tasks using countDocuments and the STRICT overdue match expression
        const matchStage = {
            draftingStatus: { $ne: "Completed" },
            $expr: {
                $and: [
                    { $eq: [ { $type: dueDateNormalizedExpr }, "date" ] }, // STRICT DATE CHECK!
                    { $lt: [ dueDateNormalizedExpr, todayStart ] }
                ]
            }
        };
        
        const count = await Task.countDocuments(matchStage);
        console.log("Strict Overdue Count:", count);
        
        const tasks = await Task.find(matchStage).limit(5).lean();
        tasks.forEach(task => {
            console.log("\n--- Task ID:", task._id, "---");
            console.log("Project Number:", task.project?.projectNumber);
            console.log("draftingStatus:", task.draftingStatus);
            console.log("dueDateByClient:", task.dueDateByClient, typeof task.dueDateByClient);
        });
        
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
