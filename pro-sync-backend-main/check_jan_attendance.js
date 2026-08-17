const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkAttendanceRecord() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        punches: Array,
        firstPunch: Date,
        lastPunch: Date
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ 
        biometricId: String,
        name: String
    }));

    const abhijeet = await Employee.findOne({ biometricId: '116' });
    if (!abhijeet) {
        console.log('Abhijeet not found');
        process.exit(1);
    }

    const date = moment.tz('2026-01-30', 'Asia/Kolkata').startOf('day').toDate();
    const record = await AttendanceRecord.findOne({ 
        employeeId: abhijeet._id, 
        date: date 
    });

    if (record) {
        console.log(`Attendance for ${abhijeet.name} on Jan 30:`);
        console.log(`- Date: ${record.date.toISOString()}`);
        console.log(`- First Punch: ${record.firstPunch ? moment(record.firstPunch).tz('Asia/Kolkata').format() : 'NONE'}`);
        console.log(`- Last Punch: ${record.lastPunch ? moment(record.lastPunch).tz('Asia/Kolkata').format() : 'NONE'}`);
        console.log(`- All Punches: ${record.punches.length}`);
        record.punches.forEach(p => {
            console.log(`  * ${moment(p.punchTime).tz('Asia/Kolkata').format()}`);
        });
    } else {
        console.log('No attendance record found for Jan 30');
    }

    process.exit(0);
}

checkAttendanceRecord();
