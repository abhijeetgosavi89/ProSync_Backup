const mongoose = require('mongoose');
require('dotenv').config();
const moment = require('moment-timezone');

async function checkSample() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
            deviceUserId: String, 
            punchTime: Date,
            rawData: mongoose.Schema.Types.Mixed
        }));

        const targetDate = new Date('2026-03-13T00:00:00Z');
        const endDay = new Date('2026-03-14T00:00:00Z');

        console.log('Fetching logs for March 13...');
        const logs = await BiometricLog.find({
            punchTime: { $gte: targetDate, $lt: endDay }
        }).limit(5);

        logs.forEach(l => {
            console.log('\n--- LOG ---');
            console.log('User:', l.deviceUserId);
            console.log('DB PunchTime (UTC):', l.punchTime.toISOString());
            console.log('DB PunchTime (IST):', moment(l.punchTime).tz('Asia/Kolkata').format());
            if (l.rawData) {
                const rt = l.rawData.recordTime || l.rawData.timestamp || l.rawData.date;
                console.log('Raw Data Time:', rt);
            }
        });

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkSample();
