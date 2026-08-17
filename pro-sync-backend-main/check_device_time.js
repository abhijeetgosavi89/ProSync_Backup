const getZKDevice = async () => {
    try {
        const { ZK } = require('zk-attendance-sdk');
        return ZK;
    } catch (e) {
        try {
            const ZK = require('node-zklib');
            return ZK;
        } catch (e2) {
            console.error('Failed to load ZK library');
            return null;
        }
    }
};

async function checkDeviceTime() {
    const deviceIp = '192.168.10.4';
    const port = 4370;
    let device = null;

    try {
        const ZK = await getZKDevice();
        if (!ZK) return;

        console.log(`📡 Connecting to device ${deviceIp}...`);
        device = new ZK(deviceIp, port, 10000, 10000);
        await device.createSocket();
        
        const time = await device.getTime();
        console.log(`🕒 Device Time (Raw):`, time);
        console.log(`🖥️ Server Time (Local):`, new Date().toString());
        console.log(`🖥️ Server Time (ISO):`, new Date().toISOString());

        await device.disconnect();
    } catch (error) {
        console.error(`❌ Error:`, error.message);
        if (device) await device.disconnect().catch(() => {});
    }
}

checkDeviceTime();
