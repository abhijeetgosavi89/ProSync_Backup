const mongoose = require('mongoose');
require('dotenv').config();
const ZKDevice = require('zk-attendance-sdk');
const moment = require('moment-timezone');

async function debugTime() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('Connected to DB');

        const BiometricDevice = mongoose.model('biometricDevices', new mongoose.Schema({ ip: String, port: Number }));
        const deviceDoc = await BiometricDevice.findOne({ isActive: true });

        const SDK = ZKDevice;
        const device = new SDK(deviceDoc.ip, deviceDoc.port || 4370, 15000, 12000);
        await device.createSocket();
        
        console.log('Fetching latest attendances...');
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;

        if (attendances.length > 0) {
            const rawLog = attendances[attendances.length - 1];
            const punchTime = rawLog.recordTime || rawLog.timestamp || rawLog.date;
            
            console.log('\n--- DEVICE LAYER ---');
            console.log('Raw punchTime type:', typeof punchTime);
            console.log('Raw punchTime toString:', punchTime.toString());
            try { console.log('Raw punchTime toISOString:', punchTime.toISOString()); } catch(e) {}

            console.log('\n--- CURRENT APP LOGIC ---');
            const rawDigits = moment.utc(punchTime).format('YYYY-MM-DD HH:mm:ss');
            const parsedPunchTime = moment.tz(rawDigits, 'Asia/Kolkata').toDate();
            console.log('Extracted rawDigits:', rawDigits);
            console.log('Resulting Date object (UTC display):', parsedPunchTime.toISOString());
            console.log('Resulting Date object (IST display):', moment(parsedPunchTime).tz('Asia/Kolkata').format());

            console.log('\n--- DB CHECK ---');
            const BiometricLog = mongoose.model('biometricLogs', new mongoose.Schema({ 
                deviceUserId: String, 
                punchTime: Date 
            }));
            const uid = String(rawLog.deviceUserId || rawLog.uid || rawLog.id || rawLog.userId || '');
            const dbLog = await BiometricLog.findOne({
                deviceUserId: uid,
                punchTime: parsedPunchTime
            });
            console.log('Found in DB?', !!dbLog);
            if (dbLog) {
                console.log('DB PunchTime (UTC):', dbLog.punchTime.toISOString());
            }
        }

        await device.disconnect();
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

debugTime();
