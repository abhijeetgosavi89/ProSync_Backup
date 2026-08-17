const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const moment = require('moment-timezone');

dotenv.config({ path: path.join(__dirname, '.env') });

// Configuration
const RECALC_ALL = true; // Set to true to recalculate every single date found

async function runForceSync() {
    try {
        if (!process.env.DB_URI_PROD) {
            console.error('❌ Error: DB_URI_PROD is missing in .env');
            process.exit(1);
        }

        console.log('⏳ Connecting to MongoDB...');
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('✅ Connected to MongoDB');

        // Import the compiled services and models
        // Note: We use require because this is a plain node script
        const biometricSyncService = require('./dist/services/biometricSyncService');
        const BiometricLog = mongoose.model('biometricLogs');
        const AttendanceRecord = mongoose.model('attendanceRecords');
        const BiometricDevice = mongoose.model('biometricDevices');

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
        console.log('1. Re-build your backend (npm run build) to apply logic fixes.');
        console.log('2. The data is now fully synced and calculating in the background.');
        console.log('3. Restart your PM2 processes to ensure everything is fresh.');
        
        process.exit(0);
    } catch (err) {
        console.error('💥 CRITICAL ERROR:', err);
        process.exit(1);
    }
}

// Initial delay to ensure DB models are registered via any internal mechanisms if needed
// (In this specific architecture, models are typically registered when files are required)
setTimeout(runForceSync, 1000);
