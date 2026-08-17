const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkLogMapping() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        employeeId: mongoose.Schema.Types.ObjectId, 
        deviceUserId: String, 
        punchTime: Date,
        isMapped: Boolean
    }));

    const start = moment.tz('2026-03-16', 'Asia/Kolkata').startOf('day').toDate();
    const end = moment.tz('2026-03-16', 'Asia/Kolkata').endOf('day').toDate();

    const logs = await BiometricLog.find({ 
        deviceUserId: '116', 
        punchTime: { $gte: start, $lte: end } 
    }).sort({ punchTime: 1 });

    console.log(`Logs for ID 116 on March 16: ${logs.length}`);
    logs.forEach(l => {
        console.log(`- Time: ${moment(l.punchTime).tz('Asia/Kolkata').format()} | Mapped: ${l.isMapped} | EmpID: ${l.employeeId}`);
    });

    process.exit(0);
}

checkLogMapping();
