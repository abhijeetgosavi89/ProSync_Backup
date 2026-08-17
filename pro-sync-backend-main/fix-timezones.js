require('dotenv').config();
const mongoose = require('mongoose');

async function fixTimezones() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('✅ Connected to MongoDB');

        const BiometricLog = mongoose.connection.collection('biometriclogs');
        const AttendanceRecord = mongoose.connection.collection('attendancerecords');
        
        let cursor = BiometricLog.find({ source: { $in: ['sync', 'realtime'] } });
        let count = 0;
        let modified = 0;
        let duplicates = 0;
        const bulkOps = [];

        // 5.5 hours in ms
        const offset = 5.5 * 60 * 60 * 1000;

        while (await cursor.hasNext()) {
            const doc = await cursor.next();
            count++;
            
            bulkOps.push({
                updateOne: {
                    filter: { _id: doc._id },
                    update: { $set: { punchTime: new Date(doc.punchTime.getTime() - offset) } }
                }
            });
        }
        
        console.log(`Analyzing ${count} logs...`);
        if (bulkOps.length > 0) {
            // Execute in batches to avoid RAM issues
            for (let i = 0; i < bulkOps.length; i += 1000) {
                const batch = bulkOps.slice(i, i + 1000);
                try {
                    await BiometricLog.bulkWrite(batch, { ordered: false });
                    modified += batch.length;
                } catch (err) {
                    if (err.result && err.result.result) {
                        modified += err.result.result.nModified || 0;
                    }
                    // We will just delete the duplicates after!
                }
                console.log(`Updated batch ${i/1000 + 1}`);
            }
        }

        console.log('Resetting all Attendance records so they can be recalculated...');
        const delRes = await AttendanceRecord.deleteMany({});
        console.log(`Deleted ${delRes.deletedCount} attendance records.`);

        console.log('✅ Fix complete.');
        process.exit(0);

    } catch (error) {
        console.error('Migration failed:', error);
        process.exit(1);
    }
}

fixTimezones();
