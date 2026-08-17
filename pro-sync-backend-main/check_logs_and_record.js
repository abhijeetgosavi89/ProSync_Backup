const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function logAttendanceCheck() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId,
        punchTime: Date,
        deviceIp: String
    }));
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId,
        date: Date,
        punchLog: Array
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ biometricId: String }));

    const emp = await Employee.findOne({ biometricId: '116' });
    
    const start = moment.tz('2026-02-25 00:00:00', 'Asia/Kolkata').toDate();
    const end = moment.tz('2026-02-26 12:00:00', 'Asia/Kolkata').toDate();
    
    console.log("--- BIOMETRIC LOGS ---");
    const logs = await BiometricLog.find({
        employeeId: emp._id,
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });
    
    logs.forEach(l => {
        console.log(`[${moment(l.punchTime).tz('Asia/Kolkata').format('YYYY-MM-DD HH:mm:ss')}] IP: ${l.deviceIp} ID: ${l._id}`);
    });

    console.log("\n--- ATTENDANCE RECORD (Feb 25) ---");
    const targetDate = moment.tz('2026-02-25', 'Asia/Kolkata').startOf('day').toDate();
    const record = await AttendanceRecord.findOne({ employeeId: emp._id, date: targetDate });
    if (record) {
        console.log(`Record Date: ${record.date.toISOString()}`);
        record.punchLog.forEach(p => {
            console.log(`P: ${moment(p.time).tz('Asia/Kolkata').format('YYYY-MM-DD HH:mm:ss')} | ${p.source}`);
        });
    } else {
        console.log("NO RECORD FOUND");
    }

    process.exit(0);
}

logAttendanceCheck();
