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

        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(TARGET_DATE, IST).startOf('day').toDate(),
                $lte: moment.tz(TARGET_DATE, IST).endOf('day').toDate()
            }
        }).lean();
        
        const loggedEmpNames = new Set();
        tasks.forEach(t => {
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE && (wl.hours + wl.qcHours) > 0) {
                        loggedEmpNames.add(emp.name);
                    }
                });
            });
        });
        
        console.log("Logged employee names:", Array.from(loggedEmpNames));
        
        const emps = await Employee.find({
            isDeleted: { $ne: true }
        }).lean();
        
        console.log("\n=== Checking Logged Employees' Team memberships ===");
        let nonPMCount = 0;
        const pmEmps = [];
        const nonPmEmps = [];
        
        loggedEmpNames.forEach(name => {
            const match = emps.find(e => `${e.firstName} ${e.lastName}` === name);
            if (match) {
                const dept = match.department;
                // Let's check designation
                const isPM = (match.designation === 'Asst. Manager' || match.designation === 'Team Leader');
                // Or maybe PM is determined by designation or role?
                if (isPM) {
                    pmEmps.push(name);
                } else {
                    nonPmEmps.push(name);
                    nonPMCount++;
                }
            } else {
                console.log(`No match for logged employee name: ${name}`);
            }
        });
        
        console.log(`\nPM employees (designation Asst. Manager / Team Leader): ${pmEmps.length}`);
        console.log("PM Names:", pmEmps);
        
        console.log(`\nNon-PM employees: ${nonPMCount}`);
        console.log("Non-PM Names:", nonPmEmps);

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
