const mongoose = require('mongoose');
require('dotenv').config();
const ZKDevice = require('zk-attendance-sdk');

const fixSync = async () => {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log("Connected to DB");

        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({
            deviceUserId: String,
            punchTime: Date,
            deviceIp: String,
            deviceName: String,
            employeeId: mongoose.Schema.Types.ObjectId,
            isMapped: Boolean,
            source: String,
            rawData: mongoose.Schema.Types.Mixed
        }));

        const Employee = mongoose.model('employees', new mongoose.Schema({
            firstName: String,
            lastName: String,
            biometricId: String
        }));

        console.log("Connecting to device 192.168.10.4...");
        const device = new ZKDevice('192.168.10.4', 4370, 10000, 8000);
        await device.createSocket();
        
        console.log("Fetching logs...");
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;
        
        console.log(`Total records: ${attendances.length}`);

        // We specifically want to fix March 9th for User 97
        const targetDateStr = '2026-03-09';
        const targetUserId = '97';

        const filtered = attendances.filter(log => {
            const uid = String(log.deviceUserId || log.uid || log.id || log.userId || '');
            if (uid !== targetUserId) return false;
            const time = new Date(log.recordTime || log.timestamp || log.date);
            return time.toISOString().split('T')[0] === targetDateStr;
        });

        console.log(`Found ${filtered.length} records on device for user 97 on ${targetDateStr}`);

        const emp = await Employee.findOne({ biometricId: targetUserId });
        if (!emp) {
            console.error("Employee not found for biometricId 97");
            process.exit(1);
        }

        let insertedCount = 0;
        for (const log of filtered) {
            const punchTime = new Date(log.recordTime || log.timestamp || log.date);
            
            const existing = await BiometricLog.findOne({
                deviceUserId: targetUserId,
                punchTime: punchTime
            });

            if (!existing) {
                await BiometricLog.create({
                    deviceUserId: targetUserId,
                    punchTime: punchTime,
                    deviceIp: '192.168.10.4',
                    deviceName: 'Main Entrance',
                    employeeId: emp._id,
                    isMapped: true,
                    source: 'manual_fix',
                    rawData: log
                });
                console.log(`Inserted missing punch: ${punchTime.toISOString()}`);
                insertedCount++;
            } else {
                console.log(`Punch already exists: ${punchTime.toISOString()}`);
            }
        }

        console.log(`Fixed sync: ${insertedCount} records inserted.`);

        await device.disconnect();
        process.exit(0);
    } catch (error) {
        console.error("Fix Sync Error:", error);
        process.exit(1);
    }
};

fixSync();
