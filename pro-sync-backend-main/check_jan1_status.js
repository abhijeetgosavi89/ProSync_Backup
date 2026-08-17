const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });
const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

async function check() {
    await mongoose.connect(mongoUrl);
    const AttendanceRecord = mongoose.connection.collection('attendancerecords');
    const start = new Date('2025-12-31T18:30:00.000Z');
    
    const countHol = await AttendanceRecord.countDocuments({ date: start, status: 'holiday' });
    console.log('Total holiday records on Jan 1:', countHol);
    const countAbs = await AttendanceRecord.countDocuments({ date: start, status: 'absent' });
    console.log('Total absent records on Jan 1:', countAbs);

    await mongoose.disconnect();
}
check();
