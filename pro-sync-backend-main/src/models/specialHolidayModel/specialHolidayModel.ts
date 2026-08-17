import mongoose from "mongoose";

/**
 * Special Holiday Schema
 * Stores organization-wide holidays that can block employee leave applications
 */
const specialHolidaySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    date: {
        type: Date,
        required: true
    },
    description: {
        type: String,
        required: false,
        trim: true
    },
    isRecurring: {
        type: Boolean,
        default: false // If true, repeats every year
    },
    blocksLeave: {
        type: Boolean,
        default: true // If true, employees can't apply leave on this date
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "employees",
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    modifiedAt: {
        type: Date,
        default: Date.now
    },
    isDeleted: {
        type: Boolean,
        default: false
    }
});

// Index for efficient date-based queries
specialHolidaySchema.index({ date: 1 });
specialHolidaySchema.index({ isDeleted: 1 });

const SpecialHoliday = mongoose.model("specialholiday", specialHolidaySchema);

export default SpecialHoliday;
