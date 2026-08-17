const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== Grouping Logged Hours ===");
        const tasks = await Task.find({ 'employee.workLogs.0': { $exists: true } }).lean();
        
        const groupHours = {};
        
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const projName = t.project?.projectName || 'Unknown';
            const projType = t.project?.projectType || 'Unknown';
            const taskType = t.taskType || 'Unknown';
            
            let hrs = 0;
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    hrs += (wl.hours || 0) + (wl.qcHours || 0);
                });
            });
            
            if (hrs > 0) {
                const key = `${client} | ${projName} | ProjectType: ${projType} | TaskType: ${taskType}`;
                groupHours[key] = (groupHours[key] || 0) + hrs;
            }
        });
        
        console.log("Total unique combinations:", Object.keys(groupHours).length);
        
        // Sort by hours descending
        const sorted = Object.entries(groupHours)
            .sort((a, b) => b[1] - a[1]);
            
        // Log all combinations with hours > 0
        sorted.forEach(([key, hrs]) => {
            console.log(`- ${key}: ${hrs.toFixed(1)} hrs`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
