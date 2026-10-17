import ExcelJS from "exceljs";
import moment from "moment-timezone";
import { METRICS, SCORE_FORMULA } from "./employeeQuality";

/**
 * Quality Hub → Employees: Excel workbook for selected employees.
 * Summary · Comparison · Tasks · Errors · Mix · Weekly · Definitions
 */

const IST = "Asia/Kolkata";
const BRAND = "FF4F46E5";
const border: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFE5E7EB" } }, left: { style: "thin", color: { argb: "FFE5E7EB" } },
    bottom: { style: "thin", color: { argb: "FFE5E7EB" } }, right: { style: "thin", color: { argb: "FFE5E7EB" } },
};
const d = (v: any) => (v ? moment.tz(v, IST).format("DD MMM YYYY") : "");
const head = (row: ExcelJS.Row) => {
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.alignment = { vertical: "middle", wrapText: true };
    row.height = 30;
    row.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } }; c.border = border; });
};
const GOOD = "FFD1FAE5", BAD = "FFFEE2E2";
const fmtVal = (v: any, unit?: string) => (v === null || v === undefined ? "—" : unit === "%" ? `${v}%` : v);
/** + is good or bad depending on the metric's direction. */
function deltaCell(cell: ExcelJS.Cell, delta: number | null, better: "high" | "low") {
    if (delta === null || delta === undefined || !Number.isFinite(delta)) { cell.value = "—"; return; }
    cell.value = Math.round(delta * 10) / 10;
    cell.numFmt = "+0.0;-0.0;0";
    if (delta === 0) return;
    const good = better === "high" ? delta > 0 : delta < 0;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: good ? GOOD : BAD } };
}

