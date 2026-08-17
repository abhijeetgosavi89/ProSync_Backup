const XLSX = require('xlsx');
const wb = XLSX.readFile('d:\\Prov1\\ProSync\\Reports\\January_2026.xlsx');
const ws = wb.Sheets[wb.SheetNames[0]];
const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

// Collect all unique E.Codes and Names
const employees = new Map();
let currentDate = '';

for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (row[1] === 'Attendance Date :' || String(row[1]).includes('Attendance Date')) {
        currentDate = row[5] || '';
    }
    if (typeof row[1] === 'number' && row[2] && row[3]) {
        const eCode = String(row[2]).trim();
        if (!employees.has(eCode)) {
            employees.set(eCode, row[3]);
        }
    }
}

console.log('=== ALL EMPLOYEES IN EXCEL ===');
console.log('Total unique employees: ' + employees.size);
employees.forEach((name, code) => {
    console.log('ECode: ' + code + ' -> ' + name);
});

// Count punch records per employee
const punchStats = new Map();
currentDate = '';
for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (row[1] === 'Attendance Date :' || String(row[1]).includes('Attendance Date')) {
        currentDate = row[5] || '';
    }
    if (typeof row[1] === 'number' && row[2]) {
        const eCode = String(row[2]).trim();
        const punches = [row[19], row[20], row[21], row[22]].filter(p => p && p !== '');
        if (punches.length > 0) {
            if (!punchStats.has(eCode)) punchStats.set(eCode, 0);
            punchStats.set(eCode, punchStats.get(eCode) + 1);
        }
    }
}

console.log('\n=== EMPLOYEES WITH PUNCH RECORDS ===');
punchStats.forEach((count, code) => {
    console.log('ECode: ' + code + ' (' + employees.get(code) + ') -> ' + count + ' days with punches');
});

// Also check how punches are formatted exactly- get one with many punches
let found = false;
for (let i = 0; i < data.length && !found; i++) {
    const row = data[i];
    const allPunches = String(row[19] || '') + String(row[20] || '') + String(row[21] || '') + String(row[22] || '');
    if (allPunches.split(':in(').length > 3) {
        console.log('\n=== SAMPLE ROW WITH MANY PUNCHES ===');
        console.log('Row ' + i + ': Name=' + row[3] + ', ECode=' + row[2]);
        console.log('Col 19: ' + JSON.stringify(row[19]));
        console.log('Col 20: ' + JSON.stringify(row[20]));
        console.log('Col 21: ' + JSON.stringify(row[21]));
        console.log('Col 22: ' + JSON.stringify(row[22]));
        found = true;
    }
}
