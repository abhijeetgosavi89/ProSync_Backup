const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function deepLogCheck() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String, 
        punchTime: Date,
        rawData: mongoose.Schema.Types.Mixed,
        isMapped: Boolean
    }));

    // Check ALL logs for ID 116 from March 16th to 17th
    const start = moment.tz('2026-03-16', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-03-17', 'Asia/Kolkata').endOf('day').toDate();

    const logs = await BiometricLog.find({ 
        deviceUserId: '116',
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });

    console.log(`Total Logs found for ID 116 (Mar 16-17): ${logs.length}`);
    logs.forEach(l => {
        console.log(`- Time: ${moment(l.punchTime).tz('Asia/Kolkata').format()} (${l.punchTime.toISOString()}) | Mapped: ${l.isMapped}`);
        if (l.rawData) {
             const rt = l.rawData.recordTime || l.rawData.timestamp || l.rawData.date;
             console.log(`  Raw: ${rt}`);
        }
    });

    process.exit(0);
}

deepLogCheck();
