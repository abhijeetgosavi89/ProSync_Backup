const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkAllLogs() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String, 
        punchTime: Date, 
        rawData: mongoose.Schema.Types.Mixed,
        source: String
    }));

    const start = moment.tz('2026-03-16', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-03-16', 'Asia/Kolkata').endOf('day').toDate();

    const logs = await BiometricLog.find({ 
        punchTime: { $gte: start, $lte: end } 
    }).sort({ punchTime: -1 }).limit(20);

    console.log(`Top 20 Logs for March 16 (Total within range checked):`);
    logs.forEach(l => {
        console.log(`- [${l.source}] ID: ${l.deviceUserId} | DB: ${l.punchTime.toISOString()} | IST: ${moment(l.punchTime).tz('Asia/Kolkata').format()}`);
    });
    process.exit(0);
}

checkAllLogs();
