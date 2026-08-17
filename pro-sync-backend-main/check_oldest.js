const mongoose = require('mongoose');
require('dotenv').config();

async function checkOldest() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ punchTime: Date }));
        
        const oldest = await BiometricLog.find({
            punchTime: { $gt: new Date('2010-01-01') }
        }).sort({ punchTime: 1 }).limit(10);

        console.log('Oldest valid logs in DB:');
        oldest.forEach(l => console.log(l.punchTime));

        const newest = await BiometricLog.findOne().sort({ punchTime: -1 });
        console.log('Newest log in DB:', newest.punchTime);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkOldest();
