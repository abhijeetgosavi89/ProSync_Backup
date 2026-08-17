import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import moment from 'moment-timezone';
import * as attendanceService from '../services/attendanceService';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function finalFixToday() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD || '');
        console.log('✅ Connected to MongoDB');

        const TODAY_START = moment.tz('2026-03-16 00:00:00', 'Asia/Kolkata').toDate();
        // Check for any log today OR in the future (shifted ones)
        const rangeStart = TODAY_START;

        console.log('\n--- ⏱️ CLEANING UP FUTURE SHIFTED LOGS ---');
        // Any log with time > now + 1 hour is almost certainly a shifted duplicate or error
        const futureLimit = new Date(Date.now() + 60 * 60 * 1000); 
        
        const logs = await BiometricLog.find({
            punchTime: { $gte: rangeStart }
        });

        let shiftedDeleted = 0;
        let corrected = 0;

        for (const log of logs) {
            // Logic: If punchTime > futureLimit, it's definitely wrong.
            // If rawData exists, try to recover the true time.
            if (log.punchTime > futureLimit) {
                if (log.rawData) {
                    const rt = log.rawData.recordTime || log.rawData.timestamp || log.rawData.date;
                    // If rt is a string representing IST digits, e.g. "2026-03-16 09:05:36",
                    // and it was stored as 09:05 UTC, then it's shifted.
                    // If the raw data itself says 09:05 AM and it's 5:00 PM now, 09:05 IST is past.
                    // The "future" punch 07:28 PM comes from 01:58 PM IST being stored as 01:58 PM UTC.
                    
                    const rawDigits = moment(rt).format('YYYY-MM-DD HH:mm:ss');
                    const correctPunchTime = moment.tz(rawDigits, 'Asia/Kolkata').toDate();

                    if (correctPunchTime <= futureLimit) {
                        // Check if correct one exists
                        const existing = await BiometricLog.findOne({
                            deviceUserId: log.deviceUserId,
                            deviceIp: log.deviceIp,
                            punchTime: correctPunchTime,
                            _id: { $ne: log._id }
                        });

                        if (existing) {
                            await BiometricLog.deleteOne({ _id: log._id });
                            shiftedDeleted++;
                        } else {
                            log.punchTime = correctPunchTime;
                            await log.save();
                            corrected++;
                        }
                    } else {
                        // Even corrected it's in future? Might be a real future punch or bad data.
                        // But for 7:20pm today which hasn't happened yet, we should probably remove it.
                        await BiometricLog.deleteOne({ _id: log._id });
                        shiftedDeleted++;
                    }
                } else {
                    // No raw data to recover, and it's in the future. Better safe to delete.
                    await BiometricLog.deleteOne({ _id: log._id });
                    shiftedDeleted++;
                }
            }
        }

        console.log(`✅ Fixed ${corrected} logs.`);
        console.log(`🗑️ Deleted ${shiftedDeleted} future/shifted logs.`);

        console.log('\n--- 📝 RECALCULATING TODAY\'S ATTENDANCE ---');
        const date = moment.tz('2026-03-16', 'Asia/Kolkata').toDate();
        await attendanceService.recalculateAttendanceForDate(date);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

finalFixToday();
