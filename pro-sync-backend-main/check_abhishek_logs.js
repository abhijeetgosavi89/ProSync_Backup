const mongoose = require('mongoose');
require('dotenv').config();

const DB_URI = process.env.DB_URI_PROD;

async function checkAbhishekLogs() {
    try {
        await mongoose.connect(DB_URI);
        const biometricId = '97'; // Abhishek
        const dateStr = '2026-03-09';
        
        // Find employee ID
        const emp = await mongoose.connection.db.collection('employees').findOne({biometricId: '97'});
        if (!emp) {
            console.error('❌ Abhishek not found in employees collection.');
            process.exit(1);
        }
        console.log(`👤 Found Employee: ${emp.firstName} ${emp.lastName} ID: ${emp._id}`);

        // IST bounds for March 9th
        const start = new Date(dateStr + 'T00:00:00+05:30');
        const end = new Date(dateStr + 'T23:59:59+05:30');

        console.log(`🔍 Checking logs for Biometric ID ${biometricId} on ${dateStr} IST...`);
        console.log(`Start IST: 00:00:00 -> UTC: ${start.toISOString()} `);
        console.log(`End IST:   23:59:59 -> UTC: ${end.toISOString()} `);

        // All logs for this biometric ID on this day
        const logs = await mongoose.connection.db.collection('biometriclogs').find({
            deviceUserId: biometricId,
            punchTime: { $gte: start, $lte: end }
        }).sort({ punchTime: 1 }).toArray();

        console.log(`\nFound ${logs.length} logged punches:`);
        logs.forEach((l, i) => {
            console.log(`${i+1}. UTC: ${l.punchTime.toISOString()} | local time in machine (stored as UTC-like): ${l.punchTime.toLocaleString('en-IN', {timeZone: 'Asia/Kolkata'})}`);
        });

        // Attendance Record check
        const normalizedDate = new Date(dateStr);
        normalizedDate.setHours(0,0,0,0);
        
        const attendance = await mongoose.connection.db.collection('attendancerecords').findOne({
            employeeId: emp._id,
            date: { $gte: new Date(dateStr + 'T00:00:00Z'), $lte: new Date(dateStr + 'T23:59:59Z') } // Date matches can be tricky with timezone offsets
        });

        // Try direct find by date if bounds don't work
        const attendanceList = await mongoose.connection.db.collection('attendancerecords').find({
            employeeId: emp._id
        }).sort({date: -1}).limit(10).toArray();

        console.log(`\nLast 10 Attendance records for ${emp.firstName}:`);
        attendanceList.forEach(a => {
            console.log(`- Date: ${new Date(a.date).toDateString()} | Status: ${a.status} | First: ${a.firstPunch?.toLocaleString('en-IN')} | Last: ${a.lastPunch?.toLocaleString('en-IN')} | Worked: ${a.workedDisplay}`);
        });

        process.exit();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

checkAbhishekLogs();
