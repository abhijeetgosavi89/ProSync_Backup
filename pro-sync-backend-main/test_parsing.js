const moment = require('moment-timezone');

function test(val) {
    console.log(`Input: ${val} (${typeof val})`);
    
    // Current method
    const m_utc = moment.utc(val).format('YYYY-MM-DD HH:mm:ss');
    console.log(`Current Method (moment.utc.format): ${m_utc}`);
    
    // Proposed method
    let face;
    if (val instanceof Date) {
        const pad = (n) => n.toString().padStart(2, '0');
        face = `${val.getFullYear()}-${pad(val.getMonth()+1)}-${pad(val.getDate())} ${pad(val.getHours())}:${pad(val.getMinutes())}:${pad(val.getSeconds())}`;
    } else {
        face = moment.utc(val).format('YYYY-MM-DD HH:mm:ss');
    }
    console.log(`Proposed Method (native getters): ${face}`);
    
    const final = moment.tz(face, 'Asia/Kolkata').toDate();
    console.log(`Final Date (IST): ${moment(final).tz('Asia/Kolkata').format()}\n`);
}

console.log("--- TEST WITH STRING ---");
test("2026-03-16 13:35:49");

console.log("--- TEST WITH DATE OBJECT (Local) ---");
test(new Date(2026, 2, 16, 13, 35, 49)); // Mar 16, 13:35 Local

console.log("--- TEST WITH DATE OBJECT (UTC but intended as IST) ---");
test(new Date(Date.UTC(2026, 2, 16, 13, 35, 49))); 
