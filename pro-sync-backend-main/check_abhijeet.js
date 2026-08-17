const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkLogs() {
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
        deviceUserId: '116', 
        punchTime: { $gte: start, $lte: end } 
    }).sort({ punchTime: 1 });

    console.log('Logs for Abhijeet (116) on March 16:');
    logs.forEach(l => {
        console.log(`- [${l.source}] DB: ${l.punchTime.toISOString()} | IST: ${moment(l.punchTime).tz('Asia/Kolkata').format()}`);
        if (l.rawData) {
            const rt = l.rawData.recordTime || l.rawData.timestamp || l.rawData.date;
            console.log(`  RawData: ${rt}`);
        }
    });
    process.exit(0);
}

checkLogs();
