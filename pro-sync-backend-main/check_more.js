const mongoose = require('mongoose');
require('dotenv').config();

async function checkMore() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricDevice = mongoose.model('biometricDevices', new mongoose.Schema({ ip: String, isActive: Boolean }));
        const devices = await BiometricDevice.find({});
        console.log('All Devices:', JSON.stringify(devices, null, 2));

        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ punchTime: Date, isMapped: Boolean }));
        
        const JAN_START = new Date('2026-01-01T00:00:00Z');
        const JAN_END = new Date('2026-01-31T23:59:59Z');

        const unmappedJan = await BiometricLog.countDocuments({
            punchTime: { $gte: JAN_START, $lte: JAN_END },
            isMapped: false
        });
        console.log(`Unmapped Logs for Jan 2026: ${unmappedJan}`);

        const firstLogEver = await BiometricLog.findOne().sort({ punchTime: 1 });
        console.log(`First Log in DB EVER: ${firstLogEver ? firstLogEver.punchTime : 'None'}`);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkMore();
