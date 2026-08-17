const ZKDevice = require('zk-attendance-sdk');

async function debugDevice() {
    process.env.TZ = 'Asia/Kolkata'; // Use the same TZ as device
    console.log("Connecting to device 192.168.10.4...");
    let device = null;
    try {
        device = new ZKDevice('192.168.10.4', 4370, 10000, 8000);
        await device.createSocket();
        console.log("Connected Successfully");

        console.log("Fetching all attendance logs...");
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;
        
        console.log(`Total records on device: ${attendances.length}`);

        // Filter for User 97 on March 9th
        const user97Logs = attendances.filter(log => {
            const uid = String(log.deviceUserId || log.uid || log.id || log.userId || '');
            if (uid !== '97') return false;
            
            const timeStr = log.recordTime || log.timestamp || log.date;
            const time = new Date(timeStr);
            // Check if it is March 9th IST
            return time.getFullYear() === 2026 && time.getMonth() === 2 && time.getDate() === 9;
        });

        console.log("\n--- PUNTS FOR USER 97 ON MARCH 9TH FROM DEVICE ---");
        user97Logs.forEach((log, i) => {
             console.log(`${i+1}. Time: ${log.recordTime || log.timestamp || log.date} | UID: ${log.deviceUserId}`);
        });

        await device.disconnect();
    } catch (err) {
        console.error("DEBUG ERROR:", err.message);
        if (device) try { await device.disconnect(); } catch(e) {}
    }
}

debugDevice();
