const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function deepJanCheck() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String, 
        punchTime: Date,
        rawData: mongoose.Schema.Types.Mixed,
        isMapped: Boolean
    }));

    const start = moment.tz('2026-01-30', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-01-30', 'Asia/Kolkata').endOf('day').toDate();

    const logs = await BiometricLog.find({ 
        deviceUserId: '116',
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });

    console.log(`Total Logs found for Abhijeet on Jan 30: ${logs.length}`);
    logs.forEach(l => {
        console.log(`- IST: ${moment(l.punchTime).tz('Asia/Kolkata').format()} | UTC: ${l.punchTime.toISOString()}`);
        if (l.rawData) {
             const rt = l.rawData.recordTime || l.rawData.timestamp || l.rawData.date;
             console.log(`  Raw: ${rt}`);
        }
    });

    process.exit(0);
}

deepJanCheck();
