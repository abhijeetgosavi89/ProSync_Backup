"use client";

import React, { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
    Download,
    FileSpreadsheet,
    FileText,
    Loader2,
    Sparkles,
    CheckCircle,
    PieChart,
    BarChart3,
    TrendingUp,
    Users,
    AlertTriangle,
    Clock,
    Bot,
    RefreshCw,
} from "lucide-react";

// ============================================================================
// ADVANCED EXPORT COMPONENT
// ============================================================================
export default function AdvancedExport({ tasks = [], completedTasks = [], stats = {}, onClose }) {
    const [isExportingPDF, setIsExportingPDF] = useState(false);
    const [isExportingExcel, setIsExportingExcel] = useState(false);
    const [aiInsights, setAiInsights] = useState(null);
    const [loadingInsights, setLoadingInsights] = useState(false);
    const [selectedReportType, setSelectedReportType] = useState("quality_summary");
    const reportRef = useRef(null);

    // Calculate detailed metrics
    const calculateDetailedMetrics = () => {
        const allTasks = [...tasks, ...completedTasks];

        // Hours breakdown
        const hoursByClient = {};
        const hoursByEmployee = {};
        const hoursByTaskType = {};

        // Error breakdown
        const errorsByClient = {};
        const errorsByEmployee = {};
        const errorsByTaskType = {};

        let totalHours = 0;
        let totalErrors = 0;

        allTasks.forEach(task => {
            const client = task.project?.clientName || task.project?.client?.clientName || task.department?.name || "Unknown Client";
            const taskType = task.taskType || "General";

            task.employee?.forEach(emp => {
                const empName = emp.name || emp.userName || "Unknown";

                // QC Hours (not regular hours)
                emp.workLogs?.forEach(log => {
                    const qcHours = parseFloat(log.qcHours) || 0;
                    totalHours += qcHours;
                    hoursByClient[client] = (hoursByClient[client] || 0) + qcHours;
                    hoursByEmployee[empName] = (hoursByEmployee[empName] || 0) + qcHours;
                    hoursByTaskType[taskType] = (hoursByTaskType[taskType] || 0) + qcHours;
                });

                // Errors
                const errors = emp.employeeErrors?.length || 0;
                totalErrors += errors;
                errorsByClient[client] = (errorsByClient[client] || 0) + errors;
                errorsByEmployee[empName] = (errorsByEmployee[empName] || 0) + errors;
                errorsByTaskType[taskType] = (errorsByTaskType[taskType] || 0) + errors;
            });
        });

        return {
            summary: {
                totalTasks: allTasks.length,
                activeTasks: tasks.length,
                completedTasks: completedTasks.length,
                totalQCHours: totalHours.toFixed(1),
                totalErrors,
                completionRate: allTasks.length > 0 ? ((completedTasks.length / allTasks.length) * 100).toFixed(1) : 0,
                errorRate: allTasks.length > 0 ? ((totalErrors / allTasks.length) * 100).toFixed(1) : 0,
            },
            hoursByClient: Object.entries(hoursByClient).sort((a, b) => b[1] - a[1]),
            hoursByEmployee: Object.entries(hoursByEmployee).sort((a, b) => b[1] - a[1]),
            hoursByTaskType: Object.entries(hoursByTaskType).sort((a, b) => b[1] - a[1]),
            errorsByClient: Object.entries(errorsByClient).sort((a, b) => b[1] - a[1]),
            errorsByEmployee: Object.entries(errorsByEmployee).sort((a, b) => b[1] - a[1]),
            errorsByTaskType: Object.entries(errorsByTaskType).sort((a, b) => b[1] - a[1]),
        };
    };

    // Generate AI Insights (with built-in fallback)
    const generateAIInsights = async () => {
        setLoadingInsights(true);
        try {
            const metrics = calculateDetailedMetrics();

            // Try Gemini API first
            try {
                const response = await fetch("/api/ai", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        type: "insights",
                        prompt: "Analyze this quality data and provide key insights, recommendations, and areas of concern.",
                        context: {
                            summary: metrics.summary,
                            topClients: metrics.hoursByClient.slice(0, 5),
                            topEmployees: metrics.hoursByEmployee.slice(0, 5),
                            "QC Hours by Client": metrics.hoursByClient.slice(0, 5),
                            "QC Hours by Employee": metrics.hoursByEmployee.slice(0, 5),
                        }
                    })
                });

                const data = await response.json();
                if (data.success && data.response) {
                    setAiInsights(data.response);
                    toast.success("AI Insights Generated!", { description: "Powered by Gemini AI" });
                    return;
                }
            } catch (apiError) {
                console.log("Gemini API unavailable, using built-in insights:", apiError.message);
            }

            // Fallback: Generate insights locally
            const insights = generateLocalInsights(metrics);
            setAiInsights(insights);
            toast.success("Insights Generated!", { description: "Based on your quality data" });

        } catch (error) {
            console.error("AI Insights Error:", error);
            toast.error("Failed to generate insights", { description: error.message });
        } finally {
            setLoadingInsights(false);
        }
    };

    // Built-in insights generator (no API required)
    const generateLocalInsights = (metrics) => {
        const { summary, hoursByClient, hoursByEmployee, errorsByClient, errorsByEmployee } = metrics;

        let insights = `## 📊 Quality Analytics Report\n\n`;

        // Executive Summary
        insights += `### Executive Summary\n`;
        insights += `- **Total Tasks Analyzed**: ${summary.totalTasks} (${summary.activeTasks} active, ${summary.completedTasks} completed)\n`;
        insights += `- **Completion Rate**: ${summary.completionRate}%\n`;
        insights += `- **Total QC Hours**: ${summary.totalQCHours} hours\n`;
        insights += `- **Error Rate**: ${summary.errorRate}% (${summary.totalErrors} total errors)\n\n`;

        // Performance Assessment
        insights += `### 📈 Performance Assessment\n`;
        if (parseFloat(summary.completionRate) >= 80) {
            insights += `✅ **Excellent**: Completion rate of ${summary.completionRate}% is above target.\n`;
        } else if (parseFloat(summary.completionRate) >= 60) {
            insights += `⚠️ **Good**: Completion rate at ${summary.completionRate}%. Room for improvement.\n`;
        } else {
            insights += `🔴 **Needs Attention**: Completion rate of ${summary.completionRate}% is below expectations.\n`;
        }

        if (parseFloat(summary.errorRate) <= 5) {
            insights += `✅ **Quality**: Error rate of ${summary.errorRate}% is within acceptable range.\n`;
        } else if (parseFloat(summary.errorRate) <= 10) {
            insights += `⚠️ **Quality**: Error rate at ${summary.errorRate}%. Consider additional QA measures.\n`;
        } else {
            insights += `🔴 **Quality Alert**: Error rate of ${summary.errorRate}% requires immediate attention.\n`;
        }
        insights += `\n`;

        // Top Contributors
        if (hoursByEmployee.length > 0) {
            insights += `### 👥 Top Contributors (by hours)\n`;
            hoursByEmployee.slice(0, 5).forEach(([name, hours], idx) => {
                insights += `${idx + 1}. **${name}**: ${hours.toFixed(1)} hours\n`;
            });
            insights += `\n`;
        }

        // Client Analysis
        if (hoursByClient.length > 0) {
            insights += `### 🏢 Client Workload Distribution\n`;
            hoursByClient.slice(0, 5).forEach(([client, hours], idx) => {
                insights += `${idx + 1}. **${client}**: ${hours.toFixed(1)} hours\n`;
            });
            insights += `\n`;
        }

        // Error Analysis
        if (summary.totalErrors > 0) {
            insights += `### ⚠️ Error Analysis\n`;
            if (errorsByEmployee.length > 0) {
                insights += `**By Employee:**\n`;
                errorsByEmployee.slice(0, 3).forEach(([name, errors]) => {
                    insights += `- ${name}: ${errors} errors\n`;
                });
            }
            if (errorsByClient.length > 0) {
                insights += `**By Client:**\n`;
                errorsByClient.slice(0, 3).forEach(([client, errors]) => {
                    insights += `- ${client}: ${errors} errors\n`;
                });
            }
            insights += `\n`;
        }

        // Recommendations
        insights += `### 💡 Recommendations\n`;
        if (parseFloat(summary.errorRate) > 5) {
            insights += `1. **Review QA Process**: High error rate suggests process improvements needed.\n`;
        }
        if (parseFloat(summary.completionRate) < 70) {
            insights += `2. **Resource Allocation**: Consider redistributing workload to improve completion rates.\n`;
        }
        if (hoursByEmployee.length > 0 && hoursByEmployee[0][1] > 100) {
            insights += `3. **Workload Balance**: Top contributor has high hours - consider task distribution.\n`;
        }
        insights += `4. **Regular Reviews**: Schedule weekly quality reviews to track improvements.\n`;

        return insights;
    };

    // Export to PDF
    const handleExportPDF = async () => {
        setIsExportingPDF(true);
        try {
            const { default: jsPDF } = await import("jspdf");
            const html2canvas = (await import("html2canvas")).default;

            const metrics = calculateDetailedMetrics();

            // Create PDF document
            const pdf = new jsPDF({
                orientation: "portrait",
                unit: "mm",
                format: "a4",
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 15;
            let yPos = margin;

            // Header with gradient effect (simulated)
            pdf.setFillColor(99, 102, 241);
            pdf.rect(0, 0, pageWidth, 35, "F");

            // Title
            pdf.setTextColor(255, 255, 255);
            pdf.setFontSize(22);
            pdf.setFont("helvetica", "bold");
            pdf.text("Quality Analytics Report", margin, 18);

            pdf.setFontSize(10);
            pdf.setFont("helvetica", "normal");
            pdf.text(`Generated: ${new Date().toLocaleDateString()} | PROSync`, margin, 28);

            yPos = 50;
            pdf.setTextColor(0, 0, 0);

            // Executive Summary Section
            pdf.setFontSize(14);
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(99, 102, 241);
            pdf.text("📊 Executive Summary", margin, yPos);
            yPos += 10;

            pdf.setFontSize(10);
            pdf.setFont("helvetica", "normal");
            pdf.setTextColor(60, 60, 60);

            const summaryData = [
                [`Total Tasks: ${metrics.summary.totalTasks}`, `Active: ${metrics.summary.activeTasks}`, `Completed: ${metrics.summary.completedTasks}`],
                [`Total Hours: ${metrics.summary.totalHours}h`, `Completion Rate: ${metrics.summary.completionRate}%`, `Error Rate: ${metrics.summary.errorRate}%`],
            ];

            summaryData.forEach(row => {
                pdf.text(row.join("    |    "), margin, yPos);
                yPos += 7;
            });

            yPos += 10;

            // Hours by Client
            pdf.setFontSize(12);
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(99, 102, 241);
            pdf.text("⏱️ Quality Hours by Client", margin, yPos);
            yPos += 8;

            pdf.setFontSize(9);
            pdf.setFont("helvetica", "normal");
            pdf.setTextColor(60, 60, 60);
            metrics.hoursByClient.slice(0, 8).forEach(([client, hours], idx) => {
                pdf.text(`${idx + 1}. ${client}: ${hours.toFixed(1)} hours`, margin + 5, yPos);
                yPos += 5;
            });

            yPos += 10;

            // Hours by Employee
            pdf.setFontSize(12);
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(99, 102, 241);
            pdf.text("👥 Quality Hours by Employee", margin, yPos);
            yPos += 8;

            pdf.setFontSize(9);
            pdf.setFont("helvetica", "normal");
            pdf.setTextColor(60, 60, 60);
            metrics.hoursByEmployee.slice(0, 8).forEach(([emp, hours], idx) => {
                pdf.text(`${idx + 1}. ${emp}: ${hours.toFixed(1)} hours`, margin + 5, yPos);
                yPos += 5;
            });

            yPos += 10;

            // Error Analysis
            if (metrics.summary.totalErrors > 0) {
                pdf.setFontSize(12);
                pdf.setFont("helvetica", "bold");
                pdf.setTextColor(239, 68, 68);
                pdf.text("⚠️ Error Analysis", margin, yPos);
                yPos += 8;

                pdf.setFontSize(9);
                pdf.setFont("helvetica", "normal");
                pdf.setTextColor(60, 60, 60);
                metrics.errorsByClient.slice(0, 5).forEach(([client, errors], idx) => {
                    pdf.text(`${idx + 1}. ${client}: ${errors} errors`, margin + 5, yPos);
                    yPos += 5;
                });
            }

            yPos += 10;

            // AI Insights (if available)
            if (aiInsights) {
                if (yPos > pageHeight - 60) {
                    pdf.addPage();
                    yPos = margin;
                }

                pdf.setFontSize(12);
                pdf.setFont("helvetica", "bold");
                pdf.setTextColor(139, 92, 246);
                pdf.text("🤖 AI-Powered Insights (Gemini)", margin, yPos);
                yPos += 8;

                pdf.setFontSize(9);
                pdf.setFont("helvetica", "normal");
                pdf.setTextColor(60, 60, 60);

                // Split AI insights into lines
                const insightLines = pdf.splitTextToSize(aiInsights.replace(/[#*]/g, ""), pageWidth - 2 * margin);
                insightLines.forEach(line => {
                    if (yPos > pageHeight - 20) {
                        pdf.addPage();
                        yPos = margin;
                    }
                    pdf.text(line, margin, yPos);
                    yPos += 5;
                });
            }

            // Footer
            const totalPages = pdf.getNumberOfPages();
            for (let i = 1; i <= totalPages; i++) {
                pdf.setPage(i);
                pdf.setFontSize(8);
                pdf.setTextColor(150, 150, 150);
                pdf.text(`Page ${i} of ${totalPages} | PROSync Quality Report | Confidential`, margin, pageHeight - 10);
            }

            // Save PDF
            const dateStr = new Date().toISOString().split("T")[0];
            pdf.save(`Quality_Report_${dateStr}.pdf`);

            toast.success("PDF Report Generated!", {
                description: "Professional quality report downloaded",
                icon: <CheckCircle className="w-4 h-4 text-green-500" />
            });
        } catch (error) {
            console.error("PDF Export Error:", error);
            toast.error("Failed to generate PDF", { description: error.message });
        } finally {
            setIsExportingPDF(false);
        }
    };

    // Export to Excel
    const handleExportExcel = async () => {
        setIsExportingExcel(true);
        try {
            const ExcelJSModule = await import("exceljs");
            const ExcelJS = ExcelJSModule.default || ExcelJSModule;
            const FileSaverModule = await import("file-saver");
            const saveAs = FileSaverModule.saveAs || FileSaverModule.default;

            const metrics = calculateDetailedMetrics();

            // Create workbook
            const wb = new ExcelJS.Workbook();
            wb.creator = "PROSync Quality Module";
            wb.created = new Date();

            // Palette colors (ARGB format)
            const C = {
                primary: 'FF1E3A5F',      // Deep Navy
                primaryLight: 'FFE8EEF6', // Ice Blue
                accent: 'FF3B82F6',       // Blue 500
                success: 'FF059669',      // Emerald 600
                successLight: 'FFD1FAE5',
                warning: 'FFD97706',      // Amber 600
                danger: 'FFDC2626',       // Red 600
                dangerLight: 'FFFEE2E2',
                darkMed: 'FF374151',      // Gray 700
                gray: 'FF6B7280',         // Gray 500
                grayLight: 'FF9CA3AF',    // Gray 400
                light: 'FFF9FAFB',        // Gray 50
                white: 'FFFFFFFF',
                border: 'FFE5E7EB',       // Gray 200
                altRow: 'FFF3F4F6'        // Gray 100
            };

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
                    font: { bold: true, size: 12, color: { argb: C.primary }, name: 'Segoe UI' },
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
                    font: { size: 10, color: { argb: 'FF000000' }, name: 'Segoe UI' },
                    alignment: { horizontal: 'center', vertical: 'middle' },
                    border: {
                        top: { style: 'thin', color: { argb: C.border } },
                        bottom: { style: 'thin', color: { argb: C.border } },
                        left: { style: 'thin', color: { argb: C.border } },
                        right: { style: 'thin', color: { argb: C.border } },
                    },
                },
                tableCellLeft: {
                    font: { size: 10, color: { argb: 'FF000000' }, name: 'Segoe UI' },
                    alignment: { horizontal: 'left', vertical: 'middle' },
                    border: {
                        top: { style: 'thin', color: { argb: C.border } },
                        bottom: { style: 'thin', color: { argb: C.border } },
                        left: { style: 'thin', color: { argb: C.border } },
                        right: { style: 'thin', color: { argb: C.border } },
                    },
                }
            };

            const applyStyle = (cell, style) => {
                if (style.font) cell.font = style.font;
                if (style.alignment) cell.alignment = style.alignment;
                if (style.fill) cell.fill = style.fill;
                if (style.border) cell.border = style.border;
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

            // ──────────────────────────────────────────────
            // 📊 SHEET 1: EXECUTIVE SUMMARY
            // ──────────────────────────────────────────────
            const sumSheet = wb.addWorksheet("📊 Summary", {
                properties: { tabColor: { argb: C.primary.slice(2) } }
            });
            addSheetTitle(sumSheet, "QUALITY EXECUTIVE SUMMARY", `Report Period: Last ${stats.total > 0 ? "Filtered" : "30"} Days | Generated: ${new Date().toLocaleString()}`, 6);

            // KPI Grid (Values in row 4, labels in row 5)
            const kpis = [
                { val: metrics.summary.totalTasks, lbl: "Total Tasks", col: 1 },
                { val: metrics.summary.activeTasks, lbl: "Active Tasks", col: 2 },
                { val: metrics.summary.completedTasks, lbl: "Completed Tasks", col: 3 },
                { val: `${metrics.summary.completionRate}%`, lbl: "Completion Rate", col: 4 },
                { val: `${metrics.summary.totalQCHours}h`, lbl: "QC Hours", col: 5 },
                { val: metrics.summary.totalErrors, lbl: "Total Errors", col: 6 },
            ];

            kpis.forEach(k => {
                const valCell = sumSheet.getCell(4, k.col);
                valCell.value = k.val;
                valCell.font = { bold: true, size: 18, color: { argb: C.accent }, name: 'Segoe UI' };
                valCell.alignment = { horizontal: 'center', vertical: 'middle' };
                valCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.light } };

                const lblCell = sumSheet.getCell(5, k.col);
                lblCell.value = k.lbl;
                lblCell.font = { size: 9, color: { argb: C.gray }, name: 'Segoe UI' };
                lblCell.alignment = { horizontal: 'center', vertical: 'top' };
                lblCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.light } };
            });
            sumSheet.getRow(4).height = 36;
            sumSheet.getRow(5).height = 18;

            // Section
            sumSheet.mergeCells("A7:F7");
            const summarySec = sumSheet.getCell("A7");
            summarySec.value = "📈 PERFORMANCE METRICS SUMMARY";
            applyStyle(summarySec, STYLES.sectionHeader);
            sumSheet.getRow(7).height = 24;

            // Summary Table
            const summaryRowHeaders = ["Metric", "Value", "Quality Check Status"];
            const sumTableRow = sumSheet.getRow(9);
            summaryRowHeaders.forEach((h, i) => {
                const cell = sumTableRow.getCell(i + 1);
                cell.value = h;
                applyStyle(cell, STYLES.tableHeader);
            });
            sumTableRow.height = 24;

            const summaryRows = [
                ["Task Delivery Rate", `${metrics.summary.completionRate}%`, parseFloat(metrics.summary.completionRate) >= 80 ? "🟢 Excellent" : "🟡 Moderate"],
                ["Average Error Rate", `${metrics.summary.errorRate}%`, parseFloat(metrics.summary.errorRate) <= 5 ? "🟢 High Quality" : "🔴 Review Process"],
                ["Average Errors per Task", (metrics.summary.totalErrors / (metrics.summary.totalTasks || 1)).toFixed(2), metrics.summary.totalErrors === 0 ? "🟢 Zero Errors" : "🟡 Active QC Needed"]
            ];

            summaryRows.forEach((rData, idx) => {
                const rNum = 10 + idx;
                const row = sumSheet.getRow(rNum);
                rData.forEach((val, colIdx) => {
                    const cell = row.getCell(colIdx + 1);
                    cell.value = val;
                    applyStyle(cell, colIdx === 0 ? STYLES.tableCellLeft : STYLES.tableCell);
                    if (idx % 2 === 1) {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.altRow } };
                    }
                });
                row.height = 20;
            });

            // Set column widths
            sumSheet.getColumn(1).width = 25;
            sumSheet.getColumn(2).width = 18;
            sumSheet.getColumn(3).width = 25;
            sumSheet.getColumn(4).width = 18;
            sumSheet.getColumn(5).width = 15;
            sumSheet.getColumn(6).width = 15;

            // ──────────────────────────────────────────────
            // ⏱️ SHEET 2: QC HOURS BREAKDOWN
            // ──────────────────────────────────────────────
            const hoursSheet = wb.addWorksheet("⏱️ QC Hours Breakdown", {
                properties: { tabColor: { argb: 'FF3B82F6' } }
            });
            addSheetTitle(hoursSheet, "QC HOURS DETAILED BREAKDOWN", "QC Hours aggregated by Clients, Employees, and Task Types", 11);

            // Columns widths
            hoursSheet.getColumn(1).width = 6;  // Rank
            hoursSheet.getColumn(2).width = 25; // Client
            hoursSheet.getColumn(3).width = 12; // Hours
            hoursSheet.getColumn(4).width = 4;  // Spacer
            hoursSheet.getColumn(5).width = 22; // Employee
            hoursSheet.getColumn(6).width = 12; // Hours
            hoursSheet.getColumn(7).width = 4;  // Spacer
            hoursSheet.getColumn(8).width = 22; // Task Type
            hoursSheet.getColumn(9).width = 12; // Hours

            // Headers
            const hourHeaders = [
                "Rank", "Client", "QC Hours", "", "Employee", "QC Hours", "", "Task Type", "QC Hours"
            ];
            const hourHeaderRow = hoursSheet.getRow(4);
            hourHeaders.forEach((h, i) => {
                if (h !== "") {
                    const cell = hourHeaderRow.getCell(i + 1);
                    cell.value = h;
                    applyStyle(cell, STYLES.tableHeader);
                }
            });
            hourHeaderRow.height = 26;

            const maxLen = Math.max(metrics.hoursByClient.length, metrics.hoursByEmployee.length, metrics.hoursByTaskType.length);
            for (let idx = 0; idx < maxLen; idx++) {
                const rNum = 5 + idx;
                const row = hoursSheet.getRow(rNum);
                row.height = 20;

                // Client
                if (idx < metrics.hoursByClient.length) {
                    const [client, h] = metrics.hoursByClient[idx];
                    row.getCell(1).value = idx + 1;
                    row.getCell(2).value = client;
                    row.getCell(3).value = parseFloat(h.toFixed(1));
                    applyStyle(row.getCell(1), STYLES.tableCell);
                    applyStyle(row.getCell(2), STYLES.tableCellLeft);
                    applyStyle(row.getCell(3), STYLES.tableCell);
                }
                // Employee
                if (idx < metrics.hoursByEmployee.length) {
                    const [emp, h] = metrics.hoursByEmployee[idx];
                    row.getCell(5).value = emp;
                    row.getCell(6).value = parseFloat(h.toFixed(1));
                    applyStyle(row.getCell(5), STYLES.tableCellLeft);
                    applyStyle(row.getCell(6), STYLES.tableCell);
                }
                // Task Type
                if (idx < metrics.hoursByTaskType.length) {
                    const [type, h] = metrics.hoursByTaskType[idx];
                    row.getCell(8).value = type;
                    row.getCell(9).value = parseFloat(h.toFixed(1));
                    applyStyle(row.getCell(8), STYLES.tableCellLeft);
                    applyStyle(row.getCell(9), STYLES.tableCell);
                }

                // Alt Row Fill
                if (idx % 2 === 1) {
                    [1, 2, 3, 5, 6, 8, 9].forEach(c => {
                        const cell = row.getCell(c);
                        if (cell.value !== undefined) {
                            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.altRow } };
                        }
                    });
                }
            }

            // ──────────────────────────────────────────────
            // ⚠️ SHEET 3: ERROR METRICS BREAKDOWN
            // ──────────────────────────────────────────────
            const errorsSheet = wb.addWorksheet("⚠️ Error Breakdown", {
                properties: { tabColor: { argb: 'FFDC2626' } }
            });
            addSheetTitle(errorsSheet, "ERROR METRICS BREAKDOWN", "Task errors aggregated by Clients, Employees, and Task Types", 9);

            errorsSheet.getColumn(1).width = 6;  // Rank
            errorsSheet.getColumn(2).width = 25; // Client
            errorsSheet.getColumn(3).width = 12; // Errors
            errorsSheet.getColumn(4).width = 4;  // Spacer
            errorsSheet.getColumn(5).width = 22; // Employee
            errorsSheet.getColumn(6).width = 12; // Errors
            errorsSheet.getColumn(7).width = 4;  // Spacer
            errorsSheet.getColumn(8).width = 22; // Task Type
            errorsSheet.getColumn(9).width = 12; // Errors

            const errorHeaders = [
                "Rank", "Client", "Errors", "", "Employee", "Errors", "", "Task Type", "Errors"
            ];
            const errorHeaderRow = errorsSheet.getRow(4);
            errorHeaders.forEach((h, i) => {
                if (h !== "") {
                    const cell = errorHeaderRow.getCell(i + 1);
                    cell.value = h;
                    applyStyle(cell, STYLES.tableHeader);
                }
            });
            errorHeaderRow.height = 26;

            const maxErrLen = Math.max(metrics.errorsByClient.length, metrics.errorsByEmployee.length, metrics.errorsByTaskType.length);
            for (let idx = 0; idx < maxErrLen; idx++) {
                const rNum = 5 + idx;
                const row = errorsSheet.getRow(rNum);
                row.height = 20;

                // Client
                if (idx < metrics.errorsByClient.length) {
                    const [client, errs] = metrics.errorsByClient[idx];
                    row.getCell(1).value = idx + 1;
                    row.getCell(2).value = client;
                    row.getCell(3).value = errs;
                    applyStyle(row.getCell(1), STYLES.tableCell);
                    applyStyle(row.getCell(2), STYLES.tableCellLeft);
                    applyStyle(row.getCell(3), STYLES.tableCell);
                    if (errs > 5) row.getCell(3).font = { ...row.getCell(3).font, color: { argb: C.danger }, bold: true };
                }
                // Employee
                if (idx < metrics.errorsByEmployee.length) {
                    const [emp, errs] = metrics.errorsByEmployee[idx];
                    row.getCell(5).value = emp;
                    row.getCell(6).value = errs;
                    applyStyle(row.getCell(5), STYLES.tableCellLeft);
                    applyStyle(row.getCell(6), STYLES.tableCell);
                    if (errs > 5) row.getCell(6).font = { ...row.getCell(6).font, color: { argb: C.danger }, bold: true };
                }
                // Task Type
                if (idx < metrics.errorsByTaskType.length) {
                    const [type, errs] = metrics.errorsByTaskType[idx];
                    row.getCell(8).value = type;
                    row.getCell(9).value = errs;
                    applyStyle(row.getCell(8), STYLES.tableCellLeft);
                    applyStyle(row.getCell(9), STYLES.tableCell);
                    if (errs > 5) row.getCell(9).font = { ...row.getCell(9).font, color: { argb: C.danger }, bold: true };
                }

                // Alt Row Fill
                if (idx % 2 === 1) {
                    [1, 2, 3, 5, 6, 8, 9].forEach(c => {
                        const cell = row.getCell(c);
                        if (cell.value !== undefined) {
                            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.altRow } };
                        }
                    });
                }
            }

            // ──────────────────────────────────────────────
            // 👥 SHEET 4: TASK & ROLES COUNT
            // ──────────────────────────────────────────────
            const rolesSheet = wb.addWorksheet("👥 Task & Roles", {
                properties: { tabColor: { argb: 'FF7C3AED' } }
            });

            // Known roles first (fixed order), then any other work type found in the data gets its own
            // column — an unlisted role used to crash the whole export.
            const BASE_ROLES = [
                "Designer", "Record Owner", "Task Leader", "QC Member",
                "QC+Task Leader", "QC+Record Owner", "Record Owner+Task Leader",
                "Buddy", "QC+Designer", "Task Coordinator", "QC+Task Coordinator"
            ];
            // "Task Cordinator" (old spelling) counts as Task Coordinator.
            const roleKey = (r) => String(r || "").toLowerCase().replace(/\s+/g, "").replace(/cordinator/g, "coordinator");
            const canonicalRole = new Map(BASE_ROLES.map((r) => [roleKey(r), r]));
            const roleOf = (emp) => {
                const raw = String(emp?.workType || "").trim() || "Designer";
                const k = roleKey(raw);
                if (!canonicalRole.has(k)) canonicalRole.set(k, raw);
                return canonicalRole.get(k);
            };
            [...tasks, ...completedTasks].forEach((t) => t.employee?.forEach((emp) => roleOf(emp)));
            const ROLES_LIST = [...new Set(canonicalRole.values())];

            const colSpan = 4 + (ROLES_LIST.length * 2);
            addSheetTitle(rolesSheet, "TASK AND ROLES BREAKDOWN BY EMPLOYEE", "Aggregated counts of tasks and logged hours spent in different roles (excluding zero-hour tasks)", colSpan);

            // Generate Roles Headers
            const headerRow1 = rolesSheet.getRow(4);
            const headerRow2 = rolesSheet.getRow(5);
            headerRow1.height = 24;
            headerRow2.height = 24;

            // Merge details
            rolesSheet.mergeCells("A4:A5");
            const rCell = rolesSheet.getCell("A4"); rCell.value = "Rank"; applyStyle(rCell, STYLES.tableHeader);
            
            rolesSheet.mergeCells("B4:B5");
            const eCell = rolesSheet.getCell("B4"); eCell.value = "Employee"; applyStyle(eCell, STYLES.tableHeader);

            rolesSheet.mergeCells("C4:C5");
            const ttCell = rolesSheet.getCell("C4"); ttCell.value = "Total Tasks"; applyStyle(ttCell, STYLES.tableHeader);

            rolesSheet.mergeCells("D4:D5");
            const thCell = rolesSheet.getCell("D4"); thCell.value = "Total Hours"; applyStyle(thCell, STYLES.tableHeader);

            ROLES_LIST.forEach((roleName, rIdx) => {
                const colIdx = 5 + (rIdx * 2);
                
                // Merge Header 1 columns
                rolesSheet.mergeCells(4, colIdx, 4, colIdx + 1);
                const roleCell = rolesSheet.getCell(4, colIdx);
                roleCell.value = roleName;
                applyStyle(roleCell, STYLES.tableHeader);

                // Sub-headers
                const tCellSub = headerRow2.getCell(colIdx);
                tCellSub.value = "Tasks";
                applyStyle(tCellSub, STYLES.tableHeader);

                const hCellSub = headerRow2.getCell(colIdx + 1);
                hCellSub.value = "Hours";
                applyStyle(hCellSub, STYLES.tableHeader);
            });

            // Process roles metrics
            const employeeRoles = {};
            const allTasks = [...tasks, ...completedTasks];

            allTasks.forEach(task => {
                task.employee?.forEach(emp => {
                    const empId = emp._id || emp.username || emp.name;
                    if (!empId) return;

                    // Calculate total logged hours on this task
                    let taskHours = 0;
                    emp.workLogs?.forEach(log => {
                        taskHours += (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);
                    });

                    // Skip tasks with 0 hours logged/assigned
                    if (taskHours === 0) return;

                    const role = roleOf(emp);

                    if (!employeeRoles[empId]) {
                        employeeRoles[empId] = {
                            name: emp.name || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.username || "Unknown",
                            totalTasks: 0,
                            totalHours: 0,
                            roles: {}
                        };
                        ROLES_LIST.forEach(r => {
                            employeeRoles[empId].roles[r] = { count: 0, hours: 0 };
                        });
                    }

                    if (!employeeRoles[empId].roles[role]) employeeRoles[empId].roles[role] = { count: 0, hours: 0 };
                    employeeRoles[empId].roles[role].count++;
                    employeeRoles[empId].roles[role].hours += taskHours;
                    employeeRoles[empId].totalTasks++;
                    employeeRoles[empId].totalHours += taskHours;
                });
            });

            const employeeRolesList = Object.values(employeeRoles).sort((a, b) => b.totalTasks - a.totalTasks || b.totalHours - a.totalHours);

            // Populate table
            employeeRolesList.forEach((emp, empIdx) => {
                const rNum = 6 + empIdx;
                const row = rolesSheet.getRow(rNum);
                row.height = 20;

                row.getCell(1).value = empIdx + 1;
                row.getCell(2).value = emp.name;
                row.getCell(3).value = emp.totalTasks;
                row.getCell(4).value = parseFloat(emp.totalHours.toFixed(1));

                applyStyle(row.getCell(1), STYLES.tableCell);
                applyStyle(row.getCell(2), STYLES.tableCellLeft);
                applyStyle(row.getCell(3), STYLES.tableCell);
                applyStyle(row.getCell(4), STYLES.tableCell);

                ROLES_LIST.forEach((roleName, rIdx) => {
                    const colIdx = 5 + (rIdx * 2);
                    const roleData = emp.roles[roleName] || { count: 0, hours: 0 };
                    
                    row.getCell(colIdx).value = roleData.count > 0 ? roleData.count : "-";
                    row.getCell(colIdx + 1).value = roleData.hours > 0 ? parseFloat(roleData.hours.toFixed(1)) : "-";

                    applyStyle(row.getCell(colIdx), STYLES.tableCell);
                    applyStyle(row.getCell(colIdx + 1), STYLES.tableCell);
                });

                // Alt Row Fill
                if (empIdx % 2 === 1) {
                    for (let c = 1; c <= colSpan; c++) {
                        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.altRow } };
                    }
                }
            });

            // Column Widths
            rolesSheet.getColumn(1).width = 6;   // Rank
            rolesSheet.getColumn(2).width = 24;  // Name
            rolesSheet.getColumn(3).width = 12;  // Total tasks
            rolesSheet.getColumn(4).width = 12;  // Total hours
            ROLES_LIST.forEach((_, rIdx) => {
                const colIdx = 5 + (rIdx * 2);
                rolesSheet.getColumn(colIdx).width = 10;
                rolesSheet.getColumn(colIdx + 1).width = 10;
            });

            // ──────────────────────────────────────────────
            // 🤖 SHEET 5: AI INSIGHTS
            // ──────────────────────────────────────────────
            if (aiInsights) {
                const aiSheet = wb.addWorksheet("🤖 AI Insights", {
                    properties: { tabColor: { argb: 'FFF59E0B' } }
                });
                addSheetTitle(aiSheet, "AI INSIGHTS & RECOMMENDATIONS", "Report generated automatically using Gemini AI", 8);

                aiSheet.mergeCells("A4:H24");
                const aiCell = aiSheet.getCell("A4");
                aiCell.value = aiInsights.replace(/[#*]/g, "");
                applyStyle(aiCell, {
                    font: { size: 11, name: 'Segoe UI', color: { argb: 'FF333333' } },
                    alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
                    border: {
                        top: { style: 'thin', color: { argb: C.border } },
                        bottom: { style: 'thin', color: { argb: C.border } },
                        left: { style: 'thin', color: { argb: C.border } },
                        right: { style: 'thin', color: { argb: C.border } }
                    }
                });

                for (let c = 1; c <= 8; c++) {
                    aiSheet.getColumn(c).width = 14;
                }
            }

            // ──────────────────────────────────────────────
            // 📋 SHEET 6: RAW TASK DATA
            // ──────────────────────────────────────────────
            const rawSheet = wb.addWorksheet("📋 Raw Data", {
                properties: { tabColor: { argb: 'FF6B7280' } }
            });
            addSheetTitle(rawSheet, "RAW TASK DATA REGISTER", "Complete list of tasks analyzed in the selected date range", 8);

            const rawCols = [
                "Rank", "Task ID", "Client", "Task Type", "Difficulty", "Status", "Assignees", "Total Task Hours", "Total Errors"
            ];
            const rawHeaderRow = rawSheet.getRow(4);
            rawCols.forEach((h, i) => {
                const cell = rawHeaderRow.getCell(i + 1);
                cell.value = h;
                applyStyle(cell, STYLES.tableHeader);
            });
            rawHeaderRow.height = 26;

            allTasks.slice(0, 800).forEach((task, idx) => {
                const rNum = 5 + idx;
                const row = rawSheet.getRow(rNum);
                row.height = 20;

                const client = task.project?.clientName || task.project?.client?.clientName || task.department?.name || "Unknown Client";
                const type = task.taskType || "General";
                const diff = task.difficultyLevel || "Moderate";
                const status = task.draftingStatus || "Unknown";
                const empNames = task.employee?.map(e => e.name || e.userName || e.initial).join(", ") || "";
                
                let taskHours = 0;
                let errorCount = 0;
                task.employee?.forEach(emp => {
                    emp.workLogs?.forEach(log => {
                        taskHours += (parseFloat(log.hours) || 0) + (parseFloat(log.qcHours) || 0);
                    });
                    errorCount += emp.employeeErrors?.length || 0;
                });

                row.getCell(1).value = idx + 1;
                row.getCell(2).value = task._id?.toString() || "-";
                row.getCell(3).value = client;
                row.getCell(4).value = type;
                row.getCell(5).value = diff;
                row.getCell(6).value = status;
                row.getCell(7).value = empNames;
                row.getCell(8).value = parseFloat(taskHours.toFixed(1));
                row.getCell(9).value = errorCount;

                applyStyle(row.getCell(1), STYLES.tableCell);
                applyStyle(row.getCell(2), STYLES.tableCell);
                applyStyle(row.getCell(3), STYLES.tableCellLeft);
                applyStyle(row.getCell(4), STYLES.tableCellLeft);
                applyStyle(row.getCell(5), STYLES.tableCell);
                applyStyle(row.getCell(6), STYLES.tableCell);
                applyStyle(row.getCell(7), STYLES.tableCellLeft);
                applyStyle(row.getCell(8), STYLES.tableCell);
                applyStyle(row.getCell(9), STYLES.tableCell);

                // Highlight high error tasks
                if (errorCount > 0) {
                    row.getCell(9).font = { ...row.getCell(9).font, color: { argb: C.danger }, bold: true };
                }

                // Alt Row Fill
                if (idx % 2 === 1) {
                    for (let c = 1; c <= 9; c++) {
                        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.altRow } };
                    }
                }
            });

            rawSheet.getColumn(1).width = 6;   // Rank
            rawSheet.getColumn(2).width = 24;  // Task ID
            rawSheet.getColumn(3).width = 22;  // Client
            rawSheet.getColumn(4).width = 18;  // Task Type
            rawSheet.getColumn(5).width = 14;  // Difficulty
            rawSheet.getColumn(6).width = 14;  // Status
            rawSheet.getColumn(7).width = 30;  // Assignees
            rawSheet.getColumn(8).width = 18;  // Hours
            rawSheet.getColumn(9).width = 14;  // Errors

            // ──────────────────────────────────────────────
            // 💾 SAVE WORKBOOK
            // ──────────────────────────────────────────────
            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const dateStr = new Date().toISOString().split("T")[0];
            const fileName = `PROSync_Quality_Report_${dateStr}.xlsx`;
            saveAs(blob, fileName);

            toast.success("Excel Report Generated!", {
                description: "Multi-sheet styled workbook downloaded successfully.",
                icon: <CheckCircle className="w-4 h-4 text-green-500" />
            });
        } catch (error) {
            console.error("Excel Export Error:", error);
            toast.error("Failed to generate Excel", { description: error.message });
        } finally {
            setIsExportingExcel(false);
        }
    };

    const metrics = calculateDetailedMetrics();

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <FileText className="w-5 h-5 text-indigo-500" />
                        Advanced Reports
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Generate professional PDF/Excel reports with AI insights
                    </p>
                </div>
                <Badge className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white">
                    <Sparkles className="w-3 h-3 mr-1" />
                    AI Powered
                </Badge>
            </div>

            {/* Quick Stats Preview */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <PieChart className="w-5 h-5 text-blue-500" />
                            <div>
                                <p className="text-xs text-gray-500">Total Tasks</p>
                                <p className="text-lg font-bold">{metrics.summary.totalTasks}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <Clock className="w-5 h-5 text-green-500" />
                            <div>
                                <p className="text-xs text-gray-500">Total QC Hours</p>
                                <p className="text-lg font-bold">{metrics.summary.totalQCHours}h</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950/30 dark:to-violet-950/30">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <TrendingUp className="w-5 h-5 text-purple-500" />
                            <div>
                                <p className="text-xs text-gray-500">Completion</p>
                                <p className="text-lg font-bold">{metrics.summary.completionRate}%</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className={`bg-gradient-to-br ${metrics.summary.totalErrors > 0 ? "from-red-50 to-rose-50 dark:from-red-950/30" : "from-green-50 dark:from-green-950/30"}`}>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <AlertTriangle className={`w-5 h-5 ${metrics.summary.totalErrors > 0 ? "text-red-500" : "text-green-500"}`} />
                            <div>
                                <p className="text-xs text-gray-500">Errors</p>
                                <p className="text-lg font-bold">{metrics.summary.totalErrors}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* AI Insights Section */}
            <Card className="border-2 border-purple-100 dark:border-purple-900/50">
                <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Bot className="w-5 h-5 text-purple-500" />
                            AI-Powered Insights
                        </CardTitle>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={generateAIInsights}
                            disabled={loadingInsights}
                            className="bg-gradient-to-r from-purple-500/10 to-indigo-500/10 hover:from-purple-500/20 hover:to-indigo-500/20"
                        >
                            {loadingInsights ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Sparkles className="w-4 h-4 mr-2" />
                            )}
                            Generate with Gemini AI
                        </Button>
                    </div>
                    <CardDescription>Get AI-powered analysis and recommendations</CardDescription>
                </CardHeader>
                <CardContent>
                    {aiInsights ? (
                        <div className="prose prose-sm dark:prose-invert max-w-none p-4 bg-gradient-to-r from-purple-50/50 to-indigo-50/50 dark:from-purple-950/20 dark:to-indigo-950/20 rounded-lg">
                            <div className="whitespace-pre-wrap text-sm">{aiInsights}</div>
                        </div>
                    ) : (
                        <div className="text-center py-8 text-gray-500">
                            <Bot className="w-12 h-12 mx-auto mb-3 opacity-30" />
                            <p>Click "Generate with Gemini AI" to get intelligent insights</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Export Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Button
                    size="lg"
                    className="h-20 bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 text-white"
                    onClick={handleExportPDF}
                    disabled={isExportingPDF}
                >
                    <div className="flex flex-col items-center gap-1">
                        {isExportingPDF ? (
                            <Loader2 className="w-6 h-6 animate-spin" />
                        ) : (
                            <FileText className="w-6 h-6" />
                        )}
                        <span className="font-bold">Export PDF Report</span>
                        <span className="text-xs opacity-80">Professional styled document</span>
                    </div>
                </Button>

                <Button
                    size="lg"
                    className="h-20 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white"
                    onClick={handleExportExcel}
                    disabled={isExportingExcel}
                >
                    <div className="flex flex-col items-center gap-1">
                        {isExportingExcel ? (
                            <Loader2 className="w-6 h-6 animate-spin" />
                        ) : (
                            <FileSpreadsheet className="w-6 h-6" />
                        )}
                        <span className="font-bold">Export Excel Report</span>
                        <span className="text-xs opacity-80">Multi-sheet workbook with raw data</span>
                    </div>
                </Button>
            </div>

            {/* Data Preview */}
            <Tabs defaultValue="clients" className="w-full">
                <TabsList>
                    <TabsTrigger value="clients">By Client</TabsTrigger>
                    <TabsTrigger value="employees">By Employee</TabsTrigger>
                    <TabsTrigger value="tasks">By Task Type</TabsTrigger>
                </TabsList>

                <TabsContent value="clients" className="mt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm">Hours by Client</CardTitle>
                            </CardHeader>
                            <CardContent className="max-h-60 overflow-y-auto">
                                {metrics.hoursByClient.slice(0, 10).map(([client, hours], idx) => (
                                    <div key={client} className="flex justify-between py-1 text-sm">
                                        <span>{idx + 1}. {client}</span>
                                        <span className="font-medium">{hours.toFixed(1)}h</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm">Errors by Client</CardTitle>
                            </CardHeader>
                            <CardContent className="max-h-60 overflow-y-auto">
                                {metrics.errorsByClient.slice(0, 10).map(([client, errors], idx) => (
                                    <div key={client} className="flex justify-between py-1 text-sm">
                                        <span>{idx + 1}. {client}</span>
                                        <span className={`font-medium ${errors > 0 ? "text-red-500" : "text-green-500"}`}>{errors}</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="employees" className="mt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm">Hours by Employee</CardTitle>
                            </CardHeader>
                            <CardContent className="max-h-60 overflow-y-auto">
                                {metrics.hoursByEmployee.slice(0, 10).map(([emp, hours], idx) => (
                                    <div key={emp} className="flex justify-between py-1 text-sm">
                                        <span>{idx + 1}. {emp}</span>
                                        <span className="font-medium">{hours.toFixed(1)}h</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm">Errors by Employee</CardTitle>
                            </CardHeader>
                            <CardContent className="max-h-60 overflow-y-auto">
                                {metrics.errorsByEmployee.slice(0, 10).map(([emp, errors], idx) => (
                                    <div key={emp} className="flex justify-between py-1 text-sm">
                                        <span>{idx + 1}. {emp}</span>
                                        <span className={`font-medium ${errors > 0 ? "text-red-500" : "text-green-500"}`}>{errors}</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="tasks" className="mt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm">Hours by Task Type</CardTitle>
                            </CardHeader>
                            <CardContent className="max-h-60 overflow-y-auto">
                                {metrics.hoursByTaskType.slice(0, 10).map(([type, hours], idx) => (
                                    <div key={type} className="flex justify-between py-1 text-sm">
                                        <span>{idx + 1}. {type}</span>
                                        <span className="font-medium">{hours.toFixed(1)}h</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm">Errors by Task Type</CardTitle>
                            </CardHeader>
                            <CardContent className="max-h-60 overflow-y-auto">
                                {metrics.errorsByTaskType.slice(0, 10).map(([type, errors], idx) => (
                                    <div key={type} className="flex justify-between py-1 text-sm">
                                        <span>{idx + 1}. {type}</span>
                                        <span className={`font-medium ${errors > 0 ? "text-red-500" : "text-green-500"}`}>{errors}</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}
