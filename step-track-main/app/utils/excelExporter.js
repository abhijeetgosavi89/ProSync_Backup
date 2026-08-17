"use client";
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { format, isWeekend, differenceInMinutes } from 'date-fns';

// ============================================
// 🎨 PROFESSIONAL COLOR PALETTE
// ============================================
const C = {
    primary: 'FF1E3A5F',      // Deep Navy
    primaryLight: 'FFE8EEF6',
    accent: 'FF3B82F6',       // Blue 500
    accentLight: 'FFDBEAFE',
    success: 'FF059669',      // Emerald 600
    successLight: 'FFD1FAE5',
    warning: 'FFD97706',      // Amber 600
    warningLight: 'FFFEF3C7',
    danger: 'FFDC2626',       // Red 600
    dangerLight: 'FFFEE2E2',
    purple: 'FF7C3AED',       // Violet 600
    purpleLight: 'FFEDE9FE',
    dark: 'FF111827',         // Gray 900
    darkMed: 'FF374151',      // Gray 700
    gray: 'FF6B7280',         // Gray 500
    grayLight: 'FF9CA3AF',    // Gray 400
    light: 'FFF9FAFB',        // Gray 50
    white: 'FFFFFFFF',
    border: 'FFE5E7EB',       // Gray 200
    altRow: 'FFF3F4F6',       // Gray 100
    weekendBg: 'FFFFF7ED',    // Orange 50
    leaveBg: 'FFFEF3C7',      // Amber 100
    absentBg: 'FFFEE2E2',     // Red 100
};

// ============================================
// 📐 STYLE PRESETS
// ============================================
const STYLES = {
    title: {
        font: { bold: true, size: 18, color: { argb: C.white }, name: 'Segoe UI' },
        alignment: { horizontal: 'left', vertical: 'middle' },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.primary } },
    },
    subtitle: {
        font: { size: 11, color: { argb: C.grayLight }, name: 'Segoe UI' },
        alignment: { horizontal: 'left', vertical: 'middle' },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.primary } },
    },
    sectionHeader: {
        font: { bold: true, size: 13, color: { argb: C.primary }, name: 'Segoe UI' },
        alignment: { horizontal: 'left', vertical: 'middle' },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.primaryLight } },
    },
    tableHeader: {
        font: { bold: true, size: 10, color: { argb: C.white }, name: 'Segoe UI' },
        alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.darkMed } },
        border: {
            top: { style: 'thin', color: { argb: C.border } },
            bottom: { style: 'thin', color: { argb: C.border } },
            left: { style: 'thin', color: { argb: C.border } },
            right: { style: 'thin', color: { argb: C.border } },
        },
    },
    tableCell: {
        font: { size: 10, color: { argb: C.dark }, name: 'Segoe UI' },
        alignment: { horizontal: 'center', vertical: 'middle' },
        border: {
            top: { style: 'thin', color: { argb: C.border } },
            bottom: { style: 'thin', color: { argb: C.border } },
            left: { style: 'thin', color: { argb: C.border } },
            right: { style: 'thin', color: { argb: C.border } },
        },
    },
    tableCellLeft: {
        font: { size: 10, color: { argb: C.dark }, name: 'Segoe UI' },
        alignment: { horizontal: 'left', vertical: 'middle' },
        border: {
            top: { style: 'thin', color: { argb: C.border } },
            bottom: { style: 'thin', color: { argb: C.border } },
            left: { style: 'thin', color: { argb: C.border } },
            right: { style: 'thin', color: { argb: C.border } },
        },
    },
    totalRow: {
        font: { bold: true, size: 10, color: { argb: C.white }, name: 'Segoe UI' },
        alignment: { horizontal: 'center', vertical: 'middle' },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.primary } },
        border: {
            top: { style: 'medium', color: { argb: C.primary } },
            bottom: { style: 'medium', color: { argb: C.primary } },
            left: { style: 'thin', color: { argb: C.primary } },
            right: { style: 'thin', color: { argb: C.primary } },
        },
    },
    kpiValue: {
        font: { bold: true, size: 22, color: { argb: C.accent }, name: 'Segoe UI' },
        alignment: { horizontal: 'center', vertical: 'middle' },
    },
    kpiLabel: {
        font: { size: 9, color: { argb: C.gray }, name: 'Segoe UI' },
        alignment: { horizontal: 'center', vertical: 'top' },
    },
};

