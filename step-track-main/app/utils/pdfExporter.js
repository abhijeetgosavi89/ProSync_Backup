"use client";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { format } from 'date-fns';

// ============================================
// COLOR THEME
// ============================================
const COLORS = {
    primary: '#4F46E5',
    primaryLight: '#E0E7FF',
    secondary: '#06B6D4',
    success: '#10B981',
    warning: '#F59E0B',
    danger: '#EF4444',
    dark: '#1F2937',
    light: '#F9FAFB',
    white: '#FFFFFF',
    gray: '#6B7280',
    border: '#E5E7EB',
};

// ============================================
// PDF HELPER FUNCTIONS
// ============================================

const addGradientHeader = (pdf, yPos = 0) => {
    // Gradient simulation with rectangles
    const gradientSteps = 20;
    const stepHeight = 45 / gradientSteps;

    for (let i = 0; i < gradientSteps; i++) {
        const ratio = i / gradientSteps;
        const r = Math.round(79 + (6 - 79) * ratio);
        const g = Math.round(70 + (182 - 70) * ratio);
        const b = Math.round(229 + (212 - 229) * ratio);

        pdf.setFillColor(r, g, b);
        pdf.rect(0, yPos + (i * stepHeight), 210, stepHeight + 1, 'F');
    }
};

const addTitle = (pdf, text, x, y, options = {}) => {
    pdf.setFont('helvetica', options.bold ? 'bold' : 'normal');
    pdf.setFontSize(options.size || 16);
    pdf.setTextColor(options.color || COLORS.dark);
    pdf.text(text, x, y);
};

const addCard = (pdf, x, y, width, height, value, label, color = COLORS.primary) => {
    // Card background
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(x, y, width, height, 3, 3, 'F');

    // Border
    pdf.setDrawColor(229, 231, 235);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(x, y, width, height, 3, 3, 'S');

    // Accent line
    pdf.setFillColor(...hexToRgb(color));
    pdf.rect(x, y, width, 2, 'F');

    // Value
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.setTextColor(...hexToRgb(color));
    pdf.text(String(value), x + width / 2, y + 15, { align: 'center' });

    // Label
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text(label, x + width / 2, y + 22, { align: 'center' });
};

const hexToRgb = (hex) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? [
        parseInt(result[1], 16),
        parseInt(result[2], 16),
        parseInt(result[3], 16)
    ] : [0, 0, 0];
};

