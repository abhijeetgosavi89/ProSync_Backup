import mongoose from "mongoose";
import ExcelJS from "exceljs";
import moment from "moment-timezone";
import Task from "../models/taskModel/task.model";
import ErrorModel from "../models/errorModel/errorModel";
import Leave from "../models/leaveModel/leaveModel";
import Client from "../models/clientModel/client.model";
import Employee from "../models/employeeModel/employee.model";
import { errorPeriodDate } from "./quality/errorPeriod";

const IST = "Asia/Kolkata";
const MAX_ADVANCED_EXPORT_CALENDAR_DAYS = 400;

// ── Color & Style Helpers ──
const clr = (argb: string): Partial<ExcelJS.Color> => ({ argb });
const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: clr(argb) });

const C = {
    NAVY: "FF0B132B", NAVY2: "FF1C2541", BLUE: "FF2563EB", GREEN: "FF10B981",
    AMBER: "FFF59E0B", RED: "FFEF4444", SLATE: "FFF8FAFC", BORDER: "FFE2E8F0",
    WHITE: "FFFFFFFF", ICE: "FFF1F5F9", INDIGO: "FF6366F1", PURPLE: "FF8B5CF6",
    HEADER_BG: "FF0B132B", SUB_BG: "FFE2E8F0", SUCCESS_LIGHT: "FFD1FAE5", DANGER_LIGHT: "FFFEE2E2",
};

const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: clr(C.BORDER) }, bottom: { style: "thin", color: clr(C.BORDER) },
    left: { style: "thin", color: clr(C.BORDER) }, right: { style: "thin", color: clr(C.BORDER) },
};

const thickBottomBorder: Partial<ExcelJS.Borders> = {
    ...thinBorder,
    bottom: { style: "medium", color: clr(C.NAVY) },
};

// Curated Employee Color Palette with Legible, High-Contrast Colors
const EMPLOYEE_PALETTES = [
    { bg: "FF8B5CF6", fg: "FFFFFFFF" }, // Violet / Purple (White text)
    { bg: "FF10B981", fg: "FFFFFFFF" }, // Emerald / Green (White text)
    { bg: "FFF59E0B", fg: "FF0B132B" }, // Amber / Yellow (Dark navy text)
    { bg: "FF3B82F6", fg: "FFFFFFFF" }, // Blue (White text)
    { bg: "FFEC4899", fg: "FFFFFFFF" }, // Pink (White text)
    { bg: "FF06B6D4", fg: "FFFFFFFF" }, // Cyan (White text)
    { bg: "FF14B8A6", fg: "FFFFFFFF" }, // Teal (White text)
    { bg: "FFF97316", fg: "FFFFFFFF" }, // Orange (White text)
];

function getEmployeeColor(name: string) {
    if (!name) return { bg: "FFFFFFFF", fg: "FF000000" };
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % EMPLOYEE_PALETTES.length;
    return EMPLOYEE_PALETTES[index];
}

function resolveEmployeeColor(emp: any) {
    if (emp && emp.color) {
        const bg = parseColorToARGB(emp.color);
        if (bg) {
            const fg = getContrastColor(emp.color);
            return { bg, fg };
        }
    }
    // Fallback to name hashing
    return getEmployeeColor(emp?.name || "");
}

function parseColorToARGB(hexColor: string): string {
    if (!hexColor) return "";
    let cleanHex = hexColor.replace("#", "").trim();
    if (cleanHex.length === 6) {
        return "FF" + cleanHex.toUpperCase();
    }
    if (cleanHex.length === 8) {
        return cleanHex.toUpperCase();
    }
    return "";
}

function getContrastColor(hexColor: string): string {
    let cleanHex = hexColor.replace("#", "").trim();
    if (cleanHex.length === 8) {
        cleanHex = cleanHex.slice(2);
    }
    if (cleanHex.length !== 6) {
        return "FF000000";
    }
    const r = parseInt(cleanHex.slice(0, 2), 16);
    const g = parseInt(cleanHex.slice(2, 4), 16);
    const b = parseInt(cleanHex.slice(4, 6), 16);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 128 ? "FF0B132B" : "FFFFFFFF";
}

function fmtOrder(ot: unknown): string {
    if (!ot) return "General";
    if (typeof ot === "string") return ot;
    if (Array.isArray(ot)) return ot.map((i: any) => (typeof i === "string" ? i : i?.name || "")).filter(Boolean).join(", ") || "General";
    return "General";
}

export interface ReportData {
    kpi: { totalTasks: number; completed: number; completionRate: number; totalHours: number; errors: number };
    hours: { drafting: number; qc: number; training: number; management: number; leave: number };
    clientSummary: { name: string; tasks: number; drafting: number; qc: number; total: number }[];
    dailyMatrix: { date: string; day: string; headcount: number; leaves: number; active: number; training: { client: string; hours: number }[]; clients: Record<string, any> }[];
    clientList: string[];
    tasksToExport: any[];
    leaveLogs: any[];
    employeeLogs: any[];
    errorLogs: any[];
    dateArr: string[];
    dateRange: { start: Date; end: Date; startDate: string; endDate: string };
}

