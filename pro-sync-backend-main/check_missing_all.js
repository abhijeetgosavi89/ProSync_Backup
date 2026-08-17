const mongoose = require('mongoose');
require('dotenv').config();
const ZKDevice = require('zk-attendance-sdk');

const checkOthers = async () => {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({
            punchTime: Date,
            deviceIp: String
        }));

        const device = new ZKDevice('192.168.10.4', 4370, 10000, 8000);
        await device.createSocket();
        
        console.log("Fetching logs...");
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;
        
        const targetDateStr = '2026-03-09';
        const deviceLogs = attendances.filter(log => {
            const time = new Date(log.recordTime || log.timestamp || log.date);
            return time.toISOString().split('T')[0] === targetDateStr;
        });

        console.log(`Device has ${deviceLogs.length} total records for ${targetDateStr}`);

        const start = new Date('2026-03-09T00:00:00Z');
        const end = new Date('2026-03-09T23:59:59Z');
        const dbCount = await BiometricLog.countDocuments({
            deviceIp: '192.168.10.4',
            punchTime: { $gte: start, $lte: end }
        });

        console.log(`Database has ${dbCount} total records for ${targetDateStr}`);

        if (deviceLogs.length > dbCount) {
             console.log(`⚠️ DISCREPANCY DETECTED: ${deviceLogs.length - dbCount} records missing for March 9th!`);
        } else {
             console.log("✅ No missing records for processed day.");
        }

        await device.disconnect();
        process.exit(0);
    } catch (error) {
        console.error("Check Error:", error);
        process.exit(1);
    }
};

checkOthers();
