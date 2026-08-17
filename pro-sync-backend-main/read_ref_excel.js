
const ExcelJS = require('exceljs');

async function readHeaders() {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile('c:/Users/StepronTech138/Videos/PROSync/v5/Excel/2025 - Master Data - Design (1).xlsx');

    const sheet = workbook.getWorksheet('Master_Sheet');
    if (!sheet) {
        console.log("Available sheets:", workbook.worksheets.map(s => s.name));
        return;
    }

    console.log("\n=== MASTER_SHEET STRUCTURE ===\n");

    // Row 1 - Main Headers
    console.log("ROW 1 (Main Headers):");
    const row1 = sheet.getRow(1);
    for (let col = 1; col <= 30; col++) {
        const val = row1.getCell(col).value;
        if (val) console.log(`  Col ${col}: ${val}`);
    }

    // Row 2 - Sub Headers
    console.log("\nROW 2 (Sub Headers):");
    const row2 = sheet.getRow(2);
    for (let col = 1; col <= 30; col++) {
        const val = row2.getCell(col).value;
        if (val) console.log(`  Col ${col}: ${val}`);
    }

    // Row 3 - Sample Data
    console.log("\nROW 3 (Sample Data):");
    const row3 = sheet.getRow(3);
    for (let col = 1; col <= 15; col++) {
        const val = row3.getCell(col).value;
        console.log(`  Col ${col}: ${val}`);
    }
}

readHeaders().catch(console.error);
