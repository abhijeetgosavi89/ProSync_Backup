/**
 * Monthly biometric attendance report — HR's "Design Team - <Month>.xlsx" layout, filled from ProSync.
 *
 * Sheet layout (same as the template):
 *   A  initials (hidden) · B name
 *   per working day: InTime / OutTime pair (hidden), date merged over the pair in row 1
 *   Average In Time · Average Out Time · Avg. Working Hours · No. of Late Marks · % of Late Marks · Leaves
 *   per working day: leave flag (hidden) — 1 full day, 0.5 half day
 * Every summary cell is a live Excel formula, so HR can correct a punch and the totals follow.
 */
import moment from "moment-timezone";
import ExcelJS from "exceljs";
import AttendanceRecord from "../../models/attendanceModel/attendanceRecord.model";
import AttendanceSettings from "../../models/attendanceSettingsModel/attendanceSettings.model";
import Employee from "../../models/employeeModel/employee.model";
import Leave from "../../models/leaveModel/leaveModel";
import SpecialHoliday from "../../models/specialHolidayModel/specialHolidayModel";
import { TZ, planDays, leaveValue, inOut, col, rowFormulas, lateFromTime, PlannedDay, DayStat } from "./monthlyReportLogic";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const OFF_STATUSES = new Set(["weekend", "holiday", "wo_work", "holiday_work"]);
const MAX_DAYS = 62;

export class ReportInputError extends Error { }

function checkRange(from: string, to: string) {
    if (!YMD.test(from || "") || !YMD.test(to || "")) throw new ReportInputError("from and to must be YYYY-MM-DD");
    if (to < from) throw new ReportInputError("'to' is before 'from'");
    const days = moment.tz(to, TZ).diff(moment.tz(from, TZ), "days") + 1;
    if (days > MAX_DAYS) throw new ReportInputError(`At most ${MAX_DAYS} days per report`);
}

const fullName = (e: any) => [e.firstName, e.lastName].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

/** Everything the report needs for a period, read-only. */
async function load(from: string, to: string, departments: string[] = []) {
    checkRange(from, to);
    const start = moment.tz(from, TZ).startOf("day").toDate();
    const end = moment.tz(to, TZ).endOf("day").toDate();
    const depts = (departments || []).map((d) => String(d).trim()).filter(Boolean);

    const empQuery: any = { isDeleted: { $ne: true } };
    if (depts.length) empQuery.department = { $in: depts };
    const employees: any[] = await Employee.find(empQuery)
        .select("firstName lastName initials department biometricId employmentStatus dateOfJoining userRole")
        .lean();
    const empIds = employees.map((e) => e._id);

    const [records, leaves, holidayDocs, settings] = await Promise.all([
        AttendanceRecord.find({ employeeId: { $in: empIds }, date: { $gte: start, $lte: end } })
            .select("employeeId date firstPunch lastPunch totalPunches status").lean(),
        Leave.find({ employeeId: { $in: empIds }, status: "Approved", isDeleted: { $ne: true }, from: { $lte: end }, to: { $gte: start } })
            .select("employeeId from to durationType").lean(),
        SpecialHoliday.find({ isDeleted: false }).select("name date isRecurring").lean(),
        AttendanceSettings.findOne().select("shift").lean(),
    ]);

    // Holidays in range (recurring ones on this year's date).
    const holidays: { date: string; name: string }[] = [];
    const years = new Set([from.slice(0, 4), to.slice(0, 4)]);
    for (const h of holidayDocs as any[]) {
        const m = moment.tz(h.date, TZ);
        const dates = h.isRecurring ? [...years].map((y) => m.clone().year(Number(y)).format("YYYY-MM-DD")) : [m.format("YYYY-MM-DD")];
        for (const d of dates) if (d >= from && d <= to) holidays.push({ date: d, name: h.name });
    }

    const recByEmp = new Map<string, Map<string, any>>();
    const stats = new Map<string, DayStat & { who: Set<string> }>();
    for (const r of records as any[]) {
        const id = String(r.employeeId);
        const date = moment.tz(r.date, TZ).format("YYYY-MM-DD");
        if (!recByEmp.has(id)) recByEmp.set(id, new Map());
        recByEmp.get(id)!.set(date, r);
        const s = stats.get(date) || { date, punched: 0, off: 0, records: 0, who: new Set<string>() };
        s.records++;
        if (OFF_STATUSES.has(r.status)) s.off++;
        if (r.firstPunch && !s.who.has(id)) { s.who.add(id); s.punched++; }
        stats.set(date, s);
    }
    const leavesByEmp = new Map<string, any[]>();
    for (const l of leaves as any[]) {
        const id = String(l.employeeId);
        if (!leavesByEmp.has(id)) leavesByEmp.set(id, []);
        leavesByEmp.get(id)!.push(l);
    }

    // People on the sheet: current staff, plus anyone who left but has punches or leave in the period.
    const people = employees
        .filter((e) => e.employmentStatus !== "exited" || recByEmp.has(String(e._id)) || leavesByEmp.has(String(e._id)))
        .filter((e) => !e.dateOfJoining || moment.tz(e.dateOfJoining, TZ).format("YYYY-MM-DD") <= to)
        .sort((a, b) => fullName(a).localeCompare(fullName(b), "en", { sensitivity: "base" }));

    const shift: any = (settings as any)?.shift || {};
    return { from, to, depts, people, recByEmp, leavesByEmp, holidays, stats: [...stats.values()], shift };
}

