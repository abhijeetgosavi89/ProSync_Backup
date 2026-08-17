const mongoose = require('mongoose');
require('dotenv').config();

const queryLogs = async () => {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log("Connected to DB");

        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({
            deviceUserId: String,
            punchTime: Date,
            employeeId: mongoose.Schema.Types.ObjectId,
            deviceName: String,
            deviceIp: String
        }));

        const startDate = new Date('2026-03-09T00:00:00Z');
        const endDate = new Date('2026-03-09T23:59:59Z');

        const logs = await BiometricLog.find({
            $or: [
                { deviceUserId: '97' },
                { employeeId: new mongoose.Types.ObjectId('68dc1cbbf7f66a9a9f2d55ca') }
            ],
            punchTime: { $gte: startDate, $lte: endDate }
        }).sort({ punchTime: 1 });

        console.log("Punches found for Abhishek Doiphode (97) on 2026-03-09:");
        logs.forEach(log => {
            console.log(`Punch: ${log.punchTime.toISOString()} | Device: ${log.deviceName} (${log.deviceIp})`);
        });

        process.exit(0);
    } catch (error) {
        console.error("Error queryLogs:", error);
        process.exit(1);
    }
};

queryLogs();
