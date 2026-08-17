const mongoose = require('mongoose');
const dotenv = require('dotenv');
const moment = require('moment-timezone');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';
const IST = 'Asia/Kolkata';

// Simulate backend controller functions
function getLogCategory(task) {
    const client = (task.project?.clientName || "").toUpperCase();
    const projName = (task.project?.projectName || "").toUpperCase();
    const projNum = (task.project?.projectNumber || "").toUpperCase();
    const projType = (task.project?.projectType || "").toUpperCase();
    const sType = (task.scheduleType || "").toUpperCase();

    // 1. PM Hours (CH): management hrs + 2BN Client total hrs + General PM tasks
    const isPM = client === "2BN" || 
                 client === "MGMT" || 
                 client === "MANAGEMENT" || 
                 (client === "GENERAL" && (projName === "PM" || projName.startsWith("PM -") || projName.includes("MANAGEMENT") || projName.includes("MGMT"))) ||
                 projName.includes("MANAGEMENT") || 
                 projName.includes("MGMT") || 
                 projType === "MANAGEMENT" || 
                 sType === "MANAGEMENT";
    if (isPM) {
        return "PM";
    }
    // 2. Development Hrs (NCH)
    const isDevProj = projName.includes("TEMPLATE") ||
                      projName === "DEVELOPMENT" ||
                      projName.startsWith("DEVELOPMENT -") ||
                      projName.includes("INTERNAL DEVELOPMENT") ||
                      projName.includes("PROSYNC DEVELOPMENT") ||
                      projName.includes("SOFTWARE DEVELOPMENT") ||
                      projName.includes("TEMPLATE DEVELOPMENT") ||
                      projName.includes("TILE COUNT") ||
                      projName.includes("RUN PROGRAM") ||
                      projName.includes("PROSYNC TESTING") ||
                      projName.includes("STANDARD");
    if (isDevProj) {
        return "DEV";
    }
    // 3. Training Hrs (NCH)
    const isTrainProj = projNum.includes("TRAIN") || 
                        projName.includes("TRAINING") ||
                        projType === "TRAINING" ||
                        sType === "TRAINING";
    if (isTrainProj) {
        return "TRAIN";
    }
    // 4. SHA / TSA (NCH)
    if (client === "SHA" || client === "TSA") {
        return "SHATSA";
    }
    // 5. Ideal / Meeting (NCH)
    if (projName.includes("MEETING") || projName.includes("IDEAL") || projType === "MEETING") {
        return "IDEAL";
    }
    
    // 6. Productive client hours (CH)
    return "CH";
}

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        // Fetch all tasks for May 15
        const targetDate = '2026-05-15';
        const tasks = await Task.find({
            'employee.workLogs.date': {
                $gte: moment.tz(targetDate, IST).startOf('day').toDate(),
                $lte: moment.tz(targetDate, IST).endOf('day').toDate()
            }
        }).lean();

        // Selected client is Thermal System
        const clientNames = ["Thermal System"];

        let totalCH = 0;
        let pmHrs = 0;
        let trainingHrs = 0;
        let developmentHrs = 0;
        let shaTsaHrs = 0;
        let idealHrs = 0;

        const breakdown = [];

        tasks.forEach(task => {
            const cat = getLogCategory(task);
            const cName = (task.project?.clientName || "").toUpperCase();

            let isClientSelected = false;
            if (clientNames.length > 0) {
                isClientSelected = clientNames.some(name => name.toUpperCase() === cName);
            }

            task.employee.forEach(emp => {
                emp.workLogs.forEach(log => {
                    const logDate = moment.tz(log.date, IST).format('YYYY-MM-DD');
                    if (logDate === targetDate) {
                        const hours = (log.hours || 0) + (log.qcHours || 0);
                        if (hours > 0) {
                            let mappedCategory = '';
                            if (cat === "PM" || cName === "2BN" || cName === "MGMT" || cName === "MANAGEMENT") {
                                pmHrs += hours;
                                mappedCategory = 'pmHrs';
                            } else if (cat === "TRAIN") {
                                trainingHrs += hours;
                                mappedCategory = 'trainingHrs';
                            } else if (cat === "DEV") {
                                developmentHrs += hours;
                                mappedCategory = 'developmentHrs';
                            } else if (cat === "IDEAL") {
                                idealHrs += hours;
                                mappedCategory = 'idealHrs';
                            } else if (cat === "SHATSA") {
                                shaTsaHrs += hours;
                                mappedCategory = 'shaTsaHrs';
                            } else { // cat === "CH"
                                if (isClientSelected) {
                                    totalCH += hours;
                                    mappedCategory = 'totalCH';
                                } else {
                                    if (cName !== "TS" && cName !== "THERMAL SYSTEM" && cName !== "2BN" && cName !== "MGMT" && cName !== "MANAGEMENT") {
                                        shaTsaHrs += hours;
                                        mappedCategory = 'shaTsaHrs (NCH Client)';
                                    } else {
                                        mappedCategory = 'skipped (TS productive non-selected)';
                                    }
                                }
                            }
                            breakdown.push({
                                employee: emp.name,
                                client: cName,
                                project: task.project?.projectName,
                                projectNumber: task.project?.projectNumber,
                                hours,
                                category: cat,
                                mappedCategory
                            });
                        }
                    }
                });
            });
        });

        console.log(`=== Simulation Metrics for ${targetDate} ===`);
        console.log(`Total CH: ${totalCH}`);
        console.log(`PM Hrs: ${pmHrs}`);
        console.log(`Training Hrs: ${trainingHrs}`);
        console.log(`Development Hrs: ${developmentHrs}`);
        console.log(`SHA/TSA/Others: ${shaTsaHrs}`);
        console.log(`Ideal Hrs: ${idealHrs}`);
        console.log(`\n=== Detailed Breakdown ===`);
        breakdown.forEach((b, i) => {
            console.log(`${i+1}. [${b.client}] ${b.employee} | Proj: ${b.project} (${b.projectNumber}) | Hours: ${b.hours} | Cat: ${b.category} | Mapped: ${b.mappedCategory}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
