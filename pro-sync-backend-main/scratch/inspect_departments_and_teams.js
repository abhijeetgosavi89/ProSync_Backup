const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        const Department = mongoose.model('departments', new mongoose.Schema({}, { strict: false }));
        const Team = mongoose.model('teams', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== Departments ===");
        const depts = await Department.find({}).lean();
        depts.forEach(d => console.log(`- Dept: ${d.name} (_id: ${d._id})`));
        
        console.log("\n=== Teams ===");
        const teams = await Team.find({}).lean();
        teams.forEach(t => console.log(`- Team: ${t.name} (_id: ${t._id})`));
        
        console.log("\n=== Employees Count per Department ===");
        const emps = await Employee.find({ isDeleted: { $ne: true } }).lean();
        const counts = {};
        emps.forEach(e => {
            const deptId = e.departmentId?.toString() || 'None';
            counts[deptId] = (counts[deptId] || 0) + 1;
        });
        
        for (const [deptId, count] of Object.entries(counts)) {
            const dept = depts.find(d => d._id.toString() === deptId);
            const deptName = dept ? dept.name : 'Unknown/None';
            console.log(`- Dept [${deptName}] (${deptId}): ${count} employees`);
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
