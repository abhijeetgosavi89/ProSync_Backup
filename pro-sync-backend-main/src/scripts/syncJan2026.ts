import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import moment from 'moment-timezone';
import * as biometricSyncService from '../services/biometricSyncService';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import AttendanceRecord from '../models/attendanceModel/attendanceRecord.model';
import BiometricDevice from '../models/biometricDeviceModel/biometricDevice.model';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function runJanSync() {
    try {
        if (!process.env.DB_URI_PROD) {
            console.error('❌ Error: DB_URI_PROD is missing in .env');
            process.exit(1);
        }

        console.log('⏳ Connecting to MongoDB...');
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('✅ Connected to MongoDB');

        const JAN_START = moment.tz('2026-01-01 00:00:00', 'Asia/Kolkata').toDate();
        const JAN_END = moment.tz('2026-01-31 23:59:59', 'Asia/Kolkata').toDate();

        console.log(`\n--- 🧹 PHASE 1: TARGETED CLEANUP (JAN 2026) ---`);
        
        console.log(`🗑️ Removing Biometric Logs for Jan 2026...`);
        const logResult = await BiometricLog.deleteMany({
            punchTime: { $gte: JAN_START, $lte: JAN_END }
        });
        console.log(`✅ Deleted ${logResult.deletedCount} logs.`);

        console.log(`🗑️ Removing Attendance Records for Jan 2026...`);
        const attResult = await AttendanceRecord.deleteMany({
            date: { $gte: JAN_START, $lte: JAN_END }
        });
        console.log(`✅ Deleted ${attResult.deletedCount} records.`);

        console.log('\n--- 📡 PHASE 2: TARGETED SYNC ---');
        
        const devices = await BiometricDevice.find({ isActive: true });
        for (const device of devices) {
            console.log(`🚀 Fetching records from ${device.name} (${device.ip})...`);
            
            // We do a "Full Sync" trigger but with our new timezone fix it should be fast
            // Note: The service itself usually pulls all and we filter.
            // For this specific script, we'll let fetchAndSyncLogs run but it will only
            // populate the dates it finds.
            
            const result = await biometricSyncService.fetchAndSyncLogs(device.ip, device.port, true, true);
            
            if (result.success) {
                console.log(`✅ Device Sync Processed. Check your dashboard for Jan 2026.`);
            } else {
                console.error(`❌ FAILED for ${device.ip}:`, result.error || result.message);
            }
        }

        console.log('\n--- 🏁 JAN 2026 SYNC COMPLETE ---');
        console.log('Please check the "My Attendance" page for January 2026.');
        process.exit(0);
    } catch (err) {
        console.error('💥 CRITICAL ERROR:', err);
        process.exit(1);
    }
}

setTimeout(runJanSync, 1000);
