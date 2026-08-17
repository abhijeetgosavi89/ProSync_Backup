const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function exactLogCheck() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId,
        punchTime: Date,
        deviceIp: String,
        deviceUserId: String,
        rawData: mongoose.Schema.Types.Mixed
    }));
    const Employee = mongoose.model('employees', new mongoose.Schema({ biometricId: String }));

    const emp = await Employee.findOne({ biometricId: '116' });
    
    // Search everything from Feb 25 morning to Feb 26 evening
    const start = moment.tz('2026-02-25 00:00:00', 'Asia/Kolkata').toDate();
    const end = moment.tz('2026-02-26 23:59:59', 'Asia/Kolkata').toDate();
    
    const logs = await BiometricLog.find({
        employeeId: emp._id,
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });

    console.log(`TOTAL LOGS FOUND: ${logs.length}`);
    logs.forEach(l => {
        const ist = moment(l.punchTime).tz('Asia/Kolkata').format('YYYY-MM-DD HH:mm:ss.SSS ZZ');
        const utc = l.punchTime.toISOString();
        const rawTime = l.rawData ? (l.rawData.recordTime || l.rawData.timestamp || 'N/A') : 'NONE';
        console.log(`- [${ist}] UTC: ${utc} | Raw: ${rawTime}`);
    });

    process.exit(0);
}

exactLogCheck();
