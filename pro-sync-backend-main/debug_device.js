const ZKDevice = require('zk-attendance-sdk');

async function debugDevice() {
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
            const time = log.recordTime || log.timestamp || log.date;
            if (uid !== '97') return false;
            
            const dateStr = new Date(time).toISOString().split('T')[0];
            return dateStr === '2026-03-09';
        });

        console.log("\n--- RAW PUNTS FOR USER 97 ON MARCH 9TH FROM DEVICE ---");
        user97Logs.forEach((log, i) => {
            console.log(`${i+1}. Time: ${log.recordTime || log.timestamp || log.date} | Raw: ${JSON.stringify(log)}`);
        });

        await device.disconnect();
    } catch (err) {
        console.error("DEBUG ERROR:", err.message);
        if (device) try { await device.disconnect(); } catch(e) {}
    }
}

debugDevice();
