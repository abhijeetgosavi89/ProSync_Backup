const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });
const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

async function check() {
    await mongoose.connect(mongoUrl);
    const AttendanceRecord = mongoose.connection.collection('attendancerecords');
    const start = new Date('2025-12-31T18:30:00.000Z');
    
    const count = await AttendanceRecord.countDocuments({ date: start });
    console.log('Total records on 2026-01-01 IST:', count);
    
    const sample = await AttendanceRecord.findOne({ date: start });
    console.log('Sample for Jan 1 IST:', sample);

    await mongoose.disconnect();
}
check();
