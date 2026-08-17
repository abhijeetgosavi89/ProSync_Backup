const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function spotCheck() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        firstPunch: Date,
        workedDisplay: String,
        status: String
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ 
        biometricId: String,
        name: String
    }));

    const emp = await Employee.findOne({ biometricId: '116' });
    
    // Check specific dates reported by user or common gap points
    const dates = [
        '2026-02-10', // Feb 2026
        '2026-02-25', // Feb 2026
        '2025-07-07', // Mid 2025
        '2025-11-12'  // Late 2025
    ];
    
    console.log(`Spot-checking for ${emp.name}:`);
    for (const d of dates) {
        const date = moment.tz(d, 'Asia/Kolkata').startOf('day').toDate();
        const record = await AttendanceRecord.findOne({ employeeId: emp._id, date: date });
        if (record) {
            console.log(`${d}: First Punch: ${moment(record.firstPunch).tz('Asia/Kolkata').format('HH:mm:ss')} | Worked: ${record.workedDisplay} | Status: ${record.status}`);
        } else {
            console.log(`${d}: NO RECORD`);
        }
    }

    process.exit(0);
}

spotCheck();
