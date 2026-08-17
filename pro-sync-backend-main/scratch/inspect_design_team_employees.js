const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== All Active Employees by Department ===");
        const emps = await Employee.find({ isDeleted: { $ne: true } }).lean();
        
        console.log("Total active employee headcount in database:", emps.length);
        
        const deptGroups = {};
        emps.forEach(e => {
            const dept = e.department || 'None';
            if (!deptGroups[dept]) {
                deptGroups[dept] = [];
            }
            deptGroups[dept].push(`${e.firstName} ${e.lastName}`);
        });
        
        for (const [dept, list] of Object.entries(deptGroups)) {
            console.log(`\nDepartment: ${dept} (Count: ${list.length})`);
            list.sort().forEach((name, idx) => console.log(`  ${idx+1}. ${name}`));
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
