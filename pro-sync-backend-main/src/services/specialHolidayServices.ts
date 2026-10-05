import SpecialHoliday from "../models/specialHolidayModel/specialHolidayModel";
import moment from "moment-timezone";

/**
 * Special Holiday Services
 * CRUD operations for organization-wide special holidays
 */

// Get all holidays (non-deleted)
export const getAllHolidays = async () => {
    try {
        const totalCount = await SpecialHoliday.countDocuments({});
        const deletedCount = await SpecialHoliday.countDocuments({ isDeleted: true });

        const holidays = await SpecialHoliday.find({ isDeleted: false })
            .sort({ date: 1 });

        return {
            success: true,
            holidays,
            debugInfo: {
                totalInDB: totalCount,
                deletedInDB: deletedCount,
                returned: holidays.length
            }
        };
    } catch (error: any) {
        console.error("Error fetching holidays:", error);
        return { success: false, message: error.message };
    }
};

// Get holidays for a specific year (including recurring ones)
export const getHolidaysForYear = async (year: number) => {
    try {
        const startOfYear = moment().year(year).startOf('year').toDate();
        const endOfYear = moment().year(year).endOf('year').toDate();

        // Get non-recurring holidays in the date range
        const nonRecurring = await SpecialHoliday.find({
            isDeleted: false,
            isRecurring: false,
            date: { $gte: startOfYear, $lte: endOfYear }
        });

        // Get recurring holidays and adjust dates to current year
        const recurring = await SpecialHoliday.find({
            isDeleted: false,
            isRecurring: true
        });

        const adjustedRecurring = recurring.map((h: any) => {
            const originalDate = moment(h.date);
            const adjustedDate = originalDate.clone().year(year);
            return {
                ...h.toObject(),
                date: adjustedDate.toDate(),
                _originalDate: h.date
            };
        });

        const allHolidays = [...nonRecurring, ...adjustedRecurring];
        allHolidays.sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

        return { success: true, holidays: allHolidays };
    } catch (error: any) {
        console.error("Error fetching holidays for year:", error);
        return { success: false, message: error.message };
    }
};

/**
 * After a holiday is added / moved / deleted, re-apply attendance for the
 * affected dates in the background (only dates up to today). Never blocks
 * or fails the holiday save itself.
 */
function refreshAttendanceFor(dates: (Date | undefined | null)[], isRecurring = false) {
    const year = moment().year();
    const targets = dates.filter(Boolean).map((d) => {
        const m = moment(d as Date);
        return isRecurring ? m.year(year).toDate() : m.toDate();
    });
    setImmediate(async () => {
        try {
            const { applyHolidayToAttendance } = await import("./attendanceService");
            for (const d of targets) {
                const r = await applyHolidayToAttendance(d);
                if (!(r as any).skipped) console.log(`🎉 [HOLIDAYS] Attendance re-applied for ${(r as any).date}`);
            }
        } catch (err) {
            console.error("❌ [HOLIDAYS] Could not re-apply attendance:", err);
        }
    });
}

// Add a new holiday
export const addHoliday = async (data: any) => {
    try {
        console.log("📝 Service: Adding new holiday with data:", JSON.stringify(data));

        const holiday = await SpecialHoliday.create({
            name: data.name,
            date: new Date(data.date),
            description: data.description || "",
            isRecurring: data.isRecurring || false,
            blocksLeave: data.blocksLeave !== false, // Default true
            createdBy: data.createdBy,
            createdAt: new Date(),
            modifiedAt: new Date(),
            isDeleted: false
        });

        console.log("✅ Service: Holiday saved successfully:", holiday._id);
        refreshAttendanceFor([holiday.date], holiday.isRecurring);

        // IMMEDIATE VERIFICATION
        const count = await SpecialHoliday.countDocuments({});
        console.log("🔢 Service: Immediate DB Count after save:", count);

        return {
            success: true,
            holiday,
            message: "Holiday added successfully",
            debug: { immediateCount: count, id: holiday._id }
        };
    } catch (error: any) {
        console.error("❌ Service: Error adding holiday:", error);
        return { success: false, message: error.message };
    }
};

// Update an existing holiday
export const updateHoliday = async (data: any) => {
    try {
        const before: any = await SpecialHoliday.findById(data.id).lean();
        const holiday = await SpecialHoliday.findByIdAndUpdate(
            data.id,
            {
                name: data.name,
                date: new Date(data.date),
                description: data.description || "",
                isRecurring: data.isRecurring || false,
                blocksLeave: data.blocksLeave !== false,
                modifiedAt: new Date()
            },
            { new: true }
        );

        if (!holiday) {
            return { success: false, message: "Holiday not found" };
        }

        refreshAttendanceFor([before?.date, holiday.date], holiday.isRecurring || before?.isRecurring);
        return { success: true, holiday, message: "Holiday updated successfully" };
    } catch (error: any) {
        console.error("Error updating holiday:", error);
        return { success: false, message: error.message };
    }
};

// Soft delete a holiday
export const deleteHoliday = async (id: string) => {
    try {
        const holiday = await SpecialHoliday.findByIdAndUpdate(
            id,
            { isDeleted: true, modifiedAt: new Date() },
            { new: true }
        );

        if (!holiday) {
            return { success: false, message: "Holiday not found" };
        }

        refreshAttendanceFor([holiday.date], (holiday as any).isRecurring);
        return { success: true, message: "Holiday deleted successfully" };
    } catch (error: any) {
        console.error("Error deleting holiday:", error);
        return { success: false, message: error.message };
    }
};

// Check if a date is a blocked holiday
export const isDateBlocked = async (date: Date) => {
    try {
        const checkDate = moment(date).startOf('day');
        const year = checkDate.year();

        // Check non-recurring holidays
        const nonRecurringBlock = await SpecialHoliday.findOne({
            isDeleted: false,
            blocksLeave: true,
            isRecurring: false,
            date: {
                $gte: checkDate.toDate(),
                $lt: checkDate.clone().add(1, 'day').toDate()
            }
        });

        if (nonRecurringBlock) {
            return { isBlocked: true, holiday: nonRecurringBlock };
        }

        // Check recurring holidays (compare month and day)
        const recurringHolidays = await SpecialHoliday.find({
            isDeleted: false,
            blocksLeave: true,
            isRecurring: true
        });

        for (const holiday of recurringHolidays) {
            const holidayMoment = moment(holiday.date);
            if (holidayMoment.month() === checkDate.month() &&
                holidayMoment.date() === checkDate.date()) {
                return { isBlocked: true, holiday };
            }
        }

        return { isBlocked: false };
    } catch (error: any) {
        console.error("Error checking blocked date:", error);
        return { isBlocked: false, error: error.message };
    }
};

export default {
    getAllHolidays,
    getHolidaysForYear,
    addHoliday,
    updateHoliday,
    deleteHoliday,
    isDateBlocked
};
