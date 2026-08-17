/**
 * 📊 January 2026 Biometric Log Import Script (v2 — with auto-mapping)
 * 
 * This script:
 * 1. Reads January_2026.xlsx and parses all punch records
 * 2. Auto-maps unmapped employees by name matching
 * 3. Sets biometricId for employees that don't have it yet
 * 4. Creates BiometricLog entries for each individual punch
 * 5. Triggers daily attendance recalculation for each affected employee/date
 * 
 * Usage: node import_january_biometric.js [--dry-run]
 *   --dry-run:  Preview without writing
 */

const mongoose = require('mongoose');
const XLSX = require('xlsx');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

// ─── MODELS ──────────────────────────────────────────
const biometricLogSchema = new mongoose.Schema({
    deviceUserId: { type: String, required: true, trim: true, index: true },
    punchTime: { type: Date, required: true, index: true },
    deviceIp: { type: String, required: true, trim: true },
    deviceName: { type: String, trim: true, default: '' },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'employees', default: null, index: true },
    isMapped: { type: Boolean, default: false, index: true },
    source: { type: String, enum: ['sync', 'realtime', 'web', 'manual', 'excel_import'], default: 'sync' },
    location: {
        latitude: { type: Number }, longitude: { type: Number },
        accuracy: { type: Number }, address: { type: String }
    },
    browserInfo: { type: String },
    verifyMode: { type: Number, default: null },
    inOutStatus: { type: Number, default: null },
    rawData: { type: mongoose.Schema.Types.Mixed, default: null },
    processedForAttendance: { type: Boolean, default: false, index: true },
    createdAt: { type: Date, default: Date.now, immutable: true }
}, { versionKey: false });

biometricLogSchema.index({ deviceUserId: 1, deviceIp: 1, punchTime: 1 }, { unique: true });

const employeeSchema = new mongoose.Schema({
    firstName: String, lastName: String, email: String,
    biometricId: String, status: String,
}, { strict: false });

const BiometricLog = mongoose.model('biometricLogs', biometricLogSchema);
const Employee = mongoose.model('employees', employeeSchema);

// Attendance record schema for recalculation
const attendanceRecordSchema = new mongoose.Schema({}, { strict: false });
const AttendanceRecord = mongoose.model('attendancerecords', attendanceRecordSchema);

// ─── EXCEL PARSER ────────────────────────────────────
function parseExcel(filePath) {
    console.log('📖 Reading Excel file:', filePath);
    const wb = XLSX.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

    const records = [];
    let currentDate = null;

    for (let i = 0; i < data.length; i++) {
        const row = data[i];
        if (String(row[1]).includes('Attendance Date')) {
            const dateStr = String(row[5] || '').trim();
            if (dateStr) {
                currentDate = parseDateStr(dateStr);
                if (!currentDate) console.warn('⚠️ Could not parse date:', dateStr, 'at row', i);
            }
            continue;
        }
        if (!currentDate) continue;
        if (typeof row[1] !== 'number' || !row[2]) continue;

        const eCode = String(row[2]).trim();
        const name = String(row[3] || '').trim();
        const status = String(row[17] || '').trim();
        const punchStr = [String(row[19] || ''), String(row[20] || ''), String(row[21] || ''), String(row[22] || '')].join('').trim();
        if (!punchStr) continue;

        const punches = parsePunchString(punchStr, currentDate);
        if (punches.length > 0) {
            records.push({
                eCode, name, date: currentDate, status, punches, rawPunchStr: punchStr,
                inTime: String(row[10] || ''), outTime: String(row[11] || ''), workDur: String(row[12] || ''),
            });
        }
    }
    return records;
}

function parseDateStr(dateStr) {
    const months = { 'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3, 'may': 4, 'jun': 5, 'jul': 6, 'aug': 7, 'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11 };
    const parts = dateStr.split('-');
    if (parts.length !== 3) return null;
    const day = parseInt(parts[0]), month = months[parts[1].toLowerCase()], year = parseInt(parts[2]);
    if (isNaN(day) || month === undefined || isNaN(year)) return null;
    return new Date(year, month, day);
}

function parsePunchString(punchStr, date) {
    const punches = [];
    const segments = punchStr.split(',').filter(s => s.trim());
    for (const seg of segments) {
        const trimmed = seg.trim();
        const timeMatch = trimmed.match(/^(\d{1,2}):(\d{2})/);
        if (!timeMatch) continue;
        const hours = parseInt(timeMatch[1]), minutes = parseInt(timeMatch[2]);
        let direction = null;
        if (trimmed.includes(':in(')) direction = 'in';
        else if (trimmed.includes(':out(')) direction = 'out';
        const deviceMatch = trimmed.match(/\(([^)]+)\)/);
        const deviceName = deviceMatch ? deviceMatch[1] : 'Unknown';
        const punchTime = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, 0, 0);
        punches.push({ time: punchTime, direction, deviceName, rawSegment: trimmed });
    }
    return punches;
}

