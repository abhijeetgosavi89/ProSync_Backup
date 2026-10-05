import mongoose from 'mongoose';
import BiometricLog from '../models/biometricLogModel/biometricLog.model';
import AttendanceRecord from '../models/attendanceModel/attendanceRecord.model';
import AttendanceSettings from '../models/attendanceSettingsModel/attendanceSettings.model';
import Employee from '../models/employeeModel/employee.model';
import Leave from '../models/leaveModel/leaveModel';
import SpecialHoliday from '../models/specialHolidayModel/specialHolidayModel';
import moment from 'moment-timezone';
import { dedupePunches } from './biometric/punchTime';
import { resolveShiftFor } from './shiftService';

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

// ========== HOLIDAYS ==========

/**
 * The special holiday falling on `date` (IST), if any. Recurring holidays match
 * on month + day every year. Used by daily calculation AND absent marking so
 * both agree on what a holiday is.
 */
export function findHolidayFor(date: Date, holidays: any[] = []): any | null {
    const target = moment.tz(date, 'Asia/Kolkata');
    return holidays.find((h: any) => {
        if (!h || h.isDeleted) return false;
        const hDate = moment.tz(h.date, 'Asia/Kolkata');
        if (h.isRecurring) return hDate.month() === target.month() && hDate.date() === target.date();
        return hDate.isSame(target, 'day');
    }) || null;
}

// ========== CORE CALCULATION ==========

/**
 * Calculate daily attendance for a specific employee on a specific date
 */
/**
 * Data preloaded for many employees at once (see recalculateAttendanceForDate),
 * so a batch run doesn't issue one log query and one leave query per employee.
 */
export interface AttendancePrefetch {
    logsByEmployee: Map<string, any[]>;
    leavesByEmployee: Map<string, any[]>;
}

