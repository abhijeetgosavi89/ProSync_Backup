const mongoose = require('mongoose');
const dotenv = require('dotenv');
const moment = require('moment-timezone');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';
const TARGET_DATE = '2026-05-18';
const IST = 'Asia/Kolkata';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(TARGET_DATE, IST).startOf('day').toDate(),
                $lte: moment.tz(TARGET_DATE, IST).endOf('day').toDate()
            }
        }).lean();
        
        console.log(`Aggregating hours for ${TARGET_DATE}...`);
        
        // Let's group hours by (Client, ProjectName, ProjectType)
        const groups = {};
        
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const proj = t.project?.projectName || 'Unknown';
            const pType = t.project?.projectType || 'Unknown';
            
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE) {
                        const total = (wl.hours || 0) + (wl.qcHours || 0);
                        if (total > 0) {
                            const key = `${client} | ${proj} | ${pType}`;
                            groups[key] = (groups[key] || 0) + total;
                        }
                    }
                });
            });
        });
        
        console.log("\n=== Hours Grouped by Project on 2026-05-18 ===");
        Object.entries(groups).forEach(([key, val]) => {
            console.log(`- ${key}: ${val} hrs`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
