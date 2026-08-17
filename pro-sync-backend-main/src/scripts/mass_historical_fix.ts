import mongoose from 'mongoose';
import moment from 'moment-timezone';
import dotenv from 'dotenv';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import * as attendanceService from '../services/attendanceService';

dotenv.config();

async function runMassFix() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD || '');
        console.log('✅ Connected to MongoDB');

        const startDate = moment.tz('2025-01-01', 'Asia/Kolkata').startOf('day');
        const endDate = moment.tz('2026-02-28', 'Asia/Kolkata').endOf('day');
        
        console.log(`🚀 Starting mass fix from ${startDate.format()} to ${endDate.format()}`);

        let currentDay = startDate.clone();
        
        while (currentDay.isSameOrBefore(endDate)) {
            const dateStr = currentDay.format('YYYY-MM-DD');
            const dayStart = currentDay.clone().startOf('day').toDate();
            const dayEnd = currentDay.clone().endOf('day').toDate();

            // 1. Find logs for this day that need fixing
            const logs = await BiometricLog.find({
                punchTime: { $gte: dayStart, $lte: dayEnd },
                rawData: { $exists: true }
            });

            if (logs.length > 0) {
                const bulkOps = [];
                const logsToDelete = [];
                
                for (const log of logs) {
                    const rt = log.rawData.recordTime || log.rawData.timestamp || log.rawData.date;
                    if (rt) {
                        const rawDigits = moment.utc(rt).format('YYYY-MM-DD HH:mm:ss');
                        const correctPunchTime = moment.tz(rawDigits, 'Asia/Kolkata').toDate();
                        
                        if (log.punchTime.getTime() !== correctPunchTime.getTime()) {
                            // Check if a record with the correct time already exists
                            const existing = await BiometricLog.findOne({
                                deviceUserId: log.deviceUserId,
                                deviceIp: log.deviceIp,
                                punchTime: correctPunchTime,
                                _id: { $ne: log._id }
                            });

                            if (existing) {
                                // Delete the shifted duplicate
                                logsToDelete.push(log._id);
                            } else {
                                bulkOps.push({
                                    updateOne: {
                                        filter: { _id: log._id },
                                        update: { $set: { punchTime: correctPunchTime } }
                                    }
                                });
                            }
                        }
                    }
                }

                if (logsToDelete.length > 0) {
                    await BiometricLog.deleteMany({ _id: { $in: logsToDelete } });
                    console.log(`🗑️ [${dateStr}] Deleted ${logsToDelete.length} shifted duplicates`);
                }

                if (bulkOps.length > 0) {
                    await BiometricLog.bulkWrite(bulkOps);
                    console.log(`✅ [${dateStr}] Fixed ${bulkOps.length} logs`);
                }
            }

            // 2. Recalculate attendance for the day
            // This handles all employees for this specific date
            await attendanceService.recalculateAttendanceForDate(currentDay.toDate());
            console.log(`📊 [${dateStr}] Attendance recalculated`);

            currentDay.add(1, 'day');
        }

        console.log('✅ Mass historical fix complete!');
        process.exit(0);
    } catch (err) {
        console.error('❌ Error during mass fix:', err);
        process.exit(1);
    }
}

runMassFix();
