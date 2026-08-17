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

        const startTime = new Date('2026-03-09T14:40:00Z'); // 8:10 PM IST
        const endTime = new Date('2026-03-09T15:00:00Z');   // 8:30 PM IST

        const logs = await BiometricLog.find({
            punchTime: { $gte: startTime, $lte: endTime }
        }).sort({ punchTime: 1 });

        console.log("Punches found for ANYONE around 8:20 PM IST (14:50 UTC) on 2026-03-09:");
        logs.forEach(log => {
            console.log(`User: ${log.deviceUserId} | Punch: ${log.punchTime.toISOString()} | Device: ${log.deviceName}`);
        });

        process.exit(0);
    } catch (error) {
        console.error("Error queryLogs:", error);
        process.exit(1);
    }
};

queryLogs();
