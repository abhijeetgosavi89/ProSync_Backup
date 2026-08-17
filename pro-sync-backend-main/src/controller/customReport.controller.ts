import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Task from '../models/taskModel/task.model';
import Leave from '../models/leaveModel/leaveModel';
import Employee from '../models/employeeModel/employee.model';
import Client from '../models/clientModel/client.model';
import '../models/coordinatorModel/coordinator.model';
import '../models/teamModel/team.model';
import moment from 'moment-timezone';
import ExcelJS from 'exceljs';

const IST = 'Asia/Kolkata';

// Helper to determine categorizations
function getLogCategory(task: any) {
    const client = (task.project?.clientName || "").toUpperCase();
    const projName = (task.project?.projectName || "").toUpperCase();
    const projNum = (task.project?.projectNumber || "").toUpperCase();
    const projType = (task.project?.projectType || "").toUpperCase();
    const sType = (task.scheduleType || "").toUpperCase();

    // 1. PM Hours (CH): management hrs + 2BN Client total hrs + General PM tasks
    const isPM = client === "2BN" || 
                 client === "MGMT" || 
                 client === "MANAGEMENT" || 
                 (client === "GENERAL" && (projName === "PM" || projName.startsWith("PM -") || projName.includes("MANAGEMENT") || projName.includes("MGMT"))) ||
                 projName.includes("MANAGEMENT") || 
                 projName.includes("MGMT") || 
                 projType === "MANAGEMENT" || 
                 sType === "MANAGEMENT";
    if (isPM) {
        return "PM";
    }

    // 2. Development Hrs (NCH)
    const isDevProj = projName.includes("TEMPLATE") ||
                      projName === "DEVELOPMENT" ||
                      projName.startsWith("DEVELOPMENT -") ||
                      projName.includes("INTERNAL DEVELOPMENT") ||
                      projName.includes("PROSYNC DEVELOPMENT") ||
                      projName.includes("SOFTWARE DEVELOPMENT") ||
                      projName.includes("TEMPLATE DEVELOPMENT") ||
                      projName.includes("TILE COUNT") ||
                      projName.includes("RUN PROGRAM") ||
                      projName.includes("PROSYNC TESTING") ||
                      projName.includes("STANDARD");
    if (isDevProj) {
        return "DEV";
    }

    // 3. Training Hrs (NCH)
    const isTrainProj = projNum.includes("TRAIN") || 
                        projName.includes("TRAINING") ||
                        projType === "TRAINING" ||
                        sType === "TRAINING";
    if (isTrainProj) {
        return "TRAIN";
    }

    // 4. SHA / TSA (NCH)
    if (client === "SHA" || client === "TSA") {
        return "SHATSA";
    }

    // 5. Ideal / Meeting (NCH)
    if (projName.includes("MEETING") || projName.includes("IDEAL") || projType === "MEETING") {
        return "IDEAL";
    }
    
    // 6. Productive client hours (CH)
    return "CH";
}

