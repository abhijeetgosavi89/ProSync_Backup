const mongoose = require('mongoose');
require('dotenv').config();

async function checkJanStart() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
            deviceUserId: String, 
            punchTime: Date, 
            isMapped: Boolean 
        }));
        
        const START = new Date('2026-01-01T00:00:00Z');
        const END = new Date('2026-01-03T00:00:00Z');

        const logs = await BiometricLog.find({
            punchTime: { $gte: START, $lt: END }
        });

        console.log(`Logs found for Jan 01-02: ${logs.length}`);
        logs.forEach(l => console.log(`User: ${l.deviceUserId}, Time: ${l.punchTime}, Mapped: ${l.isMapped}`));

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkJanStart();
