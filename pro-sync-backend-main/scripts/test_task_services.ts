import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

const run = async () => {
    await mongoose.connect(process.env.DB_URI_PROD || '');
    const { getAllTasks } = require('./src/services/taskServices.ts');

    const result = await getAllTasks();
    if (result && result.tasks) {
        // Find CQ Structural
        const cqGroup = result.tasks.find((g: any) => g.clientName === 'CQ Structural');
        if (cqGroup && cqGroup.tasks.length > 0) {
            console.log("CQ Structural Task 0 Project:");
            console.log(JSON.stringify(cqGroup.tasks[0].project, null, 2));
            console.log("CQ Structural Task 0 Root keys:");
            console.log(Object.keys(cqGroup.tasks[0]));
        } else {
            console.log("CQ Structural group not found.");
        }
    } else {
        console.log("No tasks returned.");
    }
    process.exit(0);
};
run();
