import mongoose from 'mongoose';
import moment from 'moment-timezone';
import dotenv from 'dotenv';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import Employee from '../models/employeeModel/employee.model';
import * as attendanceService from '../services/attendanceService';

dotenv.config();

async function aggressiveCleanup() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD || '');
        console.log('✅ Connected to MongoDB');

        const startDate = moment.tz('2025-01-01', 'Asia/Kolkata').startOf('day');
        const endDate = moment.tz('2026-03-31', 'Asia/Kolkata').endOf('day');
        
        console.log(`🚀 Starting aggressive cleanup from ${startDate.format()} to ${endDate.format()}`);

        const employees = await Employee.find({ isDeleted: false, biometricId: { $exists: true, $ne: '' } });
        console.log(`Processing ${employees.length} employees...`);

        for (const emp of employees) {
            const logs = await BiometricLog.find({
                employeeId: emp._id,
                punchTime: { $gte: startDate.toDate(), $lte: endDate.toDate() }
            }).sort({ punchTime: 1 });

            if (logs.length === 0) continue;

            const toDelete = [];
            const processedTimes = new Set();

            // First pass: identify correct times
            logs.forEach(l => {
                processedTimes.add(l.punchTime.getTime());
            });

            // Second pass: identify shifted duplicates AND future punches
            const now = Date.now();
            for (const log of logs) {
                const time = log.punchTime.getTime();
                // Check 1: shifted duplicate (exact 5.5h offset)
                const originalTime = time - 19800000;
                
                // Check 2: future punch (more than 10 mins ahead of current system time)
                const isFuture = (time - now) > 600000; 
                
                if (processedTimes.has(originalTime) || isFuture) {
                    toDelete.push(log._id);
                    const reason = isFuture ? 'FUTURE' : 'SHIFTED';
                    console.log(`🗑️ Deleted ${reason} log for ${emp.firstName} ${emp.lastName}: ${moment(log.punchTime).tz('Asia/Kolkata').format()}`);
                }
            }

            if (toDelete.length > 0) {
                await BiometricLog.deleteMany({ _id: { $in: toDelete } });
                console.log(`✅ Deleted ${toDelete.length} shifted logs for ${emp.firstName} ${emp.lastName}`);
            }
        }

        console.log('✅ Aggressive cleanup complete. Now recalculating attendance...');
        
        // Recalculate range
        let currentDay = startDate.clone();
        while (currentDay.isBefore(moment().add(1, 'day'))) {
            const dateStr = currentDay.format('YYYY-MM-DD');
            await attendanceService.recalculateAttendanceForDate(currentDay.toDate());
            if (currentDay.date() === 1) console.log(`📊 Recalculated for month start: ${dateStr}`);
            currentDay.add(1, 'day');
        }

        console.log('✨ ALL FINISHED!');
        process.exit(0);
    } catch (err) {
        console.error('❌ Error during cleanup:', err);
        process.exit(1);
    }
}

aggressiveCleanup();
