const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkTodayLogs() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String, 
        punchTime: Date, 
        rawData: mongoose.Schema.Types.Mixed,
        employeeId: mongoose.Schema.Types.ObjectId
    }));

    const start = moment.tz('2026-03-16', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-03-16', 'Asia/Kolkata').endOf('day').toDate();

    const logs = await BiometricLog.find({
        deviceUserId: '116',
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });

    console.log(`Logs for 116 today (${logs.length}):`);
    logs.forEach(l => {
        const ist = moment(l.punchTime).tz('Asia/Kolkata').format('HH:mm:ss');
        const raw = l.rawData ? (l.rawData.recordTime || l.rawData.timestamp || 'YES') : 'NO';
        console.log(`- [${ist}] ID: ${l._id} | Raw: ${raw}`);
    });

    process.exit(0);
}

checkTodayLogs();
