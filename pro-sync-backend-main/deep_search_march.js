const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function deepSearch() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String, 
        punchTime: Date, 
        source: String
    }));

    const start = moment.tz('2026-03-01', 'Asia/Kolkata').startOf('month').toDate();
    const end = moment.tz('2026-03-31', 'Asia/Kolkata').endOf('month').toDate();

    const count = await BiometricLog.countDocuments({ punchTime: { $gte: start, $lte: end } });
    console.log(`Total Logs in March 2026: ${count}`);

    if (count > 0) {
        const sample = await BiometricLog.find({ punchTime: { $gte: start, $lte: end } }).sort({ punchTime: -1 }).limit(10);
        console.log('Latest 10 Logs in March:');
        sample.forEach(l => {
            console.log(`- ID: ${l.deviceUserId} | ${l.punchTime.toISOString()} | IST: ${moment(l.punchTime).tz('Asia/Kolkata').format()}`);
        });
    }

    // Check specifically for Abhijeet's ID 116 for ANY time
    const abhijeetCount = await BiometricLog.countDocuments({ deviceUserId: '116' });
    console.log(`Total Logs for ID 116 (Abhijeet): ${abhijeetCount}`);

    process.exit(0);
}

deepSearch();
