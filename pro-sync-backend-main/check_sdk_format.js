const getZKDevice = async () => {
    try {
        const { ZK } = require('zk-attendance-sdk');
        return ZK;
    } catch (e) {
        return require('node-zklib');
    }
};

async function testSDKFormat() {
    const ZK = await getZKDevice();
    const deviceIp = '192.168.10.4';
    const port = 4370;

    let device = new ZK(deviceIp, port, 10000, 10000);
    try {
        console.log('Connecting...');
        await device.createSocket();
        
        console.log('Fetching logs...');
        let attendances = await device.getAttendances();
        
        if (attendances && !Array.isArray(attendances) && Array.isArray(attendances.data)) {
            attendances = attendances.data;
        }

        const abhiLogs = attendances.filter(a => String(a.deviceUserId).trim() === '97' || String(a.uid) === '97');
        
        console.log('\nSample raw object from SDK:');
        console.log(JSON.stringify(abhiLogs.slice(-1)[0], null, 2));
        
        const punchTime = abhiLogs.slice(-1)[0].recordTime || abhiLogs.slice(-1)[0].timestamp || abhiLogs.slice(-1)[0].date;
        console.log('Type of punchTime field:', typeof punchTime);
        console.log('Value of punchTime field:', punchTime);
        
        await device.disconnect();
    } catch (e) {
        console.error(e);
        await device.disconnect().catch(() => {});
    }
}
testSDKFormat();
