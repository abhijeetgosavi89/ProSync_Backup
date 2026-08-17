require('dotenv').config();
const { recalculateAttendanceForDate } = require('./build/services/attendanceService');
const mongoose = require('mongoose');

async function runReset() {
    await mongoose.connect(process.env.DB_URI_PROD);
    console.log('✅ Connected to DB');
    
    // We will recalculate only the last 7 days to restore the immediate UI quickly.
    // The rest can be calculated when they view reports.
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        console.log(`Recalculating for ${d.toDateString()}...`);
        await recalculateAttendanceForDate(d);
    }
    console.log('✅ Recalculate complete for the last 7 days.');
    process.exit(0);
}

runReset();
