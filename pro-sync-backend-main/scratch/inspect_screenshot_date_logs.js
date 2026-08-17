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
        
        console.log(`=== Querying Work Logs for ${TARGET_DATE} ===`);
        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(TARGET_DATE, IST).startOf('day').toDate(),
                $lte: moment.tz(TARGET_DATE, IST).endOf('day').toDate()
            }
        }).lean();
        
        console.log(`Found ${tasks.length} tasks with logs on ${TARGET_DATE}\n`);
        
        let grandTotal = 0;
        const matches = [];
        
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const projName = t.project?.projectName || 'Unknown';
            const projType = t.project?.projectType || 'Unknown';
            const taskType = t.taskType || 'Unknown';
            
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE) {
                        const h = wl.hours || 0;
                        const q = wl.qcHours || 0;
                        const total = h + q;
                        grandTotal += total;
                        matches.push({
                            employee: emp.name,
                            client,
                            project: projName,
                            projectType: projType,
                            taskType: taskType,
                            hours: h,
                            qcHours: q,
                            total
                        });
                    }
                });
            });
        });
        
        console.log("Grand Total logged hours on this day:", grandTotal);
        
        // Print all matches sorted by Client then Employee
        matches.sort((a, b) => a.client.localeCompare(b.client) || a.employee.localeCompare(b.employee));
        matches.forEach(m => {
            console.log(`- [${m.client}] Employee: ${m.employee} | Project: ${m.project} (Type: ${m.projectType}, TaskType: ${m.taskType}) | Drafting: ${m.hours}, QC: ${m.qcHours}, Total: ${m.total}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
