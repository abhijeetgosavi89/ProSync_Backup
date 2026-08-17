import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import * as biometricSyncService from '../services/biometricSyncService';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import AttendanceRecord from '../models/attendanceModel/attendanceRecord.model';
import BiometricDevice from '../models/biometricDeviceModel/biometricDevice.model';
import Employee from '../models/employeeModel/employee.model';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function runForceSync() {
    try {
        if (!process.env.DB_URI_PROD) {
            console.error('❌ Error: DB_URI_PROD is missing in .env');
            process.exit(1);
        }

        console.log('⏳ Connecting to MongoDB...');
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('✅ Connected to MongoDB');

        // Ensure models are registered (sometimes needed for background mapping)
        console.log('📋 Models registered:', mongoose.modelNames());

        console.log('\n--- 🧹 PHASE 1: DATA WIPE ---');
        
        console.log('🗑️ Clearing ALL Biometric Logs...');
        const logResult = await BiometricLog.deleteMany({});
        console.log(`✅ Deleted ${logResult.deletedCount} logs.`);

        console.log('🗑️ Clearing ALL Attendance Records...');
        const attResult = await AttendanceRecord.deleteMany({});
        console.log(`✅ Deleted ${attResult.deletedCount} records.`);

        console.log('🔄 Resetting Device Sync Metadata...');
        const deviceResult = await BiometricDevice.updateMany({}, {
            $set: {
                lastSyncAt: null,
                lastSyncStatus: 'never',
                totalSyncedRecords: 0
            }
        });
        console.log(`✅ Reset ${deviceResult.modifiedCount} devices.`);

        console.log('\n--- 📡 PHASE 2: FULL DEVICE SYNC ---');
        
        const devices = await BiometricDevice.find({ isActive: true });
        if (devices.length === 0) {
            console.error('❌ No active devices found to sync.');
            process.exit(1);
        }

        for (const device of devices) {
            console.log(`🚀 Starting MANUAL FULL SYNC for ${device.name} (${device.ip})...`);
            console.log('   (This will pull ALL records since Dec 2024. Please wait...)');
            
            // forceRecalculate = true, forceFullSync = true
            const result = await biometricSyncService.fetchAndSyncLogs(device.ip, device.port, true, true);
            
            if (result.success) {
                console.log(`✅ SUCCESS: Pulled ${result.totalFetched} total records.`);
                console.log(`✨ Created ${result.newRecords} fresh database entries.`);
            } else {
                console.error(`❌ FAILED for ${device.ip}:`, result.error || result.message);
            }
        }

        console.log('\n--- 🏁 ALL PHASES COMPLETE ---');
        console.log('The ENTIRE history has been pulled and recalculated.');
        console.log('Please restart your PM2 processes to apply the latest logic.');
        
        process.exit(0);
    } catch (err) {
        console.error('💥 CRITICAL ERROR:', err);
        process.exit(1);
    }
}

// Initial delay to ensure everything is initialized
setTimeout(runForceSync, 1000);
