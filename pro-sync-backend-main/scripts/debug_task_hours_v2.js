
const mongoose = require('mongoose');

const DB_URI = "mongodb+srv://ss9324558:L4batyg7JixBn1HM@prosync.gpv1j.mongodb.net/task-scheduler-prod?retryWrites=true&w=majority&appName=prosync";

async function run() {
    try {
        await mongoose.connect(DB_URI);
        console.log("Connected to DB");

        const targetProjectNumber = "1531CP";
        const targetDate = "2026-02-18";

        const taskSchema = new mongoose.Schema({}, { strict: false });
        const Task = mongoose.model('Task', taskSchema);

        console.log(`Searching for tasks with project number: ${targetProjectNumber} and worklogs on ${targetDate}...`);

        const tasks = await Task.find({
            "project.projectNumber": { $regex: new RegExp(`^${targetProjectNumber}$`, 'i') },
            "employee.workLogs.date": { $gte: new Date(targetDate), $lt: new Date(new Date(targetDate).getTime() + 24 * 60 * 60 * 1000) }
        }).lean();

        console.log(`Found ${tasks.length} tasks matching criteria.`);

        let totalFeb18Hours = 0;

        tasks.forEach((task, index) => {
            let taskHasHours = false;
            let taskHours = 0;

            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    const empName = emp.name || `${emp.firstName} ${emp.lastName}`;
                    if (empName.toLowerCase().includes("hrushikesh")) {
                        if (emp.workLogs && Array.isArray(emp.workLogs)) {
                            emp.workLogs.forEach((log) => {
                                const date = log.date ? new Date(log.date).toISOString().split('T')[0] : 'No Date';
                                if (date === targetDate) {
                                    const h = (log.hours || 0);
                                    const qch = (log.qcHours || 0);
                                    taskHours += h + qch;
                                    taskHasHours = true;
                                    console.log(`\nMATCH FOUND:`);
                                    console.log(`Task ID: ${task._id}`);
                                    console.log(`Project: ${task.project?.projectNumber} - ${task.project?.projectName}`);
                                    console.log(`Status: ${task.draftingStatus}`);
                                    console.log(`Revision: ${task.revisionNumber}`);
                                    console.log(`Hours: ${h}, QC: ${qch}, Total: ${h + qch}`);
                                }
                            });
                        }
                    }
                });
            }
            if (taskHasHours) {
                totalFeb18Hours += taskHours;
            }
        });

        console.log(`\n===========================================`);
        console.log(`Total Hours for Hrushikesh on ${targetDate} for 1531CP: ${totalFeb18Hours}`);

    } catch (error) {
        console.error("Error:", error);
    } finally {
        await mongoose.disconnect();
    }
}

run();