/** Suggested day columns (HR can change them before downloading). */
export async function getReportDays(from: string, to: string, departments: string[] = []) {
    const d = await load(from, to, departments);
    const days = planDays({ from, to, stats: d.stats, holidays: d.holidays, headcount: d.people.length });
    return { days, headcount: d.people.length, departments: d.depts };
}

export interface SheetRow { initials: string; name: string; cells: (number | null)[]; leaves: number[] }

/** Rows for the chosen days: [in, out] per day and a leave flag per day. */
export function buildRows(people: any[], days: string[], recByEmp: Map<string, Map<string, any>>, leavesByEmp: Map<string, any[]>): SheetRow[] {
    return people.map((e) => {
        const id = String(e._id);
        const recs = recByEmp.get(id) || new Map();
        const lv = leavesByEmp.get(id) || [];
        const cells: (number | null)[] = [];
        const leaves: number[] = [];
        for (const date of days) {
            const rec = recs.get(date);
            const io = inOut(rec);
            cells.push(io.in, io.out);
            let v = leaveValue(lv, date);
            // Marked "on leave" by attendance without an approved leave record → full day.
            if (!v && rec?.status === "on_leave" && !rec.firstPunch) v = 1;
            leaves.push(v);
        }
        return { initials: String(e.initials || "").toUpperCase(), name: fullName(e), cells, leaves };
    });
}

const FONT = { name: "Aptos Narrow", size: 11 };
const CENTER: Partial<ExcelJS.Alignment> = { horizontal: "center", vertical: "middle" };
const HEAD: Partial<ExcelJS.Alignment> = { horizontal: "center", vertical: "middle", wrapText: true };

