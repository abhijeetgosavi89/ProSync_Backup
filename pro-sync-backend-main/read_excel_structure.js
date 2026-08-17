
const ExcelJS = require('exceljs');

async function readExcel() {
    const filePath = 'd:\\Prov1\\ProSync\\Reports\\02-10-2026-Drafting Daily Scheduling.xlsx';
    const workbook = new ExcelJS.Workbook();
    try {
        await workbook.xlsx.readFile(filePath);
        const worksheet = workbook.worksheets[0];

        console.log(`Sheet Name: ${worksheet.name}`);

        const row2 = worksheet.getRow(2);
        const headers = [];
        // Force read 1 to 18
        for (let i = 1; i <= 18; i++) {
            const cell = row2.getCell(i);
            headers.push({ col: i, val: cell.value });
        }

        console.log("Headers A-R (Row 2):");
        console.log(JSON.stringify(headers, null, 2));

    } catch (error) {
        console.error("Error reading file:", error);
    }
}

readExcel();
