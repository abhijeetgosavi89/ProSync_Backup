const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkMarch() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        punchTime: Date 
    }));

    const start = moment.tz('2026-03-01', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-03-15', 'Asia/Kolkata').endOf('day').toDate();
    
    const count = await BiometricLog.countDocuments({
        punchTime: { $gte: start, $lte: end }
    });

    console.log(`Logs from Mar 01 to Mar 15: ${count}`);

    const sample = await BiometricLog.findOne({
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });
    
    if (sample) {
        console.log(`First log in range: ${moment(sample.punchTime).tz('Asia/Kolkata').format()}`);
    }

    process.exit(0);
}

checkMarch();
