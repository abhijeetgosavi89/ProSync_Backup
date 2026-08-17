const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkJanShift() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String, 
        punchTime: Date, 
        rawData: mongoose.Schema.Types.Mixed,
        source: String
    }));

    const start = moment.tz('2026-01-30', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-01-30', 'Asia/Kolkata').endOf('day').toDate();

    const logs = await BiometricLog.find({ 
        deviceUserId: '116', 
        punchTime: { $gte: start, $lte: end } 
    }).sort({ punchTime: 1 });

    console.log('Logs for Abhijeet (116) on Jan 30:');
    logs.forEach(l => {
        console.log(`- ID: ${l.deviceUserId} | DB: ${l.punchTime.toISOString()} | IST: ${moment(l.punchTime).tz('Asia/Kolkata').format()}`);
        if (l.rawData) {
            const rt = l.rawData.recordTime || l.rawData.timestamp || l.rawData.date;
            console.log(`  RawData: ${rt}`);
            console.log(`  RT Type: ${typeof rt}`);
        }
    });

    // Also check for the "correct" time if it exists but wasn't mapped
    const correctStart = moment.tz('2026-01-30 08:30:00', 'Asia/Kolkata').toDate();
    const correctEnd = moment.tz('2026-01-30 09:30:00', 'Asia/Kolkata').toDate();
    const correctPunches = await BiometricLog.find({
        deviceUserId: '116',
        punchTime: { $gte: correctStart, $lte: correctEnd }
    });
    console.log(`\nPunches in expected 8:30-9:30 AM range: ${correctPunches.length}`);

    process.exit(0);
}

checkJanShift();
