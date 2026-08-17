import BiometricLog from './src/models/biometricLogModel/biometricLog.model';
import * as attendanceService from './src/services/attendanceService';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import moment from 'moment-timezone';

dotenv.config();

async function deepDebug() {
    await mongoose.connect(process.env.DB_URI_PROD || '');
    console.log('✅ Connected to MongoDB');

    const employeeId = '68ef2524b1dd254953bc6314';
    const targetDate = moment.tz('2026-03-16', 'Asia/Kolkata').toDate();
    
    console.log(`🚀 Checking logs in DB for ${employeeId} on ${targetDate}`);
    
    // Call the actual service function
    const result = await attendanceService.calculateDailyAttendance(employeeId, targetDate);
    
    console.log(`Result:`, JSON.stringify(result, null, 2));

    process.exit(0);
}

deepDebug();
