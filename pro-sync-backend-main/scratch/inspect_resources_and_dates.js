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
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        const Team = mongoose.model('teams', new mongoose.Schema({}, { strict: false }));
        
        const teams = await Team.find({}).lean();
        const teamMap = {};
        teams.forEach(t => teamMap[t._id.toString()] = t.name);

        const allEmps = await Employee.find({ isDeleted: { $ne: true } }).lean();
        const empMap = {};
        allEmps.forEach(e => empMap[e.name] = e);

        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(TARGET_DATE, IST).startOf('day').toDate(),
                $lte: moment.tz(TARGET_DATE, IST).endOf('day').toDate()
            }
        }).lean();
        
        const empHours = {};
        
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const projName = t.project?.projectName || 'Unknown';
            const projNum = t.project?.projectNumber || 'Unknown';
            const projType = t.project?.projectType || 'Unknown';
            const taskType = t.taskType || 'Unknown';
            const scheduleType = t.scheduleType || 'Unknown';
            
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE) {
                        const total = (wl.hours || 0) + (wl.qcHours || 0);
                        if (total > 0) {
                            if (!empHours[emp.name]) {
                                empHours[emp.name] = {
                                    name: emp.name,
                                    workType: emp.workType,
                                    totalLogged: 0,
                                    logs: []
                                };
                            }
                            empHours[emp.name].totalLogged += total;
                            empHours[emp.name].logs.push({
                                client,
                                project: projName,
                                projectNumber: projNum,
                                projectType: projType,
                                taskType,
                                scheduleType,
                                hours: total
                            });
                        }
                    }
                });
            });
        });
        
        console.log(`=== Employees Logged Hours on ${TARGET_DATE} ===\n`);
        const sortedEmps = Object.values(empHours).sort((a, b) => b.totalLogged - a.totalLogged);
        
        console.log("Total resources with logs on this day:", sortedEmps.length);
        
        sortedEmps.forEach((e, idx) => {
            console.log(`\n${idx+1}. Employee: ${e.name} (${e.workType}) | Total Logged: ${e.totalLogged} hrs`);
            e.logs.forEach(l => {
                console.log(`   - Client: ${l.client} | Proj: ${l.project} (${l.projectNumber}) | Type: ${l.projectType}/${l.taskType}/${l.scheduleType} | Hours: ${l.hours}`);
            });
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
