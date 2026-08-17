const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== Grouping Logged Hours by Client ===");
        const tasks = await Task.find({ 'employee.workLogs.0': { $exists: true } }).lean();
        
        const clientHours = {};
        const projectHours = {};
        
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const project = t.project?.projectName || 'Unknown';
            const pNum = t.project?.projectNumber || 'Unknown';
            
            let totalHrs = 0;
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    totalHrs += (wl.hours || 0) + (wl.qcHours || 0);
                });
            });
            
            if (totalHrs > 0) {
                clientHours[client] = (clientHours[client] || 0) + totalHrs;
                const projKey = `${client} | ${project} (${pNum})`;
                projectHours[projKey] = (projectHours[projKey] || 0) + totalHrs;
            }
        });
        
        console.log("Client Hours:", clientHours);
        
        console.log("\n=== Project Hours (Top 30 sorted by hours) ===");
        const sortedProjects = Object.entries(projectHours)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 30);
            
        sortedProjects.forEach(([proj, hrs]) => {
            console.log(`- ${proj}: ${hrs.toFixed(1)} hrs`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
