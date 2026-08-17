const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkAttendanceDistribution() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ 
        date: Date 
    }));

    const stats = await AttendanceRecord.aggregate([
        {
            $group: {
                _id: {
                    year: { $year: { date: "$date", timezone: "Asia/Kolkata" } },
                    month: { $month: { date: "$date", timezone: "Asia/Kolkata" } }
                },
                count: { $sum: 1 }
            }
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } }
    ]);

    console.log("Monthly Attendance Record Distribution (IST):");
    stats.forEach(s => {
        console.log(`${s._id.year}-${String(s._id.month).padStart(2, '0')}: ${s.count} records`);
    });

    process.exit(0);
}

checkAttendanceDistribution();
