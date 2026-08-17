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

async function runResetAll() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD as string);
        console.log('✅ Connected to DB');
        
        // We need to recalculate from January 1, 2025 up to today.
        const startDate = new Date('2025-01-01T00:00:00Z');
        const endDate = new Date();
        
        let currentDate = new Date(startDate);
        let totalDays = 0;
        
        while (currentDate <= endDate) {
            console.log(`Recalculating for ${currentDate.toDateString()}...`);
            await recalculateAttendanceForDate(currentDate);
            
            // Advance by one day
            currentDate.setDate(currentDate.getDate() + 1);
            totalDays++;
        }
        
        console.log(`✅ Recalculate complete for all ${totalDays} days.`);
        process.exit(0);
    } catch (err) {
        console.error('Error in recalculation:', err);
        process.exit(1);
    }
}

runResetAll();
