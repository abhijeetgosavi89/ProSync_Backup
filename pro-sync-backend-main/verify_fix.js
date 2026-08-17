const mongoose = require('mongoose');
require('dotenv').config();
const moment = require('moment-timezone');

async function verify() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
            deviceUserId: String, 
            punchTime: Date,
            isMapped: Boolean,
            rawData: mongoose.Schema.Types.Mixed
        }));

        const JAN_START = moment.tz('2026-01-01 00:00:00', 'Asia/Kolkata').toDate();
        const JAN_END = moment.tz('2026-01-31 23:59:59', 'Asia/Kolkata').toDate();

        console.log('--- LOG STATISTICS FOR JAN 2026 ---');
        const total = await BiometricLog.countDocuments({ punchTime: { $gte: JAN_START, $lte: JAN_END } });
        const unmapped = await BiometricLog.countDocuments({ punchTime: { $gte: JAN_START, $lte: JAN_END }, isMapped: false });
        console.log(`Total Logs: ${total}`);
        console.log(`Unmapped Logs: ${unmapped}`);

        console.log('\n--- SAMPLE CHECK (Correctness of Time) ---');
        const sample = await BiometricLog.findOne({ punchTime: { $gte: JAN_START, $lte: JAN_END } }).sort({ punchTime: 1 });
        if (sample) {
            console.log('User:', sample.deviceUserId);
            console.log('DB PunchTime (UTC):', sample.punchTime.toISOString());
            console.log('DB PunchTime (IST):', moment(sample.punchTime).tz('Asia/Kolkata').format());
            if (sample.rawData) {
                const rt = sample.rawData.recordTime || sample.rawData.timestamp || sample.rawData.date;
                console.log('Original Raw Time from Device:', rt);
            }
        }

        console.log('\n--- ATTENDANCE CHECK ---');
        const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ date: Date }));
        const attDates = await AttendanceRecord.distinct('date', { date: { $gte: JAN_START, $lte: JAN_END } });
        console.log(`Days with attendance records: ${attDates.length}`);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

verify();
