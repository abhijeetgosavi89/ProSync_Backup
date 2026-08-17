const mongoose = require('mongoose');
const dotenv = require('dotenv');
const moment = require('moment-timezone');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';
const TARGET_DATE = '2026-05-15';
const IST = 'Asia/Kolkata';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        const Department = mongoose.model('departments', new mongoose.Schema({}, { strict: false }));

        const depts = await Department.find({}).lean();
        const deptMap = {};
        depts.forEach(d => { deptMap[d._id.toString()] = d.name; });

        const emps = await Employee.find({}).lean();
        const empMap = {};
        emps.forEach(e => { empMap[e._id.toString()] = e; });
        
        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(TARGET_DATE, IST).startOf('day').toDate(),
                $lte: moment.tz(TARGET_DATE, IST).endOf('day').toDate()
            }
        }).lean();
        
        console.log(`=== Employee Logs on ${TARGET_DATE} with Departments ===\n`);
        
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const projName = t.project?.projectName || 'Unknown';
            (t.employee || []).forEach(emp => {
                const empDoc = empMap[emp._id?.toString()];
                const deptName = empDoc?.departmentId ? (deptMap[empDoc.departmentId.toString()] || 'Unknown') : 'No Department';
                
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE) {
                        const total = (wl.hours || 0) + (wl.qcHours || 0);
                        if (total > 0) {
                            console.log(`- Employee: ${emp.name} | Dept: ${deptName} | Client: ${client} | Hours: ${total}`);
                        }
                    }
                });
            });
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
