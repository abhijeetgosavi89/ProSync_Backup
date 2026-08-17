const mongoose = require('mongoose');
const dotenv = require('dotenv');
const moment = require('moment-timezone');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';
const TARGET_DATE = '2026-05-18';
const IST = 'Asia/Kolkata';

// Expected targets from the screenshot metrics
const TARGETS = {
    totalCH: 110.5,
    pmHrs: 62.5,
    trainingHrs: 65,
    devHrs: 21.5,
    shaTsaHrs: 64.5,
    total: 324
};

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        
        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(TARGET_DATE, IST).startOf('day').toDate(),
                $lte: moment.tz(TARGET_DATE, IST).endOf('day').toDate()
            }
        }).lean();
        
        // Collect all worklogs on this day grouped by employee name
        const empLogs = {};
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
                        const h = wl.hours || 0;
                        const q = wl.qcHours || 0;
                        const total = h + q;
                        if (total > 0) {
                            if (!empLogs[emp.name]) {
                                empLogs[emp.name] = [];
                            }
                            empLogs[emp.name].push({
                                client,
                                project: projName,
                                projectNumber: projNum,
                                projectType: projType,
                                taskType,
                                scheduleType,
                                total
                            });
                        }
                    }
                });
            });
        });
        
        const empNames = Object.keys(empLogs);
        console.log(`Found ${empNames.length} employees with logs:`, empNames);
        
        // We want to select 36 employees out of 41
        // That means we want to exclude exactly 5 employees.
        // Let's write a recursive function to try excluding 5 employees.
        const numToExclude = empNames.length - 36; // 41 - 36 = 5
        console.log(`Excluding ${numToExclude} employees to match 36 resources...\n`);
        
        const results = [];
        
        function helper(startIndex, excludedIndices) {
            if (excludedIndices.length === numToExclude) {
                // Evaluate this combination
                const activeNames = empNames.filter((_, idx) => !excludedIndices.includes(idx));
                const stats = evaluateActiveEmployees(activeNames, empLogs);
                if (stats.pmHrs === TARGETS.pmHrs &&
                    stats.trainingHrs === TARGETS.trainingHrs &&
                    stats.devHrs === TARGETS.devHrs &&
                    stats.shaTsaHrs === TARGETS.shaTsaHrs &&
                    stats.total === TARGETS.total &&
                    stats.totalCH === TARGETS.totalCH) {
                    results.push({
                        excluded: excludedIndices.map(idx => empNames[idx]),
                        active: activeNames,
                        stats
                    });
                }
                return;
            }
            
            for (let i = startIndex; i < empNames.length; i++) {
                excludedIndices.push(i);
                helper(i + 1, excludedIndices);
                excludedIndices.pop();
            }
        }
        
        helper(0, []);
        
        console.log(`Found ${results.length} matching combinations:\n`);
        results.forEach((r, idx) => {
            console.log(`Match ${idx+1}:`);
            console.log("  Excluded Employees:", r.excluded);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}

// Function to classify and sum logs for a given set of active employees
function evaluateActiveEmployees(activeNames, empLogs) {
    let totalCH = 0;
    let pmHrs = 0;
    let trainingHrs = 0;
    let devHrs = 0;
    let shaTsaHrs = 0;
    let idealHrs = 0;
    let total = 0;
    
    const activeSet = new Set(activeNames);
    
    for (const name of activeNames) {
        const logs = empLogs[name] || [];
        for (const log of logs) {
            const h = log.total;
            total += h;
            
            // Classification rules:
            // 1. PM Hours: Client is "2BN" OR (Client is "General" and ProjectName/Number is PM task)
            const isPMTask = log.client === '2BN' || (log.client === 'General' && log.project.toUpperCase() === 'PM');
            
            // 2. Training Hours: Client is "TED" OR project number starts with "TRAIN-" or contains "Training" OR project name/number matches training criteria
            // Wait, we need to find the exact rules! Let's define them based on general heuristic first:
            const isTraining = log.client === 'TED' || log.projectNumber.startsWith('TRAIN') || log.project.toUpperCase().includes('TRAINING');
            
            // 3. SHA / TSA: Client is "SHA" or "TSA"
            const isShaTsa = log.client === 'SHA' || log.client === 'TSA';
            
            // 4. Development: Internal Development tasks
            const isDev = log.project.toLowerCase().includes('development') || log.project.toLowerCase().includes('prosync testing');
            
            if (isPMTask) {
                pmHrs += h;
            } else if (isShaTsa) {
                shaTsaHrs += h;
            } else if (isTraining) {
                trainingHrs += h;
            } else if (isDev) {
                devHrs += h;
            } else {
                totalCH += h;
            }
        }
    }
    
    return { totalCH, pmHrs, trainingHrs, devHrs, shaTsaHrs, total };
}

run();
