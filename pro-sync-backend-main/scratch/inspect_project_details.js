const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        const clientsToInspect = ['General', 'TED', 'SHA', 'TSA', '2BN'];
        
        for (const cl of clientsToInspect) {
            console.log(`\n=== Projects for Client: ${cl} ===`);
            const tasks = await Task.find({ 'project.clientName': cl }).lean();
            const projMap = {};
            tasks.forEach(t => {
                const projName = t.project?.projectName;
                const projNum = t.project?.projectNumber;
                const scheduleType = t.scheduleType;
                const projType = t.project?.projectType;
                const key = `${projName} (Number: ${projNum}, ScheduleType: ${scheduleType}, ProjectType: ${projType})`;
                
                let hrs = 0;
                (t.employee || []).forEach(emp => {
                    (emp.workLogs || []).forEach(wl => {
                        hrs += (wl.hours || 0) + (wl.qcHours || 0);
                    });
                });
                
                projMap[key] = (projMap[key] || 0) + hrs;
            });
            
            Object.entries(projMap).forEach(([proj, hrs]) => {
                if (hrs > 0) {
                    console.log(`- ${proj}: ${hrs.toFixed(1)} hrs`);
                }
            });
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
