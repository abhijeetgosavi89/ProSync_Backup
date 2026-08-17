/**
 * 📅 January 2026 Attendance Recalculation Script (Native JS)
 * 
 * This script recreates the attendanceRecords from the biometricLogs
 * specifically for January 2026.
 */

const mongoose = require('mongoose');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '.env') });

const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV || process.env.MONGODB_URI;

// ─── UTILS ───────────────────────────────────────────
function normalizeDate(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}

function getDayBounds(date) {
    // We assume server is in IST or we adjust to IST
    // For queries, we use the literal date range
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    return { start, end };
}

function getDayName(date) {
    return date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
}

function setTimeOnDate(date, timeStr) {
    const [h, m] = timeStr.split(':').map(Number);
    const d = new Date(date);
    d.setHours(h || 0, m || 0, 0, 0);
    return d;
}

// ─── MAIN ────────────────────────────────────────────
async function main() {
    if (!mongoUrl) { console.error('❌ No MongoDB URI'); process.exit(1); }
    await mongoose.connect(mongoUrl);
    console.log('✅ Connected to MongoDB');

    const BiometricLog = mongoose.connection.collection('biometriclogs');
    const AttendanceRecord = mongoose.connection.collection('attendancerecords');
    const Employee = mongoose.connection.collection('employees');
    const Settings = mongoose.connection.collection('attendancesettings');
    const Holiday = mongoose.connection.collection('specialholidays');
    const Leave = mongoose.connection.collection('leaves');

    const config = await Settings.findOne({}) || {};
    const shift = config.shift || { startTime: '08:45', endTime: '18:15', durationMinutes: 570, graceMinutes: 0, halfDayThresholdMinutes: 285, fullDayThresholdMinutes: 480 };
    const rules = config.rules || { workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], enableOvertime: true };

    const employees = await Employee.find({ isDeleted: { $ne: true }, biometricId: { $ne: null } }).toArray();
    console.log(`👥 Processing ${employees.length} employees...`);

    const allHolidays = await Holiday.find({ isDeleted: { $ne: true } }).toArray();

    const startDate = new Date('2026-01-01');
    const endDate = new Date('2026-01-31');
    
    let totalUpdated = 0;

    for (let day = new Date(startDate); day <= endDate; day.setDate(day.getDate() + 1)) {
        const { start, end } = getDayBounds(day);
        const normalizedDate = normalizeDate(day);
        const dayName = getDayName(day);
        const isWeekend = !rules.workingDays.includes(dayName);

        console.log(`\n📅 Date: ${day.toDateString()}`);

        for (const emp of employees) {
            // Find all punches for this employee on this day
            const logs = await BiometricLog.find({
                employeeId: emp._id,
                punchTime: { $gte: start, $lte: end }
            }).sort({ punchTime: 1 }).toArray();

            // Check if already on leave or holiday
            let holiday = allHolidays.find(h => {
                const hDate = new Date(h.date);
                return h.isRecurring ? (hDate.getMonth() === day.getMonth() && hDate.getDate() === day.getDate()) : hDate.toDateString() === day.toDateString();
            });
            
            const leave = await Leave.findOne({
                employeeId: emp._id,
                from: { $lte: end },
                to: { $gte: start },
                status: 'Approved',
                isDeleted: { $ne: true }
            });

            if (logs.length === 0) {
                let status = 'absent';
                if (holiday) status = 'holiday';
                else if (isWeekend) status = 'weekend';
                else if (leave) status = 'on_leave';

                // We only need to upsert if it's NOT a weekend/holiday OR if it's a working day
                // Actually, let's upsert for ALL to ensure clean state
                await AttendanceRecord.updateOne(
                    { employeeId: emp._id, date: normalizedDate },
                    { $set: {
                        employeeId: emp._id,
                        date: normalizedDate,
                        status: status,
                        totalPunches: 0,
                        workedMinutes: 0,
                        workedDisplay: '0h 0m',
                        shift: shift,
                        lastCalculatedAt: new Date()
                    }},
                    { upsert: true }
                );
                continue;
            }

            // Calculate attendance stats
            const firstPunch = logs[0].punchTime;
            const lastPunch = logs[logs.length - 1].punchTime;
            const totalPunches = logs.length;
            
            let workedMinutes = 0;
            if (totalPunches === 1) {
                workedMinutes = shift.halfDayThresholdMinutes; // Default policy
            } else {
                workedMinutes = Math.round((lastPunch - firstPunch) / 60000);
            }

            const shiftStartTime = setTimeOnDate(day, shift.startTime);
            const shiftEndTime = setTimeOnDate(day, shift.endTime);
            const effectiveStartTime = new Date(shiftStartTime.getTime() + (shift.graceMinutes || 0) * 60000);
            
            const isLate = firstPunch > effectiveStartTime;
            const lateByMinutes = isLate ? Math.round((firstPunch - shiftStartTime) / 60000) : 0;
            const isEarlyLeave = lastPunch < shiftEndTime;
            const earlyLeaveByMinutes = isEarlyLeave ? Math.round((shiftEndTime - lastPunch) / 60000) : 0;

            let status = 'present';
            if (workedMinutes < shift.halfDayThresholdMinutes) status = 'half_day';
            else if (isLate) status = 'late';

            // Override for holidays/weekends
            holiday = allHolidays.find(h => {
                const hDate = new Date(h.date);
                return h.isRecurring ? (hDate.getMonth() === day.getMonth() && hDate.getDate() === day.getDate()) : hDate.toDateString() === day.toDateString();
            });
            if (holiday) status = 'holiday_work';
            else if (isWeekend) status = 'present'; // Weekend work

            const workedHours = Math.floor(workedMinutes / 60);
            const workedMinsRem = workedMinutes % 60;

            await AttendanceRecord.updateOne(
                { employeeId: emp._id, date: normalizedDate },
                { $set: {
                    employeeId: emp._id,
                    date: normalizedDate,
                    firstPunch,
                    lastPunch,
                    totalPunches,
                    workedMinutes,
                    workedDisplay: `${workedHours}h ${workedMinsRem}m`,
                    status,
                    isLate,
                    lateByMinutes,
                    isEarlyLeave,
                    earlyLeaveByMinutes,
                    shift: shift,
                    punchLog: logs.map(l => ({ time: l.punchTime, source: l.source, deviceIp: l.deviceIp })),
                    lastCalculatedAt: new Date()
                }},
                { upsert: true }
            );
            totalUpdated++;
            process.stdout.write('.');
        }
    }

    console.log(`\n\n✅ Done! Updated/created ${totalUpdated} attendance records for January 2026.`);
    await mongoose.disconnect();
}

main().catch(console.error);