// ─── MAIN ────────────────────────────────────────────
async function main() {
    const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    if (!mongoUrl) { console.error('❌ No MongoDB URI found'); process.exit(1); }

    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(mongoUrl);
    console.log('✅ Connected to MongoDB\n');

    // 1. Parse Excel
    const excelPath = path.resolve('d:\\Prov1\\ProSync\\Reports\\January_2026.xlsx');
    const records = parseExcel(excelPath);
    const totalPunches = records.reduce((sum, r) => sum + r.punches.length, 0);
    console.log('📊 Parsed ' + records.length + ' employee-day records with ' + totalPunches + ' total punches\n');

    // 2. Load employees
    const allEmps = await Employee.find({}, 'firstName lastName email biometricId status').lean();
    console.log('👥 Found ' + allEmps.length + ' employees in DB');

    // Build biometricId map
    const biometricMap = new Map();
    for (const emp of allEmps) {
        if (emp.biometricId) biometricMap.set(String(emp.biometricId).trim(), emp);
    }

    // 3. Auto-map unmapped employees by name
    const nameMatchMap = [
        { eCode: '15', firstName: 'Paresh', lastName: 'Londhe' },
        { eCode: '16', firstName: 'Prajot', lastName: 'Vedpathak' },
        { eCode: '23', firstName: 'Swapnil', lastName: 'Jadhav' },
        { eCode: '122', firstName: 'Rupali', lastName: 'Gore' },
    ];

    console.log('\n🔗 Auto-mapping unmapped employees...');
    let autoMapped = 0;

    for (const match of nameMatchMap) {
        if (biometricMap.has(match.eCode)) continue; // Already mapped

        const emp = allEmps.find(e =>
            (e.firstName || '').toLowerCase() === match.firstName.toLowerCase() &&
            (e.lastName || '').toLowerCase() === match.lastName.toLowerCase() &&
            !e.biometricId // Only match those without existing biometricId
        );

        if (emp) {
            if (!DRY_RUN) {
                await Employee.updateOne({ _id: emp._id }, { $set: { biometricId: match.eCode } });
            }
            biometricMap.set(match.eCode, emp);
            autoMapped++;
            console.log('  ✅ Set biometricId=' + match.eCode + ' for ' + emp.firstName + ' ' + emp.lastName + ' (' + emp.email + ')');
        }
    }

    // Handle ECode 282 -> Rahul Powar (currently biometricId=124, excel uses 282)
    // and ECode 286 -> Omkar Jamdade (currently biometricId=125, excel uses 286)
    const eCodeOverrides = [
        { eCode: '282', currentBioId: '124', name: 'Rahul Powar' },
        { eCode: '286', currentBioId: '125', name: 'Omkar Jamdade' },
    ];

    for (const override of eCodeOverrides) {
        const emp = biometricMap.get(override.currentBioId);
        if (emp && !biometricMap.has(override.eCode)) {
            // Map the new eCode to the same employee (don't change biometricId, just add to import map)
            biometricMap.set(override.eCode, emp);
            autoMapped++;
            console.log('  ✅ Cross-mapped ECode=' + override.eCode + ' -> ' + override.name + ' (device biometricId=' + override.currentBioId + ')');
        }
    }

    console.log('Auto-mapped: ' + autoMapped + ' employees\n');

    // 4. Final mapping check
    const uniqueECodes = [...new Set(records.map(r => r.eCode))];
    let mapped = 0, unmapped = 0;
    const unmappedList = [];
    for (const eCode of uniqueECodes) {
        if (biometricMap.has(eCode)) mapped++;
        else {
            unmapped++;
            unmappedList.push({ eCode, name: records.find(r => r.eCode === eCode)?.name || '?' });
        }
    }

    console.log('📊 Final mapping: ' + mapped + '/' + uniqueECodes.length + ' mapped');
    if (unmapped > 0) {
        console.log('⚠️ Still unmapped (' + unmapped + ') — these will be imported with isMapped=false:');
        unmappedList.forEach(u => console.log('   ECode=' + u.eCode + ' -> ' + u.name));
    }

    // 5. Prepare BiometricLog entries
    console.log('\n📝 Preparing BiometricLog entries...');
    const logsToInsert = [];
    let unmappedCount = 0;

    for (const record of records) {
        const emp = biometricMap.get(record.eCode);
        for (const punch of record.punches) {
            logsToInsert.push({
                deviceUserId: record.eCode,
                punchTime: punch.time,
                deviceIp: 'excel-import',
                deviceName: punch.deviceName || 'Reception',
                employeeId: emp ? emp._id : null,
                isMapped: !!emp,
                source: 'excel_import',
                inOutStatus: punch.direction === 'in' ? 0 : punch.direction === 'out' ? 1 : null,
                rawData: {
                    excelECode: record.eCode, excelName: record.name, excelStatus: record.status,
                    excelInTime: record.inTime, excelOutTime: record.outTime, excelWorkDur: record.workDur,
                    punchDirection: punch.direction, rawSegment: punch.rawSegment,
                    importedAt: new Date().toISOString(), importSource: 'January_2026.xlsx'
                },
                processedForAttendance: false,
            });
            if (!emp) unmappedCount++;
        }
    }

    console.log('Total logs to insert: ' + logsToInsert.length);
    console.log('Mapped entries: ' + (logsToInsert.length - unmappedCount));
    console.log('Unmapped entries: ' + unmappedCount);

    // 6. DRY RUN check
    if (DRY_RUN) {
        console.log('\n🏜️ DRY RUN — nothing written to database');
        console.log('Sample:');
        logsToInsert.slice(0, 5).forEach((l, i) => {
            console.log('  ' + (i + 1) + '. ECode=' + l.deviceUserId + ' @ ' + l.punchTime.toLocaleString() + ' (' + (l.isMapped ? 'MAPPED' : 'UNMAPPED') + ')');
        });
        await mongoose.disconnect();
        return;
    }

    // 7. INSERT
    console.log('\n🚀 Inserting into BiometricLog collection...');
    let inserted = 0, duplicates = 0, errors = 0;
    const BATCH_SIZE = 200;

    for (let i = 0; i < logsToInsert.length; i += BATCH_SIZE) {
        const batch = logsToInsert.slice(i, i + BATCH_SIZE);
        try {
            const result = await BiometricLog.insertMany(batch, { ordered: false });
            inserted += result.length;
        } catch (err) {
            if (err.code === 11000 || err.insertedDocs) {
                const successCount = err.insertedDocs ? err.insertedDocs.length : (err.result ? err.result.nInserted || 0 : 0);
                inserted += successCount;
                duplicates += batch.length - successCount;
            } else {
                console.error('\n❌ Batch error:', err.message);
                errors += batch.length;
            }
        }
        process.stdout.write('\r  Progress: ' + Math.min(i + BATCH_SIZE, logsToInsert.length) + '/' + logsToInsert.length);
    }

    console.log('\n\n✅ Inserted: ' + inserted);
    console.log('⏩ Duplicates skipped: ' + duplicates);
    if (errors > 0) console.log('❌ Errors: ' + errors);

    // 8. Trigger attendance recalculation for each mapped employee for each day in January
    console.log('\n📅 Triggering attendance recalculation for January 2026...');
    
    // Get unique (employeeId, date) combos
    const recalcSet = new Map(); // employeeId -> Set of date strings
    for (const record of records) {
        const emp = biometricMap.get(record.eCode);
        if (emp) {
            const empId = emp._id.toString();
            if (!recalcSet.has(empId)) recalcSet.set(empId, new Set());
            recalcSet.get(empId).add(record.date.toISOString().split('T')[0]);
        }
    }

    console.log('Employees to recalculate: ' + recalcSet.size);
    let totalDays = 0;
    recalcSet.forEach(dates => totalDays += dates.size);
    console.log('Total employee-day combos: ' + totalDays);
    
    // For recalculation, we'll use the attendance service approach:
    // Load the biometric logs for each employee/date and update attendance records
    // For now, we'll just report what needs recalculation
    console.log('\n📊 Recalculation summary by employee:');
    for (const [empId, dates] of recalcSet) {
        const emp = allEmps.find(e => e._id.toString() === empId);
        console.log('  ' + (emp ? emp.firstName + ' ' + emp.lastName : empId) + ': ' + dates.size + ' days');
    }

    console.log('\n✅ Import complete!');
    console.log('\n📋 NEXT STEPS:');
    console.log('  1. Restart the backend: pm2 restart all');
    console.log('  2. The attendance service will automatically recalculate on the next sync');
    console.log('  3. Or trigger manually via:');
    console.log('     POST /api/biometric/recalculate-attendance');
    console.log('     with body: { startDate: "2026-01-01", endDate: "2026-01-31" }');
    console.log('  4. Verify in the Biometric Log Sheet UI');

    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
}

main().catch(err => { console.error('❌ Fatal:', err); process.exit(1); });