export async function aggregateReportData(startDate: string, endDate: string, clientIds?: string[], departmentId?: string): Promise<ReportData> {
    const start = moment.tz(startDate, IST).startOf("day").toDate();
    const end = moment.tz(endDate, IST).endOf("day").toDate();
    const days = moment.tz(endDate, IST).diff(moment.tz(startDate, IST), "days") + 1;
    if (days > MAX_ADVANCED_EXPORT_CALENDAR_DAYS) throw new Error(`EXPORT_RANGE_EXCEEDED: Max ${MAX_ADVANCED_EXPORT_CALENDAR_DAYS} days.`);

    const empFilter: any = { isDeleted: { $ne: true } };
    if (departmentId && departmentId !== "all") {
        empFilter.departmentId = new mongoose.Types.ObjectId(departmentId);
    }
    const allEmps: any[] = await Employee.find(empFilter).select("dateOfJoining name firstName lastName departmentId").lean();
    const targetEmpIds = allEmps.map(e => e._id.toString());
    const empNameMap: Record<string, string> = {};
    allEmps.forEach(e => (empNameMap[e._id.toString()] = e.name));

    const query: any = {
        isDeleted: { $ne: true },
        $or: [
            { assignedDate: { $gte: start, $lte: end } },
            { "employee.workLogs.date": { $gte: start, $lte: end } },
            { "employee.employeeErrors.addedAt": { $gte: start, $lte: end } },
            { assignedDate: { $lt: start }, $or: [{ isTaskDelivered: { $ne: true } }, { taskDeliveryDate: { $gte: start } }, { completedAt: { $gte: start } }] },
        ],
    };
    if (clientIds && clientIds.length > 0 && !clientIds.includes("all")) {
        const objectIds = clientIds.filter(id => mongoose.Types.ObjectId.isValid(id)).map(id => new mongoose.Types.ObjectId(id));
        
        // Fetch names for name-based matching (backwards compatibility for tasks with only clientName)
        const clDocs = await Client.find({ _id: { $in: objectIds } }).select("name").lean();
        const clientNames = clDocs.map(c => c.name).filter(Boolean);

        query.$and = [{ 
            $or: [
                { "project.clientId": { $in: objectIds } }, 
                { "project.clientName": { $in: clientNames } }
            ] 
        }];
    }

    const rawTasks: any[] = await Task.find(query)
        .select("-comments -taskUpdates -qcWorkflow -acknowledgments -stageHistory -actualHourLogs -teams -logSheetLink -networkSharePath")
        .populate({ path: "coordinatorId", select: "fullName" })
        .populate({ path: "orderType", select: "name" })
        .maxTimeMS(240000).lean();

    const errIds = new Set<string>();
    rawTasks.forEach((t: any) => (t.employee || []).forEach((e: any) => (e.employeeErrors || []).forEach((er: any) => er.errorTypeId && errIds.add(er.errorTypeId))));
    const errDocs: any[] = await ErrorModel.find({ errorTypeId: { $in: [...errIds] } }).populate("category").lean();
    const errMap: Record<string, any> = {};
    errDocs.forEach((e: any) => (errMap[e.errorTypeId] = { desc: e.description, cat: e.category?.name || "N/A" }));

    const dateArr: string[] = [];
    const c = moment.tz(startDate, IST).startOf("day");
    while (c.isSameOrBefore(moment.tz(endDate, IST).endOf("day"))) { dateArr.push(c.format("YYYY-MM-DD")); c.add(1, "day"); }

    const leaveFilter: any = { status: "Approved", isDeleted: { $ne: true }, $or: [{ from: { $lte: end }, to: { $gte: start } }] };
    if (departmentId && departmentId !== "all") {
        leaveFilter.employeeId = { $in: targetEmpIds.map(id => new mongoose.Types.ObjectId(id)) };
    }
    const leaves: any[] = await Leave.find(leaveFilter)
        .populate({ path: "employeeId", select: "name firstName lastName" }).lean();

    const leaveMap: Record<string, Set<string>> = {};
    leaves.forEach((l: any) => {
        const eId = l.employeeId?._id?.toString() || l.employeeId?.toString();
        if (!eId) return;
        if (!leaveMap[eId]) leaveMap[eId] = new Set();
        const lStart = moment.tz(l.from, IST).startOf("day");
        const lEnd = moment.tz(l.to, IST).startOf("day");
        const curr = lStart.clone();
        while (curr.isSameOrBefore(lEnd)) {
            leaveMap[eId].add(curr.format("YYYY-MM-DD"));
            curr.add(1, "days");
        }
    });

    let totalLeaveH = 0;
    const leaveLogs: any[] = [];
    leaves.forEach((l: any) => {
        const cur2 = moment.tz(l.from, IST).startOf("day");
        const lEnd = moment.tz(l.to, IST).startOf("day");
        while (cur2.isSameOrBefore(lEnd)) {
            const d = cur2.format("YYYY-MM-DD");
            if (dateArr.includes(d)) {
                let h = 9; if (l.durationType === "Half Day") h = 4.5; else if (l.durationType === "Short Leave") h = l.hours || 2;
                totalLeaveH += h;
                leaveLogs.push({ date: d, emp: l.employeeName || l.employeeId?.name || "N/A", hours: h, category: l.type || "N/A" });
            }
            cur2.add(1, "days");
        }
    });

    let totalTasks = 0, completed = 0, draftH = 0, qcH = 0, trainH = 0, mgmtH = 0;
    const chMap: Record<string, { task: number; qc: number; total: number; ids: Set<string> }> = {};
    const cMatrix: Record<string, Record<string, any>> = {};
    const trainDet: Record<string, any[]> = {};
    const allCl = new Set<string>();
    const tasksOut: any[] = [];
    const empLogs: any[] = [];
    const errorLogs: any[] = [];

    rawTasks.forEach((t: any) => {
        // Pre-filter task employees by department
        const taskTargetEmps = (t.employee || []).filter((emp: any) => 
            !departmentId || departmentId === "all" || targetEmpIds.includes(emp._id?.toString())
        );

        // If filtering by department, skip tasks that have no employees in that department
        if (departmentId && departmentId !== "all" && taskTargetEmps.length === 0) return;

        const cn = t.project?.clientName || "Unknown";
        const pT = (t.project?.projectType || "").toLowerCase();
        const sT = (t.scheduleType || "").toLowerCase();
        const pN = (t.project?.projectNumber || "").toUpperCase();
        const isTrain = pT === "training" || sT === "training" || pN.startsWith("TRAIN-");
        const isMgmt = !isTrain && (pT === "management" || pT === "general" || sT === "management");
        
        let tD = 0, tQ = 0, hasLogs = false;
        t.dailyLogs = {};

        dateArr.forEach((d) => {
            const mD = moment.tz(d, IST).startOf("day");
            const assignedMoment = t.assignedDate ? moment.tz(t.assignedDate, IST).startOf("day") : null;
            const effectiveCompletedMoment = (t.completedAt || t.taskDeliveryDate) ? moment.tz(t.completedAt || t.taskDeliveryDate, IST).startOf("day") : null;

            const currentStatus = (t.draftingStatus || "").toLowerCase();
            const isActuallyNS = currentStatus === "not started" || currentStatus === "not-started";
            const isActuallyCompleted = currentStatus === "completed" || currentStatus === "delivered" || !!t.isTaskDelivered;

            const isA = assignedMoment && assignedMoment.isSame(mD, "day");
            const isDel = isActuallyCompleted && effectiveCompletedMoment && effectiveCompletedMoment.isSame(mD, "day");
            
            // Logic for tasks assigned in the past that are still pending/active
            const wasAssignedInPast = assignedMoment && assignedMoment.isBefore(mD, "day");
            const isFinishedBeforeToday = isActuallyCompleted && (!effectiveCompletedMoment || effectiveCompletedMoment.isBefore(mD, "day"));

            // Not Started: Assigned earlier, not finished, and status is "Not Started"
            const isNS = wasAssignedInPast && !isFinishedBeforeToday && !isDel && isActuallyNS;

            // Continued: Assigned earlier, not finished, not delivered today, and status is NOT "Not Started" (In Progress/QC/etc)
            const isCont = wasAssignedInPast && !isFinishedBeforeToday && !isDel && !isActuallyNS;
            
            let dd = 0, dq = 0;
            taskTargetEmps.forEach((emp: any) => {
                (emp.workLogs || []).forEach((wl: any) => {
                    if (moment.tz(wl.date, IST).isSame(mD, "day")) {
                        const h = parseFloat(wl.hours) || 0, q = parseFloat(wl.qcHours) || 0;
                        dd += h; dq += q;
                        if (h > 0 || q > 0) {
                            hasLogs = true;
                            const isLeaveWork = leaveMap[emp._id?.toString()]?.has(d);
                            const isWeekend = mD.day() === 0 || mD.day() === 6;
                            empLogs.push({ 
                                date: d, emp: emp.name, role: emp.workType, 
                                project: t.project?.projectName, client: cn, 
                                drafting: h, qc: q,
                                isLeaveWork, isWeekend
                            });
                        }
                    }
                });
            });

            t.dailyLogs[d] = { est: 0, act: dd + dq }; // Simplify est as 0 unless scheduled hours available

            if (isA || isDel || isCont || isNS || dd + dq > 0) {
                if (isTrain) {
                    if (!trainDet[d]) trainDet[d] = [];
                    if (dd + dq > 0) trainDet[d].push({ client: cn, hours: dd + dq });
                } else {
                    const k = isMgmt ? "MANAGEMENT" : cn;
                    allCl.add(k);
                    if (!cMatrix[k]) cMatrix[k] = {};
                    if (!cMatrix[k][d]) cMatrix[k][d] = { assigned: 0, delivered: 0, continued: 0, notStarted: 0, draftingH: 0, qcH: 0 };
                    const m = cMatrix[k][d];
                    if (isA) m.assigned++; 
                    if (isDel) m.delivered++; 
                    if (isCont) m.continued++;
                    if (isNS) m.notStarted++;
                    m.draftingH += dd; m.qcH += dq;
                }
            }
            tD += dd; tQ += dq;
        });

        taskTargetEmps.forEach((emp: any) => {
            (emp.employeeErrors || []).forEach((er: any) => {
                // Included by the shared period rule (task delivery → completion → date marked); shown with the date flagged.
                const pd = errorPeriodDate(t, er);
                const ed = moment.tz(er.addedAt || er.date || pd || new Date(), IST).format("YYYY-MM-DD");
                if (pd && dateArr.includes(moment.tz(pd, IST).format("YYYY-MM-DD"))) {
                    const qcName = er.addedByName || empNameMap[er.addedBy?.toString()] || "N/A";
                    errorLogs.push({ date: ed, project: t.project?.projectName, client: cn, emp: emp.name, qc: qcName, cat: errMap[er.errorTypeId]?.cat || "N/A", type: errMap[er.errorTypeId]?.desc || "N/A", note: er.rectificationNotes || "" });
                }
            });
        });

        if (hasLogs || (t.assignedDate && moment.tz(t.assignedDate, IST).isBetween(start, end, null, "[]"))) {
            t.periodDrafting = tD; t.periodQc = tQ; tasksOut.push(t); totalTasks++;
            if ((t.draftingStatus || "").toLowerCase() === "completed") completed++;
            if (isTrain) trainH += tD + tQ; else if (isMgmt) mgmtH += tD + tQ; else { draftH += tD; qcH += tQ; }
            const ck = isTrain ? "TRAINING" : isMgmt ? "MANAGEMENT" : cn;
            if (!chMap[ck]) chMap[ck] = { task: 0, qc: 0, total: 0, ids: new Set() };
            chMap[ck].task += tD; chMap[ck].qc += tQ; chMap[ck].total += tD + tQ; chMap[ck].ids.add(t._id.toString());
        }
    });

    const dailyMatrix = dateArr.map((d) => {
        const mD = moment.tz(d, IST);
        const hc = allEmps.filter((e: any) => !e.dateOfJoining || moment.tz(e.dateOfJoining, IST).isSameOrBefore(mD, "day")).length;
        const dayL = leaves.filter((l: any) => moment.tz(l.from, IST).startOf("day").isSameOrBefore(mD) && moment.tz(l.to, IST).endOf("day").isSameOrAfter(mD));
        let wL = 0; dayL.forEach((l: any) => (wL += l.durationType === "Half Day" ? 0.5 : l.durationType === "Short Leave" ? 0 : 1));
        const clients: Record<string, any> = {};
        [...allCl].sort().forEach((cl) => {
            const e = cMatrix[cl]?.[d];
            if (e) clients[cl] = { assigned: e.assigned, delivered: e.delivered, continued: e.continued, notStarted: e.notStarted, drafting: e.draftingH, qc: e.qcH, total: +(e.draftingH + e.qcH).toFixed(2) };
        });
        return { date: d, day: mD.format("ddd"), headcount: hc, leaves: wL, active: hc - wL, training: trainDet[d] || [], clients };
    });

    const clientSummary = Object.keys(chMap).sort((a, b) => chMap[b].total - chMap[a].total).map((k) => ({ name: k, tasks: chMap[k].ids.size, drafting: +chMap[k].task.toFixed(2), qc: +chMap[k].qc.toFixed(2), total: +chMap[k].total.toFixed(2) }));
    
    return {
        kpi: { totalTasks, completed, completionRate: totalTasks > 0 ? +((completed / totalTasks) * 100).toFixed(1) : 0, totalHours: +(draftH + qcH + trainH + mgmtH + totalLeaveH).toFixed(1), errors: errorLogs.length },
        hours: { drafting: +draftH.toFixed(2), qc: +qcH.toFixed(2), training: +trainH.toFixed(2), management: +mgmtH.toFixed(2), leave: +totalLeaveH.toFixed(2) },
        clientSummary, dailyMatrix, clientList: [...allCl].sort(), tasksToExport: tasksOut, leaveLogs, employeeLogs: empLogs, errorLogs, dateArr,
        dateRange: { start, end, startDate, endDate },
    };
}

