
import ExcelJS from "exceljs";
import Task from "../models/taskModel/task.model";
import Employee from "../models/employeeModel/employee.model";
import Client from "../models/clientModel/client.model";
import moment from "moment";
import mongoose from "mongoose";

// Period type definition
type ReportPeriod = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'all';

/**
 * Only the task fields the workbook actually reads.
 *
 * Task documents carry large embedded arrays (stageHistory, acknowledgments,
 * comments, errors). Loading whole documents to read a dozen scalars was the
 * main reason a wide report spent minutes in Node just deserialising BSON.
 */
const TASK_REPORT_PROJECTION = [
    'project.clientName',
    'project.projectName',
    'draftingStatus',
    'priority',
    'assignedDate',
    'taskDeliveryDate',
    'isTaskDelivered',
    'draftingHours',
    'qcHours',
    'employee._id',
    'employee.name',
    'employee.workLogs.date',
    'employee.workLogs.hours',
    'employee.workLogs.qcHours',
].join(' ');

/**
 * Get date range based on period selection
 */
const getDateRange = (period: ReportPeriod): { startDate: Date; endDate: Date; label: string; daysCount: number } => {
    const now = new Date();
    let startDate: Date;
    let endDate: Date = now;
    let label: string;
    let daysCount: number;

    switch (period) {
        case 'day':
            startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            label = moment().format("MMMM DD, YYYY");
            daysCount = 1;
            break;

        case 'week':
            const dayOfWeek = now.getDay();
            const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
            startDate = new Date(now.getFullYear(), now.getMonth(), diff);
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date(startDate);
            endDate.setDate(startDate.getDate() + 7);
            label = `Week of ${moment(startDate).format("MMM DD")} - ${moment(endDate).format("MMM DD, YYYY")}`;
            daysCount = 7;
            break;

        case 'month':
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
            label = moment().format("MMMM YYYY");
            daysCount = moment(startDate).daysInMonth();
            break;

        case 'quarter':
            const quarter = Math.floor(now.getMonth() / 3);
            startDate = new Date(now.getFullYear(), quarter * 3, 1);
            endDate = new Date(now.getFullYear(), quarter * 3 + 3, 1);
            label = `Q${quarter + 1} ${now.getFullYear()}`;
            daysCount = moment(endDate).diff(moment(startDate), 'days');
            break;

        case 'year':
            startDate = new Date(now.getFullYear(), 0, 1);
            endDate = new Date(now.getFullYear() + 1, 0, 1);
            label = `Year ${now.getFullYear()}`;
            daysCount = moment(startDate).isLeapYear() ? 366 : 365;
            break;

        case 'all':
        default:
            // For "all", show current month's daily breakdown
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
            label = "All Time (Current Month View)";
            daysCount = moment(startDate).daysInMonth();
            break;
    }

    return { startDate, endDate, label, daysCount };
};

/**
 * Generate Master Excel Report with period support
 */