export function buildEmployeeQualityWorkbook(report: any, opts: { generatedBy?: string; compareTeam?: boolean; comparePrevious?: boolean }) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync";
    wb.created = new Date();
    const people: any[] = report.employees || [];
    const team = report.team || {};
    const prevTeam = report.previousTeam;
    const period = `${d(report.range.from)} – ${d(report.range.to)}`;
    const prevPeriod = report.previousRange ? `${d(report.previousRange.from)} – ${d(report.previousRange.to)}` : null;

    // ── 1. Summary ──
    const sum = wb.addWorksheet("Summary");
    sum.columns = [{ width: 34 }, { width: 18 }, { width: 18 }, { width: 18 }];
    const t = sum.addRow(["Employee Quality Report"]);
    t.font = { bold: true, size: 16, color: { argb: "FF1E3A8A" } };
    sum.addRow([`Period: ${period}${prevPeriod ? `   ·   compared with ${prevPeriod}` : ""}`]);
    sum.addRow([`Employees: ${people.map((p) => p.name).join(", ")}`]).alignment = { wrapText: true };
    sum.addRow([`Generated ${moment.tz(IST).format("DD MMM YYYY HH:mm")}${opts.generatedBy ? ` by ${opts.generatedBy}` : ""} · Work logged inside the period · Team = ${team.count || 0} people with work in the period`]).font = { italic: true, color: { argb: "FF6B7280" } };
    sum.addRow([]);
    const kh = sum.addRow(["Team (average per person)", "This period", prevPeriod ? "Previous period" : "", prevPeriod ? "Change" : ""]);
    head(kh);
    for (const m of METRICS) {
        const r = sum.addRow([m.label, fmtVal(team[m.key], m.unit), prevTeam ? fmtVal(prevTeam[m.key], m.unit) : "", ""]);
        if (prevTeam && typeof team[m.key] === "number" && typeof prevTeam[m.key] === "number") deltaCell(r.getCell(4), team[m.key] - prevTeam[m.key], m.better);
        r.eachCell((c) => (c.border = border));
    }

    // ── 2. Comparison ──
    const cmp = wb.addWorksheet("Comparison", { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });
    const cols: any[] = [{ header: "Employee", key: "name", width: 24 }, { header: "Designation", key: "desig", width: 20 }];
    for (const m of METRICS) {
        cols.push({ header: `${m.label}${m.unit ? ` (${m.unit})` : ""}`, key: m.key, width: 12 });
        if (people.length > 1) cols.push({ header: "Rank", key: `${m.key}_rank`, width: 7 });
        if (opts.compareTeam !== false) cols.push({ header: "± team", key: `${m.key}_team`, width: 9 });
        if (opts.comparePrevious && report.previousRange) cols.push({ header: "± prev", key: `${m.key}_prev`, width: 9 });
    }
    cmp.columns = cols;
    head(cmp.getRow(1));
    const best: Record<string, number> = {};
    for (const m of METRICS) {
        const vals = people.map((p) => p[m.key]).filter((v) => typeof v === "number");
        if (vals.length) best[m.key as string] = m.better === "high" ? Math.max(...vals) : Math.min(...vals);
    }
    for (const p of [...people].sort((a, b) => (b.score || 0) - (a.score || 0))) {
        const row: any = { name: p.name, desig: p.designation || "" };
        for (const m of METRICS) { row[m.key] = p[m.key] ?? "—"; if (people.length > 1) row[`${m.key}_rank`] = p.ranks?.[m.key] ?? "—"; }
        const r = cmp.addRow(row);
        for (const m of METRICS) {
            const v = p[m.key];
            if (opts.compareTeam !== false) deltaCell(r.getCell(`${m.key}_team`), typeof v === "number" && typeof team[m.key] === "number" ? v - team[m.key] : null, m.better);
            if (opts.comparePrevious && report.previousRange) deltaCell(r.getCell(`${m.key}_prev`), typeof v === "number" && typeof p.previous?.[m.key] === "number" ? v - p.previous[m.key] : null, m.better);
            if (people.length > 1 && v === best[m.key as string]) r.getCell(m.key as string).font = { bold: true, color: { argb: "FF047857" } };
        }
        r.eachCell((c) => (c.border = border));
    }
    const tr: any = { name: "Team average", desig: `${team.count || 0} people` };
    for (const m of METRICS) tr[m.key] = team[m.key] ?? "—";
    const teamRow = cmp.addRow(tr);
    teamRow.font = { italic: true, bold: true };
    teamRow.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } }; c.border = border; });
    cmp.addRow([]);
    cmp.addRow(["Green = better, red = worse (for errors and hours per task, lower is better). Bold = best among the selected employees."]).font = { italic: true, color: { argb: "FF6B7280" } };

    // ── 3. Tasks ──
    const ts = wb.addWorksheet("Tasks", { views: [{ state: "frozen", ySplit: 1 }] });
    ts.columns = [
        { header: "Employee", key: "e", width: 22 }, { header: "Project", key: "p", width: 34 }, { header: "Number", key: "n", width: 14 }, { header: "Client", key: "c", width: 18 },
        { header: "Role", key: "r", width: 18 }, { header: "Difficulty", key: "df", width: 11 }, { header: "Status", key: "s", width: 13 },
        { header: "Drafting h", key: "h", width: 11 }, { header: "QC h", key: "q", width: 9 }, { header: "Errors", key: "er", width: 8 },
        { header: "Due", key: "du", width: 13 }, { header: "Delivered", key: "dl", width: 13 }, { header: "On time", key: "ot", width: 9 },
    ];
    head(ts.getRow(1));
    for (const p of people) for (const x of p.tasks || []) {
        const r = ts.addRow({ e: p.name, p: x.projectName, n: x.projectNumber, c: x.clientName, r: x.role, df: x.difficulty, s: x.status, h: x.draftingHours, q: x.qcHours, er: x.errors, du: d(x.due), dl: d(x.delivered), ot: x.onTime === null ? "" : x.onTime ? "Yes" : "No" });
        if (x.errors) r.getCell("er").fill = { type: "pattern", pattern: "solid", fgColor: { argb: BAD } };
        if (x.onTime === false) r.getCell("ot").fill = { type: "pattern", pattern: "solid", fgColor: { argb: BAD } };
        r.eachCell((c) => (c.border = border));
    }
    if (ts.rowCount > 1) ts.autoFilter = { from: "A1", to: "M1" };

    // ── 4. Errors ──
    const es = wb.addWorksheet("Errors", { views: [{ state: "frozen", ySplit: 1 }] });
    es.columns = [
        { header: "Employee", key: "e", width: 22 }, { header: "Project", key: "p", width: 34 }, { header: "Number", key: "n", width: 14 }, { header: "Client", key: "c", width: 18 },
        { header: "Error code", key: "code", width: 12 }, { header: "Error", key: "name", width: 36 }, { header: "Category", key: "cat", width: 18 },
        { header: "Added on", key: "at", width: 13 }, { header: "Rectified", key: "rf", width: 10 }, { header: "Verified", key: "vf", width: 10 },
    ];
    head(es.getRow(1));
    for (const p of people) for (const x of p.errorList || []) {
        es.addRow({ e: p.name, p: x.projectName, n: x.projectNumber, c: x.clientName, code: x.code, name: x.name, cat: x.category, at: d(x.addedAt), rf: x.rectified ? "Yes" : "No", vf: x.verified ? "Yes" : "No" }).eachCell((c) => (c.border = border));
    }
    if (es.rowCount > 1) es.autoFilter = { from: "A1", to: "J1" };

    // ── 5. Mix ──
    const mx = wb.addWorksheet("Mix");
    mx.columns = [{ width: 24 }, { width: 14 }, { width: 28 }, { width: 10 }, { width: 10 }];
    for (const p of people) {
        const h = mx.addRow([p.name, "", "", "", ""]);
        h.font = { bold: true, color: { argb: "FF1E3A8A" } };
        const rh = mx.addRow(["", "Type", "Name", "Tasks", "Hours"]); rh.font = { bold: true };
        for (const x of p.roles || []) mx.addRow(["", "Role", x.role, x.count, x.hours]);
        for (const [k, v] of Object.entries(p.difficulty || {})) mx.addRow(["", "Difficulty", k, v, ""]);
        for (const x of (p.clients || []).slice(0, 10)) mx.addRow(["", "Client", x.name, x.count, x.hours]);
        for (const x of (p.errorTypes || []).slice(0, 10)) mx.addRow(["", "Error type", `${x.code} · ${x.name}`, x.count, ""]);
        mx.addRow([]);
    }

    // ── 6. Weekly ──
    const weeks: string[] = people[0]?.weekly?.map((w: any) => w.week) || [];
    const wk = wb.addWorksheet("Weekly", { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
    wk.columns = [{ header: "Employee", key: "e", width: 24 }, ...weeks.map((w) => ({ header: `Week of ${moment(w).format("D MMM")}`, key: w, width: 13 }))];
    head(wk.getRow(1));
    for (const p of people) {
        const row: any = { e: p.name };
        for (const w of p.weekly || []) row[w.week] = w.hours;
        wk.addRow(row).eachCell((c) => (c.border = border));
    }

    // ── 7. Definitions ──
    const df = wb.addWorksheet("Definitions");
    df.columns = [{ width: 26 }, { width: 110 }];
    const defs: [string, string][] = [
        ["Period", "Work logged on days inside the period (India time). Hours logged outside it are not counted, even on the same task."],
        ["Tasks worked", "Tasks where the employee logged drafting or QC hours in the period."],
        ["Tasks completed", "Tasks worked in the period whose status is now Completed or Delivered."],
        ["Completion %", "Tasks completed ÷ tasks worked."],
        ["Hours", "Drafting hours + QC hours logged in the period."],
        ["Errors", "Errors recorded against the employee in the period (by the date they were added)."],
        ["Errors / 10 tasks", "Errors ÷ tasks worked × 10."],
        ["Errors / 100 h", "Errors ÷ total hours × 100."],
        ["On-time %", "Completed tasks delivered on or before the client due date ÷ completed tasks that have both dates."],
        ["Team average", "Average per person over everyone with work in the period (blank values are ignored)."],
        ["Previous period", "Whole months → the previous whole months (Sep → Aug); other ranges → the same number of days just before."],
        ["Score", SCORE_FORMULA],
    ];
    const dh = df.addRow(["Metric", "How it is calculated"]); head(dh);
    for (const [k, v] of defs) { const r = df.addRow([k, v]); r.getCell(2).alignment = { wrapText: true }; r.eachCell((c) => (c.border = border)); }

    return wb;
}