// ============================================
// 🔧 HELPER FUNCTIONS
// ============================================
const applyStyle = (cell, style) => {
    if (style.font) cell.font = style.font;
    if (style.alignment) cell.alignment = style.alignment;
    if (style.fill) cell.fill = style.fill;
    if (style.border) cell.border = style.border;
};

const setColumnWidths = (ws, widths) => {
    widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
};

const addHeaderRow = (ws, headers, rowNum) => {
    const row = ws.getRow(rowNum);
    headers.forEach((h, i) => {
        const cell = row.getCell(i + 1);
        cell.value = h;
        applyStyle(cell, STYLES.tableHeader);
    });
    row.height = 28;
    return row;
};

const addDataRow = (ws, data, rowNum, isAlt = false) => {
    const row = ws.getRow(rowNum);
    data.forEach((val, i) => {
        const cell = row.getCell(i + 1);
        cell.value = val;
        applyStyle(cell, i === 0 ? STYLES.tableCellLeft : STYLES.tableCell);
        if (isAlt) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.altRow } };
    });
    row.height = 22;
    return row;
};

const addSheetTitle = (ws, title, subtitle, colSpan) => {
    ws.mergeCells(1, 1, 1, colSpan);
    const titleCell = ws.getCell('A1');
    titleCell.value = `  ${title}`;
    applyStyle(titleCell, STYLES.title);
    ws.getRow(1).height = 45;

    ws.mergeCells(2, 1, 2, colSpan);
    const subCell = ws.getCell('A2');
    subCell.value = `  ${subtitle}`;
    applyStyle(subCell, STYLES.subtitle);
    ws.getRow(2).height = 22;
};

const fmtMins = (mins) => {
    if (!mins && mins !== 0) return '-';
    const h = Math.floor(Math.abs(mins) / 60);
    const m = Math.round(Math.abs(mins) % 60);
    return `${mins < 0 ? '-' : ''}${h}h ${m}m`;
};

const getRating = (pct) => {
    if (pct >= 100) return '🌟 Excellent';
    if (pct >= 90) return '✅ Good';
    if (pct >= 80) return '📊 Average';
    if (pct >= 60) return '⚠️ Below Par';
    return '🔴 Critical';
};

const getRatingColor = (pct) => {
    if (pct >= 100) return C.success;
    if (pct >= 90) return '22C55E';
    if (pct >= 80) return C.warning;
    if (pct >= 60) return 'F97316';
    return C.danger;
};

