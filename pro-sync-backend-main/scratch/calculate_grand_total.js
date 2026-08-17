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
        
        const empHours = {};
        let grandTotal = 0;
        
        tasks.forEach(t => {
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE) {
                        const total = (wl.hours || 0) + (wl.qcHours || 0);
                        if (total > 0) {
                            empHours[emp.name] = (empHours[emp.name] || 0) + total;
                            grandTotal += total;
                        }
                    }
                });
            });
        });
        
        console.log(`=== Employee Summary for ${TARGET_DATE} ===`);
        console.log("Number of employees with logs:", Object.keys(empHours).length);
        console.log("Grand total of all logs:", grandTotal);
        
        Object.entries(empHours).sort((a,b)=>b[1]-a[1]).forEach(([name, hours], idx) => {
            console.log(`  ${idx+1}. ${name}: ${hours} hrs`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