// Common function to retrieve and aggregate raw data
async function aggregateSchedulingData(startDateStr: string, endDateStr: string, clientIds?: string[], departmentId?: string) {
    const start = moment.tz(startDateStr, IST).startOf('day');
    const end = moment.tz(endDateStr, IST).endOf('day');

    // Filter employees by department if departmentId is selected
    let targetEmpIds: string[] = [];
    if (departmentId && departmentId !== 'all') {
        const emps = await Employee.find({
            departmentId: new mongoose.Types.ObjectId(departmentId),
            isDeleted: { $ne: true }
        }).select('_id').lean();
        targetEmpIds = emps.map(e => e._id.toString());
    }

    const matchConditions: any[] = [
        {
            $or: [
                {
                    draftingStatus: { $nin: ['Completed', 'Delivered'] },
                    assignedDate: { $lte: end.toDate() }
                },
                {
                    draftingStatus: { $in: ['Completed', 'Delivered'] },
                    assignedDate: { $lte: end.toDate() },
                    $or: [
                        { completedAt: { $gte: start.toDate() } },
                        { taskDeliveryDate: { $gte: start.toDate() } }
                    ]
                }
            ]
        }
    ];

    let clientNames: string[] = [];
    // Filter by clientIds if provided
    if (clientIds && clientIds.length > 0 && !clientIds.includes('all')) {
        const objectIds = clientIds.filter(id => mongoose.Types.ObjectId.isValid(id)).map(id => new mongoose.Types.ObjectId(id));
        const clDocs = await Client.find({ _id: { $in: objectIds } }).select('name').lean();
        clientNames = clDocs.map(c => c.name).filter(Boolean);
    }

    // Filter by department if provided (tasks assigned to employees of the department)
    if (departmentId && departmentId !== 'all') {
        const targetEmpObjectIds = targetEmpIds.map(id => new mongoose.Types.ObjectId(id));
        matchConditions.push({
            'employee._id': { $in: targetEmpObjectIds }
        });
    }

    // 1. Fetch Tasks based on matching rules:
    const tasks = await Task.aggregate([
        {
            $match: {
                $and: matchConditions
            }
        },
        {
            $project: {
                project: 1,
                taskType: 1,
                assignedDate: 1,
                dueDateByClient: 1,
                taskDeliveryDate: 1,
                draftingHours: 1,
                draftingStatus: 1,
                coordinatorId: 1,
                coordinator2Id: 1,
                completedAt: 1,
                comments: { $slice: ["$comments", -1] },
                employee: {
                    $map: {
                        input: "$employee",
                        as: "emp",
                        in: {
                            _id: "$$emp._id",
                            name: "$$emp.name",
                            workLogs: "$$emp.workLogs" // Retrieve all worklogs to trace other booking dates
                        }
                    }
                }
            }
        },
        {
            $lookup: {
                from: "coordinators",
                localField: "coordinatorId",
                foreignField: "_id",
                as: "coordinator"
            }
        },
        {
            $lookup: {
                from: "coordinators",
                localField: "coordinator2Id",
                foreignField: "_id",
                as: "coordinator2"
            }
        }
    ]);

    // Filter tasks by client selection for the grid/table display
    const gridTasks = tasks.filter((task: any) => {
        if (clientNames.length > 0) {
            const cName = task.project?.clientName;
            return cName && clientNames.some(name => name.toLowerCase() === cName.toLowerCase());
        }
        return true;
    });

    // 2. Extract dynamic date columns from both the selected date range and grid task worklog dates
    const dateKeysSet = new Set<string>();
    
    // Add all dates in the user-selected date range
    const currDate = start.clone();
    while (currDate.isSameOrBefore(end)) {
        dateKeysSet.add(currDate.format('YYYY-MM-DD'));
        currDate.add(1, 'days');
    }

    // Add all dates where matching grid tasks have hours booked (worklogs)
    gridTasks.forEach(task => {
        (task.employee || []).forEach((emp: any) => {
            // Only consider logs of employees belonging to the target department if filtered
            if (departmentId && departmentId !== 'all' && !targetEmpIds.includes(emp._id?.toString())) {
                return;
            }
            (emp.workLogs || []).forEach((log: any) => {
                const logDate = moment(log.date).tz(IST).format('YYYY-MM-DD');
                dateKeysSet.add(logDate);
            });
        });
    });

    // Chronologically sort dynamic date columns
    const dateKeys = Array.from(dateKeysSet).sort((a, b) => a.localeCompare(b));

    // Get the min and max date in the dynamic set to query approved leaves covering the entire period
    let leaves: any[] = [];
    if (dateKeys.length > 0) {
        const minDateStr = dateKeys[0];
        const maxDateStr = dateKeys[dateKeys.length - 1];
        const minRange = moment.tz(minDateStr, IST).startOf('day');
        const maxRange = moment.tz(maxDateStr, IST).endOf('day');

        const leaveQuery: any = {
            status: 'Approved',
            isDeleted: { $ne: true },
            $or: [{ from: { $lte: maxRange.toDate() }, to: { $gte: minRange.toDate() } }]
        };
        if (departmentId && departmentId !== 'all') {
            const targetEmpObjectIds = targetEmpIds.map(id => new mongoose.Types.ObjectId(id));
            leaveQuery.employeeId = { $in: targetEmpObjectIds };
        }

        leaves = await Leave.find(leaveQuery).lean();
    }

    // Map leaves to dates in the dynamic columns set
    const dailyLeaves: Record<string, { planned: number; unplanned: number }> = {};
    dateKeys.forEach(date => {
        dailyLeaves[date] = { planned: 0, unplanned: 0 };
    });

    leaves.forEach((l: any) => {
        const lStart = moment.tz(l.from, IST).startOf('day');
        const lEnd = moment.tz(l.to, IST).startOf('day');
        const curr = lStart.clone();
        
        while (curr.isSameOrBefore(lEnd)) {
            const dateStr = curr.format('YYYY-MM-DD');
            if (dailyLeaves[dateStr]) {
                let h = 9;
                if (l.durationType === "Half Day") h = 4.5;
                else if (l.durationType === "Short Leave") h = l.hours || 2;

                const lType = (l.type || "").toUpperCase();
                const isUnplanned = lType.includes("SICK") || lType.includes("EMERGENCY") || lType.includes("UNPLANNED");
                if (isUnplanned) {
                    dailyLeaves[dateStr].unplanned += h;
                } else {
                    dailyLeaves[dateStr].planned += h;
                }
            }
            curr.add(1, 'days');
        }
    });

    // 3. Initialize daily metrics for all dynamic dates
    const dailyMetrics: Record<string, {
        totalCH: number;
        plannedLeaves: number;
        unplannedLeaves: number;
        pmHrs: number;
        trainingHrs: number;
        developmentHrs: number;
        shaTsaHrs: number;
        idealHrs: number;
        totalHrs: number;
        activeResources: number;
    }> = {};

    dateKeys.forEach(date => {
        dailyMetrics[date] = {
            totalCH: 0,
            plannedLeaves: dailyLeaves[date]?.planned || 0,
            unplannedLeaves: dailyLeaves[date]?.unplanned || 0,
            pmHrs: 0,
            trainingHrs: 0,
            developmentHrs: 0,
            shaTsaHrs: 0,
            idealHrs: 0,
            totalHrs: 0,
            activeResources: 0
        };
    });

    // 4. Calculate task work log metrics for all dynamic dates
    tasks.forEach(task => {
        const cat = getLogCategory(task);
        const cName = (task.project?.clientName || "").toUpperCase();

        // Determine if this task's client is one of the selected clients (shown in the grid)
        let isClientSelected = true;
        if (clientNames.length > 0) {
            isClientSelected = clientNames.some(name => name.toUpperCase() === cName);
        }

        (task.employee || []).forEach((emp: any) => {
            if (departmentId && departmentId !== 'all' && !targetEmpIds.includes(emp._id?.toString())) {
                return;
            }
            (emp.workLogs || []).forEach((log: any) => {
                const logDate = moment(log.date).tz(IST).format('YYYY-MM-DD');
                if (dailyMetrics[logDate]) {
                    const hours = (log.hours || 0) + (log.qcHours || 0);
                    
                    if (cat === "PM" || cName === "2BN" || cName === "MGMT" || cName === "MANAGEMENT") {
                        dailyMetrics[logDate].pmHrs += hours;
                    } else if (cat === "TRAIN") {
                        dailyMetrics[logDate].trainingHrs += hours;
                    } else if (cat === "DEV") {
                        dailyMetrics[logDate].developmentHrs += hours;
                    } else if (cat === "IDEAL") {
                        dailyMetrics[logDate].idealHrs += hours;
                    } else if (cat === "SHATSA") {
                        dailyMetrics[logDate].shaTsaHrs += hours;
                    } else { // cat === "CH"
                        if (isClientSelected) {
                            dailyMetrics[logDate].totalCH += hours;
                        } else {
                            if (cName !== "TS" && cName !== "THERMAL SYSTEM" && cName !== "2BN" && cName !== "MGMT" && cName !== "MANAGEMENT") {
                                dailyMetrics[logDate].shaTsaHrs += hours;
                            }
                        }
                    }
                }
            });
        });
    });

    // 5. Complete mathematical capacity checks
    dateKeys.forEach(date => {
        const m = dailyMetrics[date];
        m.totalHrs = m.totalCH + m.plannedLeaves + m.unplannedLeaves + m.pmHrs + m.trainingHrs + m.developmentHrs + m.shaTsaHrs + m.idealHrs;
        m.activeResources = m.totalHrs / 9;
    });

    // 6. Sort tasks in memory: Client Name first (case-insensitive), then Coordinator Name (case-insensitive) ascending
    const getCoordinatorName = (task: any): string => {
        const coord1 = (task.coordinator && task.coordinator[0]) ? task.coordinator[0].fullName : '';
        const coord2 = (task.coordinator2 && task.coordinator2[0]) ? task.coordinator2[0].fullName : '';
        if (coord1 && coord2) return `${coord1} / ${coord2}`;
        return coord1 || coord2 || '-';
    };

    gridTasks.sort((a, b) => {
        const clientA = (a.project?.clientName || '').toLowerCase();
        const clientB = (b.project?.clientName || '').toLowerCase();
        if (clientA !== clientB) {
            return clientA.localeCompare(clientB);
        }
        const coordA = getCoordinatorName(a).toLowerCase();
        const coordB = getCoordinatorName(b).toLowerCase();
        return coordA.localeCompare(coordB);
    });

    return { tasks: gridTasks, dailyMetrics, dateKeys, targetEmpIds };
}


