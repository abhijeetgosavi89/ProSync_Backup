const mongoose = require('mongoose');
require('dotenv').config();

const DB_URI = process.env.DB_URI_PROD;

async function checkShiftedLogs() {
    try {
        await mongoose.connect(DB_URI);
        const biometricId = '97'; // Abhishek
        
        console.log(`🔍 Checking all logs for Biometric ID ${biometricId} since March 8th...`);

        const logs = await mongoose.connection.db.collection('biometriclogs').find({
            deviceUserId: biometricId,
            punchTime: { $gte: new Date('2026-03-08T00:00:00Z') }
        }).sort({ punchTime: 1 }).toArray();

        console.log(`\nFound ${logs.length} logs:`);
        logs.forEach((l, i) => {
            console.log(`${i+1}. UTC: ${l.punchTime.toISOString()} | IST: ${l.punchTime.toLocaleString('en-IN', {timeZone: 'Asia/Kolkata'})}`);
        });

        process.exit();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

checkShiftedLogs();
