const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkRecentLogs() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String, 
        punchTime: Date, 
        rawData: mongoose.Schema.Types.Mixed,
        source: String
    }));

    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const logs = await BiometricLog.find({ 
        punchTime: { $gte: yesterday } 
    }).sort({ punchTime: -1 }).limit(50);

    console.log(`Recent Logs (Last 24h):`);
    logs.forEach(l => {
        console.log(`- [${l.source}] ID: ${l.deviceUserId} | DB: ${l.punchTime.toISOString()} | IST: ${moment(l.punchTime).tz('Asia/Kolkata').format()}`);
    });
    process.exit(0);
}

checkRecentLogs();
