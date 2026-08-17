const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });

async function debugAttendance() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('✅ Connected to MongoDB');

        const Employee = mongoose.model('employees', new mongoose.Schema({ firstName: String, lastName: String, email: String }));
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ employeeId: mongoose.Schema.Types.ObjectId, punchTime: Date, source: String, rawData: Object }));
        const AttendanceRecord = mongoose.model('attendanceRecords', new mongoose.Schema({ employeeId: mongoose.Schema.Types.ObjectId, date: Date, firstPunch: Date, lastPunch: Date, status: String, workedDisplay: String, totalPunches: Number }));

        const user = await Employee.findOne({ firstName: 'Abhijeet', lastName: 'Gosavi' });
        if (!user) {
            console.log('❌ User not found with exact name, trying partial...');
            const altUser = await Employee.findOne({ $or: [{ firstName: /Abhijeet/i }, { email: /abhijeet/i }] });
            if (!altUser) {
                console.log('❌ No user found at all');
                process.exit(1);
            }
            user = altUser;
        }
        console.log(`👤 Found User: ${user._id} (${user.firstName} ${user.lastName} - ${user.email})`);

        console.log('\n--- ATTENDANCE RECORDS (Last 7 days) ---');
        const records = await AttendanceRecord.find({ 
            employeeId: user._id,
            date: { $gte: new Date('2026-03-09') }
        }).sort({ date: -1 });

        records.forEach(r => {
            const dateStr = r.date ? r.date.toISOString() : 'MISSING';
            const firstStr = r.firstPunch ? r.firstPunch.toISOString() : '-';
            const lastStr = r.lastPunch ? r.lastPunch.toISOString() : '-';
            console.log(`Date: ${dateStr} | Status: ${r.status} | Worked: ${r.workedDisplay} | Punches: ${r.totalPunches}`);
            console.log(`   First: ${firstStr} | Last: ${lastStr}`);
        });

        console.log('\n--- BIOMETRIC LOGS (Last 3 days) ---');
        const logs = await BiometricLog.find({
            employeeId: user._id,
            punchTime: { $gte: new Date('2026-03-14') }
        }).sort({ punchTime: 1 });

        logs.forEach(l => {
            const timeStr = l.punchTime ? l.punchTime.toISOString() : 'MISSING';
            console.log(`Time: ${timeStr} | Source: ${l.source} | RawTime: ${l.rawData?.recordTime || l.rawData?.timestamp || '-'}`);
        });

        process.exit(0);
    } catch (err) {
        console.error('❌ Error:', err);
        process.exit(1);
    }
}

debugAttendance();
