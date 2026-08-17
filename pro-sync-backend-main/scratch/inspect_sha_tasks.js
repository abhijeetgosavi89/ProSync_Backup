const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        const shaTasks = await Task.find({ 'project.clientName': /SHA/i }).lean();
        console.log(`=== SHA Tasks count: ${shaTasks.length} ===\n`);
        
        shaTasks.forEach((t, i) => {
            console.log(`${i+1}. Project: ${t.project?.projectName} | Num: ${t.project?.projectNumber} | Status: ${t.draftingStatus}`);
            console.log(`   Assigned: ${t.assignedDate} | Completed: ${t.completedAt} | Delivery: ${t.taskDeliveryDate}`);
            
            // Check logs on May 15
            let may15Hrs = 0;
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const d = new Date(wl.date).toISOString().split('T')[0];
                    if (d === '2026-05-15') {
                        may15Hrs += (wl.hours || 0) + (wl.qcHours || 0);
                    }
                });
            });
            console.log(`   Hours logged on May 15: ${may15Hrs}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
