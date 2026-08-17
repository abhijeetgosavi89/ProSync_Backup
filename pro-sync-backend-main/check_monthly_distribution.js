const mongoose = require('mongoose');
const moment = require('moment-timezone');
require('dotenv').config();

async function checkMonthlyDistribution() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
        punchTime: Date 
    }));

    const stats = await BiometricLog.aggregate([
        {
            $group: {
                _id: {
                    year: { $year: { date: "$punchTime", timezone: "Asia/Kolkata" } },
                    month: { $month: { date: "$punchTime", timezone: "Asia/Kolkata" } }
                },
                count: { $sum: 1 }
            }
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } }
    ]);

    console.log("Monthly Log Distribution (IST):");
    stats.forEach(s => {
        console.log(`${s._id.year}-${String(s._id.month).padStart(2, '0')}: ${s.count} logs`);
    });

    process.exit(0);
}

checkMonthlyDistribution();
