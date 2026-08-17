const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkAttendance() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        punches: Array 
    }));

    const start = moment.tz('2026-03-16', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-03-16', 'Asia/Kolkata').endOf('day').toDate();

    const records = await AttendanceRecord.find({ 
        date: { $gte: start, $lte: end } 
    });

    console.log(`Attendance Records for March 16: ${records.length}`);
    records.forEach(r => {
        console.log(`- EmployeeID: ${r.employeeId} | Punches: ${JSON.stringify(r.punches.map(p => p.punchTime))}`);
    });
    process.exit(0);
}

checkAttendance();
