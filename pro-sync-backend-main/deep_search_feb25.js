const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function deepSearch() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId,
        punchTime: Date,
        rawData: mongoose.Schema.Types.Mixed
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ biometricId: String }));

    const emp = await Employee.findOne({ biometricId: '116' });
    
    // Search everything from Feb 25 morning to Feb 26 morning
    const start = moment.tz('2026-02-25 00:00:00', 'Asia/Kolkata').toDate();
    const end = moment.tz('2026-02-26 12:00:00', 'Asia/Kolkata').toDate();
    
    const logs = await BiometricLog.find({
        employeeId: emp._id,
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });

    console.log(`--- Abhijeet Logs Feb 25-26 ---`);
    for (const l of logs) {
        const istStr = moment(l.punchTime).tz('Asia/Kolkata').format('YYYY-MM-DD hh:mm:ss A');
        const raw = l.rawData ? JSON.stringify(l.rawData) : 'NO RAW';
        console.log(`[${istStr}] UTC: ${l.punchTime.toISOString()} | Raw: ${raw.substring(0, 50)}...`);
    }

    process.exit(0);
}

deepSearch();
