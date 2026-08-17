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

        const startTime = new Date('2026-03-09T08:00:00Z'); // 1:30 PM IST
        const endTime = new Date('2026-03-09T23:00:00Z');   // 4:30 AM (Mar 10) IST

        const logs = await BiometricLog.find({
            punchTime: { $gte: startTime, $lte: endTime }
        }).sort({ punchTime: 1 });

        console.log(`Punches found for ANYONE from 1:30 PM to 4:30 AM IST on 2026-03-09 to 10:`);
        logs.forEach(log => {
            const IST = new Date(log.punchTime.getTime() + 5.5 * 60 * 60 * 1000);
            console.log(`User: ${log.deviceUserId} | UTC: ${log.punchTime.toISOString()} | IST: ${IST.toISOString()} | Device: ${log.deviceName}`);
        });

        process.exit(0);
    } catch (error) {
        console.error("Error queryLogs:", error);
        process.exit(1);
    }
};

queryLogs();
