const ZKLib = require('zk-attendance-sdk');

async function testZK() {
    console.log("Starting ZK test...");

    // Connect to specific IP from user config
    const zkInstance = new ZKLib('192.168.10.4', 4370, 10000, 4000);

    try {
        console.log("Connecting...");
        await zkInstance.createSocket();

        console.log("Connected! Fetching info...");
        const info = await zkInstance.getInfo();
        console.log("Info:", info);

        console.log("Fetching users...");
        try {
            const users = await zkInstance.getUsers();
            console.log(`Users result type:`, typeof users);
            console.log(`Users fetched: ${users?.data?.length || users?.length || 0}`);
            if (users && (users.data || users.length)) {
                console.log("Sample user:", (users.data || users)[0]);
            }
        } catch (e) {
            console.error("Error fetching users:", e.message || e);
        }

        console.log("Fetching attendances...");
        try {
            const attendances = await zkInstance.getAttendances((chunkSize, totalSize) => {
                console.log(`Received chunk: ${chunkSize}/${totalSize}`);
            });
            console.log(`Attendances result type:`, typeof attendances);
            console.log(`Attendances fetched: ${attendances?.data?.length || attendances?.length || 0}`);
            if (attendances && attendances.data && attendances.data.length > 0) {
                console.log("Sample punch:", attendances.data[attendances.data.length - 1]);
            }
        } catch (e) {
            console.error("Error fetching attendances:", e.message || e);
        }

        await zkInstance.disconnect();
        console.log("Test finished.");

    } catch (e) {
        console.error("Error:", e);
        if (zkInstance.socket) {
            try { await zkInstance.disconnect(); } catch (err) { }
        }
    }
}

testZK();
