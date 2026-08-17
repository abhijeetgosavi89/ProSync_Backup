
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import Task from "./models/taskModel/task.model";
import Employee from "./models/employeeModel/employee.model";

// Load env
dotenv.config({ path: path.join(__dirname, "../.env") });

const run = async () => {
    try {
        const uri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
        console.log("Connecting to DB...");
        if (!uri) throw new Error("No DB URI found in env");

        await mongoose.connect(uri);
        console.log("Connected.");

        const empName = "Aishwarya";
        console.log(`Searching for employee: ${empName}...`);
        // Regex search for first name
        const emp = await Employee.findOne({ firstName: { $regex: new RegExp(empName, "i") } }).lean();

        if (!emp) {
            console.log("Employee not found.");
            return;
        }
        console.log(`Found Employee: ${emp.firstName} ${emp.lastName} (${emp._id})`);

        console.log("Searching tasks for this employee...");
        // Match tasks that contain this employee
        const tasks = await Task.find({
            "employee._id": emp._id
        }).lean();

        console.log(`Found ${tasks.length} tasks for ${emp.firstName}.`);

        tasks.forEach((t: any, i) => {
            console.log(`\nTask [${i}]: ${t.project?.projectName || 'No Project Name'} - ${t.project?.projectNumber}`);
            console.log(`  ID: ${t._id}`);
            console.log(`  AssignedDate: ${t.assignedDate}`);
            console.log(`  Status (Root): '${t.status}'`);
            console.log(`  DraftingStatus: '${t.draftingStatus}'`);
            console.log(`  QCStatus: '${t.qCStatus}'`);
            console.log(`  Delivered: ${t.isTaskDelivered}`);
            console.log(`  Employees: ${t.employee?.length || 0}`);
            t.employee.forEach((e: any) => {
                if (String(e._id) === String(emp._id)) {
                    console.log(`    - THIS USER: ${e.name} (${e.workType})`);
                }
            });
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
};

run();
