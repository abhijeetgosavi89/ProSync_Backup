const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        const AuditLog = mongoose.model('auditlogs', new mongoose.Schema({}, { strict: false }));
        
        console.log("Analyzing tasks and their audit logs...");
        
        // Find tasks
        const tasks = await Task.find({}).lean();
        console.log(`Total tasks found in DB: ${tasks.length}`);
        
        let withoutInitialDueDateCount = 0;
        let mismatchCount = 0;
        let sampleMismatches = [];
        
        for (const task of tasks) {
            // Find CREATE log for this task
            const createLog = await AuditLog.findOne({
                entityId: task._id,
                action: 'CREATE'
            }).lean();
            
            if (createLog) {
                const newState = createLog.newState || {};
                const initialDue = newState.dueDateByClient !== undefined ? newState.dueDateByClient : newState.dueDate;
                
                const hasInitialDue = initialDue !== null && initialDue !== undefined && initialDue !== '';
                
                if (!hasInitialDue) {
                    withoutInitialDueDateCount++;
                    
                    // Check if current task has a due date
                    const currentDue = task.dueDateByClient !== undefined ? task.dueDateByClient : task.dueDate;
                    const hasCurrentDue = currentDue !== null && currentDue !== undefined && currentDue !== '';
                    
                    if (hasCurrentDue) {
                        mismatchCount++;
                        if (sampleMismatches.length < 10) {
                            sampleMismatches.push({
                                taskId: task._id.toString(),
                                projectNumber: task.project?.projectNumber,
                                projectName: task.project?.projectName,
                                draftingStatus: task.draftingStatus,
                                initialDue: initialDue,
                                currentDue: currentDue,
                                completedAt: task.completedAt,
                                assignedDate: task.assignedDate
                            });
                        }
                    }
                }
            }
        }
        
        console.log(`\nAnalysis Results:`);
        console.log(`- Tasks with a CREATE audit log found: ${tasks.length}`);
        console.log(`- Tasks initially created WITHOUT a due date: ${withoutInitialDueDateCount}`);
        console.log(`- Of those, tasks currently HAVING a due date in DB (mismatch): ${mismatchCount}`);
        
        if (sampleMismatches.length > 0) {
            console.log("\nSample mismatches:");
            sampleMismatches.forEach(m => {
                console.log(JSON.stringify(m, null, 2));
            });
        }
        
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
