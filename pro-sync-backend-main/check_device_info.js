const mongoose = require('mongoose');
require('dotenv').config();
const ZKDevice = require('zk-attendance-sdk');

async function checkDeviceInfo() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        console.log('Connected to DB');

        const BiometricDevice = mongoose.model('biometricDevices', new mongoose.Schema({ ip: String, port: Number, name: String }));
        const deviceDoc = await BiometricDevice.findOne({ isActive: true });

        if (!deviceDoc) {
            console.error('No active device found');
            process.exit(1);
        }

        console.log(`Connecting to ${deviceDoc.name} (${deviceDoc.ip}:${deviceDoc.port})...`);
        const device = new ZKDevice(deviceDoc.ip, deviceDoc.port || 4370, 15000, 12000);
        await device.createSocket();
        
        const info = await device.getInfo().catch(e => ({ error: e.message }));
        console.log('Device Info:', JSON.stringify(info, null, 2));

        // Let's see the first and last record in the attendance buffer
        console.log('Fetching all attendances to check boundaries...');
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;

        console.log(`Total attendance records on device: ${attendances.length}`);
        
        if (attendances.length > 0) {
            const first = attendances[0];
            const last = attendances[attendances.length - 1];
            console.log('First Record on device:', JSON.stringify(first));
            console.log('Last Record on device:', JSON.stringify(last));

            // Check if any Jan 01/02 records exist in the buffer
            const janMatches = attendances.filter(a => {
                const d = new Date(a.recordTime || a.timestamp || a.date);
                return d.getFullYear() === 2026 && d.getMonth() === 0 && (d.getDate() === 1 || d.getDate() === 2);
            });
            console.log(`Found ${janMatches.length} logs for Jan 01/02 on device.`);
            if (janMatches.length > 0) {
                console.log('Sample Jan 01/02 record:', JSON.stringify(janMatches[0]));
            }
        }

        await device.disconnect();
        process.exit(0);
    } catch (err) {
        console.error('Error:', err);
        process.exit(1);
    }
}

checkDeviceInfo();
