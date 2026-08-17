const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function debugRecalculate() {
    await mongoose.connect(process.env.DB_URI_PROD);
    
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        punchTime: Date 
    }));
    
    // Exactly what services/attendanceService.ts does
    const targetDate = moment.tz('2026-03-16', 'Asia/Kolkata').toDate();
    const start = new Date(targetDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(targetDate);
    end.setHours(23, 59, 59, 999);
    
    console.log(`Query Range (UTC): ${start.toISOString()} to ${end.toISOString()}`);
    
    const employeeId = '68ef2524b1dd254953bc6314';
    
    const logs = await BiometricLog.find({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });
    
    console.log(`Found ${logs.length} logs for employee ${employeeId}`);
    logs.forEach(l => {
        console.log(`- ${l.punchTime.toISOString()} (${moment(l.punchTime).tz('Asia/Kolkata').format()})`);
    });

    process.exit(0);
}

debugRecalculate();
