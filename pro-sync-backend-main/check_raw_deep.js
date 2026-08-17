const mongoose = require('mongoose');
require('dotenv').config();

async function checkRawDataDeep() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
            deviceUserId: String, 
            punchTime: Date,
            rawData: mongoose.Schema.Types.Mixed
        }));

        const log = await BiometricLog.findOne({
            punchTime: { $gte: new Date('2026-03-13T00:00:00Z') }
        }).sort({ punchTime: -1 });

        if (log) {
            console.log('Log DB Time (UTC):', log.punchTime.toISOString());
            console.log('Raw Data Object keys:', Object.keys(log.rawData));
            
            const rt = log.rawData.recordTime || log.rawData.timestamp || log.rawData.date;
            console.log('Raw Time Value:', rt);
            console.log('Raw Time Type:', typeof rt);
            if (typeof rt === 'object') {
                console.log('Raw Time toJSON:', rt.toJSON ? rt.toJSON() : 'no toJSON');
                console.log('Raw Time toString:', rt.toString());
            }
        }

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkRawDataDeep();
