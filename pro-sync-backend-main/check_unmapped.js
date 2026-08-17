const mongoose = require('mongoose');
require('dotenv').config();

async function checkUnmapped() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
            deviceUserId: String, 
            punchTime: Date, 
            isMapped: Boolean 
        }));
        
        const JAN_START = new Date('2026-01-01T00:00:00Z');
        const JAN_END = new Date('2026-01-31T23:59:59Z');

        const unmappedSamples = await BiometricLog.find({
            punchTime: { $gte: JAN_START, $lte: JAN_END },
            isMapped: false
        }).limit(20);

        console.log('Unmapped Jan Samples:');
        unmappedSamples.forEach(s => console.log(`User: ${s.deviceUserId}, Date: ${s.punchTime}`));

        const unmappedUserIDs = await BiometricLog.distinct('deviceUserId', {
            punchTime: { $gte: JAN_START, $lte: JAN_END },
            isMapped: false
        });
        console.log('\nDistinct Unmapped Device User IDs in Jan:', unmappedUserIDs);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkUnmapped();
