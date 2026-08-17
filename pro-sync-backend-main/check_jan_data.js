const mongoose = require('mongoose');
require('dotenv').config();

async function checkJanData() {
    try {
        if (!process.env.DB_URI_PROD) {
            console.error('DB_URI_PROD missing');
            process.exit(1);
        }
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('Connected to DB');

        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ punchTime: Date }));
        const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ date: Date }));

        const JAN_START = new Date('2026-01-01T00:00:00Z');
        const JAN_END = new Date('2026-01-31T23:59:59Z');

        const logCount = await BiometricLog.countDocuments({
            punchTime: { $gte: JAN_START, $lte: JAN_END }
        });
        const attCount = await AttendanceRecord.countDocuments({
            date: { $gte: JAN_START, $lte: JAN_END }
        });

        console.log(`Jan 2026 Biometric Logs: ${logCount}`);
        console.log(`Jan 2026 Attendance Records: ${attCount}`);

        const latestLog = await BiometricLog.findOne().sort({ punchTime: -1 });
        console.log(`Latest Log Time: ${latestLog ? latestLog.punchTime : 'None'}`);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkJanData();
