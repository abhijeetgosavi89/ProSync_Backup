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
        
        const projectSummary = {};
        
        tasks.forEach(t => {
            const client = t.project?.clientName || 'Unknown';
            const projName = t.project?.projectName || 'Unknown';
            const projNum = t.project?.projectNumber || 'Unknown';
            
            (t.employee || []).forEach(emp => {
                (emp.workLogs || []).forEach(wl => {
                    const wlDate = moment.tz(wl.date, IST).format('YYYY-MM-DD');
                    if (wlDate === TARGET_DATE) {
                        const total = (wl.hours || 0) + (wl.qcHours || 0);
                        if (total > 0) {
                            const key = `${client} | ${projName} (${projNum})`;
                            projectSummary[key] = (projectSummary[key] || 0) + total;
                        }
                    }
                });
            });
        });
        
        // Split projects into fixed and search projects
        const searchProjects = [];
        let fixedCH = 0;
        let fixedPM = 0;
        
        Object.entries(projectSummary).forEach(([key, hours]) => {
            const isPM = key.startsWith('2BN') || key.includes('PM (MGMT-83F5F8)');
            const isNormalCH = key.startsWith('Thermal System') && !key.includes('TRAIN-');
            
            if (isPM) {
                fixedPM += hours;
            } else if (isNormalCH) {
                fixedCH += hours;
            } else {
                searchProjects.push({ key, hours });
            }
        });
        
        console.log("=== Grouped Solver Ready ===");
        console.log(`Fixed PM Hours: ${fixedPM}`);
        console.log(`Fixed CH Hours: ${fixedCH}`);
        console.log(`Search Projects (${searchProjects.length}):`);
        searchProjects.forEach(p => console.log(`  - [${p.hours} hrs] ${p.key}`));
        
        const categories = ['TRAIN', 'DEV', 'SHATSA', 'EXCLUDE'];
        const solutions = [];
        
        function solve(idx, currentTRAIN, currentDEV, currentSHATSA, assignment) {
            // Early pruning
            if (currentTRAIN > TARGET_TRAIN) return;
            if (currentDEV > TARGET_DEV) return;
            if (currentSHATSA > TARGET_SHATSA) return;
            
            if (idx === searchProjects.length) {
                if (currentTRAIN === TARGET_TRAIN && currentDEV === TARGET_DEV && currentSHATSA === TARGET_SHATSA) {
                    solutions.push([...assignment]);
                }
                return;
            }
            
            const p = searchProjects[idx];
            for (const cat of categories) {
                assignment.push({ project: p, cat });
                solve(
                    idx + 1,
                    cat === 'TRAIN' ? currentTRAIN + p.hours : currentTRAIN,
                    cat === 'DEV' ? currentDEV + p.hours : currentDEV,
                    cat === 'SHATSA' ? currentSHATSA + p.hours : currentSHATSA,
                    assignment
                );
                assignment.pop();
            }
        }
        
        solve(0, 0, 0, 0, []);
        
        console.log(`\nFound ${solutions.length} exact matching partitions!\n`);
        
        if (solutions.length > 0) {
            solutions.forEach((sol, solIdx) => {
                console.log(`--- Solution #${solIdx+1} ---`);
                const grouped = { TRAIN: [], DEV: [], SHATSA: [], EXCLUDE: [] };
                sol.forEach(item => {
                    grouped[item.cat].push(item.project);
                });
                
                for (const cat of categories) {
                    console.log(`=== Category: ${cat} ===`);
                    let sum = 0;
                    grouped[cat].forEach(p => {
                        console.log(`  - [${p.hours} hrs] ${p.key}`);
                        sum += p.hours;
                    });
                    console.log(`  Total for ${cat}: ${sum} hrs\n`);
                }
            });
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
