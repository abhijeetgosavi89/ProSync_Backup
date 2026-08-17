const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });

async function fixAttendance() {
    try {
        if (!process.env.DB_URI_PROD) {
            console.error('❌ Error: DB_URI_PROD is missing in .env');
            process.exit(1);
        }

        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('✅ Connected to MongoDB');

        // Models
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ punchTime: Date }));
        const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ date: Date }));
        const BiometricDevice = mongoose.model('biometricDevices', new mongoose.Schema({ 
            lastSyncAt: Date,
            lastSyncStatus: String,
            totalSyncedRecords: Number
        }));
        
        console.log('🧹 Preparing for TOTAL Attendance Wipe & Forced Re-sync...');

        // 1. Clear ALL raw biometric logs
        console.log('🗑️ Clearing ALL Biometric Logs...');
        const logResult = await BiometricLog.deleteMany({});
        console.log(`✅ Deleted ${logResult.deletedCount} raw logs.`);

        // 2. Clear ALL calculated attendance records
        console.log('🗑️ Clearing ALL Attendance Records...');
        const attResult = await AttendanceRecord.deleteMany({});
        console.log(`✅ Deleted ${attResult.deletedCount} attendance records.`);

        // 3. Reset Device Sync Metadata (CRITICAL for full re-sync)
        console.log('🔄 Resetting Device Sync Meta (to force full device pull)...');
        const deviceResult = await BiometricDevice.updateMany({}, {
            $set: {
                lastSyncAt: null,
                lastSyncStatus: 'never',
                totalSyncedRecords: 0
            }
        });
        console.log(`✅ Reset sync meta for ${deviceResult.modifiedCount} devices.`);

        console.log('\n--- 🚀 FORCED RE-SYNC PREPPED ---');
        console.log('1. Restart the backend via PM2.');
        console.log('2. The backend will now see "lastSyncAt: null" and pull ALL logs since Dec 2024.');
        console.log('3. Recalculation will happen automatically using the new 6 AM slot and 8:45 AM shift.');
        console.log('   (Note: Pulling 1.5+ years of data may take 10-15 minutes)');

        process.exit(0);
    } catch (err) {
        console.error('❌ Error:', err);
        process.exit(1);
    }
}

fixAttendance();
