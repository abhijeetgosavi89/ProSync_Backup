const mongoose = require('mongoose');
require('dotenv').config();

const DB_URI = process.env.DB_URI_PROD;

async function checkAbhishek9th() {
    try {
        await mongoose.connect(DB_URI);
        const biometricId = '97'; // Abhishek
        
        console.log(`🔍 Checking Abhishek's Attendance Record for March 9th...`);

        const emp = await mongoose.connection.db.collection('employees').findOne({biometricId});
        if (!emp) {
            console.error('❌ Abhishek not found.');
            process.exit(1);
        }

        // Attendance Record find by date 2026-03-09 IST (starts at 2026-03-08T18:30:00Z)
        const date = new Date('2026-03-08T18:30:00Z');
        const record = await mongoose.connection.db.collection('attendancerecords').findOne({
            employeeId: emp._id,
            date: date
        });

        if (record) {
            console.log(`\nAttendance Record JSON for March 9th:`);
            console.log(JSON.stringify(record, null, 2));
            
            // Check biometric logs matched explicitly
            const logs = await mongoose.connection.db.collection('biometriclogs').find({
                employeeId: emp._id,
                punchTime: { 
                    $gte: new Date('2026-03-08T18:30:00Z'), 
                    $lte: new Date('2026-03-09T18:30:00Z') 
                }
            }).sort({punchTime: 1}).toArray();

            console.log(`\nPunches for March 9th (as found in biometriclogs):`);
            logs.forEach(l => console.log(`- ${l.punchTime.toISOString()} (${l.punchTime.toLocaleString('en-IN', {timeZone: 'Asia/Kolkata'})})`));
        } else {
            console.log(`\n❌ No attendance record found for Abhishek on March 9th (exact date: ${date.toISOString()}).`);
        }

        process.exit();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

checkAbhishek9th();
