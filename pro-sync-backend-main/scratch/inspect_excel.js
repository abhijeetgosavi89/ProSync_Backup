const ExcelJS = require('exceljs');
const path = require('path');

async function inspectExcel() {
    const workbook = new ExcelJS.Workbook();
    const filePath = 'd:\\Prov1\\ProSync\\pro-sync-backend-main\\uploads\\templates\\Task_Extraction_2026-04-01_to_2026-04-30 (5).xlsx';
    
    try {
        await workbook.xlsx.readFile(filePath);
        console.log('Workbook Sheets:');
        workbook.worksheets.forEach((sheet, i) => {
            console.log(`${i + 1}: ${sheet.name}`);
            // Log first 2 rows to see headers
            console.log(`Headers: ${sheet.getRow(1).values.slice(1).join(', ')}`);
            console.log(`Sub-headers: ${sheet.getRow(2).values.slice(1).join(', ')}`);
            console.log('---');
        });
    } catch (err) {
        console.error('Error reading file:', err.message);
    }
}

inspectExcel();