// ============================================
// 📊 MAIN EXPORT FUNCTION
// ============================================
export const generateAdvancedExcelReport = async ({
    logData,
    employees,
    days,
    label,
    start,
    end,
    getCellData,
    roleStatsByEmployee = {},
    rawTaskLogs = []
}) => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'ProSync Attendance Module';
    workbook.created = new Date();

    const dateHeaders = days.map(d => format(d, "yyyy-MM-dd"));
    const workingDays = days.filter(d => !isWeekend(d)).length;
    const totalDays = days.length;

    // ──────────────────────────────────────────────
    // PRE-COMPUTE EMPLOYEE METRICS
    // ──────────────────────────────────────────────
    const empMetrics = employees.map(emp => {
        const empLog = logData.find(l => l.employeeId === emp._id) || {};
        const name = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();

        let totalBiometricMins = 0;
        let totalTaskHrs = 0;
        let daysPresent = 0;
        let daysLate = 0;
        let daysEarlyLeave = 0;
        let daysOnLeave = 0;
        let daysHalfDay = 0;
        let daysAbsent = 0;
        let daysOvertime = 0;
        let totalOvertimeMins = 0;
        let totalLateMins = 0;
        let totalEarlyLeaveMins = 0;
        let needsRegCount = 0;

        const dailyDetails = [];

        days.forEach(day => {
            const cellData = getCellData(emp._id, day);
            const isWknd = isWeekend(day);
            const dateStr = format(day, "yyyy-MM-dd");

            let bioMins = cellData?.workedMinutes || 0;
            let taskHrs = cellData?.taskHours || 0;
            let status = cellData?.status || (isWknd ? 'weekend' : 'absent');
            let displayTime = cellData?.workedDisplay || fmtMins(bioMins);

            if (!isWknd) {
                totalBiometricMins += bioMins;
                totalTaskHrs += taskHrs;

                if (cellData?.leaveInfo?.isOnLeave) {
                    const dur = cellData.leaveInfo.leaveDuration || '';
                    if (dur === 'Full Day') { daysOnLeave++; }
                    else if (dur === 'Half Day') { daysHalfDay++; if (bioMins > 0) daysPresent++; }
                    else { daysPresent++; } // Short leave, still present
                } else if (bioMins > 0) {
                    daysPresent++;
                } else if (new Date(day) < new Date()) {
                    daysAbsent++;
                }

                if (cellData?.isLate) { daysLate++; totalLateMins += (cellData.lateByMinutes || 0); }
                if (cellData?.isEarlyLeave) { daysEarlyLeave++; totalEarlyLeaveMins += (cellData.earlyLeaveByMinutes || 0); }
                if (bioMins > 570) { daysOvertime++; totalOvertimeMins += (bioMins - 570); }

                // Gap check: if task > biometric by >30 mins
                const gapMins = bioMins - Math.round(taskHrs * 60);
                if (gapMins < -30 && taskHrs > 0) needsRegCount++;
            }

            dailyDetails.push({
                dateStr,
                day: format(day, "EEE"),
                isWknd,
                bioMins,
                taskHrs,
                status,
                displayTime,
                isLate: cellData?.isLate || false,
                lateMins: cellData?.lateByMinutes || 0,
                isEarlyLeave: cellData?.isEarlyLeave || false,
                earlyLeaveMins: cellData?.earlyLeaveByMinutes || 0,
                leaveInfo: cellData?.leaveInfo || null,
            });
        });

        const expectedMins = workingDays * 570; // 9.5h = 570 mins standard shift
        const attendancePct = expectedMins > 0 ? (totalBiometricMins / expectedMins) * 100 : 0;
        const totalGapMins = totalBiometricMins - Math.round(totalTaskHrs * 60);
        const utilizationPct = totalBiometricMins > 0 ? (totalTaskHrs * 60 / totalBiometricMins) * 100 : 0;

        return {
            empId: emp._id,
            name,
            department: emp.department || 'N/A',
            totalBiometricMins,
            totalTaskHrs,
            totalGapMins,
            attendancePct,
            utilizationPct,
            daysPresent,
            daysLate,
            daysEarlyLeave,
            daysOnLeave,
            daysHalfDay,
            daysAbsent,
            daysOvertime,
            totalOvertimeMins,
            totalLateMins,
            totalEarlyLeaveMins,
            needsRegCount,
            expectedMins,
            dailyDetails,
        };
    });

    // Grand totals
    const grandBioMins = empMetrics.reduce((s, e) => s + e.totalBiometricMins, 0);
    const grandTaskHrs = empMetrics.reduce((s, e) => s + e.totalTaskHrs, 0);
    const grandExpectedMins = empMetrics.reduce((s, e) => s + e.expectedMins, 0);
    const grandPresent = empMetrics.reduce((s, e) => s + e.daysPresent, 0);
    const grandAbsent = empMetrics.reduce((s, e) => s + e.daysAbsent, 0);
    const grandLeave = empMetrics.reduce((s, e) => s + e.daysOnLeave, 0);
    const grandLate = empMetrics.reduce((s, e) => s + e.daysLate, 0);
    const grandEarlyLeave = empMetrics.reduce((s, e) => s + e.daysEarlyLeave, 0);
    const grandOvertimeMins = empMetrics.reduce((s, e) => s + e.totalOvertimeMins, 0);
    const activeEmployees = employees.length;

    // ========================================
    // SHEET 1: 📊 EXECUTIVE DASHBOARD
    // ========================================
    const dash = workbook.addWorksheet('📊 Executive Dashboard', {
        properties: { tabColor: { argb: C.primary.slice(2) } }
    });

    addSheetTitle(dash, '📊 BIOMETRIC ATTENDANCE DASHBOARD', `Period: ${label}  |  Generated: ${format(new Date(), "dd MMM yyyy HH:mm")}  |  Total Employees: ${activeEmployees}`, 6);

    // KPI Cards
    let r = 4;
    const kpis = [
        { label: 'Total Employees', value: activeEmployees, color: C.accent },
        { label: 'Working Days', value: workingDays, color: C.accent },
        { label: 'Total Biometric Hrs', value: (grandBioMins / 60).toFixed(1), color: C.success },
        { label: 'Total Task Hrs', value: grandTaskHrs.toFixed(1), color: C.purple },
        { label: 'Attendance Rate', value: `${grandExpectedMins > 0 ? ((grandBioMins / grandExpectedMins) * 100).toFixed(1) : 0}%`, color: C.warning },
        { label: 'Avg Daily Hrs', value: activeEmployees > 0 && workingDays > 0 ? ((grandBioMins / 60) / (activeEmployees * workingDays) * 1).toFixed(1) : '0', color: C.accent },
    ];
    kpis.forEach((kpi, i) => {
        const col = i + 1;
        const vCell = dash.getCell(r, col);
        vCell.value = kpi.value;
        vCell.font = { bold: true, size: 22, color: { argb: kpi.color }, name: 'Segoe UI' };
        vCell.alignment = { horizontal: 'center', vertical: 'middle' };
        vCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.light } };
        vCell.border = { bottom: { style: 'thin', color: { argb: C.border } } };

        const lCell = dash.getCell(r + 1, col);
        lCell.value = kpi.label;
        applyStyle(lCell, STYLES.kpiLabel);
    });
    dash.getRow(r).height = 45;

    // Summary Section
    r = 7;
    dash.mergeCells(`A${r}:C${r}`);
    const sumHeader = dash.getCell(`A${r}`);
    sumHeader.value = '📈 ATTENDANCE SUMMARY';
    applyStyle(sumHeader, STYLES.sectionHeader);

    r += 2;
    addHeaderRow(dash, ['Metric', 'Value', 'Insight'], r);
    const summaryData = [
        ['Present Day-Person', grandPresent, `${activeEmployees > 0 ? ((grandPresent / (activeEmployees * workingDays)) * 100).toFixed(1) : 0}% of total slots`],
        ['Absent Day-Person', grandAbsent, grandAbsent > 0 ? `⚠️ ${grandAbsent} person-day(s) lost` : '✅ No unplanned absences'],
        ['Total Leave Days', grandLeave, `${grandLeave} full day leave(s) taken`],
        ['Late Arrivals', grandLate, grandLate > 0 ? `🔴 ${grandLate} late arrival instances` : '✅ All on time'],
        ['Early Departures', grandEarlyLeave, grandEarlyLeave > 0 ? `🟡 ${grandEarlyLeave} early departure(s)` : '✅ No early exits'],
        ['Overtime Logged', fmtMins(grandOvertimeMins), grandOvertimeMins > 0 ? `${empMetrics.filter(e => e.daysOvertime > 0).length} employee(s)` : 'No overtime'],
        ['Biometric vs Task Gap', fmtMins(grandBioMins - Math.round(grandTaskHrs * 60)), grandBioMins > grandTaskHrs * 60 ? 'Surplus (more clocked)' : 'Shortfall (less clocked)'],
    ];
    summaryData.forEach((d, idx) => {
        r++;
        addDataRow(dash, d, r, idx % 2 === 1);
    });

    // Hour Distribution
    r += 3;
    dash.mergeCells(`A${r}:C${r}`);
    const distH = dash.getCell(`A${r}`);
    distH.value = '⏰ HOUR DISTRIBUTION';
    applyStyle(distH, STYLES.sectionHeader);
    r += 2;
    addHeaderRow(dash, ['Category', 'Hours', '% of Biometric'], r);
    const distItems = [
        ['Biometric Logged', (grandBioMins / 60).toFixed(1), '100.0%'],
        ['Task Hours', grandTaskHrs.toFixed(1), grandBioMins > 0 ? ((grandTaskHrs * 60 / grandBioMins) * 100).toFixed(1) + '%' : '0%'],
        ['Expected Hours', (grandExpectedMins / 60).toFixed(1), '-'],
        ['Overtime Hours', (grandOvertimeMins / 60).toFixed(1), grandBioMins > 0 ? ((grandOvertimeMins / grandBioMins) * 100).toFixed(1) + '%' : '0%'],
    ];
    distItems.forEach((d, idx) => { r++; addDataRow(dash, d, r, idx % 2 === 1); });

    setColumnWidths(dash, [25, 20, 15, 20, 18, 18]);

    // ========================================
    // SHEET 2: 📅 DAILY ATTENDANCE GRID
    // ========================================
    const gridSheet = workbook.addWorksheet('📅 Daily Attendance Grid', {
        properties: { tabColor: { argb: '3B82F6' } }
    });

    const gridCols = 3 + dateHeaders.length;
    addSheetTitle(gridSheet, '📅 DAILY BIOMETRIC ATTENDANCE GRID', `Period: ${label}  |  Biometric Clock-In/Out Hours per Day`, gridCols);

    const gridHeaders = ['#', 'Employee', 'Dept', ...dateHeaders.map(d => `${format(new Date(d), "EEE")}\n${format(new Date(d), "dd")}`), 'Total Bio', 'Total Task', 'Gap'];
    addHeaderRow(gridSheet, gridHeaders, 4);

    let gRow = 5;
    const dayTotals = dateHeaders.map(() => 0);

    empMetrics.forEach((em, idx) => {
        const dateCols = em.dailyDetails.map((dd, di) => {
            if (dd.isWknd && dd.bioMins === 0) return 'WKD';

            // Leave statuses
            if (dd.leaveInfo?.isOnLeave) {
                const dur = dd.leaveInfo.leaveDuration || '';
                if (dur === 'Full Day') return 'LEAVE';
                if (dur === 'Half Day') return dd.bioMins > 0 ? `HD ${fmtMins(dd.bioMins)}` : 'HD';
                if (dur === 'Short Leave') return dd.bioMins > 0 ? `SL ${fmtMins(dd.bioMins)}` : 'SL';
            }

            if (dd.bioMins > 0) {
                dayTotals[di] += dd.bioMins;
                return dd.displayTime || fmtMins(dd.bioMins);
            }
            if (dd.status === 'absent') return 'A';
            return '-';
        });

        const totalBioDisp = fmtMins(em.totalBiometricMins);
        const totalTaskDisp = em.totalTaskHrs.toFixed(1) + 'h';
        const gapDisp = fmtMins(em.totalGapMins);

        const rowData = [idx + 1, em.name, em.department, ...dateCols, totalBioDisp, totalTaskDisp, gapDisp];
        const row = addDataRow(gridSheet, rowData, gRow, idx % 2 === 1);

        // Color code specific cells
        dateCols.forEach((val, ci) => {
            const cell = row.getCell(ci + 4); // +4 because #, name, dept
            if (val === 'WKD') {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.weekendBg } };
                cell.font = { ...cell.font, color: { argb: C.grayLight }, italic: true };
            } else if (val === 'LEAVE') {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.leaveBg } };
                cell.font = { ...cell.font, color: { argb: C.warning }, bold: true };
            } else if (typeof val === 'string' && (val.startsWith('HD') || val.startsWith('SL'))) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
                cell.font = { ...cell.font, color: { argb: 'FFF97316' } };
            } else if (val === 'A') {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.dangerLight } };
                cell.font = { ...cell.font, color: { argb: C.danger }, bold: true };
            }
        });

        // Gap color
        const gapCell = row.getCell(rowData.length);
        if (em.totalGapMins < -30) {
            gapCell.font = { ...gapCell.font, color: { argb: C.danger }, bold: true };
        } else if (em.totalGapMins > 0) {
            gapCell.font = { ...gapCell.font, color: { argb: C.success } };
        }

        gRow++;
    });

    // Totals row
    const gridTotalRow = gridSheet.getRow(gRow);
    const totalRowData = ['', 'TOTAL', '', ...dayTotals.map(m => fmtMins(m)), fmtMins(grandBioMins), grandTaskHrs.toFixed(1) + 'h', fmtMins(grandBioMins - Math.round(grandTaskHrs * 60))];
    totalRowData.forEach((val, i) => {
        const cell = gridTotalRow.getCell(i + 1);
        cell.value = val;
        applyStyle(cell, STYLES.totalRow);
    });
    gridTotalRow.height = 28;

    setColumnWidths(gridSheet, [4, 22, 12, ...dateHeaders.map(() => 12), 14, 14, 14]);

    // ========================================
    // SHEET 3: 👥 EMPLOYEE PERFORMANCE
    // ========================================
    const perfSheet = workbook.addWorksheet('👥 Employee Performance', {
        properties: { tabColor: { argb: '10B981' } }
    });

    addSheetTitle(perfSheet, '👥 EMPLOYEE BIOMETRIC PERFORMANCE', `Period: ${label}  |  Ranked by Attendance Rate`, 14);

    const perfHeaders = [
        '#', 'Employee', 'Department', 'Working Days', 'Present', 'Absent',
        'Leave', 'Half Day', 'Late', 'Early Exit', 'Bio Hours',
        'Expected Hrs', 'Attendance %', 'Rating'
    ];
    addHeaderRow(perfSheet, perfHeaders, 4);

    // Sort by attendance % descending
    const sorted = [...empMetrics].sort((a, b) => b.attendancePct - a.attendancePct);

    let pRow = 5;
    sorted.forEach((em, idx) => {
        const bioHrs = (em.totalBiometricMins / 60).toFixed(1);
        const expHrs = (em.expectedMins / 60).toFixed(1);
        const attPct = em.attendancePct.toFixed(1);

        const rowData = [
            idx + 1, em.name, em.department, workingDays,
            em.daysPresent, em.daysAbsent, em.daysOnLeave, em.daysHalfDay,
            em.daysLate, em.daysEarlyLeave,
            bioHrs, expHrs, `${attPct}%`, getRating(em.attendancePct)
        ];
        const row = addDataRow(perfSheet, rowData, pRow, idx % 2 === 1);

        // Color the attendance % cell
        const attCell = row.getCell(13);
        attCell.font = { ...attCell.font, color: { argb: getRatingColor(em.attendancePct) }, bold: true };

        // Highlight late / absent
        if (em.daysLate > 0) row.getCell(9).font = { ...row.getCell(9).font, color: { argb: C.danger } };
        if (em.daysAbsent > 0) row.getCell(6).font = { ...row.getCell(6).font, color: { argb: C.danger }, bold: true };

        pRow++;
    });

    setColumnWidths(perfSheet, [4, 22, 14, 13, 10, 10, 10, 10, 10, 12, 12, 13, 13, 18]);

    // ========================================
    // SHEET 4: ⏳ TIME VARIANCE & GAP ANALYSIS
    // ========================================
    const gapSheet = workbook.addWorksheet('⏳ Gap Analysis', {
        properties: { tabColor: { argb: '7C3AED' } }
    });

    addSheetTitle(gapSheet, '⏳ TIME VARIANCE & GAP ANALYSIS', `Biometric vs Task Hours  |  Gap = Biometric - Task  |  Negative = Shortfall (possible missed punch-out)`, 10);

    const gapHeaders = [
        '#', 'Employee', 'Department', 'Biometric Time', 'Task Hours',
        'Gap', 'Gap Mins', 'Utilization %', 'Regularisation\nNeeded?', 'Remark'
    ];
    addHeaderRow(gapSheet, gapHeaders, 4);

    let gaRow = 5;
    const gapSorted = [...empMetrics].sort((a, b) => a.totalGapMins - b.totalGapMins);

    gapSorted.forEach((em, idx) => {
        const bioDisp = fmtMins(em.totalBiometricMins);
        const taskDisp = em.totalTaskHrs.toFixed(1) + 'h';
        const gapDisp = fmtMins(em.totalGapMins);
        const utilPct = em.utilizationPct.toFixed(1) + '%';
        const needsReg = em.needsRegCount > 0 ? `⚠️ Yes (${em.needsRegCount} day${em.needsRegCount > 1 ? 's' : ''})` : '✅ No';

        let remark = '';
        if (em.totalGapMins < -120) remark = '🔴 Significant shortfall - likely missed punches';
        else if (em.totalGapMins < -30) remark = '🟡 Minor shortfall - verify attendance';
        else if (em.totalGapMins > 60) remark = '🟢 Surplus - employee clocked more than tasks logged';
        else remark = '✅ Acceptable range';

        const rowData = [idx + 1, em.name, em.department, bioDisp, taskDisp, gapDisp, em.totalGapMins, utilPct, needsReg, remark];
        const row = addDataRow(gapSheet, rowData, gaRow, idx % 2 === 1);

        // Color gap cell
        const gCell = row.getCell(6);
        if (em.totalGapMins < -30) {
            gCell.font = { ...gCell.font, color: { argb: C.danger }, bold: true };
            gCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.dangerLight } };
        } else if (em.totalGapMins > 0) {
            gCell.font = { ...gCell.font, color: { argb: C.success }, bold: true };
            gCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.successLight } };
        }

        // Color regularisation
        const regCell = row.getCell(9);
        if (em.needsRegCount > 0) {
            regCell.font = { ...regCell.font, color: { argb: C.danger }, bold: true };
            regCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.warningLight } };
        }

        // Color utilization
        const utilCell = row.getCell(8);
        utilCell.font = { ...utilCell.font, color: { argb: getRatingColor(em.utilizationPct) }, bold: true };

        gaRow++;
    });

    setColumnWidths(gapSheet, [4, 22, 14, 16, 14, 14, 12, 14, 18, 40]);

    // ========================================
    // SHEET 5: 🔍 ATTENDANCE INSIGHTS
    // ========================================
    const insSheet = workbook.addWorksheet('🔍 Attendance Insights', {
        properties: { tabColor: { argb: 'F59E0B' } }
    });

    addSheetTitle(insSheet, '🔍 ATTENDANCE INSIGHTS & ANALYTICS', `AI-Powered Insights for HR Decision Making  |  Period: ${label}`, 4);

    let iRow = 4;

    // --- Insight 1: Punctuality Score ---
    insSheet.mergeCells(`A${iRow}:D${iRow}`);
    const ins1H = insSheet.getCell(`A${iRow}`);
    ins1H.value = '⏰ PUNCTUALITY ANALYSIS';
    applyStyle(ins1H, STYLES.sectionHeader);
    iRow += 2;
    addHeaderRow(insSheet, ['Employee', 'Late Count', 'Total Late Mins', 'Punctuality Score'], iRow);

    const punctuality = [...empMetrics].sort((a, b) => b.daysLate - a.daysLate);
    punctuality.forEach((em, idx) => {
        if (em.daysLate === 0 && idx > 5) return; // Only show punctuality issues + top 5
        iRow++;
        const score = workingDays > 0 ? (((workingDays - em.daysLate) / workingDays) * 100).toFixed(1) : '100.0';
        const row = addDataRow(insSheet, [em.name, em.daysLate, fmtMins(em.totalLateMins), `${score}%`], iRow, idx % 2 === 1);
        if (em.daysLate > 2) row.getCell(2).font = { ...row.getCell(2).font, color: { argb: C.danger }, bold: true };
    });

    // --- Insight 2: Overtime Analysis ---
    iRow += 3;
    insSheet.mergeCells(`A${iRow}:D${iRow}`);
    const ins2H = insSheet.getCell(`A${iRow}`);
    ins2H.value = '🔥 OVERTIME ANALYSIS';
    applyStyle(ins2H, STYLES.sectionHeader);
    iRow += 2;
    addHeaderRow(insSheet, ['Employee', 'Overtime Days', 'Total OT Hrs', 'Avg Daily OT'], iRow);

    const overtimeEmps = empMetrics.filter(e => e.daysOvertime > 0).sort((a, b) => b.totalOvertimeMins - a.totalOvertimeMins);
    if (overtimeEmps.length === 0) {
        iRow++;
        addDataRow(insSheet, ['No overtime recorded', '-', '-', '-'], iRow);
    } else {
        overtimeEmps.forEach((em, idx) => {
            iRow++;
            const avgOT = em.daysOvertime > 0 ? fmtMins(Math.round(em.totalOvertimeMins / em.daysOvertime)) : '-';
            addDataRow(insSheet, [em.name, em.daysOvertime, fmtMins(em.totalOvertimeMins), avgOT], iRow, idx % 2 === 1);
        });
    }

    // --- Insight 3: Early Leave Analysis ---
    iRow += 3;
    insSheet.mergeCells(`A${iRow}:D${iRow}`);
    const ins3H = insSheet.getCell(`A${iRow}`);
    ins3H.value = '🚪 EARLY DEPARTURE ANALYSIS';
    applyStyle(ins3H, STYLES.sectionHeader);
    iRow += 2;
    addHeaderRow(insSheet, ['Employee', 'Early Leave Count', 'Total Early Mins', 'Impact'], iRow);

    const earlyLeaveEmps = empMetrics.filter(e => e.daysEarlyLeave > 0).sort((a, b) => b.totalEarlyLeaveMins - a.totalEarlyLeaveMins);
    if (earlyLeaveEmps.length === 0) {
        iRow++;
        addDataRow(insSheet, ['No early departures recorded', '-', '-', '-'], iRow);
    } else {
        earlyLeaveEmps.forEach((em, idx) => {
            iRow++;
            const impact = em.totalEarlyLeaveMins > 120 ? '🔴 High' : em.totalEarlyLeaveMins > 60 ? '🟡 Moderate' : '🟢 Low';
            const row = addDataRow(insSheet, [em.name, em.daysEarlyLeave, fmtMins(em.totalEarlyLeaveMins), impact], iRow, idx % 2 === 1);
            if (em.totalEarlyLeaveMins > 120) row.getCell(3).font = { ...row.getCell(3).font, color: { argb: C.danger } };
        });
    }

    // --- Insight 4: Department Summary ---
    iRow += 3;
    insSheet.mergeCells(`A${iRow}:D${iRow}`);
    const ins4H = insSheet.getCell(`A${iRow}`);
    ins4H.value = '🏢 DEPARTMENT SUMMARY';
    applyStyle(ins4H, STYLES.sectionHeader);
    iRow += 2;
    addHeaderRow(insSheet, ['Department', 'Employees', 'Avg Bio Hrs', 'Avg Attendance %'], iRow);

    const deptMap = {};
    empMetrics.forEach(em => {
        if (!deptMap[em.department]) deptMap[em.department] = { count: 0, totalBioMins: 0, totalAttPct: 0 };
        deptMap[em.department].count++;
        deptMap[em.department].totalBioMins += em.totalBiometricMins;
        deptMap[em.department].totalAttPct += em.attendancePct;
    });
    Object.entries(deptMap).forEach(([dept, data], idx) => {
        iRow++;
        const avgBio = (data.totalBioMins / 60 / data.count).toFixed(1);
        const avgAtt = (data.totalAttPct / data.count).toFixed(1);
        addDataRow(insSheet, [dept, data.count, `${avgBio}h`, `${avgAtt}%`], iRow, idx % 2 === 1);
    });

    setColumnWidths(insSheet, [25, 18, 18, 22]);

    // ========================================
    // SHEET 6: ⚠️ REGULARISATION REPORT
    // ========================================
    const regSheet = workbook.addWorksheet('⚠️ Regularisation Report', {
        properties: { tabColor: { argb: 'EF4444' } }
    });

    addSheetTitle(regSheet, '⚠️ REGULARISATION REPORT', `Employees whose Biometric Hours < Task Hours by >30 mins on specific days`, 7);

    const regHeaders = ['#', 'Employee', 'Date', 'Biometric Time', 'Task Hours', 'Gap', 'Action Required'];
    addHeaderRow(regSheet, regHeaders, 4);

    let regRow = 5;
    let regCount = 0;
    empMetrics.forEach(em => {
        em.dailyDetails.forEach(dd => {
            if (dd.isWknd) return;
            const gapMins = dd.bioMins - Math.round(dd.taskHrs * 60);
            if (gapMins < -30 && dd.taskHrs > 0) {
                regCount++;
                const rowData = [
                    regCount, em.name, dd.dateStr,
                    fmtMins(dd.bioMins), dd.taskHrs.toFixed(1) + 'h',
                    fmtMins(gapMins),
                    'Missed punch-out / Regularise attendance'
                ];
                const row = addDataRow(regSheet, rowData, regRow, regCount % 2 === 0);
                row.getCell(6).font = { ...row.getCell(6).font, color: { argb: C.danger }, bold: true };
                row.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.dangerLight } };
                regRow++;
            }
        });
    });

    if (regCount === 0) {
        addDataRow(regSheet, ['', '✅ No regularisation required for this period', '', '', '', '', ''], regRow);
    }

    setColumnWidths(regSheet, [4, 22, 14, 16, 14, 14, 35]);

    // ========================================
    // SHEET 7: 📋 RAW PUNCH LOG
    // ========================================
    const rawSheet = workbook.addWorksheet('📋 Raw Punch Log', {
        properties: { tabColor: { argb: '6B7280' } }
    });

    addSheetTitle(rawSheet, '📋 RAW DAILY PUNCH DATA', `Complete daily biometric and task log for reference  |  Period: ${label}`, 9);

    const rawHeaders = ['#', 'Employee', 'Department', 'Date', 'Day', 'Status', 'Bio Time', 'Task Hrs', 'Gap'];
    addHeaderRow(rawSheet, rawHeaders, 4);

    let rawRow = 5;
    let rawCount = 0;
    empMetrics.forEach(em => {
        em.dailyDetails.forEach(dd => {
            rawCount++;
            const gapMins = dd.bioMins - Math.round(dd.taskHrs * 60);
            const statusDisplay = dd.leaveInfo?.isOnLeave
                ? `${dd.leaveInfo.leaveDuration} (${dd.leaveInfo.leaveType || ''})`
                : (dd.isWknd ? 'Weekend' : (dd.status || '-'));

            const rowData = [
                rawCount, em.name, em.department, dd.dateStr, dd.day,
                statusDisplay, fmtMins(dd.bioMins), dd.taskHrs > 0 ? dd.taskHrs.toFixed(1) + 'h' : '-',
                dd.isWknd ? '-' : fmtMins(gapMins)
            ];
            const row = addDataRow(rawSheet, rowData, rawRow, rawCount % 2 === 0);

            if (dd.isWknd) {
                [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(c => {
                    row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.weekendBg } };
                });
            }
            if (gapMins < -30 && dd.taskHrs > 0 && !dd.isWknd) {
                row.getCell(9).font = { ...row.getCell(9).font, color: { argb: C.danger }, bold: true };
            }

            rawRow++;
        });
    });

    setColumnWidths(rawSheet, [5, 22, 14, 12, 6, 22, 14, 12, 14]);

    // ========================================
    // 💾 SAVE FILE
    // ========================================
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const fileName = `ProSync_Biometric_Report_${format(start, "yyyy-MM-dd")}_to_${format(end, "yyyy-MM-dd")}.xlsx`;
    saveAs(blob, fileName);

    return fileName;
};

export default generateAdvancedExcelReport;
