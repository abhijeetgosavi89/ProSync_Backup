const mongoose = require('mongoose');
require('dotenv').config();

async function resetSync() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const BiometricDevice = mongoose.model('biometricDevices', new mongoose.Schema({ lastSyncAt: Date }));
    await BiometricDevice.updateMany({}, { $set: { lastSyncAt: new Date('2026-03-15T00:00:00Z') } });
    console.log('✅ Reset lastSyncAt to March 15th');
    process.exit(0);
}

resetSync();
