const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        
        console.log("=== Employee Designations and Departments ===");
        const emps = await Employee.find({ isDeleted: { $ne: true } }).lean();
        
        emps.forEach((e, idx) => {
            console.log(`${idx+1}. ${e.firstName} ${e.lastName} | Dept: ${e.department} | Desg: ${e.designation} | Role: ${e.userRole}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();
