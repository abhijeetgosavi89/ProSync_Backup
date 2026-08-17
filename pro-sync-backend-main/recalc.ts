import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import { recalculateAttendanceForDate } from './src/services/attendanceService';
import Employee from './src/models/employeeModel/employee.model';
import BiometricLog from './src/models/biometricLogModel/biometricLog.model';
import AttendanceRecord from './src/models/attendanceModel/attendanceRecord.model';
import AttendanceSettings from './src/models/attendanceSettingsModel/attendanceSettings.model';
import SpecialHoliday from './src/models/specialHolidayModel/specialHolidayModel';
import Leave from './src/models/leaveModel/leaveModel';

async function runReset() {
    await mongoose.connect(process.env.DB_URI_PROD as string);
    console.log('✅ Connected to DB');
    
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