// Controller logic for download
export const generateDailySchedulingReport = async (req: Request, res: Response) => {
    try {
        const { startDate, endDate } = req.query;

        if (!startDate || !endDate) {
            return res.status(400).json({ success: false, message: 'Start date and end date are required' });
        }

        let clientIds: string[] = [];
        if (req.query.clientIds) {
            if (Array.isArray(req.query.clientIds)) {
                clientIds = req.query.clientIds as string[];
            } else if (typeof req.query.clientIds === 'string') {
                clientIds = (req.query.clientIds as string).split(',').map(s => s.trim()).filter(Boolean);
            }
        }
        const departmentId = req.query.departmentId as string || undefined;

        const { tasks, dailyMetrics, dateKeys, targetEmpIds } = await aggregateSchedulingData(
            startDate as string,
            endDate as string,
            clientIds,
            departmentId
        );

        const end = moment.tz(endDate as string, IST).endOf('day');

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Daily Scheduling');

        const boldFont = { bold: true };
        const centerAlignment: Partial<ExcelJS.Alignment> = { wrapText: true, vertical: 'middle', horizontal: 'center' };
        const thinBorder: Partial<ExcelJS.Borders> = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        // Title Row
        const titleRow = sheet.addRow([`Drafting - Daily Scheduling - ${moment(startDate as string).format('DD/MM/YYYY')} to ${moment(endDate as string).format('DD/MM/YYYY')}`]);
        titleRow.font = { bold: true, size: 14, color: { argb: 'FF1E293B' } };
        sheet.mergeCells(1, 1, 1, 10 + dateKeys.length + 1);

        // Header Row
        const dateHeaders = dateKeys.map(d => moment(d).format('DD-MMM'));
        const headerValues = [
            'Sr. No.', 'Coordinator', 'Project', 'Task Type',
            'Date Assigned', 'Due Date by Coordinator', 'Delivery Date by Stepron',
            'Estimated Hrs.', 'Total Booked Hrs', 'Status',
            ...dateHeaders,
            'Remark'
        ];
        const headerRow = sheet.addRow(headerValues);
        headerRow.height = 28;
        headerRow.eachCell((cell) => {
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.border = thinBorder;
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF1E293B' } // Dark Slate Navy
            };
            cell.alignment = centerAlignment;
        });

        // Grid Content Rows
        let srNo = 1;
        let currentClient = '';

        for (const task of tasks) {
            const clientName = task.project?.clientName || 'Unknown Client';

            // Group Client Separator Row
            if (clientName !== currentClient) {
                currentClient = clientName;
                const groupRow = sheet.addRow([clientName.toUpperCase()]);
                groupRow.height = 24;
                groupRow.font = { bold: true, color: { argb: 'FF0F172A' } };
                groupRow.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: 'FFF1F5F9' } // Light Slate background
                };
                groupRow.eachCell(c => c.border = thinBorder);
                try {
                    sheet.mergeCells(groupRow.number, 1, groupRow.number, headerValues.length);
                } catch (e) {}
            }

            // Task Hourly Breakdown & Total Booked Hours
            let totalBookedHoursForTask = 0;
            const hoursMap: Record<string, number> = {};
            (task.employee || []).forEach((emp: any) => {
                if (departmentId && departmentId !== 'all' && !targetEmpIds.includes(emp._id?.toString())) {
                    return;
                }
                (emp.workLogs || []).forEach((log: any) => {
                    const logDate = moment(log.date).tz(IST).format('YYYY-MM-DD');
                    const hrs = (log.hours || 0) + (log.qcHours || 0);
                    if (hoursMap[logDate] === undefined) hoursMap[logDate] = 0;
                    hoursMap[logDate] += hrs;
                    totalBookedHoursForTask += hrs;
                });
            });

            // Check if task is overdue (extended)
            const isExtended = task.dueDateByClient &&
                               moment(task.dueDateByClient).tz(IST).isBefore(moment().tz(IST).startOf('day')) &&
                               !['Completed', 'Delivered'].includes(task.draftingStatus);

            const coord1 = (task.coordinator && task.coordinator[0]) ? task.coordinator[0].fullName : '';
            const coord2 = (task.coordinator2 && task.coordinator2[0]) ? task.coordinator2[0].fullName : '';
            const coordinatorName = coord1 && coord2 ? `${coord1} / ${coord2}` : (coord1 || coord2 || '-');

            let displayStatus = task.draftingStatus || '-';
            if (['Completed', 'Delivered'].includes(displayStatus) && task.completedAt && moment(task.completedAt).tz(IST).isAfter(end)) {
                displayStatus = 'In Progress';
            }

            const rowValues = [
                srNo++,
                coordinatorName,
                task.project?.projectNumber ? `${task.project.projectNumber} - ${task.project.projectName || ''}` : (task.project?.projectName || '-'),
                task.taskType || '-',
                task.assignedDate ? moment(task.assignedDate).tz(IST).format('DD-MMM-YY') : '-',
                task.dueDateByClient ? moment(task.dueDateByClient).tz(IST).format('DD-MMM-YY') : '-',
                task.taskDeliveryDate ? moment(task.taskDeliveryDate).tz(IST).format('DD-MMM-YY') : '-',
                task.draftingHours || 0,
                totalBookedHoursForTask,
                displayStatus,
            ];

            dateKeys.forEach(date => {
                const hours = hoursMap[date];
                rowValues.push(hours !== undefined && hours > 0 ? hours : '-');
            });

            rowValues.push(task.comments && task.comments.length > 0 ? task.comments[0].text : '');

            const row = sheet.addRow(rowValues);
            row.height = 20;

            row.eachCell((cell) => {
                cell.border = thinBorder;
                cell.alignment = centerAlignment;
                
                // Highlight row in soft red if task is overdue (extended)
                if (isExtended) {
                    cell.fill = {
                        type: 'pattern',
                        pattern: 'solid',
                        fgColor: { argb: 'FFFEE2E2' } // Soft Red Alert Fill
                    };
                }
            });
        }

        // Add 2 blank rows
        sheet.addRow([]);
        sheet.addRow([]);

        // Metrics Table Header
        const metricHeaderRow = sheet.addRow(['METRICS & CAPACITY ANALYSIS']);
        metricHeaderRow.height = 24;
        metricHeaderRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        metricHeaderRow.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF475569' } // Muted Slate
        };
        try {
            sheet.mergeCells(metricHeaderRow.number, 1, metricHeaderRow.number, headerValues.length);
        } catch (e) {}

        const capacityMetricsConfig = [
            { label: 'Total Task Hrs for the day (CH)', key: 'totalCH', fmt: '0.0' },
            { label: 'Planned Leaves Hrs (NCH)', key: 'plannedLeaves', fmt: '0.0' },
            { label: 'Unplanned Leaves Hrs (NCH)', key: 'unplannedLeaves', fmt: '0.0' },
            { label: 'PM Hrs (CH)', key: 'pmHrs', fmt: '0.0' },
            { label: 'Training Hrs (NCH)', key: 'trainingHrs', fmt: '0.0' },
            { label: 'Development Hrs (NCH)', key: 'developmentHrs', fmt: '0.0' },
            { label: 'SHA / TSA / Others (NCH)', key: 'shaTsaHrs', fmt: '0.0' },
            { label: 'Ideal / Meeting (NCH)', key: 'idealHrs', fmt: '0.0' },
            { label: 'Total Hrs', key: 'totalHrs', fmt: '0.0', isBold: true, isDoubleUnderline: true }
        ];

        // Append metrics rows
        capacityMetricsConfig.forEach(metric => {
            const rowValues: any[] = [metric.label, '', '', '', '', '', '', '', '', ''];

            dateKeys.forEach(date => {
                const val = dailyMetrics[date]?.[metric.key as keyof typeof dailyMetrics[string]] || 0;
                rowValues.push(val);
            });
            rowValues.push(''); // Empty for Remark col

            const row = sheet.addRow(rowValues);
            row.height = 22;
            
            // Merge labels cells (columns 1 to 10)
            try {
                sheet.mergeCells(row.number, 1, row.number, 10);
            } catch (e) {}

            row.eachCell((cell, colIndex) => {
                cell.border = thinBorder;
                if (colIndex === 1) {
                    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
                    cell.font = metric.isBold ? { bold: true } : {};
                } else if (colIndex >= 11 && colIndex < 11 + dateKeys.length) {
                    cell.alignment = centerAlignment;
                    cell.numFmt = metric.fmt;
                    cell.font = metric.isBold ? { bold: true } : {};
                    if (metric.isDoubleUnderline) {
                        cell.border = {
                            ...thinBorder,
                            bottom: { style: 'double', color: { argb: 'FF1E293B' } }
                        };
                    }
                }
            });
        });

        // Set dimensions
        sheet.getColumn(1).width = 12;
        sheet.getColumn(2).width = 24;
        sheet.getColumn(3).width = 32;
        sheet.getColumn(4).width = 18;
        sheet.getColumn(5).width = 15;
        sheet.getColumn(6).width = 25;
        sheet.getColumn(7).width = 25;
        sheet.getColumn(8).width = 15;
        sheet.getColumn(9).width = 18; // Total Booked Hrs
        sheet.getColumn(10).width = 15; // Status
        
        dateKeys.forEach((_, idx) => {
            sheet.getColumn(11 + idx).width = 14;
        });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=Daily_Scheduling_Report_${startDate}_to_${endDate}.xlsx`);

        await workbook.xlsx.write(res);
        res.end();

    } catch (error: any) {
        console.error('Error generating Excel report:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to generate Excel report',
            error: error.message || error
        });
    }
};

// Controller logic for preview
export const previewDailySchedulingReport = async (req: Request, res: Response) => {
    try {
        const { startDate, endDate, clientIds, departmentId } = req.body;

        if (!startDate || !endDate) {
            return res.status(400).json({ success: false, message: 'startDate and endDate are required' });
        }

        const { tasks, dailyMetrics, dateKeys, targetEmpIds } = await aggregateSchedulingData(startDate, endDate, clientIds, departmentId);

        const end = moment.tz(endDate, IST).endOf('day');

        // Map task preview details to minimize payload
        const formattedTasks = tasks.map((task, idx) => {
            const coord1 = (task.coordinator && task.coordinator[0]) ? task.coordinator[0].fullName : '';
            const coord2 = (task.coordinator2 && task.coordinator2[0]) ? task.coordinator2[0].fullName : '';
            const coordinatorName = coord1 && coord2 ? `${coord1} / ${coord2}` : (coord1 || coord2 || '-');

            let totalBookedHoursForTask = 0;
            const hoursMap: Record<string, number> = {};
            (task.employee || []).forEach((emp: any) => {
                if (departmentId && departmentId !== 'all' && !targetEmpIds.includes(emp._id?.toString())) {
                    return;
                }
                (emp.workLogs || []).forEach((log: any) => {
                    const logDate = moment(log.date).tz(IST).format('YYYY-MM-DD');
                    const hrs = (log.hours || 0) + (log.qcHours || 0);
                    if (hoursMap[logDate] === undefined) hoursMap[logDate] = 0;
                    hoursMap[logDate] += hrs;
                    totalBookedHoursForTask += hrs;
                });
            });

            // Check if task is overdue (extended)
            const isExtended = task.dueDateByClient &&
                               moment(task.dueDateByClient).tz(IST).isBefore(moment().tz(IST).startOf('day')) &&
                               !['Completed', 'Delivered'].includes(task.draftingStatus);

            let displayStatus = task.draftingStatus || '-';
            if (['Completed', 'Delivered'].includes(displayStatus) && task.completedAt && moment(task.completedAt).tz(IST).isAfter(end)) {
                displayStatus = 'In Progress';
            }

            return {
                id: task._id,
                srNo: idx + 1,
                client: task.project?.clientName || 'Unknown Client',
                project: task.project?.projectNumber ? `${task.project.projectNumber} - ${task.project.projectName || ''}` : (task.project?.projectName || '-'),
                taskType: task.taskType || '-',
                coordinator: coordinatorName,
                assignedDate: task.assignedDate ? moment(task.assignedDate).tz(IST).format('DD-MMM-YY') : '-',
                dueDate: task.dueDateByClient ? moment(task.dueDateByClient).tz(IST).format('DD-MMM-YY') : '-',
                deliveryDate: task.taskDeliveryDate ? moment(task.taskDeliveryDate).tz(IST).format('DD-MMM-YY') : '-',
                estimatedHours: task.draftingHours || 0,
                totalBookedHours: totalBookedHoursForTask,
                isExtended: !!isExtended,
                status: displayStatus,
                hours: hoursMap,
                remark: task.comments && task.comments.length > 0 ? task.comments[0].text : ''
            };
        });

        return res.status(200).json({
            success: true,
            data: {
                tasks: formattedTasks,
                metrics: dailyMetrics,
                dateKeys
            }
        });

    } catch (error: any) {
        console.error('Error previewing scheduling report:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to preview report',
            error: error.message || error
        });
    }
};

