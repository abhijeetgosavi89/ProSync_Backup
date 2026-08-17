const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Department = mongoose.model('departments', new mongoose.Schema({}, { strict: false }));
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        
        const depts = await Department.find({}).lean();
        console.log("=== Departments ===");
        depts.forEach(d => {
            console.log(`- Dept: ${d.name} (${d._id})`);
        });

        console.log("\n=== Employees by Department ===");
        const emps = await Employee.find({}).lean();
        depts.forEach(d => {
            const deptEmps = emps.filter(e => e.departmentId?.toString() === d._id.toString());
            console.log(`\nDept: ${d.name}`);
            deptEmps.forEach(e => {
                console.log(`  - ${e.firstName} ${e.lastName} (${e._id})`);
            });
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
