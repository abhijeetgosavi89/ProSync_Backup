
import mongoose, { Schema, Document } from 'mongoose';

const DB_URI = "mongodb+srv://ss9324558:L4batyg7JixBn1HM@prosync.gpv1j.mongodb.net/task-scheduler-prod?retryWrites=true&w=majority&appName=prosync";

async function run() {
    try {
        await mongoose.connect(DB_URI);
        console.log("Connected to DB");

        const targetProjectNumber = "1531CP";

        // Define minimal schemas for query
        const taskSchema = new Schema({}, { strict: false });
        const Task = mongoose.model('Task', taskSchema);

        // Find all tasks with this project number
        console.log(`Searching for tasks with project number: ${targetProjectNumber}...`);

        const tasks = await Task.find({
            "project.projectNumber": { $regex: new RegExp(`^${targetProjectNumber}$`, 'i') }
        }).lean();

        console.log(`Found ${tasks.length} tasks.`);

        let totalAssignedHoursAllTasks = 0;

        tasks.forEach((task: any, index) => {
            console.log(`\n--- Task #${index + 1} ---`);
            console.log(`Title: ${task.project?.projectNumber} - ${task.project?.projectName}`);
            console.log(`ID: ${task._id}`);
            console.log(`Status: Drafting: ${task.draftingStatus}, QC: ${task.qCStatus}`);
            console.log(`Created At: ${task.createdAt}`);
            console.log(`Revision: ${task.revisionNumber || 'N/A'}`);

            // Find HKB
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp: any) => {
                    const empName = emp.name || `${emp.firstName} ${emp.lastName}`;
                    if (empName.toLowerCase().includes("hrushikesh")) {
                        console.log(`\n  Employee Found: ${empName} (${emp._id})`);
                        console.log(`  Work Logs:`);

                        let totalHours = 0;
                        if (emp.workLogs && Array.isArray(emp.workLogs)) {
                            emp.workLogs.forEach((log: any) => {
                                const date = log.date ? new Date(log.date).toISOString().split('T')[0] : 'No Date';
                                const h = (log.hours || 0);
                                const qch = (log.qcHours || 0);
                                totalHours += h + qch;
                                console.log(`    Date: ${date}, Hours: ${h}, QC: ${qch}, Total: ${h + qch}`);

                                // Specific check for Feb 18
                                if (date === '2026-02-18') { // Assuming screenshot date is 2026
                                    console.log(`    !!! MATCH FEB 18: ${h + qch} hours !!!`);
                                }
                            });
                        }
                        console.log(`  Total Hours for this task: ${totalHours}`);
                        totalAssignedHoursAllTasks += totalHours;
                    }
                });
            } else {
                console.log("  No employees assigned.");
            }
        });

        console.log(`\n===========================================`);
        console.log(`Total Hours for Hrushikesh across all tasks: ${totalAssignedHoursAllTasks}`);

    } catch (error) {
        console.error("Error:", error);
    } finally {
        await mongoose.disconnect();
    }
}

run();
