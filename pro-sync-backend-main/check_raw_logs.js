const mongoose = require('mongoose');
require('dotenv').config();

const DB_URI = process.env.DB_URI_PROD;

async function checkRawLogs() {
    try {
        await mongoose.connect(DB_URI);
        const biometricId = '97'; // Abhishek
        
        console.log(`🔍 Checking RAW logs from the full sync for Biometric ID ${biometricId} on March 9...`);

        const logs = await mongoose.connection.db.collection('rawbiometriclogs').find({
            deviceUserId: biometricId,
            punchTime: { $gte: new Date('2026-03-08T18:30:00Z'), $lte: new Date('2026-03-09T18:30:00Z') }
        }).sort({ punchTime: 1 }).toArray();

        console.log(`\nFound ${logs.length} RAW logs:`);
        logs.forEach((l, i) => {
            console.log(`${i+1}. Stored UTC punchTime: ${l.punchTime.toISOString()}`);
            console.log(`   raw string SDK provided: ${l.rawData.recordTime || l.rawData.timestamp || l.rawData.date}`);
        });

        process.exit();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

checkRawLogs();
