import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import moment from 'moment-timezone';
import * as attendanceService from '../services/attendanceService';
import * as biometricSyncService from '../services/biometricSyncService';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import AttendanceRecord from '../models/attendanceModel/attendanceRecord.model';
import Employee from '../models/employeeModel/employee.model';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function fixJanSync() {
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

        console.log('\n--- ⏱️ PHASE 1: CORRECTING TIMEZONE SHIFTS ---');
        const janLogs = await BiometricLog.find({
            punchTime: { $gte: JAN_START, $lte: JAN_END }
        });

        let correctedCount = 0;
        for (const log of janLogs) {
            if (log.rawData) {
                const rt = log.rawData.recordTime || log.rawData.timestamp || log.rawData.date;
                if (rt) {
                    // Re-parse using robust IST logic: extract "face digits" regardless of offset
                    const rawDigits = moment.utc(rt).format('YYYY-MM-DD HH:mm:ss');
                    const correctPunchTime = moment.tz(rawDigits, 'Asia/Kolkata').toDate();
                    
                    if (log.punchTime.getTime() !== correctPunchTime.getTime()) {
                        log.punchTime = correctPunchTime;
                        await log.save();
                        correctedCount++;
                    }
                }
            }
        }
        console.log(`✅ Time Correction: ${correctedCount} logs fixed.`);

        console.log('\n--- 🔗 PHASE 2: RE-MAPPING LOGS ---');
        const mappingResult = await biometricSyncService.mapLogsToEmployees();
        console.log(`✅ Mapping Result: ${mappingResult.mapped} logs freshly mapped.`);

        const unmappedJanCount = await BiometricLog.countDocuments({
            punchTime: { $gte: JAN_START, $lte: JAN_END },
            isMapped: false
        });
        console.log(`⚠️ Remaining Unmapped Logs for Jan 2026: ${unmappedJanCount}`);

        if (unmappedJanCount > 0) {
            const unmappedIDs = await BiometricLog.distinct('deviceUserId', {
                punchTime: { $gte: JAN_START, $lte: JAN_END },
                isMapped: false
            });
            console.log('Unknown Biometric IDs with logs:', unmappedIDs);
        }

        console.log('\n--- 📝 PHASE 3: RECALCULATING ATTENDANCE ---');
        const daysInJan = 31;
        for (let i = 1; i <= daysInJan; i++) {
            const dayStr = `2026-01-${String(i).padStart(2, '0')}`;
            const date = moment.tz(dayStr, 'Asia/Kolkata').toDate();
            
            console.log(`📊 Recalculating ${dayStr}...`);
            await attendanceService.recalculateAttendanceForDate(date);
        }

        console.log('\n--- 🏁 JAN 2026 FIX COMPLETE ---');
        process.exit(0);
    } catch (err) {
        console.error('💥 CRITICAL ERROR:', err);
        process.exit(1);
    }
}

fixJanSync();
