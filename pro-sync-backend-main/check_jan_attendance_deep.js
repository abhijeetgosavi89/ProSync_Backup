const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkJanAttendanceDeep() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        punches: Array,
        punchLog: Array,
        firstPunch: Date,
        lastPunch: Date,
        lateByMinutes: Number,
        status: String
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ 
        biometricId: String,
        name: String
    }));

    const abhijeet = await Employee.findOne({ biometricId: '116' });
    
    // Check Jan 29 and 30
    const dates = ['2026-01-29', '2026-01-30'];
    
    for (const d of dates) {
        const date = moment.tz(d, 'Asia/Kolkata').startOf('day').toDate();
        const record = await AttendanceRecord.findOne({ employeeId: abhijeet._id, date: date });
        
        if (record) {
            console.log(`\n--- Attendance for ${abhijeet.name} on ${d} ---`);
            console.log(`First Punch: ${moment(record.firstPunch).tz('Asia/Kolkata').format()}`);
            console.log(`Late By: ${record.lateByMinutes}m`);
            console.log(`Status: ${record.status}`);
            console.log(`Punch Log (${record.punchLog ? record.punchLog.length : 0} entries):`);
            if (record.punchLog) {
                record.punchLog.forEach(p => {
                    console.log(`  * ${moment(p.time).tz('Asia/Kolkata').format()} (Source: ${p.source})`);
                });
            }
        }
    }

    process.exit(0);
}

checkJanAttendanceDeep();
