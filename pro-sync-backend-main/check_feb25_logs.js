const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkFeb25() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId,
        deviceUserId: String,
        punchTime: Date,
        rawData: mongoose.Schema.Types.Mixed
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ biometricId: String }));

    const emp = await Employee.findOne({ biometricId: '116' });
    
    // Check range around Feb 25
    const dayStart = moment.tz('2026-02-25', 'Asia/Kolkata').startOf('day').toDate();
    const dayEnd = moment.tz('2026-02-25', 'Asia/Kolkata').endOf('day').toDate();
    const nextDayStart = moment.tz('2026-02-26', 'Asia/Kolkata').startOf('day').toDate();
    const nextDayEnd = moment.tz('2026-02-26', 'Asia/Kolkata').endOf('day').toDate();
    
    const logs = await BiometricLog.find({
        employeeId: emp._id,
        punchTime: { $gte: dayStart, $lte: nextDayEnd }
    }).sort({ punchTime: 1 });

    console.log(`Logs for ${emp.biometricId} on Feb 25 & 26:`);
    logs.forEach(l => {
        const ist = moment(l.punchTime).tz('Asia/Kolkata').format('YYYY-MM-DD HH:mm:ss ZZ');
        const utc = l.punchTime.toISOString();
        const hasRaw = l.rawData ? 'YES' : 'NO';
        const rawTime = l.rawData ? (l.rawData.recordTime || l.rawData.timestamp || 'N/A') : 'N/A';
        console.log(`- IST: ${ist} | UTC: ${utc} | Raw: ${hasRaw} (${rawTime})`);
    });

    process.exit(0);
}

checkFeb25();
