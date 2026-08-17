
import mongoose from 'mongoose';
import Task from './src/models/taskModel/task.model';
import Project from './src/models/projectModel/project.model'; // Ensure model is registered
import Client from './src/models/clientModel/client.model';
import dotenv from 'dotenv';
import moment from 'moment';

dotenv.config();

async function debug() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/prosync');
        console.log("Connected to DB");

        // 1. Check Clients
        const allClients = await Client.find({ isDeleted: false, active: true }).select("name").lean();
        console.log(`Found ${allClients.length} active clients:`, allClients.map((c: any) => c.name));

        // 2. Fetch Tasks (Broadest possible query first)
        // Fetch EVERYTHING to see what dates they have
        const allTasks = await Task.find({ isDeleted: false })
            .populate("project", "clientName")
            .lean();

        console.log(`Total Tasks in DB: ${allTasks.length}`);

        if (allTasks.length === 0) {
            console.log("CRITICAL: No tasks found in DB at all.");
        }

        // 3. Analyze specific tasks
        allTasks.forEach((t: any) => {
            const assigned = t.assignedDate ? moment(t.assignedDate).format("YYYY-MM-DD") : "N/A";
            const delivered = t.taskDeliveryDate ? moment(t.taskDeliveryDate).format("YYYY-MM-DD") : "N/A";
            const clientName = t.project?.clientName || "Unknown Project/Client";
            const status = t.draftingStatus;
            console.log(`ID: ${t._id} | Client: "${clientName}" | Status: ${status} | Assigned: ${assigned} | Delivered: ${delivered}`);
        });

        // 4. Test Current Month Filter
        const startOfMonth = moment().startOf('month');
        const endOfMonth = moment().endOf('month');
        console.log(`\nFiltering for Current Month: ${startOfMonth.format("YYYY-MM-DD")} to ${endOfMonth.format("YYYY-MM-DD")}`);

        const tasksInMonth = allTasks.filter((t: any) => {
            // Replicating the logic from the service
            const assigned = moment(t.assignedDate);
            const delivered = t.taskDeliveryDate ? moment(t.taskDeliveryDate) : null;

            const inRange =
                (assigned.isSameOrAfter(startOfMonth) && assigned.isSameOrBefore(endOfMonth)) ||
                (delivered && delivered.isSameOrAfter(startOfMonth) && delivered.isSameOrBefore(endOfMonth)) ||
                (assigned.isSameOrBefore(endOfMonth) && (!t.isTaskDelivered || (delivered && delivered.isSameOrAfter(startOfMonth))));

            return inRange;
        });

        console.log(`Tasks matching Month Filter: ${tasksInMonth.length}`);

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
        process.exit();
    }
}

debug();
