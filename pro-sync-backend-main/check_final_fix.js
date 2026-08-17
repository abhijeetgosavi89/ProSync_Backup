const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkFinal() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        date: Date, 
        punchLog: Array, 
        workedDisplay: String,
        status: String
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ biometricId: String }));

    const emp = await Employee.findOne({ biometricId: '116' });
    const dates = ['2026-02-26', '2026-03-16'];
    
    for (const d of dates) {
        const date = moment.tz(d, 'Asia/Kolkata').startOf('day').toDate();
        const record = await AttendanceRecord.findOne({ employeeId: emp._id, date: date });
        if (record) {
            console.log(`--- ${d} ---`);
            console.log(`Status: ${record.status} | Worked: ${record.workedDisplay}`);
            record.punchLog.forEach(p => {
                console.log(` P: ${moment(p.time).tz('Asia/Kolkata').format('HH:mm:ss')} | ${p.source}`);
            });
        } else {
            console.log(`--- ${d} --- NO RECORD`);
        }
    }
    process.exit(0);
}

checkFinal();
