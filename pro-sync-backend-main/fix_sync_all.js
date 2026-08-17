const mongoose = require('mongoose');
require('dotenv').config();
const ZKDevice = require('zk-attendance-sdk');

const fixAllSync = async () => {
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

        const attendanceService = require('./src/services/attendanceService');

        console.log("Connecting to device 192.168.10.4...");
        const device = new ZKDevice('192.168.10.4', 4370, 10000, 8000);
        await device.createSocket();
        
        console.log("Fetching logs...");
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;
        
        console.log(`Total records: ${attendances.length}`);

        // Define range for fix: March 8 to March 10
        const startFix = new Date('2026-03-08T00:00:00Z');
        const endFix = new Date('2026-03-11T23:59:59Z');

        const filtered = attendances.filter(log => {
            const time = new Date(log.recordTime || log.timestamp || log.date);
            return time >= startFix && time <= endFix;
        });

        console.log(`Found ${filtered.length} records in range on device.`);

        // Pre-fetch employee map for speed
        const employees = await Employee.find({ biometricId: { $ne: null } });
        const empMap = new Map();
        employees.forEach(e => empMap.set(String(e.biometricId), e));

        let insertedCount = 0;
        let skippedCount = 0;
        
        const uniqueDatesToRecalc = new Set();

        for (const log of filtered) {
            const uid = String(log.deviceUserId || log.uid || log.id || log.userId || '');
            const punchTime = new Date(log.recordTime || log.timestamp || log.date);
            const dateStr = punchTime.toISOString().split('T')[0];

            const existing = await BiometricLog.findOne({
                deviceUserId: uid,
                punchTime: punchTime
            });

            if (!existing) {
                const emp = empMap.get(uid);
                await BiometricLog.create({
                    deviceUserId: uid,
                    punchTime: punchTime,
                    deviceIp: '192.168.10.4',
                    deviceName: 'Main Entrance',
                    employeeId: emp ? emp._id : null,
                    isMapped: !!emp,
                    source: 'manual_recovery',
                    rawData: log
                });
                insertedCount++;
                uniqueDatesToRecalc.add(dateStr);
            } else {
                skippedCount++;
            }
        }

        console.log(`Sync recovery complete: ${insertedCount} new, ${skippedCount} existing.`);

        if (insertedCount > 0) {
            console.log(`Triggering recalculation for affected dates: ${Array.from(uniqueDatesToRecalc).join(', ')}`);
            for (const dStr of uniqueDatesToRecalc) {
                console.log(`Recalculating ${dStr}...`);
                await attendanceService.recalculateAttendanceForDate(new Date(dStr));
            }
        }

        await device.disconnect();
        console.log("DONE");
        process.exit(0);
    } catch (error) {
        console.error("Bulk Fix Error:", error);
        process.exit(1);
    }
};

fixAllSync();
