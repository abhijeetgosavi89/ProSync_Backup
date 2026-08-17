/**
 * 📅 Quick single day test script
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });
const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

async function testJan1() {
    await mongoose.connect(mongoUrl);
    const Employee = mongoose.connection.collection('employees');
    const Holiday = mongoose.connection.collection('specialholidays');
    const AttendanceRecord = mongoose.connection.collection('attendancerecords');

    const employees = await Employee.find({ isDeleted: { $ne: true }, biometricId: { $ne: null } }).toArray();
    const allHolidays = await Holiday.find({ isDeleted: { $ne: true } }).toArray();
    const day = new Date('2026-01-01');

    let holiday = allHolidays.find(h => {
        const hDate = new Date(h.date);
        return h.isRecurring ? (hDate.getMonth() === day.getMonth() && hDate.getDate() === day.getDate()) : hDate.toDateString() === day.toDateString();
    });

    console.log("Holiday variable for Jan 1:", !!holiday, holiday ? holiday.name : null);

    const emp = employees[0];
    let status = 'absent';
    if (holiday) status = 'holiday';
    console.log("Status resolved as:", status);

    const rec = await AttendanceRecord.findOne({ employeeId: emp._id, date: new Date('2025-12-31T18:30:00.000Z') });
    console.log("Existing DB record status:", rec ? rec.status : 'Not Found');

    await mongoose.disconnect();
}

testJan1();
