import mongoose from 'mongoose';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as attendanceService from './src/services/attendanceService';
import * as biometricSyncService from './src/services/biometricSyncService';
import BiometricLog from './src/models/biometricLogModel/biometricLog.model';
import Employee from './src/models/employeeModel/employee.model';

dotenv.config();

const ZKDevice = require('zk-attendance-sdk');

const fixAllSync = async () => {
    try {
        await mongoose.connect(process.env.DB_URI_PROD as string);
        console.log("Connected to DB");

        const ip = '192.168.10.4';
        const port = 4370;

        console.log(`Connecting to device ${ip}...`);
        const device = new ZKDevice(ip, port, 15000, 12000);
        await device.createSocket();
        
        console.log("Fetching logs...");
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;
        
        console.log(`Total records on device: ${attendances.length}`);

        // Define range for fix: March 8 to March 10
        const startFix = new Date('2026-03-08T00:00:00Z');
        const endFix = new Date('2026-03-12T23:59:59Z');

        const filtered = attendances.filter((log: any) => {
            const time = new Date(log.recordTime || log.timestamp || log.date);
            return time >= startFix && time <= endFix;
        });

        console.log(`Found ${filtered.length} records in fix range on device.`);

        // Pre-fetch employee map for speed
        const employees = await Employee.find({ biometricId: { $ne: null } });
        const empMap = new Map();
        employees.forEach(e => empMap.set(String(e.biometricId), e));

        let insertedCount = 0;
        let skippedCount = 0;
        
        const uniqueDatesToRecalc = new Set<string>();

        const bulkOps = [];

        for (const log of filtered) {
            const uid = String(log.deviceUserId || log.uid || log.id || log.userId || '');
            const punchTime = new Date(log.recordTime || log.timestamp || log.date);
            const dateStr = punchTime.toISOString().split('T')[0];

            // Manual check for now to be safe, but bulkWrite would be better 
            // In a small recovery script, findOne is fine just slow
            const existing = await BiometricLog.findOne({
                deviceUserId: uid,
                punchTime: punchTime
            });

            if (!existing) {
                const emp = empMap.get(uid);
                await BiometricLog.create({
                    deviceUserId: uid,
                    punchTime: punchTime,
                    deviceIp: ip,
                    deviceName: 'Main Entrance (Recovery)',
                    employeeId: emp ? emp._id : null,
                    isMapped: !!emp,
                    source: 'sync', // Setting as sync so standard triggers work
                    rawData: log,
                    processedForAttendance: false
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
        console.log("DONE READY TO CHECK AGAIN");
        process.exit(0);
    } catch (error) {
        console.error("Bulk Fix Error:", error);
        process.exit(1);
    }
};

fixAllSync();
