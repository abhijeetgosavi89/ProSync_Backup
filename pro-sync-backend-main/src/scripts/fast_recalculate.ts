import mongoose from 'mongoose';
import moment from 'moment-timezone';
import dotenv from 'dotenv';
import * as attendanceService from '../services/attendanceService';

dotenv.config();

async function fastRecalculate() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD || '');
        console.log('✅ Connected to MongoDB');

        // Priority 1: Jan 2026 to current
        // Priority 2: 2025 backward (or forward)
        
        const daysToRecalculate: Date[] = [];
        const start = moment.tz('2025-01-01', 'Asia/Kolkata');
        const end = moment.tz('2026-03-31', 'Asia/Kolkata');
        
        let curr = start.clone();
        while (curr.isSameOrBefore(end)) {
            daysToRecalculate.push(curr.toDate());
            curr.add(1, 'day');
        }

        // Reverse so we do newest first (better for user)
        daysToRecalculate.reverse();

        console.log(`🚀 Recalculating ${daysToRecalculate.length} days (parallel)...`);

        const batchSize = 5;
        for (let i = 0; i < daysToRecalculate.length; i += batchSize) {
            const batch = daysToRecalculate.slice(i, i + batchSize);
            await Promise.all(batch.map(async (day) => {
                const dateStr = moment(day).tz('Asia/Kolkata').format('YYYY-MM-DD');
                await attendanceService.recalculateAttendanceForDate(day);
                console.log(`✅ [${dateStr}] Recalculated`);
            }));
            console.log(`--- Processed ${i + batch.length}/${daysToRecalculate.length} days ---`);
        }

        console.log('✨ ALL FINISHED!');
        process.exit(0);
    } catch (err) {
        console.error('❌ Error during fast recalculate:', err);
        process.exit(1);
    }
}

fastRecalculate();