/** The workbook, in the template's layout and styling. */
export function buildWorkbook(opts: { title: string; days: string[]; rows: SheetRow[]; shiftStart?: string; graceMinutes?: number; shiftMinutes?: number }) {
    const { days, rows } = opts;
    const n = days.length;
    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync";
    wb.created = new Date();
    const ws = wb.addWorksheet(opts.title.slice(0, 31).replace(/[\\/?*[\]:]/g, "-") || "Attendance", {
        views: [{ state: "frozen", xSplit: 2, ySplit: 2, topLeftCell: "C3", zoomScale: 80 }],
        properties: { defaultRowHeight: 14.4 },
    });

    const FIRST = 3;                       // C
    const LAST = FIRST + 2 * n - 1;        // last OutTime
    const S = LAST + 1;                    // first summary column
    const L0 = S + 6;                      // first leave flag
    const L1 = L0 + Math.max(n, 1) - 1;
    const c = { first: col(FIRST), last: col(Math.max(LAST, FIRST + 1)), inAvg: col(S), outAvg: col(S + 1), hours: col(S + 2), late: col(S + 3), pct: col(S + 4), leaves: col(S + 5), leaveFirst: col(L0), leaveLast: col(L1) };

    // Column widths and hidden columns (as in the template).
    ws.getColumn(1).width = 8.89; ws.getColumn(1).hidden = true;
    ws.getColumn(2).width = 22;
    for (let i = 0; i < n; i++) {
        const a = ws.getColumn(FIRST + 2 * i), b = ws.getColumn(FIRST + 2 * i + 1);
        a.width = 9.55; b.width = 8.22; a.hidden = true; b.hidden = true;
    }
    [10.55, 10, 13.66, 10.1, 8.89, 8.89].forEach((w, k) => { ws.getColumn(S + k).width = w; });
    for (let i = 0; i < n; i++) { const x = ws.getColumn(L0 + i); x.width = 10; x.hidden = true; }

    // Header rows.
    const r1 = ws.getRow(1), r2 = ws.getRow(2);
    r1.getCell(1).value = "Team";
    ws.mergeCells(1, 1, 2, 1);
    days.forEach((d, i) => {
        const [y, m, dd] = d.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, dd));
        const a = FIRST + 2 * i;
        r1.getCell(a).value = dt;
        ws.mergeCells(1, a, 1, a + 1);
        r2.getCell(a).value = "InTime";
        r2.getCell(a + 1).value = "OutTime";
        r1.getCell(L0 + i).value = dt;
    });
    ["Average In Time", "Average Out Time", "Avg. Working Hours", "No. of Late Marks", "% of Late Marks", "Leaves"].forEach((t, k) => {
        r1.getCell(S + k).value = t;
        ws.mergeCells(1, S + k, 2, S + k);
    });
    for (const row of [r1, r2]) {
        row.eachCell({ includeEmpty: true }, (cell, cn) => {
            cell.font = { ...FONT };
            cell.alignment = CENTER;
            if ((cn >= FIRST && cn <= LAST) || cn >= L0) { if (row.number === 1) cell.numFmt = "d-mmm-yy"; }
        });
    }
    for (const cn of [1, ...Array.from({ length: 6 }, (_, k) => S + k)]) {
        const cell = r1.getCell(cn);
        cell.font = { ...FONT, bold: true };
        cell.alignment = HEAD;
    }

    // Data rows.
    const lateFrom = lateFromTime(opts.shiftStart || "08:45", opts.graceMinutes || 0);
    const lateTo = "TIME(11,59,0)";
    rows.forEach((p, idx) => {
        const r = 3 + idx;
        const row = ws.getRow(r);
        row.height = 15;
        row.getCell(1).value = p.initials || null;
        row.getCell(2).value = p.name;
        p.cells.forEach((v, k) => {
            const cell = row.getCell(FIRST + k);
            if (v != null) cell.value = v;
            cell.numFmt = "h:mm:ss";
        });
        if (n) {
            const f = rowFormulas(r, { first: c.first, last: c.last, inAvg: c.inAvg, outAvg: c.outAvg, late: c.late, leaveFirst: c.leaveFirst, leaveLast: c.leaveLast, lateFrom, lateTo });
            row.getCell(S).value = { formula: f.avgIn } as any;
            row.getCell(S + 1).value = { formula: f.avgOut } as any;
            row.getCell(S + 2).value = { formula: f.workHours } as any;
            row.getCell(S + 3).value = { formula: f.lateMarks } as any;
            row.getCell(S + 4).value = { formula: f.latePct } as any;
            row.getCell(S + 5).value = { formula: f.leaves } as any;
        }
        row.getCell(S).numFmt = "h:mm";
        row.getCell(S + 1).numFmt = "h:mm";
        row.getCell(S + 2).numFmt = "h:mm";
        row.getCell(S + 3).numFmt = "General";
        row.getCell(S + 4).numFmt = "0";
        row.getCell(S + 5).numFmt = "General";
        p.leaves.forEach((v, k) => { if (v) row.getCell(L0 + k).value = v; });
        for (let cn = 1; cn <= L1; cn++) {
            const cell = row.getCell(cn);
            cell.font = { ...FONT };
            cell.alignment = CENTER;
        }
    });

    // Conditional formatting (template rules).
    const lastRow = Math.max(3, 2 + rows.length);
    const yellow = { type: "pattern", pattern: "solid", bgColor: { argb: "FFFFFF00" } } as any;
    const red = { type: "pattern", pattern: "solid", bgColor: { argb: "FFFF0000" } } as any;
    if (n) {
        ws.addConditionalFormatting({
            ref: `${c.first}3:${c.last}${lastRow}`,
            rules: [{ type: "expression", priority: 1, formulae: [`LEN(TRIM(${c.first}3))=0`], style: { fill: yellow } } as any],
        });
    }
    const minHours = (opts.shiftMinutes || 570) / 1440;
    ws.addConditionalFormatting({
        ref: `${c.hours}3:${c.hours}${lastRow}`,
        rules: [{ type: "expression", priority: 2, formulae: [`AND(ISNUMBER(${c.hours}3),${c.hours}3<${minHours})`], style: { fill: red } } as any],
    });
    ws.addConditionalFormatting({
        ref: `${c.pct}3:${c.pct}${lastRow}`,
        rules: [{ type: "cellIs", operator: "greaterThan", priority: 3, formulae: ["60"], style: { fill: red } } as any],
    });

    return wb;
}

