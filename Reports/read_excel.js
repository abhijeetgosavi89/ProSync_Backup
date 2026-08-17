const XLSX = require('xlsx');
const wb = XLSX.readFile('d:\\Prov1\\ProSync\\Reports\\January_2026.xlsx');
console.log('Sheet names:', wb.SheetNames);
wb.SheetNames.forEach(name => {
    const ws = wb.Sheets[name];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    console.log('');
    console.log('Sheet: ' + name + ', Rows: ' + (range.e.r + 1) + ', Cols: ' + (range.e.c + 1));
    const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    for (let i = 0; i < Math.min(5, data.length); i++) {
        console.log('Row ' + i + ': ' + JSON.stringify(data[i]));
    }
});