export const generateMasterExcelReport = async (period: ReportPeriod = 'month'): Promise<ExcelJS.Buffer> => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PROSync System";
    workbook.created = new Date();

    const { startDate, endDate, label: periodLabel, daysCount } = getDateRange(period);

    // ========== FETCH DATA ==========

    // Fetch All Active Clients
    const allClients = await Client.find({ isDeleted: { $ne: true }, active: true })
        .select("name")
        .sort({ name: 1 })
        .lean();

    // Tasks in the reporting window only.
    //
    // This previously ran `Task.find({ isDeleted: { $ne: true } })` with no date
    // filter and no projection — every task ever created, with all embedded
    // arrays, pulled into memory. That single line is why a wide report took
    // minutes. Every downstream consumer (client breakdown, daily matrix, detail
    // sheet) is scoped to the period anyway, so nothing here needs all-time rows.
    //
    // `assignedDate` is indexed (taskSchema.index({ assignedDate: -1 })), and the
    // $or lets a task that spans into the window still appear.
    const allTasks = await Task.find({
        isDeleted: { $ne: true },
        $or: [
            { assignedDate: { $gte: startDate, $lt: endDate } },
            { taskDeliveryDate: { $gte: startDate, $lt: endDate } },
        ],
    })
        .select(TASK_REPORT_PROJECTION)
        .lean();

    // Fetch Employees
    const employees = await Employee.find({ isDeleted: { $ne: true } })
        .select("firstName lastName email designation department status")
        .lean();

    const activeEmployeeCount = employees.filter((e: any) => e.status !== 'inactive').length;

    // Cumulative (all-time) headline counts.
    //
    // These are deliberately NOT scoped to the period — the dashboard sheet
    // reports lifetime totals. Computed with a single $group so Mongo returns
    // three numbers instead of shipping the whole collection to Node.
    const [statusTotals] = await Task.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        {
            $group: {
                _id: null,
                totalTasks: { $sum: 1 },
                completedTasks: {
                    $sum: {
                        $cond: [
                            { $regexMatch: { input: { $ifNull: ["$draftingStatus", ""] }, regex: /completed/i } },
                            1,
                            0,
                        ],
                    },
                },
                inProgressTasks: {
                    $sum: {
                        $cond: [
                            { $regexMatch: { input: { $ifNull: ["$draftingStatus", ""] }, regex: /progress/i } },
                            1,
                            0,
                        ],
                    },
                },
            },
        },
    ]);

    const totalTasks = statusTotals?.totalTasks ?? 0;
    const completedTasks = statusTotals?.completedTasks ?? 0;
    const inProgressTasks = statusTotals?.inProgressTasks ?? 0;

    // ========== SHEET 1: DASHBOARD ==========
    const dashboardSheet = workbook.addWorksheet("Dashboard", {
        properties: { tabColor: { argb: "FF6366F1" } },
        views: [{ showGridLines: false }]
    });

    // Title
    dashboardSheet.mergeCells("A1:F2");
    const dashTitle = dashboardSheet.getCell("A1");
    dashTitle.value = `EXECUTIVE DASHBOARD - ${periodLabel}`;
    dashTitle.style = {
        font: { name: "Arial", size: 18, bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } },
        alignment: { vertical: "middle", horizontal: "center" }
    };

    // Overall Stats Section
    dashboardSheet.getCell("A4").value = "OVERALL STATISTICS";
    dashboardSheet.getCell("A4").font = { bold: true, size: 14 };
    dashboardSheet.mergeCells("A4:C4");

    const overallStats = [
        ["Report Period", periodLabel],
        ["Total Tasks", totalTasks],
        ["Completed", completedTasks],
        ["In Progress", inProgressTasks],
        ["Active Employees", activeEmployeeCount],
        ["Active Clients", allClients.length]
    ];

    overallStats.forEach((row, idx) => {
        dashboardSheet.getCell(`A${idx + 5}`).value = row[0];
        dashboardSheet.getCell(`B${idx + 5}`).value = row[1];
        dashboardSheet.getCell(`A${idx + 5}`).font = { bold: true };
        dashboardSheet.getCell(`A${idx + 5}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    });
    dashboardSheet.getColumn("A").width = 20;
    dashboardSheet.getColumn("B").width = 15;

    // Client Stats Section
    const clientStartRow = 13;
    dashboardSheet.getCell(`A${clientStartRow}`).value = "CLIENT-WISE STATISTICS";
    dashboardSheet.getCell(`A${clientStartRow}`).font = { bold: true, size: 14 };
    dashboardSheet.mergeCells(`A${clientStartRow}:F${clientStartRow}`);

    // Client headers
    const clientHeaderRow = clientStartRow + 1;
    ["Client", "Total", "Completed", "In Progress", "Drafting Hrs", "QC Hrs"].forEach((h, i) => {
        const cell = dashboardSheet.getCell(clientHeaderRow, i + 1);
        cell.value = h;
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF475569" } };
        cell.alignment = { horizontal: "center" };
    });
    dashboardSheet.getColumn("C").width = 12;
    dashboardSheet.getColumn("D").width = 12;
    dashboardSheet.getColumn("E").width = 12;
    dashboardSheet.getColumn("F").width = 10;

    // Client data rows
    allClients.forEach((client: any, idx) => {
        const clientName = client.name;
        const clientTasks = allTasks.filter((t: any) =>
            (t.project?.clientName || "").trim().toLowerCase() === clientName.trim().toLowerCase()
        );

        const row = clientStartRow + 2 + idx;
        dashboardSheet.getCell(row, 1).value = clientName;
        dashboardSheet.getCell(row, 2).value = clientTasks.length;
        dashboardSheet.getCell(row, 3).value = clientTasks.filter((t: any) =>
            (t.draftingStatus || "").toLowerCase().includes("completed")
        ).length;
        dashboardSheet.getCell(row, 4).value = clientTasks.filter((t: any) =>
            (t.draftingStatus || "").toLowerCase().includes("progress")
        ).length;
        dashboardSheet.getCell(row, 5).value = clientTasks.reduce((sum: number, t: any) => sum + (t.draftingHours || 0), 0);
        dashboardSheet.getCell(row, 6).value = clientTasks.reduce((sum: number, t: any) => sum + (t.qcHours || 0), 0);
    });


    // ========== SHEET 2: Master_Sheet (Daily Breakdown) ==========
    const sheet = workbook.addWorksheet("Master_Sheet", {
        properties: { tabColor: { argb: "FF10B981" } },
        views: [{ state: 'frozen', xSplit: 3, ySplit: 2, showGridLines: true }]
    });

    // Build column headers
    let colIndex = 1;

    // Fixed columns: Day, Date, Resources
    sheet.getCell(1, 1).value = "";
    sheet.getCell(1, 2).value = "";
    sheet.getCell(1, 3).value = "";
    sheet.getCell(2, 1).value = "Day";
    sheet.getCell(2, 2).value = "Date";
    sheet.getCell(2, 3).value = "Resources";

    [1, 2, 3].forEach(c => {
        sheet.getCell(2, c).font = { bold: true, color: { argb: "FFFFFFFF" } };
        sheet.getCell(2, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF475569" } };
        sheet.getCell(2, c).alignment = { horizontal: "center", vertical: "middle" };
    });
    sheet.getColumn(1).width = 8;
    sheet.getColumn(2).width = 12;
    sheet.getColumn(3).width = 10;

    colIndex = 4;

    // Client column mapping
    const clientColMap: { name: string; startCol: number }[] = [];
    const headerColors = ["FF2563EB", "FFF59E0B", "FF7C3AED", "FFDB2777", "FF059669", "FF0EA5E9", "FFEC4899"];

    allClients.forEach((client: any, idx) => {
        const cName = client.name;
        const color = headerColors[idx % headerColors.length];
        const startCol = colIndex;
        const span = 8; // Resources, Assigned, Delivered, Continued, Not Started, Drafting, QC, Total

        // Merge header for client name
        sheet.mergeCells(1, startCol, 1, startCol + span - 1);
        const headerCell = sheet.getCell(1, startCol);
        headerCell.value = `${cName} Task Transactions`;
        headerCell.style = {
            font: { bold: true, color: { argb: "FFFFFFFF" } },
            fill: { type: "pattern", pattern: "solid", fgColor: { argb: color } },
            alignment: { horizontal: "center", vertical: "middle" }
        };

        // Sub-headers
        const subHeaders = ["Resources", "Assigned", "Delivered", "Continued", "Not Started", "Draft Hrs", "QC Hrs", "Total Hrs"];
        subHeaders.forEach((sub, i) => {
            const cell = sheet.getCell(2, startCol + i);
            cell.value = sub;
            cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF64748B" } };
            cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
            sheet.getColumn(startCol + i).width = 10;
        });

        clientColMap.push({ name: cName, startCol });
        colIndex += span;
    });

    // Trailing columns: Actual Vs Estimated, Training
    sheet.mergeCells(1, colIndex, 1, colIndex + 1);
    sheet.getCell(1, colIndex).value = "Actual Vs Estimated";
    sheet.getCell(1, colIndex).font = { bold: true };
    sheet.getCell(1, colIndex).alignment = { horizontal: "center" };
    sheet.getCell(2, colIndex).value = "Drafting";
    sheet.getCell(2, colIndex + 1).value = "QC";
    sheet.getColumn(colIndex).width = 10;
    sheet.getColumn(colIndex + 1).width = 10;
    const actCol = colIndex;
    colIndex += 2;

    sheet.getCell(1, colIndex).value = "Training";
    sheet.getCell(2, colIndex).value = "Hours";
    sheet.getColumn(colIndex).width = 10;
    const trainCol = colIndex;

    // ========== DAILY DATA ROWS ==========
    for (let dayOffset = 0; dayOffset < daysCount; dayOffset++) {
        const currentDate = moment(startDate).add(dayOffset, 'days');
        const dateStr = currentDate.format("YYYY-MM-DD");
        const dayStr = currentDate.format("ddd");
        const rowIdx = dayOffset + 3;

        const row = sheet.getRow(rowIdx);
        row.getCell(1).value = dayStr;
        row.getCell(2).value = dateStr;

        // Track global active resources for this day
        const globalActiveRes = new Set<string>();

        // Process each client
        clientColMap.forEach(clientMeta => {
            // Filter tasks for this client
            const clientTasks = allTasks.filter((t: any) =>
                (t.project?.clientName || "").trim().toLowerCase() === clientMeta.name.trim().toLowerCase()
            );

            let assignedCount = 0;
            let deliveredCount = 0;
            let continuedCount = 0;
            let notStartedCount = 0;
            let draftingHrs = 0;
            let qcHrs = 0;
            const clientActiveRes = new Set<string>();

            clientTasks.forEach((task: any) => {
                const assigned = moment(task.assignedDate);
                const delivered = task.taskDeliveryDate ? moment(task.taskDeliveryDate) : null;
                const isDelivered = task.isTaskDelivered;
                const status = (task.draftingStatus || "").toLowerCase();

                let isTaskActiveToday = false;

                // Assigned today
                if (assigned.isSame(currentDate, 'day')) {
                    assignedCount++;
                    isTaskActiveToday = true;
                }

                // Delivered today
                if (isDelivered && delivered && delivered.isSame(currentDate, 'day')) {
                    deliveredCount++;
                    isTaskActiveToday = true;
                }

                // Continued (assigned before today, not yet delivered or delivered after today)
                if (assigned.isBefore(currentDate, 'day') && (!isDelivered || (delivered && delivered.isAfter(currentDate, 'day')))) {
                    continuedCount++;
                    isTaskActiveToday = true;
                }

                // Not Started
                if (assigned.isSameOrBefore(currentDate, 'day') &&
                    (status.includes("not started") || status.includes("pending") || status === "assigned")) {
                    notStartedCount++;
                    isTaskActiveToday = true;
                }

                // Calculate hours from workLogs for this day
                if (task.employee && Array.isArray(task.employee)) {
                    task.employee.forEach((emp: any) => {
                        const empId = emp._id ? emp._id.toString() : null;

                        if (emp.workLogs && Array.isArray(emp.workLogs)) {
                            emp.workLogs.forEach((log: any) => {
                                if (moment(log.date).isSame(currentDate, 'day')) {
                                    draftingHrs += log.hours || 0;
                                    qcHrs += log.qcHours || 0;
                                    if ((log.hours > 0 || log.qcHours > 0) && empId) {
                                        clientActiveRes.add(empId);
                                    }
                                }
                            });
                        }

                        // If task is active today, count employee
                        if (isTaskActiveToday && empId) {
                            clientActiveRes.add(empId);
                            globalActiveRes.add(empId);
                        }
                    });
                }
            });

            // Write data
            const start = clientMeta.startCol;
            row.getCell(start).value = clientActiveRes.size;
            row.getCell(start + 1).value = assignedCount;
            row.getCell(start + 2).value = deliveredCount;
            row.getCell(start + 3).value = continuedCount;
            row.getCell(start + 4).value = notStartedCount;
            row.getCell(start + 5).value = draftingHrs;
            row.getCell(start + 6).value = qcHrs;
            row.getCell(start + 7).value = draftingHrs + qcHrs;
        });

        // Global resources for this day
        row.getCell(3).value = globalActiveRes.size;

        // Trailing columns
        row.getCell(actCol).value = 0;
        row.getCell(actCol + 1).value = 0;
        row.getCell(trainCol).value = 0;

        // Style weekends
        if (dayStr === "Sun" || dayStr === "Sat") {
            row.eachCell({ includeEmpty: true }, (cell) => {
                cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEEEEE" } };
            });
        }
    }


    // ========== SHEET 3: Task_Details ==========
    const detailSheet = workbook.addWorksheet("Task_Details", {
        properties: { tabColor: { argb: "FFF59E0B" } }
    });

    detailSheet.columns = [
        { header: "Project Name", key: "projectName", width: 30 },
        { header: "Client", key: "client", width: 20 },
        { header: "Status", key: "status", width: 15 },
        { header: "Priority", key: "priority", width: 12 },
        { header: "Assigned Date", key: "assignedDate", width: 15 },
        { header: "Delivery Date", key: "deliveryDate", width: 15 },
        { header: "Drafting Hrs", key: "draftingHrs", width: 12 },
        { header: "QC Hrs", key: "qcHrs", width: 10 },
        { header: "Delivered", key: "delivered", width: 10 },
        { header: "Assigned To", key: "assignedTo", width: 35 }
    ];

    const detailHeaderRow = detailSheet.getRow(1);
    detailHeaderRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
        cell.alignment = { horizontal: "center", vertical: "middle" };
    });

    allTasks.forEach((task: any) => {
        const employeeNames = (task.employee || []).map((e: any) => e.name).filter(Boolean).join(", ");

        detailSheet.addRow({
            projectName: task.project?.projectName || "N/A",
            client: task.project?.clientName || "N/A",
            status: task.draftingStatus || "N/A",
            priority: task.priority || "N/A",
            assignedDate: task.assignedDate ? moment(task.assignedDate).format("YYYY-MM-DD") : "N/A",
            deliveryDate: task.taskDeliveryDate ? moment(task.taskDeliveryDate).format("YYYY-MM-DD") : "N/A",
            draftingHrs: task.draftingHours || 0,
            qcHrs: task.qcHours || 0,
            delivered: task.isTaskDelivered ? "Yes" : "No",
            assignedTo: employeeNames || "Unassigned"
        });
    });


    // ========== SHEET 4: OC_Team ==========
    const teamSheet = workbook.addWorksheet("OC_Team", {
        properties: { tabColor: { argb: "FF8B5CF6" } }
    });

    teamSheet.columns = [
        { header: "Name", key: "name", width: 25 },
        { header: "Email", key: "email", width: 30 },
        { header: "Designation", key: "designation", width: 20 },
        { header: "Department", key: "department", width: 20 },
        { header: "Status", key: "status", width: 12 }
    ];

    teamSheet.getRow(1).eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
        cell.alignment = { vertical: "middle", horizontal: "center" };
    });

    employees.forEach((emp: any) => {
        teamSheet.addRow({
            name: `${emp.firstName} ${emp.lastName}`,
            email: emp.email,
            designation: emp.designation,
            department: emp.department,
            status: emp.status || "Active"
        });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as ExcelJS.Buffer;
};