/** "Design Team - November 2026" style title. */
export function reportTitle(from: string, to: string, depts: string[]) {
    const team = depts.length === 1 ? depts[0] : depts.length ? "Selected Teams" : "All Teams";
    const a = moment.tz(from, TZ), b = moment.tz(to, TZ);
    const whole = a.date() === 1 && b.isSame(b.clone().endOf("month"), "day") && a.isSame(b, "month");
    const period = whole ? a.format("MMMM YYYY") : `${a.format("D MMM")} - ${b.format("D MMM YYYY")}`;
    return `${team} - ${period}`;
}

/** Builds the .xlsx for the chosen days (or the suggested days when none are given). */
export async function generateMonthlyReport(input: { from: string; to: string; departments?: string[]; days?: string[] }) {
    const d = await load(input.from, input.to, input.departments || []);
    let days: string[];
    if (Array.isArray(input.days) && input.days.length) {
        days = [...new Set(input.days.map(String))].filter((x) => YMD.test(x) && x >= d.from && x <= d.to).sort();
        if (!days.length) throw new ReportInputError("None of the chosen days are inside the period");
    } else {
        days = planDays({ from: d.from, to: d.to, stats: d.stats, holidays: d.holidays, headcount: d.people.length }).filter((x) => x.selected).map((x) => x.date);
    }
    const rows = buildRows(d.people, days, d.recByEmp, d.leavesByEmp);
    const title = reportTitle(d.from, d.to, d.depts);
    const wb = buildWorkbook({
        title: d.depts.length === 1 ? d.depts[0] : "Attendance",
        days, rows,
        shiftStart: d.shift.startTime || "08:45",
        graceMinutes: d.shift.graceMinutes || 0,
        shiftMinutes: d.shift.durationMinutes || 570,
    });
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return { buffer, fileName: `${title}.xlsx`, days, people: rows.length };
}

export type { PlannedDay };
