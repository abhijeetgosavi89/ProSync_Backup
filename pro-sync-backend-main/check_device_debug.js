async function checkDevice() {
    try {
        const ZK = require('node-zklib');
        const deviceIp = '192.168.10.4';
        const port = 4370;

        console.log(`Connecting to ${deviceIp}...`);
        const device = new ZK(deviceIp, port, 10000, 10000);
        await device.createSocket();
        console.log('Connected.');

        // Let's see what methods are available
        console.log('Available methods:', Object.getOwnPropertyNames(device.constructor.prototype));

        try {
            const time = await device.getTime();
            console.log('Device Time:', time);
        } catch (e) {
            console.log('getTime() failed:', e.message);
        }

        await device.disconnect();
    } catch (error) {
        console.error('Error:', error.message);
    }
}

checkDevice();
