const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function debugTodayAttendance() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        punchLog: Array,
        firstPunch: Date,
        lastPunch: Date,
        workedMinutes: Number,
        workedDisplay: String
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ 
        biometricId: String,
        name: String
    }));

    const emp = await Employee.findOne({ biometricId: '116' });
    const date = moment.tz('2026-03-16', 'Asia/Kolkata').startOf('day').toDate();
    
    const record = await AttendanceRecord.findOne({ employeeId: emp._id, date: date });
    
    if (record) {
        console.log(`--- Today Attendance Debug ---`);
        console.log(`First: ${record.firstPunch ? record.firstPunch.toISOString() : 'MISSING'}`);
        console.log(`Last: ${record.lastPunch ? record.lastPunch.toISOString() : 'MISSING'}`);
        console.log(`Worked: ${record.workedDisplay} (${record.workedMinutes}m)`);
        console.log(`Log length: ${record.punchLog ? record.punchLog.length : 0}`);
        if (record.punchLog) {
            record.punchLog.forEach((p, i) => {
                console.log(`  ${i}: ${p.time.toISOString()} (${p.source})`);
            });
        }
    } else {
        console.log('No record found for today');
    }

    process.exit(0);
}

debugTodayAttendance();
