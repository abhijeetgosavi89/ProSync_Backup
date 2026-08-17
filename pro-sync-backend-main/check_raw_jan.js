const mongoose = require('mongoose');
require('dotenv').config();

async function checkRawJan() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const RawBiometricLog = mongoose.model('rawBiometricLogs', new mongoose.Schema({ 
            deviceUserId: String, 
            punchTime: Date 
        }));
        
        const START = new Date('2026-01-01T00:00:00Z');
        const END = new Date('2026-01-03T00:00:00Z');

        const logs = await RawBiometricLog.find({
            punchTime: { $gte: START, $lt: END }
        });

        console.log(`Raw Logs found for Jan 01-02: ${logs.length}`);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkRawJan();