export async function generateAdvancedTaskReport(
    startDate: string,
    endDate: string,
    clientIds?: string[],
    departmentId?: string,
    options: {
        includeInsights?: boolean;
        includeClientSummary?: boolean;
        includeLeaveAnalysis?: boolean;
        includeRawTaskData?: boolean;
        includeEmployeeHours?: boolean;
        includeQcErrorReports?: boolean;
        includeScheduleTimelines?: boolean;
    } = {}
): Promise<any> {
    const data = await aggregateReportData(startDate, endDate, clientIds, departmentId);
    const wb = new ExcelJS.Workbook();
    wb.creator = "PROSync AI"; wb.created = new Date();

    // 1. [Month-Year] Sheet (Task rows, Date columns)
    const monthSheetName = moment(startDate).format("MMM-YYYY");
    const ws1 = wb.addWorksheet(monthSheetName);
    const dateCols: any[] = [];
    data.dateArr.forEach(d => {
        const h = moment(d).format("DD-MMM (ddd)");
        dateCols.push({ header: h, key: `${d}_est`, width: 6 }, { header: h, key: `${d}_act`, width: 6 });
    });
    ws1.columns = [
        { header: "Project Number", key: "pn", width: 15 }, { header: "Job Name", key: "jn", width: 30 }, { header: "Client Name", key: "cn", width: 20 },
        { header: "Rev Category", key: "rc", width: 15 }, { header: "Priority", key: "pr", width: 10 }, { header: "Task Type", key: "tt", width: 12 },
        { header: "Work Type", key: "wt", width: 12 }, { header: "Assign Date", key: "ad", width: 12 }, { header: "Due Date", key: "dd", width: 12 },
        { header: "Cordination1", key: "c1", width: 15 }, { header: "Cordinator2", key: "c2", width: 15 }, { header: "Resource", key: "res", width: 25 },
        { header: "Est. Total", key: "et", width: 10 }, { header: "Act. Total", key: "at", width: 10 }, { header: "Variance", key: "var", width: 10 },
        ...dateCols
    ];
    // Add sub-headers
    const subRow = ws1.getRow(2);
    // Columns 1-15 will be merged, so we only set sub-headers from Col 16 onwards
    for (let i = 0; i < data.dateArr.length; i++) { 
        subRow.getCell(16 + i * 2).value = "Est."; 
        subRow.getCell(17 + i * 2).value = "Act."; 
    }
    
    // Merge static headers across Row 1 and 2
    for (let i = 1; i <= 15; i++) {
        ws1.mergeCells(1, i, 2, i);
    }
    
    const resColIdx = ws1.columns.findIndex(col => col.key === "res") + 1;
    let lastDataRowIndex = 2; // Rows 1 and 2 are headers

    data.tasksToExport.forEach(t => {
        const employees = t.employee && t.employee.length > 0 ? t.employee : [{ name: "" }];

        employees.forEach((emp: any, idx: number) => {
            let empPeriodHours = 0;
            const rowData: any = {};

            // Populate task metadata on ALL employee rows so Excel filtering and sorting work reliably
            rowData.pn = t.project?.projectNumber || "";
            rowData.jn = t.project?.projectName || "";
            rowData.cn = t.project?.clientName || "";
            rowData.rc = fmtOrder(t.orderType);
            rowData.pr = t.priority || "";
            rowData.tt = t.taskType || "";
            rowData.wt = t.workType || "";
            const rawDue = t.revisedDueDate || t.dueDateByClient || t.dueDate;
            rowData.ad = t.assignedDate ? moment(t.assignedDate).format("DD-MMM-YY") : "";
            rowData.dd = rawDue ? moment(rawDue).format("DD-MMM-YY") : "";
            rowData.c1 = t.coordinatorId?.fullName || "";
            rowData.c2 = ""; 

            // Estimated total and variance are task-level, kept on the primary row to prevent duplicate summation
            if (idx === 0) {
                rowData.et = t.estimatedTotalHours || 0;
                rowData.var = 0;
            } else {
                rowData.et = "";
                rowData.var = "";
            }

            rowData.res = emp.name || "";

            // Calculate daily hours and total period hours for this specific employee
            data.dateArr.forEach(d => {
                rowData[`${d}_est`] = ""; // Estimates are at the task level, leave blank
                
                if (emp.name) {
                    const mD = moment.tz(d, IST).startOf("day");
                    const empHoursForDay = (emp.workLogs || []).reduce((acc: number, wl: any) => {
                        if (moment.tz(wl.date, IST).isSame(mD, "day")) {
                            return acc + (parseFloat(wl.hours) || 0) + (parseFloat(wl.qcHours) || 0);
                        }
                        return acc;
                    }, 0);

                    rowData[`${d}_act`] = empHoursForDay > 0 ? +empHoursForDay.toFixed(1) : "";
                    empPeriodHours += empHoursForDay;
                } else {
                    rowData[`${d}_act`] = "";
                }
            });

            // Set actual total for this employee row
            rowData.at = emp.name ? +empPeriodHours.toFixed(1) : 0;

            const row = ws1.addRow(rowData);
            lastDataRowIndex = row.number;
            row.height = idx === 0 ? 20 : 19;

            const isPrimary = idx === 0;
            const isLastEmployee = idx === employees.length - 1;

            // Apply visual hierarchy: Primary row is bold and high-contrast; secondary rows use soft muted ghost styling
            row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                cell.alignment = { horizontal: "center", vertical: "middle" };

                // Columns 1 to 11: Metadata Columns A-K
                if (colNumber <= 11) {
                    if (isPrimary) {
                        cell.font = {
                            name: "Segoe UI",
                            size: 10,
                            bold: true,
                            color: clr(C.NAVY) // Crisp dark navy
                        };
                    } else {
                        cell.font = {
                            name: "Segoe UI",
                            size: 9.5,
                            bold: false,
                            color: clr("FF94A3B8") // Soft muted slate gray
                        };
                    }

                    cell.border = {
                        top: isPrimary ? { style: "thin", color: clr("FFCBD5E1") } : { style: "hair", color: clr("FFF1F5F9") },
                        bottom: isLastEmployee ? { style: "thin", color: clr("FFCBD5E1") } : { style: "hair", color: clr("FFF1F5F9") },
                        left: { style: "thin", color: clr("FFE2E8F0") },
                        right: { style: "thin", color: clr("FFE2E8F0") },
                    };
                }
                // Column 12: Resource Column L (Pill Badge)
                else if (colNumber === resColIdx) {
                    if (emp.name) {
                        const palette = resolveEmployeeColor(emp);
                        cell.fill = fill(palette.bg);
                        cell.font = {
                            name: "Segoe UI",
                            size: 10,
                            bold: true,
                            color: clr(palette.fg)
                        };
                    } else {
                        cell.font = { name: "Segoe UI", size: 10 };
                    }

                    cell.border = {
                        top: isPrimary ? { style: "thin", color: clr("FFCBD5E1") } : { style: "hair", color: clr("FFF1F5F9") },
                        bottom: isLastEmployee ? { style: "thin", color: clr("FFCBD5E1") } : { style: "hair", color: clr("FFF1F5F9") },
                        left: { style: "thin", color: clr("FFE2E8F0") },
                        right: { style: "thin", color: clr("FFE2E8F0") },
                    };
                }
                // Columns 13+: Hours and Numeric Columns M to End
                else {
                    if (isPrimary) {
                        cell.font = {
                            name: "Segoe UI",
                            size: 10,
                            bold: true,
                            color: clr(C.NAVY)
                        };
                    } else {
                        cell.font = {
                            name: "Segoe UI",
                            size: 9.5,
                            bold: false,
                            color: clr("FF334155")
                        };
                    }

                    cell.border = {
                        top: isPrimary ? { style: "thin", color: clr("FFCBD5E1") } : { style: "hair", color: clr("FFF1F5F9") },
                        bottom: isLastEmployee ? { style: "thin", color: clr("FFCBD5E1") } : { style: "hair", color: clr("FFF1F5F9") },
                        left: { style: "thin", color: clr("FFE2E8F0") },
                        right: { style: "thin", color: clr("FFE2E8F0") },
                    };
                }
            });
        });

        // Add a thin, beautiful task separator row
        const separatorRow = ws1.addRow([]);
        separatorRow.height = 6;
        for (let i = 1; i <= ws1.columns.length; i++) {
            const cell = separatorRow.getCell(i);
            cell.fill = fill("FFE2E8F0"); // Clean Slate/Border Gray solid background
            cell.border = {
                top: { style: "thin", color: clr("FFCBD5E1") },
                bottom: { style: "thin", color: clr("FFCBD5E1") }
            };
        }
    });

    // Add Grand Total row for ws1
    const lastRowFormulaIndex = Math.max(3, lastDataRowIndex);
    const totalRow = ws1.addRow([]);
    totalRow.height = 24;
    const totalRowIndex = totalRow.number;

    ws1.mergeCells(totalRowIndex, 1, totalRowIndex, 12);
    const labelCell = totalRow.getCell(1);
    labelCell.value = "GRAND TOTAL";
    labelCell.font = { bold: true, name: "Segoe UI", size: 10 };
    labelCell.alignment = { horizontal: "right", vertical: "middle" };

    const totalRowBorders: Partial<ExcelJS.Borders> = {
        top: { style: "thin", color: clr(C.BORDER) },
        bottom: { style: "double", color: clr(C.NAVY) }, // Classic accounting double line
        left: { style: "thin", color: clr(C.BORDER) },
        right: { style: "thin", color: clr(C.BORDER) },
    };

    // Calculate sum formulas for columns 13 to end
    for (let colIdx = 13; colIdx <= ws1.columns.length; colIdx++) {
        const cell = totalRow.getCell(colIdx);
        const colLetter = ws1.getColumn(colIdx).letter;

        if (colIdx === 15) {
            // Variance (O) = Est. Total (M) - Act. Total (N)
            const estLetter = ws1.getColumn(13).letter;
            const actLetter = ws1.getColumn(14).letter;
            cell.value = { formula: `=${estLetter}${totalRowIndex}-${actLetter}${totalRowIndex}` };
        } else {
            cell.value = { formula: `SUM(${colLetter}3:${colLetter}${lastRowFormulaIndex})` };
        }

        cell.font = { bold: true, name: "Segoe UI", size: 10 };
        cell.fill = fill("FFE2E8F0"); // Premium totals shading
        cell.alignment = { horizontal: "center", vertical: "middle" };
    }

    // Apply borders to all cells in the total row
    for (let colIdx = 1; colIdx <= ws1.columns.length; colIdx++) {
        totalRow.getCell(colIdx).border = totalRowBorders;
    }

    ws1.getRow(1).fill = fill(C.NAVY); ws1.getRow(1).font = { bold: true, color: clr(C.WHITE) };
    ws1.getRow(2).fill = fill(C.SUB_BG); ws1.getRow(2).font = { bold: true };
    ws1.views = [{ state: "frozen", xSplit: 15, ySplit: 2 }];

    // 2. Daily Client Activity (With Detailed Summary Columns) - Placed next to ws1
    const ws8 = wb.addWorksheet("Daily Client Activity");
    const BW = 7, SW = 1;
    ws8.getColumn(6).width = 2; // Spacer F
    ws8.getColumn(9).width = 2; // Spacer I

    // Workforce Section (A-E) - Updated Headers
    ws8.mergeCells(1, 1, 1, 5); const m8h = ws8.getCell(1, 1); m8h.value = "WORKFORCE TIMELINE"; m8h.font = { bold: true, color: clr(C.WHITE) }; m8h.fill = fill(C.NAVY); m8h.alignment = { horizontal: "center", vertical: "middle" };
    ["Day", "Date", "Active Count", "On Leave", "Present Count"].forEach((v, i) => {
        const c = ws8.getCell(2, i + 1); c.value = v; c.font = { bold: true, size: 9 }; c.fill = fill("FFCBD5E1"); c.alignment = { horizontal: "center", vertical: "middle" };
        ws8.getColumn(i + 1).width = i === 1 ? 12 : 10;
    });
    
    // Training Section (G-H) - Matching Screenshot
    ws8.mergeCells(1, 7, 1, 8); const th = ws8.getCell(1, 7); th.value = "TRAINING"; th.font = { bold: true, color: clr(C.WHITE) }; th.fill = fill(C.PURPLE); th.alignment = { horizontal: "center" };
    ws8.getCell(2, 7).value = "Details"; ws8.getCell(2, 8).value = "Hrs";
    [ws8.getCell(2, 7), ws8.getCell(2, 8)].forEach(c => { c.font = { bold: true, size: 9 }; c.fill = fill(C.SUB_BG); c.alignment = { horizontal: "center" }; });
    ws8.getColumn(7).width = 45; ws8.getColumn(8).width = 8;

    let cCol = 10;
    data.clientList.forEach(cl => {
        ws8.mergeCells(1, cCol, 1, cCol + BW - 1); const ch = ws8.getCell(1, cCol); ch.value = `${cl} DAILY METRICS`; ch.font = { bold: true, size: 9, color: clr(C.WHITE) }; ch.fill = fill(C.NAVY2); ch.alignment = { horizontal: "center" };
        ["Assigned", "Delivered", "Continued", "Not Started", "Drafting", "QC", "Total"].forEach((v, i) => {
            const sc = ws8.getCell(2, cCol + i); sc.value = v; sc.font = { size: 9, bold: true }; sc.fill = fill(C.ICE); sc.alignment = { horizontal: "center" };
        });
        cCol += BW + SW;
    });

    // Detailed Summary Columns on the right
    const sIdx = cCol;
    const summaryHeaders = [
        { name: "TOTAL DRAFTING", key: "td", width: 15, color: C.BLUE },
        { name: "TOTAL QC", key: "tq", width: 15, color: C.GREEN },
        { name: "TRAINING HOURS", key: "tr", width: 15, color: C.PURPLE },
        { name: "TOTAL WORK HOURS", key: "twh", width: 18, color: C.NAVY },
        { name: "LEAVE HOURS", key: "tlh", width: 15, color: C.AMBER },
        { name: "GRAND TOTAL", key: "gt", width: 18, color: "FF7C3AED" }
    ];

    summaryHeaders.forEach((h, i) => {
        const col = sIdx + i; ws8.mergeCells(1, col, 2, col); const cell = ws8.getCell(1, col);
        cell.value = h.name; cell.font = { bold: true, color: clr(C.WHITE), size: 10 }; cell.fill = fill(h.color); cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        ws8.getColumn(col).width = h.width;
    });

    data.dailyMatrix.forEach((dm, idx) => {
        const r = idx + 3; const row = ws8.getRow(r);
        row.getCell(1).value = dm.day; row.getCell(2).value = dm.date;
        row.getCell(3).value = dm.headcount; // Active Count
        row.getCell(4).value = dm.leaves;    // On Leave
        row.getCell(5).value = dm.active;    // Present Count
        
        let curC = 10, sumDraft = 0, sumQC = 0;
        data.clientList.forEach(cl => {
            const e = dm.clients[cl];
            if (e) {
                row.getCell(curC).value = e.assigned || ""; row.getCell(curC+1).value = e.delivered || ""; row.getCell(curC+2).value = e.continued || ""; row.getCell(curC+3).value = e.notStarted || "";
                row.getCell(curC+4).value = e.drafting || ""; row.getCell(curC+5).value = e.qc || ""; row.getCell(curC+6).value = e.total || ""; 
                sumDraft += e.drafting || 0; sumQC += e.qc || 0;
            }
            curC += BW + SW;
        });

        const groupedTrain: Record<string, number> = {};
        dm.training.forEach((t) => (groupedTrain[t.client] = (groupedTrain[t.client] || 0) + t.hours));
        const trainDetails = Object.entries(groupedTrain).map(([c, h]) => `${c}: ${h.toFixed(1)}h`).join(", ");
        const trainTotal = +(Object.values(groupedTrain).reduce((a, b) => a + b, 0)).toFixed(1);

        row.getCell(7).value = trainDetails || "";
        row.getCell(8).value = trainTotal || "";
        row.getCell(7).alignment = { wrapText: true, vertical: "middle", horizontal: "left" }; 

        const workH = +(sumDraft + sumQC + trainTotal).toFixed(1);
        const grandH = +(workH + (dm.leaves * 9)).toFixed(1);
        const presentCapacity = dm.active * 9;
        const totalCapacity = dm.headcount * 9;

        row.getCell(sIdx).value = +sumDraft.toFixed(1);
        row.getCell(sIdx + 1).value = +sumQC.toFixed(1);
        row.getCell(sIdx + 2).value = trainTotal || "";
        
        const twhCell = row.getCell(sIdx + 3);
        twhCell.value = workH;
        
        // Heatmap for Total Work Hours vs Present Capacity
        const diff = workH - presentCapacity;
        if (presentCapacity === 0 || workH === 0) {
            twhCell.fill = fill(C.ICE);
            twhCell.font = { bold: true, color: clr(C.NAVY) };
        } else if (diff > 0.5) {
            twhCell.fill = fill(C.RED); twhCell.font = { bold: true, color: clr(C.WHITE) }; // Red
        } else if (Math.abs(diff) <= 0.5) {
            twhCell.fill = fill(C.GREEN); twhCell.font = { bold: true, color: clr(C.WHITE) }; // Green
        } else {
            twhCell.fill = fill(C.AMBER); twhCell.font = { bold: true, color: clr(C.WHITE) }; // Yellow
        }

        row.getCell(sIdx + 4).value = +(dm.leaves * 9).toFixed(1) || "";
        
        const gtCell = row.getCell(sIdx + 5);
        gtCell.value = grandH;
        
        // Heatmap for Grand Total vs Total Capacity (Headcount)
        const gtDiff = grandH - totalCapacity;
        if (totalCapacity === 0 || grandH === 0) {
            gtCell.fill = fill(C.SLATE);
            gtCell.font = { bold: true, color: clr(C.NAVY) };
        } else if (gtDiff > 0.5) {
            gtCell.fill = fill(C.RED); gtCell.font = { bold: true, color: clr(C.WHITE) }; // Red
        } else if (Math.abs(gtDiff) <= 0.5) {
            gtCell.fill = fill(C.GREEN); gtCell.font = { bold: true, color: clr(C.WHITE) }; // Green
        } else {
            gtCell.fill = fill(C.AMBER); gtCell.font = { bold: true, color: clr(C.WHITE) }; // Yellow
        }
    });

    // Add Grand Total row for ws8 (Daily Client Activity)
    const ws8TotalRow = ws8.addRow([]);
    ws8TotalRow.height = 24;
    const ws8TotalRowIndex = ws8TotalRow.number;
    const lastWs8DataRow = data.dailyMatrix.length + 2;

    ws8.mergeCells(ws8TotalRowIndex, 1, ws8TotalRowIndex, 2);
    ws8TotalRow.getCell(1).value = "GRAND TOTAL";
    ws8TotalRow.getCell(1).font = { bold: true, name: "Segoe UI", size: 10 };
    ws8TotalRow.getCell(1).alignment = { horizontal: "right", vertical: "middle" };

    const ws8TotalRowBorders: Partial<ExcelJS.Borders> = {
        top: { style: "thin", color: clr(C.BORDER) },
        bottom: { style: "double", color: clr(C.NAVY) },
        left: { style: "thin", color: clr(C.BORDER) },
        right: { style: "thin", color: clr(C.BORDER) }
    };

    // Calculate averages/sums for workforce metrics
    const col3Letter = ws8.getColumn(3).letter;
    ws8TotalRow.getCell(3).value = { formula: `AVERAGE(${col3Letter}3:${col3Letter}${lastWs8DataRow})` };
    const col4Letter = ws8.getColumn(4).letter;
    ws8TotalRow.getCell(4).value = { formula: `SUM(${col4Letter}3:${col4Letter}${lastWs8DataRow})` };
    const col5Letter = ws8.getColumn(5).letter;
    ws8TotalRow.getCell(5).value = { formula: `AVERAGE(${col5Letter}3:${col5Letter}${lastWs8DataRow})` };

    ws8TotalRow.getCell(7).value = ""; // training details blank
    const col8Letter = ws8.getColumn(8).letter;
    ws8TotalRow.getCell(8).value = { formula: `SUM(${col8Letter}3:${col8Letter}${lastWs8DataRow})` };

    // Loop through clients
    let curCTotal = 10;
    data.clientList.forEach(cl => {
        for (let i = 0; i < 7; i++) {
            const colIdx = curCTotal + i;
            const colLetter = ws8.getColumn(colIdx).letter;
            ws8TotalRow.getCell(colIdx).value = { formula: `SUM(${colLetter}3:${colLetter}${lastWs8DataRow})` };
        }
        curCTotal += BW + SW;
    });

    // Summary columns on the right
    for (let i = 0; i < 6; i++) {
        const colIdx = sIdx + i;
        const colLetter = ws8.getColumn(colIdx).letter;
        ws8TotalRow.getCell(colIdx).value = { formula: `SUM(${colLetter}3:${colLetter}${lastWs8DataRow})` };
    }

    // Apply styling to all cells in ws8 total row
    for (let colIdx = 1; colIdx <= ws8.columns.length; colIdx++) {
        const cell = ws8TotalRow.getCell(colIdx);
        cell.font = { bold: true, name: "Segoe UI", size: 10 };
        cell.fill = fill("FFE2E8F0");
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = ws8TotalRowBorders;
    }

    // Advanced Styling: Conditional Formatting (Data Bars)
    const lastRow = data.dailyMatrix.length + 2;
    [sIdx, sIdx + 1].forEach((colIdx) => {
        const colLetter = ws8.getColumn(colIdx).letter;
        ws8.addConditionalFormatting({
            ref: `${colLetter}3:${colLetter}${lastRow}`,
            rules: [{
                type: "dataBar",
                cfvo: [{ type: "min" }, { type: "max" }],
                color: clr(colIdx === sIdx ? C.BLUE : C.GREEN),
                priority: 1,
            }]
        } as any);
    });

    ws8.views = [{ state: "frozen", xSplit: 5, ySplit: 2 }];

    // 3. Insights Dashboard (Optional)
    if (options.includeInsights) {
        const ws2 = wb.addWorksheet("Insights Dashboard", { views: [{ showGridLines: false }] });
        ws2.getColumn("B").width = 30; ws2.getColumn("C").width = 20; ws2.getColumn("E").width = 30; ws2.getColumn("F").width = 20;
        ws2.mergeCells("B2:F3"); const tt = ws2.getCell("B2"); tt.value = "PROSYNC PRODUCTIVITY DASHBOARD"; tt.font = { size: 18, bold: true, color: clr(C.WHITE) }; tt.fill = fill(C.NAVY); tt.alignment = { horizontal: "center", vertical: "middle" };
        const kpi = (r:string, label:string, val:string, bg:string, fg:string) => {
            ws2.mergeCells(`${r}:${r.replace(/(\d+)/, (n)=>String(+n+2))}`); const c = ws2.getCell(r);
            c.value = `${val}\n${label}`; c.font = { size: 14, bold: true, color: clr(fg) }; c.fill = fill(bg); c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; c.border = thinBorder;
        };
        kpi("B5", "Active Tasks", data.kpi.totalTasks.toString(), C.ICE, C.BLUE); kpi("E5", "Total Hours", data.kpi.totalHours + "h", "FFF0FDF4", C.GREEN);
        kpi("B9", "Completion %", data.kpi.completionRate + "%", C.SLATE, C.NAVY2); kpi("E9", "QC Errors", data.kpi.errors.toString(), "FFFEF2F2", C.RED);
    }

    // 4. Client Summary (Optional)
    if (options.includeClientSummary) {
        const ws3 = wb.addWorksheet("Client Summary");
        ws3.columns = [{ header: "Client Name", key: "name", width: 30 }, { header: "Unique Tasks Worked On", key: "tasks", width: 22 }, { header: "Period Drafting Hours", key: "drafting", width: 20 }, { header: "Period QC Hours", key: "qc", width: 18 }, { header: "Total Productive Hours", key: "total", width: 22 }];
        ws3.getRow(1).font = { bold: true, color: clr(C.WHITE) }; ws3.getRow(1).fill = fill(C.NAVY);
        data.clientSummary.forEach(c => ws3.addRow(c));

        const lastClientRow = ws3.rowCount;
        if (lastClientRow >= 2) {
            const ws3TotalRow = ws3.addRow([]);
            ws3TotalRow.height = 24;
            const ws3TotalRowIndex = ws3TotalRow.number;

            ws3TotalRow.getCell(1).value = "GRAND TOTAL";
            ws3TotalRow.getCell(1).alignment = { horizontal: "right", vertical: "middle" };

            const ws3TotalRowBorders: Partial<ExcelJS.Borders> = {
                top: { style: "thin", color: clr(C.BORDER) },
                bottom: { style: "double", color: clr(C.NAVY) },
                left: { style: "thin", color: clr(C.BORDER) },
                right: { style: "thin", color: clr(C.BORDER) }
            };

            for (let colIdx = 2; colIdx <= 5; colIdx++) {
                const colLetter = ws3.getColumn(colIdx).letter;
                ws3TotalRow.getCell(colIdx).value = { formula: `SUM(${colLetter}2:${colLetter}${lastClientRow})` };
            }

            for (let colIdx = 1; colIdx <= 5; colIdx++) {
                const cell = ws3TotalRow.getCell(colIdx);
                cell.font = { bold: true, name: "Segoe UI", size: 10 };
                cell.fill = fill("FFE2E8F0");
                cell.alignment = { horizontal: "center", vertical: "middle" };
                cell.border = ws3TotalRowBorders;
            }
        }
    }

    // 5. Leave Analysis (Optional)
    if (options.includeLeaveAnalysis) {
        const ws4 = wb.addWorksheet("Leave Analysis");
        ws4.columns = [{ header: "Date", key: "date", width: 15 }, { header: "Employee Name", key: "emp", width: 25 }, { header: "Hours Booked", key: "hours", width: 15 }, { header: "Project / Category", key: "category", width: 25 }];
        ws4.getRow(1).fill = fill(C.NAVY2); ws4.getRow(1).font = { bold: true, color: clr(C.WHITE) };
        data.leaveLogs.forEach(l => ws4.addRow(l));
    }

    // 6. Raw Task Data (Optional)
    if (options.includeRawTaskData) {
        const ws5 = wb.addWorksheet("Raw Task Data");
        ws5.columns = [
            { header: "Task ID", key: "id", width: 25 }, { header: "Project Name", key: "name", width: 35 }, { header: "Client", key: "cl", width: 20 },
            { header: "Status", key: "st", width: 15 }, { header: "Priority", key: "pr", width: 10 }, { header: "Task Type", key: "tt", width: 12 },
            { header: "Assigned Date", key: "ad", width: 15 }, { header: "Due Date", key: "dd", width: 15 }, { header: "Delivery Date", key: "dv", width: 15 },
            { header: "Drafting Hrs (Period)", key: "dh", width: 18 }, { header: "QC Hrs (Period)", key: "qh", width: 15 }, { header: "Total Lifetime Hrs", key: "th", width: 18 },
            { header: "Order Types", key: "ot", width: 20 }, { header: "Coordinator", key: "co", width: 20 }, { header: "Employees Assigned", key: "ea", width: 30 }
        ];
        ws5.getRow(1).fill = fill(C.NAVY); ws5.getRow(1).font = { bold: true, color: clr(C.WHITE) };
        data.tasksToExport.forEach(t => {
            const rawDue = t.revisedDueDate || t.dueDateByClient || t.dueDate;
            ws5.addRow({
                id: t._id.toString(), name: t.project?.projectName, cl: t.project?.clientName, st: t.draftingStatus, pr: t.priority, tt: t.taskType,
                ad: t.assignedDate ? moment(t.assignedDate).format("YYYY-MM-DD") : "", dd: rawDue ? moment(rawDue).format("YYYY-MM-DD") : "", dv: t.taskDeliveryDate ? moment(t.taskDeliveryDate).format("YYYY-MM-DD") : "",
                dh: t.periodDrafting, qh: t.periodQc, th: +(t.totalDraftingHours + t.totalQcHours || 0).toFixed(1), ot: fmtOrder(t.orderType), co: t.coordinatorId?.fullName, ea: (t.employee || []).map((e:any)=>e.name).join(", ")
            });
        });
    }

    // 7. Employee Hours Details (Optional)
    if (options.includeEmployeeHours) {
        const ws6 = wb.addWorksheet("Employee Hours Details");
        ws6.columns = [{ header: "Date", key: "date", width: 15 }, { header: "Employee Name", key: "emp", width: 25 }, { header: "Role", key: "role", width: 20 }, { header: "Project Name", key: "project", width: 35 }, { header: "Client", key: "client", width: 20 }, { header: "Drafting Hours", key: "drafting", width: 15 }, { header: "QC Hours", key: "qc", width: 12 }];
        ws6.getRow(1).fill = fill(C.NAVY2); ws6.getRow(1).font = { bold: true, color: clr(C.WHITE) };
        data.employeeLogs.forEach(l => {
            const row = ws6.addRow(l);
            if (l.isLeaveWork) {
                row.eachCell((cell) => { cell.fill = fill("FFFFF7ED"); cell.font = { color: clr("FFC2410C"), bold: true }; }); // Orange Tint
            } else if (l.isWeekend) {
                row.eachCell((cell) => { cell.fill = fill("FFF0F9FF"); cell.font = { color: clr("FF0369A1") }; }); // Blue Tint
            }
        });
    }

    // 8. QC Error Reports (Optional)
    if (options.includeQcErrorReports) {
        const ws7 = wb.addWorksheet("QC Error Reports");
        ws7.columns = [{ header: "Date Flagged", key: "date", width: 20 }, { header: "Project Name", key: "project", width: 30 }, { header: "Client", key: "client", width: 20 }, { header: "Error Committer", key: "emp", width: 20 }, { header: "Assigned By (QC)", key: "qc", width: 20 }, { header: "Error Category", key: "cat", width: 20 }, { header: "Error Type / Description", key: "type", width: 35 }, { header: "Rectification Notes", key: "note", width: 30 }];
        ws7.getRow(1).fill = fill(C.NAVY); ws7.getRow(1).font = { bold: true, color: clr(C.WHITE) };
        data.errorLogs.forEach(l => ws7.addRow(l));
    }

    // 9. Schedule Timelines (Optional)
    if (options.includeScheduleTimelines) {
        const ws9 = wb.addWorksheet("Schedule Timelines");
        ws9.columns = [{ header: "Project Name", key: "name", width: 35 }, { header: "Status", key: "st", width: 15 }, { header: "Assigned Date", key: "ad", width: 15 }, { header: "Client Due Date", key: "dd", width: 15 }, { header: "Actual Delivery", key: "dv", width: 15 }, { header: "Variance (Days)", key: "var", width: 15 }, { header: "On Time?", key: "ot", width: 12 }];
        ws9.getRow(1).fill = fill(C.NAVY2); ws9.getRow(1).font = { bold: true, color: clr(C.WHITE) };
        data.tasksToExport.forEach(t => {
            const rawDue = t.dueDateByClient || t.dueDate;
            const d1 = rawDue ? moment(rawDue) : null; const d2 = t.taskDeliveryDate ? moment(t.taskDeliveryDate) : null;
            let v = 0, ot = "N/A"; if (d1 && d2) { v = d2.diff(d1, "days"); ot = v <= 0 ? "Yes" : "No"; }
            ws9.addRow({ name: t.project?.projectName, st: t.draftingStatus, ad: t.assignedDate ? moment(t.assignedDate).format("YYYY-MM-DD") : "", dd: d1 ? d1.format("YYYY-MM-DD") : "", dv: d2 ? d2.format("YYYY-MM-DD") : "", var: v, ot });
        });

        // ── Delivery Performance Statistics Sheet ──
        const wsDP = wb.addWorksheet("Delivery Performance");
        wsDP.getColumn("A").width = 40;
        wsDP.getColumn("B").width = 15;
        wsDP.getColumn("C").width = 15;

        // Statistics calculation
        let earlyCount = 0;
        let onTimeCount = 0;
        let lateCount = 0;
        let noDueDateCount = 0;

        const lateTasksList: any[] = [];

        data.tasksToExport.forEach(t => {
            const isCompleted = (t.draftingStatus || "").toLowerCase() === "completed" || (t.draftingStatus || "").toLowerCase() === "delivered" || !!t.isTaskDelivered;
            if (!isCompleted) return;

            const rawDue = t.dueDateByClient || t.dueDate;
            if (!rawDue) {
                noDueDateCount++;
            } else {
                const rawComp = t.completedAt || t.taskDeliveryDate || t.updatedAt;
                const dueStr = moment.tz(rawDue, IST).format("YYYY-MM-DD");
                const compStr = moment.tz(rawComp, IST).format("YYYY-MM-DD");

                if (compStr < dueStr) {
                    earlyCount++;
                } else if (compStr === dueStr) {
                    onTimeCount++;
                } else {
                    lateCount++;
                    const diffDays = moment.tz(rawComp, IST).diff(moment.tz(rawDue, IST), 'days');
                    lateTasksList.push({
                        pn: t.project?.projectNumber || "N/A",
                        jn: t.project?.projectName || "N/A",
                        cn: t.project?.clientName || "N/A",
                        dd: moment(rawDue).format("YYYY-MM-DD"),
                        comp: moment(rawComp).format("YYYY-MM-DD"),
                        daysLate: diffDays > 0 ? diffDays : 0
                    });
                }
            }
        });

        // Summary Title
        wsDP.mergeCells("A1:C1");
        const titleCell = wsDP.getCell("A1");
        titleCell.value = "DELIVERY PERFORMANCE STATISTICS";
        titleCell.font = { name: "Segoe UI", size: 12, bold: true, color: clr(C.WHITE) };
        titleCell.fill = fill(C.NAVY);
        titleCell.alignment = { horizontal: "center", vertical: "middle" };
        wsDP.getRow(1).height = 30;

        // Summary Headers
        wsDP.getRow(2).values = ["Performance Metric", "Task Count", "Percentage"];
        wsDP.getRow(2).font = { bold: true, name: "Segoe UI", size: 10 };
        wsDP.getRow(2).fill = fill(C.SUB_BG);
        wsDP.getRow(2).height = 20;

        // Add summary rows
        wsDP.addRow(["Completed Early (Before Due Date)", earlyCount, { formula: "=IF(B7=0, 0, B3/B7)" }]);
        wsDP.addRow(["Completed On Time", onTimeCount, { formula: "=IF(B7=0, 0, B4/B7)" }]);
        wsDP.addRow(["Completed Late", lateCount, { formula: "=IF(B7=0, 0, B5/B7)" }]);
        wsDP.addRow(["Completed (No Due Date)", noDueDateCount, { formula: "=IF(B7=0, 0, B6/B7)" }]);

        // Total row
        const totalRow = wsDP.addRow(["Total Completed Tasks", { formula: "=SUM(B3:B6)" }, { formula: "=SUM(C3:C6)" }]);
        totalRow.font = { bold: true, name: "Segoe UI", size: 10 };
        totalRow.height = 24;

        // Apply number formatting to percentage column
        for (let r = 3; r <= 7; r++) {
            wsDP.getCell(`C${r}`).numFmt = "0.0%";
        }

        // Apply borders and center alignment to summary table
        for (let r = 1; r <= 7; r++) {
            const rowObj = wsDP.getRow(r);
            rowObj.eachCell({ includeEmpty: true }, (cell) => {
                cell.border = thinBorder;
                cell.alignment = { horizontal: "center", vertical: "middle" };
            });
        }
        wsDP.getCell("A7").alignment = { horizontal: "right", vertical: "middle" };
        wsDP.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };

        // Double border for total row bottom
        for (let col = 1; col <= 3; col++) {
            const cell = totalRow.getCell(col);
            cell.fill = fill("FFE2E8F0");
            cell.border = {
                top: { style: "thin", color: clr(C.BORDER) },
                bottom: { style: "double", color: clr(C.NAVY) },
                left: { style: "thin", color: clr(C.BORDER) },
                right: { style: "thin", color: clr(C.BORDER) }
            };
        }

        // Detailed Late Tasks List (only if there are late tasks)
        wsDP.addRow([]); // Blank spacer row 8

        wsDP.mergeCells("A9:F9");
        const listTitle = wsDP.getCell("A9");
        listTitle.value = "LATE COMPLETED COMPONENT DETAILS";
        listTitle.font = { name: "Segoe UI", size: 11, bold: true, color: clr(C.WHITE) };
        listTitle.fill = fill(C.RED);
        listTitle.alignment = { horizontal: "center", vertical: "middle" };
        wsDP.getRow(9).height = 25;

        wsDP.getRow(10).values = ["Project Number", "Project Name", "Client Name", "Due Date", "Completed Date", "Days Late"];
        wsDP.getRow(10).font = { bold: true, name: "Segoe UI", size: 10 };
        wsDP.getRow(10).fill = fill(C.SUB_BG);
        wsDP.getRow(10).height = 20;

        wsDP.getColumn("D").width = 15;
        wsDP.getColumn("E").width = 15;
        wsDP.getColumn("F").width = 15;

        if (lateTasksList.length === 0) {
            wsDP.mergeCells("A11:F11");
            const emptyCell = wsDP.getCell("A11");
            emptyCell.value = "No late completed tasks found in this period.";
            emptyCell.font = { italic: true, name: "Segoe UI", size: 10 };
            wsDP.getRow(11).height = 20;
            wsDP.getRow(11).eachCell((cell) => {
                cell.border = thinBorder;
                cell.alignment = { horizontal: "center", vertical: "middle" };
            });
        } else {
            lateTasksList.forEach(item => {
                const addedRow = wsDP.addRow([item.pn, item.jn, item.cn, item.dd, item.comp, item.daysLate]);
                addedRow.height = 20;
                addedRow.eachCell((cell, colIdx) => {
                    cell.border = thinBorder;
                    cell.alignment = { horizontal: "center", vertical: "middle" };
                    if (colIdx === 6) {
                        cell.font = { bold: true, color: clr(C.RED) };
                        cell.fill = fill("FFFEE2E2"); // Light red highlight
                    }
                });
            });
        }
    }

    // Final global styling (Zebra, Borders, Center Alignment)
    wb.worksheets.forEach(ws => {
        if (ws.name === "Delivery Performance") return; // Skip global loop to keep custom styles
        ws.eachRow((row, i) => {
            if (row.height === 6) return; // Skip separator rows to preserve custom height, fill, and borders
            if (row.getCell(1).value === "GRAND TOTAL") return; // Skip total row to preserve custom styling and borders
            row.eachCell({ includeEmpty: true }, (cell) => {
                cell.border = thinBorder;
                if (!cell.alignment) cell.alignment = { horizontal: "center", vertical: "middle" };
                // Apply zebra stripe ONLY if cell has no manual fill set
                const hasFill = cell.fill && (cell.fill as any).fgColor?.argb;
                if (i > 2 && i % 2 === 0 && !hasFill) cell.fill = fill(C.SLATE);
            });
        });
    });

    // Re-apply special formatting that might have been overwritten by global loop
    ws8.eachRow((row, i) => {
        if (i > 2) row.getCell(7).alignment = { wrapText: true, vertical: "middle", horizontal: "left" };
    });

    const buffer = await wb.xlsx.writeBuffer();
    return buffer as ExcelJS.Buffer;
}