export const calculateDailyAttendance = async (
    employeeId: string,
    date: Date,
    settings?: any,
    holidays?: any[],
    prefetch?: AttendancePrefetch
) => {
    try {
        if (!settings) {
            settings = await AttendanceSettings.getSettings();
        }

        // Per-employee shift (effective-dated). Only an explicitly assigned,
        // non-default shift overrides the global settings — so employees with no
        // assignment calculate exactly as before.
        const { shift: assigned, explicit } = await resolveShiftFor(employeeId, date);
        const own: any = explicit ? assigned : null;
        const minutesBetween = (a: string, b: string) => {
            const [ah, am] = a.split(':').map(Number);
            const [bh, bm] = b.split(':').map(Number);
            let d = bh * 60 + bm - (ah * 60 + am);
            if (d <= 0) d += 24 * 60; // night shift crosses midnight
            return d;
        };

        const shift: ShiftConfig = {
            startTime: own?.startTime || settings.shift?.startTime || '08:45',
            endTime: own?.endTime || settings.shift?.endTime || '18:15',
            dayStartTime: own?.dayStartTime || settings.shift?.dayStartTime || '06:00',
            durationMinutes: own ? minutesBetween(own.startTime, own.endTime) : settings.shift?.durationMinutes || 570,
            graceMinutes: own ? own.graceMinutes || 0 : settings.shift?.graceMinutes || 0,
            halfDayThresholdMinutes: own?.halfDayThresholdMinutes || settings.shift?.halfDayThresholdMinutes || 285,
            fullDayThresholdMinutes: own?.fullDayThresholdMinutes || settings.shift?.fullDayThresholdMinutes || 480,
            lateThresholdTime: own?.lateThresholdTime || settings.rules?.lateComingPolicy?.thresholdTime || '08:55',
            latePolicyEnabled: settings.rules?.lateComingPolicy?.enabled ?? true,
            punchInAfterThreshold: settings.rules?.autoHalfDayTriggers?.punchInAfter || '11:00',
            punchOutBeforeThreshold: settings.rules?.autoHalfDayTriggers?.punchOutBefore || '17:00',
            autoTriggersEnabled: settings.rules?.autoHalfDayTriggers?.enabled ?? true
        };

        const { start, end } = getDayBounds(date, shift.dayStartTime);
        const shiftStartTime = setTimeOnDate(date, shift.startTime);
        const shiftEndTime = setTimeOnDate(date, shift.endTime);

        // Get all punches for this employee on this date. The same punch can be stored
        // twice (LAN device + eSSL Cloud) or double-tapped — collapse those within 60 s.
        const rawLogs = prefetch
            ? (prefetch.logsByEmployee.get(employeeId) || []).filter((l: any) => l.punchTime >= start && l.punchTime <= end)
            : await BiometricLog.find({
                employeeId: new mongoose.Types.ObjectId(employeeId),
                punchTime: { $gte: start, $lte: end }
            })
                .select('punchTime source deviceIp location browserInfo')
                .sort({ punchTime: 1 })
                .lean();
        const logs = dedupePunches(rawLogs as any[]);

        const normalizedDate = normalizeDate(date);

        // 1. Check Special Holidays
        if (!holidays) {
            holidays = await SpecialHoliday.find({ isDeleted: false });
        }
        const holiday = findHolidayFor(date, holidays);

        // 2. Check Leaves
        const leave: any = prefetch
            ? (prefetch.leavesByEmployee.get(employeeId) || []).find((l: any) => new Date(l.from) <= end && new Date(l.to) >= start) || null
            : await Leave.findOne({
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

        // Apply Lunch Deduction if configured and employee worked > 5 hours
        const lunchDeduction = settings.rules?.lunchDeductionMinutes || 0;
        if (lunchDeduction > 0 && workedMinutes > 300) {
            workedMinutes = Math.max(0, workedMinutes - lunchDeduction);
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

        const isWeekend = own
            ? (own.weeklyOffs || []).includes(moment.tz(date, 'Asia/Kolkata').day())
            : !(settings.rules?.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']).includes(moment.tz(date, 'Asia/Kolkata').format('dddd').toLowerCase());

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
                const preferPunches = settings.rules?.leaveRules?.fullDayLeaveWithPunches === 'prefer_punches';
                if (preferPunches && workedMinutes >= shift.fullDayThresholdMinutes) {
                    status = 'present';
                    leaveInfo.conflict = 'worked_on_full_day_leave';
                } else {
                    status = 'on_leave';
                }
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
            // A holiday that was deleted must not leave its name behind on the record.
            ...(data.holidayInfo ? {} : { $unset: { holidayInfo: 1 } }),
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
 * One query for the day's punches and one for approved leaves, for every
 * employee in the run. The window is wide (−12h … +48h around the date) so any
 * shift's day-start boundary is covered; calculateDailyAttendance narrows it.
 */
export async function prefetchAttendanceData(employeeIds: any[], date: Date): Promise<AttendancePrefetch> {
    const base = normalizeDate(date).getTime();
    const windowStart = new Date(base - 12 * 3600_000);
    const windowEnd = new Date(base + 48 * 3600_000);
    const ids = employeeIds.map((id) => new mongoose.Types.ObjectId(String(id)));

    const [logs, leaves] = await Promise.all([
        BiometricLog.find({ employeeId: { $in: ids }, punchTime: { $gte: windowStart, $lte: windowEnd } })
            .select('employeeId punchTime source deviceIp location browserInfo')
            .sort({ punchTime: 1 })
            .lean(),
        Leave.find({ employeeId: { $in: ids }, from: { $lte: windowEnd }, to: { $gte: windowStart }, status: 'Approved', isDeleted: false }).lean(),
    ]);

    const logsByEmployee = new Map<string, any[]>();
    for (const l of logs as any[]) {
        const k = String(l.employeeId);
        if (!logsByEmployee.has(k)) logsByEmployee.set(k, []);
        logsByEmployee.get(k)!.push(l);
    }
    const leavesByEmployee = new Map<string, any[]>();
    for (const l of leaves as any[]) {
        const k = String(l.employeeId);
        if (!leavesByEmployee.has(k)) leavesByEmployee.set(k, []);
        leavesByEmployee.get(k)!.push(l);
    }
    return { logsByEmployee, leavesByEmployee };
}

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
        const prefetch = await prefetchAttendanceData(employees.map((e: any) => e._id), date);

        // Bounded parallelism: each employee writes its own record, so they are independent.
        let processed = 0;
        const CONCURRENCY = 8;
        for (let i = 0; i < employees.length; i += CONCURRENCY) {
            const chunk = employees.slice(i, i + CONCURRENCY);
            const results = await Promise.allSettled(
                chunk.map((emp: any) => calculateDailyAttendance(emp._id.toString(), date, settings, holidays, prefetch))
            );
            processed += results.filter((r) => r.status === 'fulfilled').length;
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

        // Special holidays are company leave: everyone without a record gets "holiday".
        const allHolidays = await SpecialHoliday.find({ isDeleted: false }).lean();
        const holiday: any = findHolidayFor(date, allHolidays as any[]);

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
        if (missingEmployees.length) {
            try {
                const inserted = await AttendanceRecord.insertMany(
                    missingEmployees.map((emp) => ({
                        employeeId: emp._id,
                        date: normalizedDate,
                        status: holiday ? 'holiday' : 'absent',
                        ...(holiday ? { holidayInfo: { isHoliday: true, holidayName: holiday.name, holidayId: holiday._id } } : {}),
                        shiftStart: (settings as any).shift?.startTime || '08:45',
                        shiftEnd: (settings as any).shift?.endTime || '18:15',
                        shiftDurationMinutes: (settings as any).shift?.durationMinutes || 570,
                        workedDisplay: '0h 0m',
                        lastCalculatedAt: new Date()
                    })),
                    { ordered: false }
                );
                markedCount = inserted.length;
            } catch (err: any) {
                // A record created concurrently hits the unique index — keep the rest.
                markedCount = err?.insertedDocs?.length ?? err?.result?.insertedCount ?? 0;
                if (err?.code !== 11000 && !err?.writeErrors) throw err;
            }
        }

        if (markedCount > 0) {
            console.log(holiday
                ? `🎉 [ATTENDANCE] Marked ${markedCount} employees on holiday (${holiday.name}) for ${date.toDateString()}`
                : `⚠️ [ATTENDANCE] Marked ${markedCount} employees as absent for ${date.toDateString()}`);
        }

        return { marked: markedCount };
    } catch (error) {
        console.error('❌ [ATTENDANCE] Error marking absent:', error);
        return { marked: 0 };
    }
};

/**
 * Re-apply special holidays to attendance for one date: recalculates everyone
 * (holiday / holiday_work / back to normal if the holiday was removed) and fills
 * missing records. Future dates are skipped — the nightly job handles them.
 */
export const applyHolidayToAttendance = async (date: Date) => {
    const day = moment.tz(date, 'Asia/Kolkata').startOf('day');
    if (day.isAfter(moment.tz('Asia/Kolkata').startOf('day'))) return { skipped: true, date: day.format('YYYY-MM-DD') };
    const d = day.toDate();
    const recalculated = await recalculateAttendanceForDate(d);
    const filled = await markAbsentForDate(d);
    return { date: day.format('YYYY-MM-DD'), processed: recalculated.processed, filled: filled.marked };
};

/** Backfill: every holiday date (incl. this year's occurrence of recurring ones) up to today in `year`. */
export const applyAllHolidaysForYear = async (year = moment.tz('Asia/Kolkata').year()) => {
    const holidays: any[] = await SpecialHoliday.find({ isDeleted: false }).lean();
    const today = moment.tz('Asia/Kolkata').endOf('day');
    const dates = new Set<string>();
    for (const h of holidays) {
        const d = moment.tz(h.date, 'Asia/Kolkata');
        const occurrence = h.isRecurring ? d.clone().year(year) : d;
        if (occurrence.year() === year && occurrence.isSameOrBefore(today)) dates.add(occurrence.format('YYYY-MM-DD'));
    }
    const results = [];
    for (const ds of [...dates].sort()) {
        results.push(await applyHolidayToAttendance(moment.tz(ds, 'Asia/Kolkata').toDate()));
    }
    return { year, dates: results };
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
        holiday: records.filter(r => r.status === 'holiday').length,
        holidayWork: records.filter(r => r.status === 'holiday_work').length,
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
    // Working on a holiday or weekly off counts as presence.
    const presentDays = records.filter(r => ['present', 'late', 'regularised', 'holiday_work', 'wo_work'].includes(r.status)).length;
    const holidayDays = records.filter(r => r.status === 'holiday' || r.status === 'holiday_work').length;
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
        holidays: holidayDays,
        holidayNames: [...new Set(records.map((r: any) => r.holidayInfo?.holidayName).filter(Boolean))],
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
            'Holiday': (r as any).holidayInfo?.holidayName || '',
            'Late': r.isLate ? 'Yes' : 'No',
            'Late By (min)': r.lateByMinutes || 0,
            'Early Leave': r.isEarlyLeave ? 'Yes' : 'No',
            'Regularised': r.isRegularised ? 'Yes' : 'No',
        };
    });
};

/**
 * 🔄 Recalculate attendance for a specific employee across a date range
 */
export const recalculateAttendanceForDateRange = async (
    employeeId: string,
    fromDate: Date | string,
    toDate: Date | string
) => {
    const start = moment.tz(fromDate, 'Asia/Kolkata').startOf('day');
    const end = moment.tz(toDate, 'Asia/Kolkata').startOf('day');
    const settings = await AttendanceSettings.getSettings();
    const holidays = await SpecialHoliday.find({ isDeleted: false });

    const current = start.clone();
    const processedDates: string[] = [];

    while (current.isSameOrBefore(end, 'day')) {
        const targetDate = current.toDate();
        await calculateDailyAttendance(employeeId, targetDate, settings, holidays);
        processedDates.push(current.format('YYYY-MM-DD'));
        current.add(1, 'day');
    }

    return {
        employeeId,
        daysProcessed: processedDates.length,
        dates: processedDates
    };
};

/**
 * 🔄 Batch recalculate attendance for all or selected employees across a date range
 */
export const recalculateAllAttendanceForDateRange = async (
    fromDate: Date | string,
    toDate: Date | string,
    employeeIds?: string[]
) => {
    // 1. Auto-link/map all biometric logs to current employee biometric IDs before recalculation
    try {
        const bioSyncService = await import('./biometricSyncService');
        await bioSyncService.mapLogsToEmployees(employeeIds && employeeIds.length === 1 ? employeeIds[0] : undefined);
    } catch (e) {
        // Non-fatal
    }

    let targetEmployees: any[] = [];
    if (employeeIds && employeeIds.length > 0) {
        targetEmployees = await Employee.find({
            _id: { $in: employeeIds.map(id => new mongoose.Types.ObjectId(id)) },
            isDeleted: false
        }).select('_id firstName lastName biometricId').lean();
    } else {
        // Only target employees with biometricId configured to avoid wasteful empty computations
        targetEmployees = await Employee.find({
            isDeleted: false,
            biometricId: { $ne: null, $exists: true }
        }).select('_id firstName lastName biometricId').lean();
    }

    const settings = await AttendanceSettings.getSettings();
    const holidays = await SpecialHoliday.find({ isDeleted: false });

    let totalRecords = 0;
    const start = moment.tz(fromDate, 'Asia/Kolkata').startOf('day');
    const end = moment.tz(toDate, 'Asia/Kolkata').startOf('day');

    const CONCURRENCY = 10;
    for (let i = 0; i < targetEmployees.length; i += CONCURRENCY) {
        const batch = targetEmployees.slice(i, i + CONCURRENCY);
        await Promise.all(batch.map(async (emp) => {
            const current = start.clone();
            while (current.isSameOrBefore(end, 'day')) {
                try {
                    await calculateDailyAttendance(emp._id.toString(), current.toDate(), settings, holidays);
                    totalRecords++;
                } catch (err: any) {
                    console.error(`Error calculating attendance for ${emp._id} on ${current.format('YYYY-MM-DD')}:`, err.message);
                }
                current.add(1, 'day');
            }
        }));
    }

    return {
        totalEmployees: targetEmployees.length,
        totalRecordsCalculated: totalRecords
    };
};

