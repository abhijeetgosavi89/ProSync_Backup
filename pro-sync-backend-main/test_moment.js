const moment = require('moment-timezone');
const pt = 'Fri Mar 13 2026 07:46:48 GMT+0530 (India Standard Time)';

console.log('Input String:', pt);
console.log('1. moment.utc(pt).toISOString() ->', moment.utc(pt).toISOString());
console.log('2. moment(pt).toISOString() ->', moment(pt).toISOString());
console.log('3. moment.tz(pt, "Asia/Kolkata").toISOString() ->', moment.tz(pt, 'Asia/Kolkata').toISOString());

const rawDigitsUTC = moment.utc(pt).format('YYYY-MM-DD HH:mm:ss');
console.log('4. rawDigitsUTC:', rawDigitsUTC);
console.log('5. moment.tz(rawDigitsUTC, "Asia/Kolkata").toISOString() ->', moment.tz(rawDigitsUTC, 'Asia/Kolkata').toISOString());

const rawDigitsLocal = moment(pt).format('YYYY-MM-DD HH:mm:ss');
console.log('6. rawDigitsLocal:', rawDigitsLocal);
console.log('7. moment.tz(rawDigitsLocal, "Asia/Kolkata").toISOString() ->', moment.tz(rawDigitsLocal, 'Asia/Kolkata').toISOString());
console.log('8. moment.tz(rawDigitsLocal, "UTC").toISOString() ->', moment.tz(rawDigitsLocal, 'UTC').toISOString());
