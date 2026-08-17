const mongoose = require('mongoose');
const dotenv = require('dotenv');
const moment = require('moment-timezone');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';
const TARGET_DATE = '2026-05-18';
const IST = 'Asia/Kolkata';

// Targets from screenshot
const TARGET_CH = 110.5;
const TARGET_PM = 62.5;
const TARGET_TRAIN = 65.0;
const TARGET_DEV = 21.5;
const TARGET_SHATSA = 64.5;
const TARGET_TOTAL = 324.0;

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
        
        // Build list of raw entries (grouped by project/client to reduce elements)
        const entries = [];
        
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
                            entries.push({
                                employee: emp.name,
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
        
        console.log(`Total raw entries: ${entries.length}`);
        
        // Let's pre-classify entries to make search faster and accurate
        // 1. PM: Client 2BN or PM task
        // 2. CH: Thermal System tasks where projectNumber doesn't start with TRAIN
        // We will search for assignments for the remaining entries!
        
        const searchEntries = [];
        let fixedCH = 0;
        let fixedPM = 0;
        
        entries.forEach(e => {
            const isPM = e.client === '2BN' || (e.client === 'General' && e.project.toUpperCase() === 'PM');
            const isNormalCH = e.client === 'Thermal System' && !e.projectNumber.startsWith('TRAIN');
            
            if (isPM) {
                fixedPM += e.hours;
            } else if (isNormalCH) {
                fixedCH += e.hours;
            } else {
                searchEntries.push(e);
            }
        });
        
        console.log(`Fixed PM: ${fixedPM} hrs (Target: ${TARGET_PM})`);
        console.log(`Fixed CH: ${fixedCH} hrs (Target: ${TARGET_CH})`);
        console.log(`Search entries: ${searchEntries.length}`);
        
        // We need to partition searchEntries into:
        // 'TRAIN' (adds to trainingHrs)
        // 'DEV' (adds to devHrs)
        // 'SHATSA' (adds to shaTsaHrs)
        // 'EXCLUDE' (does not add to active capacity or active categories)
        
        const categories = ['TRAIN', 'DEV', 'SHATSA', 'EXCLUDE'];
        const solutions = [];
        
        function solve(idx, currentTRAIN, currentDEV, currentSHATSA, assignment) {
            // Pruning
            if (currentTRAIN > TARGET_TRAIN) return;
            if (currentDEV > TARGET_DEV) return;
            if (currentSHATSA > TARGET_SHATSA) return;
            
            if (idx === searchEntries.length) {
                if (currentTRAIN === TARGET_TRAIN && currentDEV === TARGET_DEV && currentSHATSA === TARGET_SHATSA) {
                    solutions.push([...assignment]);
                }
                return;
            }
            
            const e = searchEntries[idx];
            for (const cat of categories) {
                assignment.push({ entry: e, cat });
                solve(
                    idx + 1,
                    cat === 'TRAIN' ? currentTRAIN + e.hours : currentTRAIN,
                    cat === 'DEV' ? currentDEV + e.hours : currentDEV,
                    cat === 'SHATSA' ? currentSHATSA + e.hours : currentSHATSA,
                    assignment
                );
                assignment.pop();
            }
        }
        
        solve(0, 0, 0, 0, []);
        
        console.log(`\nFound ${solutions.length} exact matching partitions!\n`);
        
        if (solutions.length > 0) {
            const sol = solutions[0];
            // Group by category and print
            const grouped = { TRAIN: [], DEV: [], SHATSA: [], EXCLUDE: [] };
            sol.forEach(item => {
                grouped[item.cat].push(item.entry);
            });
            
            for (const cat of categories) {
                console.log(`=== Category: ${cat} ===`);
                let sum = 0;
                grouped[cat].forEach(e => {
                    console.log(`  - [${e.hours} hrs] [${e.client}] ${e.employee} | Proj: ${e.project} (${e.projectNumber}) | Type: ${e.projectType}/${e.taskType}`);
                    sum += e.hours;
                });
                console.log(`  Total for ${cat}: ${sum} hrs\n`);
            }
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
