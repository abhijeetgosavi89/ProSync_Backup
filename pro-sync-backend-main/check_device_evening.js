const ZKDevice = require('zk-attendance-sdk');

async function debugDevice() {
    process.env.TZ = 'Asia/Kolkata'; 
    console.log("Connecting to device 192.168.10.4...");
    let device = null;
    try {
        device = new ZKDevice('192.168.10.4', 4370, 10000, 8000);
        await device.createSocket();
        
        console.log("Fetching all attendance logs...");
        let attendances = await device.getAttendances();
        if (attendances && attendances.data) attendances = attendances.data;
        
        console.log(`Total records on device: ${attendances.length}`);

        // Filter for any pulses on March 9th after 6 PM IST
        const lateLogs = attendances.filter(log => {
            const timeStr = log.recordTime || log.timestamp || log.date;
            const time = new Date(timeStr);
            if (time.getFullYear() !== 2026 || time.getMonth() !== 2 || time.getDate() !== 9) return false;
            
            // IST 6 PM = 18:00
            const hours = time.getHours();
            return hours >= 18;
        });

        console.log(`\n--- PUNTS FOR ANYONE ON MARCH 9TH AFTER 6 PM IST (${lateLogs.length} found) ---`);
        lateLogs.slice(0, 50).forEach((log, i) => {
             console.log(`${i+1}. User: ${log.deviceUserId} | Time: ${log.recordTime || log.timestamp || log.date}`);
        });

        await device.disconnect();
    } catch (err) {
        console.error("DEBUG ERROR:", err.message);
        if (device) try { await device.disconnect(); } catch(e) {}
    }
}

debugDevice();
