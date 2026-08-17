import mongoose from 'mongoose';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import AttendanceRecord from '../models/attendanceModel/attendanceRecord.model';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import Employee from '../models/employeeModel/employee.model';
import Leave from '../models/leaveModel/leaveModel';
import SpecialHoliday from '../models/specialHolidayModel/specialHolidayModel';
import moment from 'moment-timezone';

/**
 * 📊 Attendance Service
 * Calculates daily attendance from biometric logs.
 * First punch = check-in, last punch = check-out.
 * Handles shift-based status computation, reports, and exports.
 */

// ========== TYPES ==========

interface ShiftConfig {
    startTime: string;   // "08:45"
    endTime: string;     // "18:15"
    dayStartTime: string; // "06:00"
    durationMinutes: number;
    graceMinutes: number;
    halfDayThresholdMinutes: number;
    fullDayThresholdMinutes: number;
    lateThresholdTime?: string;
    latePolicyEnabled?: boolean;
    punchInAfterThreshold?: string;
    punchOutBeforeThreshold?: string;
    autoTriggersEnabled?: boolean;
}

// ========== HELPERS ==========

/**
 * Parse "HH:mm" string into { hours, minutes }
 */
function parseTimeString(timeStr: string): { hours: number; minutes: number } {
    const [h, m] = timeStr.split(':').map(Number);
    return { hours: h || 0, minutes: m || 0 };
}

/**
 * Create a Date object for a specific time on a given date in IST
 */
function setTimeOnDate(date: Date, timeStr: string): Date {
    const { hours, minutes } = parseTimeString(timeStr);
    return moment.tz(date, 'Asia/Kolkata').set({ hour: hours, minute: minutes, second: 0, millisecond: 0 }).toDate();
}

/**
 * Get midnight-normalized date (start of day in IST)
 * Always returns 18:30 UTC of previous day (which is 00:00 IST)
 */
function normalizeDate(date: Date): Date {
    return moment.tz(date, 'Asia/Kolkata').startOf('day').toDate();
}

/**
 * Get IST-adjusted start and end of day in UTC.
 * Uses IST calendar day (00:00 IST to 23:59:59 IST) as the boundary.
 * This prevents early morning punches (e.g., 3-4 AM) from the next calendar
 * day bleeding into the previous day's attendance window, which caused
 * absurd 20+ hour worked durations.
 */
function getDayBounds(date: Date, dayStartTime: string): { start: Date; end: Date } {
    const dayStart = moment.tz(date, 'Asia/Kolkata').startOf('day');
    return {
        start: dayStart.toDate(),
        end: dayStart.clone().endOf('day').toDate()
    };
}

/**
 * Get day name from date (in IST context)
 */
function getDayName(date: Date): string {
    return moment.tz(date, 'Asia/Kolkata').format('dddd').toLowerCase();
}

// ========== CORE CALCULATION ==========

/**
 * Calculate daily attendance for a specific employee on a specific date
 */
