const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function findAll116() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        deviceUserId: String,
        punchTime: Date,
        employeeId: mongoose.Schema.Types.ObjectId,
        rawData: mongoose.Schema.Types.Mixed
    }));

    const start = moment.tz('2026-02-20', 'Asia/Kolkata').toDate();
    const end = moment.tz('2026-03-16', 'Asia/Kolkata').endOf('day').toDate();
    
    console.log(`Searching for deviceUserId: 116 from ${start.toISOString()}`);
    
    const logs = await BiometricLog.find({
        deviceUserId: '116',
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 }).lean();

    console.log(`TOTAL LOGS FOR 116: ${logs.length}`);
    logs.forEach(l => {
        const ist = moment(l.punchTime).tz('Asia/Kolkata').format('MM-DD HH:mm:ss');
        console.log(`[${ist}] EmpId: ${l.employeeId} ID: ${l._id}`);
    });

    process.exit(0);
}

findAll116();
