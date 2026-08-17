const mongoose = require('mongoose');
require('dotenv').config();

async function analyzeJanAttendance() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('Connected');

        const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ date: Date, status: String }));

        const JAN_START = new Date('2026-01-01T00:00:00Z');
        const JAN_END = new Date('2026-01-31T23:59:59Z');

        const dailyAtt = await AttendanceRecord.aggregate([
            { $match: { date: { $gte: JAN_START, $lte: JAN_END } } },
            {
                $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$date", timezone: "Asia/Kolkata" } },
                    count: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        console.log('Daily Attendance Record Counts for Jan 2026:');
        dailyAtt.forEach(d => console.log(`${d._id}: ${d.count}`));

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

analyzeJanAttendance();
