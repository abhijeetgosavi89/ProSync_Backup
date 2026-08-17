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
        const Team = mongoose.model('teams', new mongoose.Schema({}, { strict: false }));
        
        const teams = await Team.find({}).lean();
        const teamMap = {};
        teams.forEach(t => teamMap[t._id.toString()] = t.name);

        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(TARGET_DATE, IST).startOf('day').toDate(),
                $lte: moment.tz(TARGET_DATE, IST).endOf('day').toDate()
            }
        }).lean();
        
        console.log(`=== Precise Breakdown of Logs on ${TARGET_DATE} ===\n`);
        
        const logs = [];
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const projName = t.project?.projectName || 'Unknown';
            const projNum = t.project?.projectNumber || 'Unknown';
            const projType = t.project?.projectType || 'Unknown';
            const taskType = t.taskType || 'Unknown';
            const scheduleType = t.scheduleType || 'Unknown';
            const taskTeams = (t.teams || []).map(id => teamMap[id.toString()] || id.toString()).join(', ');
            
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE) {
                        const h = wl.hours || 0;
                        const q = wl.qcHours || 0;
                        const total = h + q;
                        if (total > 0) {
                            logs.push({
                                employee: emp.name,
                                client,
                                project: projName,
                                projectNumber: projNum,
                                projectType: projType,
                                taskType,
                                scheduleType,
                                teams: taskTeams,
                                drafting: h,
                                qc: q,
                                total
                            });
                        }
                    }
                });
            });
        });
        
        // Sort by total hours desc
        logs.sort((a, b) => b.total - a.total);
        
        logs.forEach((log, index) => {
            console.log(`${index+1}. [${log.client}] ${log.employee} | Proj: ${log.project} (${log.projectNumber}) | Teams: ${log.teams} | Type: ${log.projectType} / ${log.taskType} / ${log.scheduleType} | Hours: ${log.total} (D: ${log.drafting}, Q: ${log.qc})`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