const addTable = (pdf, headers, data, startY, options = {}) => {
    const { startX = 10, cellPadding = 3, headerHeight = 8, rowHeight = 6 } = options;
    const pageWidth = 190;
    const colWidth = pageWidth / headers.length;

    let currentY = startY;

    // Header
    pdf.setFillColor(...hexToRgb(COLORS.primary));
    pdf.rect(startX, currentY, pageWidth, headerHeight, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(255, 255, 255);

    headers.forEach((header, i) => {
        pdf.text(header, startX + (i * colWidth) + colWidth / 2, currentY + 5.5, { align: 'center' });
    });

    currentY += headerHeight;

    // Data rows
    data.forEach((row, rowIdx) => {
        // Check page break
        if (currentY > 270) {
            pdf.addPage();
            currentY = 20;

            // Repeat header
            pdf.setFillColor(...hexToRgb(COLORS.primary));
            pdf.rect(startX, currentY, pageWidth, headerHeight, 'F');
            pdf.setTextColor(255, 255, 255);
            headers.forEach((header, i) => {
                pdf.text(header, startX + (i * colWidth) + colWidth / 2, currentY + 5.5, { align: 'center' });
            });
            currentY += headerHeight;
        }

        // Alternating row color
        if (rowIdx % 2 === 1) {
            pdf.setFillColor(249, 250, 251);
            pdf.rect(startX, currentY, pageWidth, rowHeight, 'F');
        }

        // Row border
        pdf.setDrawColor(229, 231, 235);
        pdf.setLineWidth(0.1);
        pdf.line(startX, currentY + rowHeight, startX + pageWidth, currentY + rowHeight);

        // Cell data
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.setTextColor(31, 41, 55);

        row.forEach((cell, i) => {
            const text = String(cell).substring(0, 20);
            pdf.text(text, startX + (i * colWidth) + colWidth / 2, currentY + 4.5, { align: 'center' });
        });

        currentY += rowHeight;
    });

    return currentY;
};

const addSectionTitle = (pdf, text, y) => {
    pdf.setFillColor(...hexToRgb(COLORS.primaryLight));
    pdf.rect(10, y, 190, 8, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(...hexToRgb(COLORS.primary));
    pdf.text(text, 15, y + 5.5);

    return y + 12;
};

const addPieChartLegend = (pdf, data, x, y) => {
    const colors = [COLORS.primary, COLORS.secondary, COLORS.success, COLORS.warning];

    data.forEach((item, idx) => {
        const legendY = y + (idx * 8);

        // Color box
        pdf.setFillColor(...hexToRgb(colors[idx % colors.length]));
        pdf.rect(x, legendY, 4, 4, 'F');

        // Label
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(31, 41, 55);
        pdf.text(`${item.label}: ${item.value}h (${item.percent}%)`, x + 6, legendY + 3);
    });
};

// ============================================
// MAIN PDF EXPORT FUNCTION
// ============================================
export const generateAdvancedPdfReport = async ({
    logData,
    employees,
    days,
    label,
    start,
    end,
    getCellData,
    isWeekend,
    roleStatsByEmployee = {},
    totalRoleStats = {}
}) => {
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = 210;
    const pageHeight = 297;

    // Calculate totals
    let grandTotalTaskHours = 0, grandTotalQcHours = 0, grandTotalLeaveHours = 0;
    let grandTotalMgmtHours = 0, grandTotalTrainHours = 0, grandTotalWorked = 0;

    const workingDays = days.filter(d => !isWeekend(d)).length;

    logData.forEach(emp => {
        grandTotalWorked += emp.totalWorked || 0;
        if (emp.hoursByCategory) {
            grandTotalTaskHours += emp.hoursByCategory.taskHours || 0;
            grandTotalQcHours += emp.hoursByCategory.qcHours || 0;
            grandTotalLeaveHours += emp.hoursByCategory.leaveHours || 0;
            grandTotalMgmtHours += emp.hoursByCategory.managementHours || 0;
            grandTotalTrainHours += emp.hoursByCategory.trainingHours || 0;
        }
    });

    const expectedHours = employees.length * workingDays * 9;
    const attendanceRate = expectedHours > 0 ? ((grandTotalWorked / expectedHours) * 100).toFixed(1) : 0;

    // ========================================
    // PAGE 1: COVER PAGE
    // ========================================

    // Gradient header
    addGradientHeader(pdf, 0);

    // Main title
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(28);
    pdf.setTextColor(255, 255, 255);
    pdf.text('PROSYNC', 105, 20, { align: 'center' });

    pdf.setFontSize(14);
    pdf.setTextColor(255, 255, 255, 0.9);
    pdf.text('Performance Analytics Report', 105, 30, { align: 'center' });

    // Report period box
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(30, 55, 150, 40, 5, 5, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(...hexToRgb(COLORS.primary));
    pdf.text('Report Period', 105, 68, { align: 'center' });

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(16);
    pdf.setTextColor(...hexToRgb(COLORS.dark));
    pdf.text(label, 105, 80, { align: 'center' });

    pdf.setFontSize(10);
    pdf.setTextColor(...hexToRgb(COLORS.gray));
    pdf.text(`Generated: ${format(new Date(), "MMMM d, yyyy 'at' h:mm a")}`, 105, 90, { align: 'center' });

    // KPI Cards
    const cardWidth = 35;
    const cardHeight = 28;
    const cardY = 110;
    const cardSpacing = 5;
    const startX = (pageWidth - (5 * cardWidth + 4 * cardSpacing)) / 2;

    const kpis = [
        { value: employees.length, label: 'Team Size', color: COLORS.primary },
        { value: workingDays, label: 'Working Days', color: COLORS.secondary },
        { value: expectedHours, label: 'Expected Hours', color: COLORS.success },
        { value: grandTotalWorked.toFixed(0), label: 'Actual Hours', color: COLORS.warning },
        { value: `${attendanceRate}%`, label: 'Attendance', color: parseFloat(attendanceRate) >= 90 ? COLORS.success : COLORS.warning },
    ];

    kpis.forEach((kpi, i) => {
        addCard(pdf, startX + i * (cardWidth + cardSpacing), cardY, cardWidth, cardHeight, kpi.value, kpi.label, kpi.color);
    });

    // Hour Distribution Section
    let yPos = 150;
    yPos = addSectionTitle(pdf, '📊 Hour Distribution Summary', yPos);

    const ROLES = ["Designer", "Record Owner", "Task Leader", "QC Member", "QC+Task Leader", "QC+Record Owner", "Record Owner+Task Leader"];
    const roleHourData = ROLES.map(r => ({
        label: r,
        value: (totalRoleStats[r] || 0).toFixed(1),
        percent: grandTotalWorked > 0 ? (((totalRoleStats[r] || 0) / grandTotalWorked) * 100).toFixed(1) : 0
    })).filter(h => parseFloat(h.value) > 0);

    addPieChartLegend(pdf, roleHourData.slice(0, 4), 15, yPos);

    // Hour distribution table
    const distHeaders = ['Category', 'Hours', '% of Total'];
    const distData = roleHourData.map(h => [h.label, h.value, `${h.percent}%`]);
    distData.push(['Leave Hours', grandTotalLeaveHours.toFixed(1), '-']);
    distData.push(['TOTAL', grandTotalWorked.toFixed(1), '100%']);

    addTable(pdf, distHeaders, distData, yPos, { startX: 100 });

    // ========================================
    // PAGE 2: EMPLOYEE PERFORMANCE
    // ========================================
    pdf.addPage();

    addGradientHeader(pdf, 0);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.setTextColor(255, 255, 255);
    pdf.text('👥 Employee Performance Overview', 105, 25, { align: 'center' });

    yPos = 55;

    const empHeaders = ['Employee', 'Dept', 'Role Distribution (Top Role)', 'Worked', 'Att %', 'Rating'];
    const empData = employees.map(emp => {
        const empLog = logData.find(l => l.employeeId === emp._id) || {};
        const hoursCat = empLog.hoursByCategory || {};
        const name = `${emp.firstName || ''} ${emp.lastName || ''}`.trim().substring(0, 15);
        const empExpected = workingDays * 9;
        const empWorked = empLog.totalWorked || 0;
        const empAtt = empExpected > 0 ? ((empWorked / empExpected) * 100).toFixed(0) : 0;

        const empRoleStats = roleStatsByEmployee[emp._id] || {};
        const topRole = Object.entries(empRoleStats)
            .sort((a, b) => b[1] - a[1])[0];
        const topRoleStr = topRole ? `${topRole[0]} (${topRole[1].toFixed(1)}h)` : 'N/A';

        let rating = '⚠️';
        if (parseFloat(empAtt) >= 100) rating = '🌟';
        else if (parseFloat(empAtt) >= 90) rating = '✅';
        else if (parseFloat(empAtt) >= 80) rating = '📊';

        return [
            name,
            (emp.department || 'N/A').substring(0, 8),
            topRoleStr,
            empWorked.toFixed(1),
            `${empAtt}%`,
            rating
        ];
    });

    yPos = addTable(pdf, empHeaders, empData, yPos);

    // ========================================
    // PAGE 3: TOP PERFORMERS
    // ========================================
    pdf.addPage();

    addGradientHeader(pdf, 0);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.setTextColor(255, 255, 255);
    pdf.text('🏆 Top Performers Ranking', 105, 25, { align: 'center' });

    yPos = 55;

    // Sort employees by attendance
    const sortedEmps = [...employees].map(emp => {
        const empLog = logData.find(l => l.employeeId === emp._id) || {};
        const empExpected = workingDays * 9;
        const empWorked = empLog.totalWorked || 0;
        const attRate = empExpected > 0 ? (empWorked / empExpected) * 100 : 0;
        return { ...emp, empLog, attRate, empWorked };
    }).sort((a, b) => b.attRate - a.attRate);

    // Top 10
    const top10 = sortedEmps.slice(0, 10);

    top10.forEach((emp, idx) => {
        const medalColors = ['#FFD700', '#C0C0C0', '#CD7F32'];
        const bgColor = idx < 3 ? hexToRgb(medalColors[idx]) : [249, 250, 251];

        pdf.setFillColor(...bgColor);
        pdf.roundedRect(15, yPos, 180, 12, 2, 2, 'F');

        if (idx < 3) {
            pdf.setDrawColor(...hexToRgb(COLORS.primary));
            pdf.setLineWidth(0.5);
            pdf.roundedRect(15, yPos, 180, 12, 2, 2, 'S');
        }

        // Rank
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.setTextColor(idx < 3 ? 31 : 107, idx < 3 ? 41 : 114, idx < 3 ? 55 : 128);
        pdf.text(`#${idx + 1}`, 22, yPos + 7.5);

        // Name
        const name = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
        pdf.text(name, 35, yPos + 7.5);

        // Department
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(107, 114, 128);
        pdf.text(emp.department || 'N/A', 90, yPos + 7.5);

        // Hours
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(...hexToRgb(COLORS.primary));
        pdf.text(`${emp.empWorked.toFixed(1)}h`, 130, yPos + 7.5);

        // Attendance
        const attColor = emp.attRate >= 100 ? COLORS.success : emp.attRate >= 90 ? COLORS.warning : COLORS.danger;
        pdf.setTextColor(...hexToRgb(attColor));
        pdf.text(`${emp.attRate.toFixed(1)}%`, 160, yPos + 7.5);

        // Medal
        if (idx < 3) {
            const medals = ['🥇', '🥈', '🥉'];
            pdf.setFontSize(12);
            pdf.text(medals[idx], 185, yPos + 8);
        }

        yPos += 15;
    });

    // ========================================
    // FOOTER ON ALL PAGES
    // ========================================
    const pageCount = pdf.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i);

        // Footer line
        pdf.setDrawColor(229, 231, 235);
        pdf.setLineWidth(0.3);
        pdf.line(10, 285, 200, 285);

        // Footer text
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(107, 114, 128);
        pdf.text('ProSync Performance Report', 10, 291);
        pdf.text(`Page ${i} of ${pageCount}`, 200, 291, { align: 'right' });
        pdf.text(format(new Date(), "MMM d, yyyy"), 105, 291, { align: 'center' });
    }

    // ========================================
    // SAVE FILE
    // ========================================
    const fileName = `ProSync_Performance_Report_${format(start, "yyyy-MM-dd")}_to_${format(end, "yyyy-MM-dd")}.pdf`;
    pdf.save(fileName);

    return fileName;
};

export default generateAdvancedPdfReport;
