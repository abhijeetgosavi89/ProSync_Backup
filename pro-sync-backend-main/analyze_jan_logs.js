const mongoose = require('mongoose');
require('dotenv').config();

async function analyzeJanLogs() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('Connected');

        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ punchTime: Date }));
        const Employee = mongoose.model('employees', new mongoose.Schema({ biometricId: String, firstName: String, lastName: String }));

        const JAN_START = new Date('2026-01-01T00:00:00Z');
        const JAN_END = new Date('2026-01-31T23:59:59Z');

        const dailyLogs = await BiometricLog.aggregate([
            { $match: { punchTime: { $gte: JAN_START, $lte: JAN_END } } },
            {
                $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$punchTime", timezone: "Asia/Kolkata" } },
                    count: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        console.log('Daily Log Counts for Jan 2026:');
        dailyLogs.forEach(d => console.log(`${d._id}: ${d.count}`));

        const employeeCountWithLogs = await BiometricLog.distinct('deviceUserId', {
            punchTime: { $gte: JAN_START, $lte: JAN_END }
        });
        console.log(`\nUnique Biometric IDs with logs in Jan: ${employeeCountWithLogs.length}`);

        const totalEmployees = await Employee.countDocuments({ biometricId: { $ne: null } });
        console.log(`Total Employees with Biometric IDs: ${totalEmployees}`);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

analyzeJanLogs();