export const calculateDailyAttendance = async (
    employeeId: string,
    date: Date,
    settings?: any,
    holidays?: any[]
) => {
    try {
        if (!settings) {
            settings = await AttendanceSettings.getSettings();
        }

        const shift: ShiftConfig = {
            startTime: settings.shift?.startTime || '08:45',
            endTime: settings.shift?.endTime || '18:15',
            dayStartTime: settings.shift?.dayStartTime || '06:00',
            durationMinutes: settings.shift?.durationMinutes || 570,
            graceMinutes: settings.shift?.graceMinutes || 0,
            halfDayThresholdMinutes: settings.shift?.halfDayThresholdMinutes || 285,
            fullDayThresholdMinutes: settings.shift?.fullDayThresholdMinutes || 480,
            lateThresholdTime: settings.rules?.lateComingPolicy?.thresholdTime || '08:55',
            latePolicyEnabled: settings.rules?.lateComingPolicy?.enabled ?? true,
            punchInAfterThreshold: settings.rules?.autoHalfDayTriggers?.punchInAfter || '11:00',
            punchOutBeforeThreshold: settings.rules?.autoHalfDayTriggers?.punchOutBefore || '17:00',
            autoTriggersEnabled: settings.rules?.autoHalfDayTriggers?.enabled ?? true
        };

        const { start, end } = getDayBounds(date, shift.dayStartTime);
        const shiftStartTime = setTimeOnDate(date, shift.startTime);
        const shiftEndTime = setTimeOnDate(date, shift.endTime);

        // Get all punches for this employee on this date
        const logs = await BiometricLog.find({
            employeeId: new mongoose.Types.ObjectId(employeeId),
            punchTime: { $gte: start, $lte: end }
        }).sort({ punchTime: 1 }).lean();

        const normalizedDate = normalizeDate(date);

        // 1. Check Special Holidays
        if (!holidays) {
            holidays = await SpecialHoliday.find({ isDeleted: false });
        }
        const holiday = holidays.find((h: any) => {
            const hDate = moment.tz(h.date, 'Asia/Kolkata');
            const targetDate = moment.tz(date, 'Asia/Kolkata');
            
            if (h.isRecurring) {
                return hDate.month() === targetDate.month() && hDate.date() === targetDate.date();
            }
            return hDate.isSame(targetDate, 'day');
        });

        // 2. Check Leaves
        const leave = await Leave.findOne({
            employeeId: new mongoose.Types.ObjectId(employeeId),
            from: { $lte: end },
            to: { $gte: start },
            status: 'Approved',
            isDeleted: false
        });

        // 3. Extract punches
        const totalPunches = logs.length;
        
        // --- SMART LOGIN LOGIC ---
        // Find the latest punch before shift start (if multiple morning punches exist)
        let firstPunch: Date | undefined = undefined;
        let lastPunch: Date | undefined = undefined;

        if (totalPunches > 0) {
            // Check-out is always the absolute latest punch in the window
            lastPunch = new Date(logs[logs.length - 1].punchTime);

            // Latest punch BEFORE shiftStartTime
            const punchesBeforeShift = logs.filter(p => new Date(p.punchTime) <= shiftStartTime);
            
            if (punchesBeforeShift.length > 0) {
                // Latest punch before shift (Smart Login)
                firstPunch = new Date(punchesBeforeShift[punchesBeforeShift.length - 1].punchTime);
            } else {
                // Arrived late: use the very first punch available
                firstPunch = new Date(logs[0].punchTime);
            }
        }

        const punchLog = logs.map(l => ({
            time: new Date(l.punchTime),
            source: l.source || 'sync',
            deviceIp: l.deviceIp || '',
            location: l.location,
            browser: l.browserInfo
        }));

        // 4. Calculate Raw Worked Minutes
        let workedMinutes = 0;
        if (totalPunches === 1) {
            const singlePunchPolicy = settings.rules?.singlePunchPolicy || 'half_day';
            if (singlePunchPolicy === 'half_day') workedMinutes = shift.halfDayThresholdMinutes;
            else if (singlePunchPolicy === 'absent') workedMinutes = 0;
        } else if (totalPunches > 1 && firstPunch && lastPunch) {
            workedMinutes = Math.round((lastPunch.getTime() - firstPunch.getTime()) / 60000);
        }

        // Shift calculations
        const effectiveStartTime = new Date(shiftStartTime.getTime() + shift.graceMinutes * 60000);
        
        const isLate = firstPunch ? firstPunch > effectiveStartTime : false;
        const lateByMinutes = isLate && firstPunch ? Math.round((firstPunch.getTime() - shiftStartTime.getTime()) / 60000) : 0;
        
        const isEarlyLeave = lastPunch && totalPunches > 1 ? lastPunch < shiftEndTime : false;
        const earlyLeaveByMinutes = isEarlyLeave && lastPunch ? Math.round((shiftEndTime.getTime() - lastPunch.getTime()) / 60000) : 0;

        // 5. Calculate Status combinations
        let status = 'absent';
        let leaveInfo: any = undefined;
        let holidayInfo: any = undefined;

        const isWeekend = !(settings.rules?.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']).includes(moment.tz(date, 'Asia/Kolkata').format('dddd').toLowerCase());

        if (holiday) {
            holidayInfo = { isHoliday: true, holidayName: holiday.name, holidayId: holiday._id };
            status = workedMinutes > 0 ? 'holiday_work' : 'holiday';
        } else if (leave) {
            // Apply Leave Rules
            const dur = leave.durationType || 'Full Day';
            leaveInfo = {
                isOnLeave: true,
                leaveId: leave._id,
                leaveType: leave.type,
                leaveDuration: dur,
                leaveHours: leave.hours || (dur === 'Half Day' ? 4.5 : 9)
            };

            if (dur === 'Full Day') {
                status = 'on_leave';
            } else if (dur === 'Half Day') {
                status = workedMinutes >= shift.halfDayThresholdMinutes ? 'present' : 'half_day';
            } else if (dur === 'Short Leave') {
                const requiredMins = shift.durationMinutes - ((leave.hours || 1) * 60);
                leaveInfo.adjustedExpectedMinutes = requiredMins;
                // Allow a small grace margin of 85% for short leaves effectively making them present
                status = workedMinutes >= requiredMins * 0.85 ? 'short_leave' : (workedMinutes >= shift.halfDayThresholdMinutes ? 'half_day' : 'absent');
            }
        } else if (isWeekend) {
            status = workedMinutes > 0 ? 'wo_work' : 'weekend'; 
        } else {
            // Standard working day
            if (workedMinutes === 0) {
                status = 'absent';
            } else {
                // --- NEW HR STRICT RULES ---
                const punchInLimit = setTimeOnDate(date, shift.punchInAfterThreshold || '11:00');
                const punchOutLimit = setTimeOnDate(date, shift.punchOutBeforeThreshold || '17:00');
                
                const isAutoHalfDay = shift.autoTriggersEnabled && ((firstPunch && firstPunch > punchInLimit) || (lastPunch && lastPunch < punchOutLimit));

                if (isAutoHalfDay) {
                    status = 'half_day';
                } else if (workedMinutes < shift.halfDayThresholdMinutes) {
                    status = 'half_day';
                } else if (isLate && shift.latePolicyEnabled) {
                    // Check if hitting the late limit for the month
                    const currentMonthStart = moment.tz(date, "Asia/Kolkata").startOf('month').toDate();
                    const lateThresholdTime = setTimeOnDate(date, shift.lateThresholdTime || '08:55');
                    const lateLimit = settings.rules?.lateComingPolicy?.limitToDeduct || 3;

                    // Count lates (between threshold and 10:00 AM as per policy) for the current month
                    // We only count if this specific punch is between 08:55 and 10:00
                    const policyMaxTime = setTimeOnDate(date, '10:00');
                    
                    if (firstPunch && firstPunch > lateThresholdTime && firstPunch <= policyMaxTime) {
                         const monthLates = await AttendanceRecord.countDocuments({
                             employeeId: new mongoose.Types.ObjectId(employeeId),
                             date: { $gte: currentMonthStart, $lt: normalizedDate },
                             isLate: true,
                             // Use moment to extract hours in IST for matching
                             $expr: {
                                 $and: [
                                     { $gte: [{ $hour: { date: "$firstPunch", timezone: "Asia/Kolkata" } }, 8] },
                                     { $lte: [{ $hour: { date: "$firstPunch", timezone: "Asia/Kolkata" } }, 10] }
                                 ]
                             }
                         });
                         
                         // If this is the 3rd, 6th, etc. late mark
                         if ((monthLates + 1) % lateLimit === 0) {
                             status = 'half_day';
                         } else {
                             status = 'late';
                         }
                    } else if (firstPunch && firstPunch > policyMaxTime) {
                        // If after 10:00 AM but before 11:00 AM, it's still late (or potentially half day depending on interpretation)
                        // The policy specifically says "arrives between 08:55 AM and 10:00 AM three times... deduct half-day"
                        // If they arrive at 10:05 AM, it's just 'late' unless workedMinutes < threshold or it hits the 11:00 AM rule.
                        status = 'late';
                    } else {
                        status = 'present';
                    }
                } else {
                    status = 'present';
                }
            }
        }

        // Overtime check
        const isOvertime = workedMinutes > shift.durationMinutes && settings.rules?.enableOvertime;
        const overtimeMinutes = isOvertime ? workedMinutes - shift.durationMinutes : 0;

        return await upsertAttendanceRecord(employeeId, normalizedDate, {
            firstPunch,
            lastPunch,
            punchLog,
            totalPunches,
            workedMinutes,
            status,
            isLate,
            lateByMinutes,
            isEarlyLeave,
            earlyLeaveByMinutes,
            isOvertime,
            overtimeMinutes,
            shift,
            leaveInfo,
            holidayInfo,
        });
    } catch (error) {
        console.error(`❌ [ATTENDANCE] Error calculating attendance for ${employeeId} on ${date}:`, error);
        throw error;
    }
};

/**
 * Upsert attendance record
 */
async function upsertAttendanceRecord(
    employeeId: string,
    date: Date,
    data: {
        firstPunch?: Date;
        lastPunch?: Date;
        punchLog?: any[];
        totalPunches?: number;
        workedMinutes?: number;
        status: string;
        isLate?: boolean;
        lateByMinutes?: number;
        isEarlyLeave?: boolean;
        earlyLeaveByMinutes?: number;
        isOvertime?: boolean;
        overtimeMinutes?: number;
        shift: ShiftConfig;
        leaveInfo?: any;
        holidayInfo?: any;
    }
) {
    const hours = Math.floor((data.workedMinutes || 0) / 60);
    const mins = (data.workedMinutes || 0) % 60;

    const record = await AttendanceRecord.findOneAndUpdate(
        {
            employeeId: new mongoose.Types.ObjectId(employeeId),
            date
        },
        {
            $set: {
                firstPunch: data.firstPunch || null,
                lastPunch: data.lastPunch || null,
                punchLog: data.punchLog || [],
                totalPunches: data.totalPunches || 0,
                workedMinutes: data.workedMinutes || 0,
                workedHours: parseFloat(((data.workedMinutes || 0) / 60).toFixed(2)),
                workedDisplay: `${hours}h ${mins}m`,
                status: data.status,
                shiftStart: data.shift.startTime,
                shiftEnd: data.shift.endTime,
                shiftDurationMinutes: data.shift.durationMinutes,
                isLate: data.isLate || false,
                lateByMinutes: data.lateByMinutes || 0,
                isEarlyLeave: data.isEarlyLeave || false,
                earlyLeaveByMinutes: data.earlyLeaveByMinutes || 0,
                isOvertime: data.isOvertime || false,
                overtimeMinutes: data.overtimeMinutes || 0,
                ...(data.leaveInfo && { leaveInfo: data.leaveInfo }),
                ...(data.holidayInfo && { holidayInfo: data.holidayInfo }),
                lastCalculatedAt: new Date(),
                updatedAt: new Date()
            },
            $setOnInsert: {
                employeeId: new mongoose.Types.ObjectId(employeeId),
                date,
                createdAt: new Date()
            }
        },
        { upsert: true, new: true }
    );

    return record;
}

// ========== BATCH CALCULATION ==========

/**
 * Recalculate attendance for ALL employees on a given date
 */
export const recalculateAttendanceForDate = async (date: Date) => {
    try {
        const settings = await AttendanceSettings.getSettings();

        // Get all employees with biometricId
        const employees = await Employee.find(
            { isDeleted: false, biometricId: { $ne: null, $exists: true } },
            { _id: 1, firstName: 1, lastName: 1 }
        ).lean();

        console.log(`📊 [ATTENDANCE] Calculating attendance for ${employees.length} employees on ${date.toDateString()}`);

        const holidays = await SpecialHoliday.find({ isDeleted: false });

        let processed = 0;
        for (const emp of employees) {
            await calculateDailyAttendance(emp._id.toString(), date, settings, holidays);
            processed++;
        }

        console.log(`✅ [ATTENDANCE] Processed ${processed} employees for ${date.toDateString()}`);
        return { processed, date: date.toDateString() };
    } catch (error) {
        console.error('❌ [ATTENDANCE] Error in recalculateAttendanceForDate:', error);
        throw error;
    }
};

/**
 * Mark absent for employees with no punches on a working day
 */
export const markAbsentForDate = async (date: Date) => {
    try {
        const settings = await AttendanceSettings.getSettings();
        const dayName = getDayName(date);
        const workingDays = (settings as any).rules?.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

        if (!workingDays.includes(dayName)) {
            console.log(`ℹ️ [ATTENDANCE] ${date.toDateString()} is not a working day, skipping absent marking`);
            return { marked: 0 };
        }

        const normalizedDate = normalizeDate(date);

        // Check for holiday
        const allHolidays = await SpecialHoliday.find({ isDeleted: false });
        const holiday = allHolidays.find((h: any) => {
            const hDate = new Date(h.date);
            if (h.isRecurring) {
                return hDate.getMonth() === normalizedDate.getMonth() && hDate.getDate() === normalizedDate.getDate();
            }
            return hDate.toDateString() === normalizedDate.toDateString();
        });

        if (holiday) {
            console.log(`ℹ️ [ATTENDANCE] ${date.toDateString()} is a holiday (${holiday.name}), skipping absent marking`);
            return { marked: 0 };
        }

        // Get employees who DON'T have an attendance record for this date
        const allEmployees = await Employee.find(
            { isDeleted: false, biometricId: { $ne: null, $exists: true } },
            { _id: 1 }
        ).lean();

        const existingRecords = await AttendanceRecord.find(
            { date: normalizedDate },
            { employeeId: 1 }
        ).lean();

        const existingIds = new Set(existingRecords.map(r => r.employeeId.toString()));
        const missingEmployees = allEmployees.filter(e => !existingIds.has(e._id.toString()));

        let markedCount = 0;
        for (const emp of missingEmployees) {
            await AttendanceRecord.create({
                employeeId: emp._id,
                date: normalizedDate,
                status: 'absent',
                shiftStart: (settings as any).shift?.startTime || '08:45',
                shiftEnd: (settings as any).shift?.endTime || '18:15',
                shiftDurationMinutes: (settings as any).shift?.durationMinutes || 570,
                workedDisplay: '0h 0m',
                lastCalculatedAt: new Date()
            });
            markedCount++;
        }

        if (markedCount > 0) {
            console.log(`⚠️ [ATTENDANCE] Marked ${markedCount} employees as absent for ${date.toDateString()}`);
        }

        return { marked: markedCount };
    } catch (error) {
        console.error('❌ [ATTENDANCE] Error marking absent:', error);
        return { marked: 0 };
    }
};

// ========== QUERIES ==========

/**
 * Get attendance for an employee over a date range
 */
export const getEmployeeAttendance = async (
    employeeId: string,
    startDate: Date,
    endDate: Date
) => {
    const records = await AttendanceRecord.find({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        date: { $gte: normalizeDate(startDate), $lte: normalizeDate(endDate) }
    }).sort({ date: -1 }).lean();

    return records;
};

/**
 * Get team attendance for a specific date
 */
export const getTeamAttendance = async (date: Date) => {
    const normalizedDate = normalizeDate(date);

    const records = await AttendanceRecord.find({ date: normalizedDate })
        .populate('employeeId', 'firstName lastName email department designation biometricId initials color')
        .sort({ status: 1 })
        .lean();

    // Summary stats
    const summary = {
        total: records.length,
        present: records.filter(r => r.status === 'present').length,
        late: records.filter(r => r.status === 'late').length,
        halfDay: records.filter(r => r.status === 'half_day').length,
        absent: records.filter(r => r.status === 'absent').length,
        onLeave: records.filter(r => r.status === 'on_leave').length,
        regularised: records.filter(r => r.status === 'regularised').length,
        weekend: records.filter(r => r.status === 'weekend').length,
    };

    return { records, summary, date: normalizedDate };
};

/**
 * Get attendance summary stats for an employee
 */
export const getAttendanceSummary = async (
    employeeId: string,
    startDate: Date,
    endDate: Date
) => {
    const records = await AttendanceRecord.find({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        date: { $gte: normalizeDate(startDate), $lte: normalizeDate(endDate) }
    }).lean();

    const totalWorkingDays = records.filter(r => r.status !== 'weekend' && r.status !== 'holiday').length;
    const presentDays = records.filter(r => ['present', 'late', 'regularised'].includes(r.status)).length;
    const absentDays = records.filter(r => r.status === 'absent').length;
    const halfDays = records.filter(r => r.status === 'half_day').length;
    const lateDays = records.filter(r => r.isLate).length;
    const earlyLeaves = records.filter(r => r.isEarlyLeave).length;
    const totalWorkedMinutes = records.reduce((sum, r) => sum + (r.workedMinutes || 0), 0);
    const avgWorkedMinutes = presentDays > 0 ? Math.round(totalWorkedMinutes / presentDays) : 0;

    return {
        totalWorkingDays,
        presentDays,
        absentDays,
        halfDays,
        lateDays,
        earlyLeaves,
        totalWorkedMinutes,
        totalWorkedHours: parseFloat((totalWorkedMinutes / 60).toFixed(2)),
        avgWorkedMinutes,
        avgWorkedDisplay: `${Math.floor(avgWorkedMinutes / 60)}h ${avgWorkedMinutes % 60}m`,
        attendancePercentage: totalWorkingDays > 0 ? parseFloat(((presentDays / totalWorkingDays) * 100).toFixed(1)) : 0,
        regularisedDays: records.filter(r => r.isRegularised).length,
        records
    };
};

/**
 * Get punch logs for an employee on a specific date (for detailed view)
 */
export const getEmployeePunchLogs = async (employeeId: string, date: Date) => {
    const settings = await AttendanceSettings.getSettings();
    const dayStartTime = settings.shift?.dayStartTime || '06:00';
    const { start, end } = getDayBounds(date, dayStartTime);

    const logs = await BiometricLog.find({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        punchTime: { $gte: start, $lte: end }
    }).sort({ punchTime: 1 }).lean();

    const attendanceRecord = await AttendanceRecord.findOne({
        employeeId: new mongoose.Types.ObjectId(employeeId),
        date: normalizeDate(date)
    }).lean();

    return { logs, attendanceRecord };
};

/**
 * Export attendance data as array (for CSV/Excel generation)
 */
export const getAttendanceExportData = async (
    startDate: Date,
    endDate: Date,
    employeeIds?: string[]
) => {
    const query: any = {
        date: { $gte: normalizeDate(startDate), $lte: normalizeDate(endDate) }
    };

    if (employeeIds && employeeIds.length > 0) {
        query.employeeId = { $in: employeeIds.map(id => new mongoose.Types.ObjectId(id)) };
    }

    const records = await AttendanceRecord.find(query)
        .populate('employeeId', 'firstName lastName email department designation biometricId')
        .sort({ date: -1, 'employeeId.firstName': 1 })
        .lean();

    // Transform to export-friendly format
    return records.map(r => {
        const emp: any = r.employeeId;
        return {
            'Employee Name': emp ? `${emp.firstName} ${emp.lastName}` : 'Unknown',
            'Email': emp?.email || '',
            'Department': emp?.department || '',
            'Designation': emp?.designation || '',
            'Date': r.date.toLocaleDateString('en-IN'),
            'Day': r.date.toLocaleDateString('en-US', { weekday: 'long' }),
            'First Punch': r.firstPunch ? new Date(r.firstPunch).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-',
            'Last Punch': r.lastPunch ? new Date(r.lastPunch).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-',
            'Total Punches': r.totalPunches || 0,
            'Worked Hours': r.workedDisplay || '0h 0m',
            'Status': r.status?.toUpperCase() || 'ABSENT',
            'Late': r.isLate ? 'Yes' : 'No',
            'Late By (min)': r.lateByMinutes || 0,
            'Early Leave': r.isEarlyLeave ? 'Yes' : 'No',
            'Regularised': r.isRegularised ? 'Yes' : 'No',
        };
    });
};
