const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkEntireJan() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        firstPunch: Date,
        lateByMinutes: Number,
        status: String
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ 
        biometricId: String,
        name: String
    }));

    const emp = await Employee.findOne({ biometricId: '116' });
    
    console.log(`Checking January for ${emp.name}...`);
    
    // Check all days in Jan
    for (let i = 1; i <= 31; i++) {
        const d = `2026-01-${String(i).padStart(2, '0')}`;
        const date = moment.tz(d, 'Asia/Kolkata').startOf('day').toDate();
        const record = await AttendanceRecord.findOne({ employeeId: emp._id, date: date });
        
        if (record && record.firstPunch) {
            console.log(`${d}: ${moment(record.firstPunch).tz('Asia/Kolkata').format('HH:mm:ss')} | Late: ${record.lateByMinutes}m | Status: ${record.status}`);
        }
    }

    process.exit(0);
}

checkEntireJan();
