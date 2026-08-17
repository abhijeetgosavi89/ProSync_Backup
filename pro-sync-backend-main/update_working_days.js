const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });
const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

async function update() {
    await mongoose.connect(mongoUrl);
    const result = await mongoose.connection.collection('attendancesettings').updateOne(
        { _singleton: 'attendance_settings' },
        { $set: { 'rules.workingDays': ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'] } }
    );
    console.log('Update result:', result);
    await mongoose.disconnect();
}
update();
