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

        // Fetch for entire week just in case of date shifts or very late punch
        const startDate = new Date('2026-03-08T00:00:00Z');
        const endDate = new Date('2026-03-11T23:59:59Z');

        const logs = await BiometricLog.find({
            $or: [
                { deviceUserId: '97' },
                { employeeId: new mongoose.Types.ObjectId('68dc1cbbf7f66a9a9f2d55ca') }
            ],
            punchTime: { $gte: startDate, $lte: endDate }
        }).sort({ punchTime: 1 });

        console.log("Punches found for Abhishek Doiphode (97) for broad range 08-Mar to 11-Mar:");
        logs.forEach(log => {
            const istDate = new Date(log.punchTime.getTime() + (5.5 * 60 * 60 * 1000));
            console.log(`Punch: ${log.punchTime.toISOString()} | IST: ${istDate.toLocaleString()} | Device: ${log.deviceName} (${log.deviceIp})`);
        });

        process.exit(0);
    } catch (error) {
        console.error("Error queryLogs:", error);
        process.exit(1);
    }
};

queryLogs();
