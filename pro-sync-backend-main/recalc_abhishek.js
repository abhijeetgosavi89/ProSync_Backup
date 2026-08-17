const mongoose = require('mongoose');
require('dotenv').config();

const recalculateAbhishek = async () => {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log("Connected to DB");

        const attendanceService = require('./src/services/attendanceService');
        
        const employeeId = '68dc1cbbf7f66a9a9f2d55ca';
        const targetDate = new Date('2026-03-09T00:00:00Z');

        console.log(`Recalculating attendance for Abhishek Doiphode on 2026-03-09...`);
        const result = await attendanceService.calculateDailyAttendance(employeeId, targetDate);

        console.log("Calculation Result:");
        console.log(JSON.stringify(result, null, 2));

        process.exit(0);
    } catch (error) {
        console.error("Recalculate Error:", error);
        process.exit(1);
    }
};

recalculateAbhishek();
