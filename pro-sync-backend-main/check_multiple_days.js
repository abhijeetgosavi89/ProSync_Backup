const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkMultipleDays() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        firstPunch: Date, 
        lateByMinutes: Number, 
        status: String,
        workedDisplay: String
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ 
        biometricId: String,
        name: String 
    }));

    const emp = await Employee.findOne({ biometricId: '116' });
    
    const dates = ['2026-01-29', '2026-01-28', '2026-01-27', '2026-03-16'];
    
    for (const d of dates) {
        const date = moment.tz(d, 'Asia/Kolkata').startOf('day').toDate();
        const record = await AttendanceRecord.findOne({ employeeId: emp._id, date: date });
        if (record) {
            console.log(`--- ${d} ---`);
            console.log(`First Punch: ${moment(record.firstPunch).tz('Asia/Kolkata').format()}`);
            console.log(`Late By: ${record.lateByMinutes}m`);
            console.log(`Status: ${record.status}`);
            console.log(`Worked: ${record.workedDisplay}`);
        } else {
            console.log(`--- ${d} --- NO RECORD`);
        }
    }
    process.exit(0);
}

checkMultipleDays();
