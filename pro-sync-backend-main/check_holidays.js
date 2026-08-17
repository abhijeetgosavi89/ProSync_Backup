const mongoose = require('mongoose');
require('dotenv').config();

async function checkHolidays() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const SpecialHoliday = mongoose.model('specialHolidays', new mongoose.Schema({ name: String, date: Date, isRecurring: Boolean }));
        const holidays = await SpecialHoliday.find({ isDeleted: { $ne: true } });
        
        console.log('Holidays in Jan 2026:');
        holidays.forEach(h => {
            const date = new Date(h.date);
            if (date.getMonth() === 0) {
                console.log(`${h.name}: ${date.toDateString()} (Recurring: ${h.isRecurring})`);
            } else if (h.isRecurring) {
                // Check if it's recurring for Jan
                // (Though usually date field stores the specific date of the year)
                if (date.getMonth() === 0) {
                     console.log(`${h.name}: Jan ${date.getDate()} (Recurring)`);
                }
            }
        });

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkHolidays();
