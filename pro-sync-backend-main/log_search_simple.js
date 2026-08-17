const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function logSearch() {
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
    
    // Search everything from Feb 25 morning to Feb 26 morning
    const start = moment.tz('2026-02-25 00:00:00', 'Asia/Kolkata').toDate();
    const end = moment.tz('2026-02-26 23:59:59', 'Asia/Kolkata').toDate();
    
    const logs = await BiometricLog.find({
        employeeId: emp._id,
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 });

    console.log(`TOTAL LOGS: ${logs.length}`);
    for (const l of logs) {
        const istStr = moment(l.punchTime).tz('Asia/Kolkata').format('DD-MM HH:mm:ss');
        const hasRaw = l.rawData ? 'Y' : 'N';
        const rt = l.rawData ? (l.rawData.recordTime || l.rawData.timestamp || 'N/A') : 'N/A';
        console.log(`[${istStr}] IP: ${l.deviceIp} | Raw: ${hasRaw} | RT: ${rt.substring(0, 20)} | ID: ${l._id}`);
    }

    process.exit(0);
}

logSearch();
