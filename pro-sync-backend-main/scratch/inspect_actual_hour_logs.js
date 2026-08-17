const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== Querying actualHourLogs Categories ===");
        const tasks = await Task.find({ 'actualHourLogs.0': { $exists: true } }).lean();
        console.log("Found tasks with actualHourLogs:", tasks.length);
        
        const categories = {};
        tasks.forEach(t => {
            (t.actualHourLogs || []).forEach(log => {
                const cat = log.category;
                categories[cat] = (categories[cat] || 0) + (log.hours || 0);
            });
        });
        
        console.log("Categories and Total Hours:", categories);

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
