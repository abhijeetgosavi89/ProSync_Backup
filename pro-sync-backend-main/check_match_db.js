const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });
const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

async function check() {
    await mongoose.connect(mongoUrl);
    const Holiday = mongoose.connection.collection('specialholidays');
    const allHolidays = await Holiday.find({ isDeleted: { $ne: true } }).toArray();

    const startDate = new Date('2026-01-01');
    for (let day = new Date(startDate); day <= new Date('2026-01-31'); day.setDate(day.getDate() + 1)) {
        let holiday = allHolidays.find(h => {
            const hDate = new Date(h.date);
            return h.isRecurring ? (hDate.getMonth() === day.getMonth() && hDate.getDate() === day.getDate()) : hDate.toDateString() === day.toDateString();
        });
        if (holiday) {
             console.log(`Matched on ${day.toDateString()}: ${holiday.title || holiday.name}`);
        }
    }
    await mongoose.disconnect();
}
check();
