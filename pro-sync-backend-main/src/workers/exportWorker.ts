import { parentPort } from 'worker_threads';
import ExcelJS from 'exceljs';

if (!parentPort) {
    throw new Error('This file must be run as a worker thread.');
}

parentPort.on('message', async (taskData) => {
    try {
        const { data } = taskData;

        if (!data || !Array.isArray(data) || data.length === 0) {
            parentPort!.postMessage({ error: 'No data to export' });
            return;
        }

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet("Report");

        // Dynamic columns
        const columns = Object.keys(data[0]).map((key) => ({
            header: key.charAt(0).toUpperCase() + key.slice(1),
            key: key,
            width: 20,
        }));

        worksheet.columns = columns;
        worksheet.addRows(data);

        // Style header
        worksheet.getRow(1).font = { bold: true };

        const buffer = await workbook.xlsx.writeBuffer();

        // Send back the buffer (as Uint8Array data)
        parentPort!.postMessage({ buffer });

    } catch (error: any) {
        parentPort!.postMessage({ error: error.message });
    }
});
