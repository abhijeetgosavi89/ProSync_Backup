import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import moment from 'moment-timezone';
import * as attendanceService from '../services/attendanceService';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function fixTodaySync() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD || '');
        console.log('✅ Connected to MongoDB');

        const TODAY_START = moment.tz('2026-03-16 00:00:00', 'Asia/Kolkata').toDate();
        const TODAY_END = moment.tz('2026-03-16 23:59:59', 'Asia/Kolkata').toDate();

        console.log('\n--- ⏱️ CORRECTING TODAY\'S TIMEZONE SHIFTS ---');
        const logs = await BiometricLog.find({
            punchTime: { $gte: TODAY_START, $lte: TODAY_END }
        });

        let correctedCount = 0;
        let duplicateDeletedCount = 0;

        for (const log of logs) {
            if (log.rawData) {
                const rt = log.rawData.recordTime || log.rawData.timestamp || log.rawData.date;
                if (rt) {
                    const rawDigits = moment.utc(rt).format('YYYY-MM-DD HH:mm:ss');
                    const correctPunchTime = moment.tz(rawDigits, 'Asia/Kolkata').toDate();
                    
                    if (log.punchTime.getTime() !== correctPunchTime.getTime()) {
                        // Check if a log with the correct time already exists to avoid E11000
                        const existing = await BiometricLog.findOne({
                            deviceUserId: log.deviceUserId,
                            deviceIp: log.deviceIp,
                            punchTime: correctPunchTime
                        });

                        if (existing) {
                            // If a correct one exists, this shifted one is a duplicate
                            await BiometricLog.deleteOne({ _id: log._id });
                            duplicateDeletedCount++;
                        } else {
                            log.punchTime = correctPunchTime;
                            await log.save();
                            correctedCount++;
                        }
                    }
                }
            }
        }
        console.log(`✅ Fixed ${correctedCount} logs.`);
        console.log(`🗑️ Deleted ${duplicateDeletedCount} shifted duplicates.`);

        console.log('\n--- 📝 RECALCULATING TODAY\'S ATTENDANCE ---');
        const date = moment.tz('2026-03-16', 'Asia/Kolkata').toDate();
        await attendanceService.recalculateAttendanceForDate(date);

        console.log('\n--- 🏁 TODAY\'S FIX COMPLETE ---');
        process.exit(0);
    } catch (err) {
        console.error('💥 ERROR:', err);
        process.exit(1);
    }
}

fixTodaySync();
