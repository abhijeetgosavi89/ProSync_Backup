import ExcelJS from "exceljs";
import { UtilisationResult } from "./logic";

/**
 * Client utilisation workbook. Daily and Detail rows are extracted values; every monthly,
 * period, matrix and per-employee hour figure is a SUMIFS formula over them, so totals tie out
 * and stay correct if a row is edited.
 */
const FONT = "Arial";
const HEAD_FILL = "FF1F3864", SUB_FILL = "FFD9E1F2", HOME_FILL = "FFE2EFDA", TOTAL_FILL = "FFF2F2F2";
const H = "#,##0.0;-#,##0.0;-", PCT = "0.0%;-0.0%;-", INT = "#,##0;-#,##0;-";

type Col = { header: string; key: string; width: number; fmt?: string; note?: string };

function sheet(wb: ExcelJS.Workbook, name: string, cols: Col[], opts: { freezeCols?: number; tab?: string } = {}) {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1, xSplit: opts.freezeCols || 0 }], properties: { tabColor: opts.tab ? { argb: opts.tab } : undefined } });
    ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, style: { font: { name: FONT, size: 10 }, numFmt: c.fmt } }));
    const head = ws.getRow(1);
    head.height = 30;
    head.eachCell((cell, i) => {
        cell.font = { name: FONT, size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD_FILL } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        const note = cols[i - 1]?.note;
        if (note) cell.note = note;
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    return ws;
}
const letter = (ws: ExcelJS.Worksheet, key: string) => ws.getColumn(key).letter;
const styleRow = (row: ExcelJS.Row, fill: string, bold = true) => row.eachCell({ includeEmpty: true }, (c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    c.font = { name: FONT, size: 10, bold };
});
const q = (s: string) => `"${String(s).replace(/"/g, '""')}"`;

export function buildUtilisationWorkbook(r: UtilisationResult, meta: { generatedAt: string; rosterFile: string }) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync";
    wb.calcProperties.fullCalcOnLoad = true;

    // ── README ───────────────────────────────────────────────────────────
    const readme = wb.addWorksheet("README", { properties: { tabColor: { argb: "FF7F7F7F" } } });
    readme.getColumn(1).width = 30; readme.getColumn(2).width = 110;
    const lines: [string, string][] = [
        ["Client Utilisation Report", ""],
        ["Period", `${r.from} to ${r.to} (IST)`],
        ["Generated", meta.generatedAt],
        ["Roster file", meta.rosterFile],
        ["", ""],
        ["What counts as hours", "Booked task hours from each task's daily work logs: drafting hours + QC hours (the same figures as the Task Schedule and the Advanced Task Export). Deleted tasks are excluded."],
        ["Client work", "Every task except Training, Management/General and IT tasks (same rules as the Task Schedule). Those, plus approved leave, are on the 'Non-Client Time' sheet."],
        ["Home team", "Roster members whose group (column B of the roster) is the task's client. Clients are matched to a group by client name or client short name (Thermal System / TS → 'Thermal system')."],
        ["Other client team", "Roster members from a different client group who worked on the client that day."],
        ["Management", "Roster members in the PM group (managers) — shown separately, not counted as another team's help."],
        ["Not in roster", "People with booked hours who are not in the roster file (matched by initials, then by name). See 'Checks'."],
        ["Training", "Hours on Training tasks (project type / schedule 'training' or project no. TRAIN-…), kept separate from task hours and credited to the trainee's home group. Every row is on 'Training Detail'."],
        ["Lent out", "Home-team members who booked hours on a different client that day (and how many hours)."],
        ["New tasks", "Client tasks whose Assigned Date falls on that day."],
        ["Leave hours", "Approved leave: 9h per day, Half Day 4.5h, Short Leave its hours — counted on every calendar day of the leave, like the Advanced Export."],
        ["", ""],
        ["Sheets", "Period Summary · Monthly Summary · Month Totals · Daily Utilisation · Team Lending Matrix · Lending by Month · Employee Monthly · Non-Client Time · Detail · Training Detail · Checks"],
        ["Formulas", "Daily Utilisation and Detail hold the extracted rows. Every other hour figure is a SUMIFS formula over them, so edits and filters stay consistent."],
    ];
    lines.forEach(([a, b], i) => {
        const row = readme.getRow(i + 1);
        row.getCell(1).value = a; row.getCell(2).value = b;
        row.getCell(1).font = { name: FONT, size: i === 0 ? 14 : 10, bold: true };
        row.getCell(2).font = { name: FONT, size: 10 };
        row.getCell(2).alignment = { wrapText: true, vertical: "top" };
    });

    // ── Detail ───────────────────────────────────────────────────────────
    const det = sheet(wb, "Detail", [
        { header: "Date", key: "date", width: 11 }, { header: "Month", key: "month", width: 9 },
        { header: "Client", key: "client", width: 16 }, { header: "Client Home Group", key: "clientGroup", width: 16 },
        { header: "Project No", key: "projectNumber", width: 16 }, { header: "Project", key: "projectName", width: 34 },
        { header: "Task Status", key: "status", width: 12 }, { header: "Employee", key: "employee", width: 22 },
        { header: "Initials", key: "initials", width: 8 }, { header: "Employee Group", key: "employeeGroup", width: 16 },
        { header: "Designation", key: "designation", width: 22 }, { header: "Task Role", key: "role", width: 16 },
        { header: "Relationship", key: "relation", width: 17 },
        { header: "Drafting Hrs", key: "drafting", width: 10, fmt: H }, { header: "QC Hrs", key: "qc", width: 9, fmt: H },
        { header: "Total Hrs", key: "total", width: 10, fmt: H },
    ], { freezeCols: 1, tab: "FF808080" });
    r.detail.forEach((d, i) => det.addRow({ ...d, total: { formula: `N${i + 2}+O${i + 2}` } }));
    const dN = Math.max(2, r.detail.length + 1);
    const D = (key: string) => `Detail!$${letter(det, key)}$2:$${letter(det, key)}$${dN}`;

    // ── Training Detail ──────────────────────────────────────────────────
    const trs = sheet(wb, "Training Detail", [
        { header: "Date", key: "date", width: 11 }, { header: "Month", key: "month", width: 9 },
        { header: "Employee", key: "employee", width: 22 }, { header: "Initials", key: "initials", width: 8 },
        { header: "Home Group", key: "group", width: 16 }, { header: "Designation", key: "designation", width: 22 },
        { header: "Training Project No", key: "projectNumber", width: 18 }, { header: "Training Project", key: "projectName", width: 34 },
        { header: "Training Hrs", key: "hours", width: 10, fmt: H },
    ], { freezeCols: 1, tab: "FF808080" });
    r.training.forEach((t) => trs.addRow(t));
    const tN = Math.max(2, r.training.length + 1);
    const T = (key: string) => `'Training Detail'!$${letter(trs, key)}$2:$${letter(trs, key)}$${tN}`;

    // ── Daily Utilisation ────────────────────────────────────────────────
    const day = sheet(wb, "Daily Utilisation", [
        { header: "Date", key: "date", width: 11 }, { header: "Day", key: "day", width: 6 }, { header: "Month", key: "month", width: 9 },
        { header: "Client", key: "client", width: 15 }, { header: "Client Home Group", key: "clientGroup", width: 15 },
        { header: "Tasks Worked", key: "tasksWorked", width: 9, fmt: INT, note: "Distinct client tasks with booked hours that day" },
        { header: "New Tasks Assigned", key: "newTasks", width: 9, fmt: INT, note: "Tasks whose Assigned Date is this day" },
        { header: "Drafting Hrs", key: "drafting", width: 9, fmt: H }, { header: "QC Hrs", key: "qc", width: 8, fmt: H },
        { header: "Total Hrs", key: "total", width: 9, fmt: H },
        { header: "Home Team Hrs", key: "homeHours", width: 10, fmt: H },
        { header: "Home Members Working", key: "homeMembers", width: 10, fmt: INT },
        { header: "Home Team Size", key: "homeTeamSize", width: 9, fmt: INT, note: "Roster members in the client's group" },
        { header: "Home Team Used %", key: "homeUsedPct", width: 9, fmt: PCT, note: "Home members working ÷ home team size" },
        { header: "Home Members (hrs)", key: "homeDetail", width: 45 },
        { header: "Other-Team Hrs", key: "otherHours", width: 10, fmt: H },
        { header: "Other-Team People", key: "otherMembers", width: 9, fmt: INT },
        { header: "Other-Team Members (group, hrs)", key: "otherDetail", width: 50 },
        { header: "Management Hrs", key: "mgmtHours", width: 10, fmt: H },
        { header: "Not-in-Roster Hrs", key: "unlistedHours", width: 10, fmt: H },
        { header: "% Hours by Home Team", key: "homePct", width: 10, fmt: PCT },
        { header: "Home Members Lent Out", key: "lentMembers", width: 10, fmt: INT, note: "Home-team members who booked hours on another client that day" },
        { header: "Home Hrs Lent Out", key: "lentHours", width: 10, fmt: H },
        { header: "Lent To (member → client, hrs)", key: "lentDetail", width: 45 },
        { header: "Home Members on Training", key: "trainingMembers", width: 10, fmt: INT, note: "Home-team members who booked training hours that day" },
        { header: "Home Team Training Hrs", key: "trainingHours", width: 10, fmt: H },
        { header: "On Training (member, hrs)", key: "trainingDetail", width: 40 },
    ], { freezeCols: 4, tab: "FF2E75B6" });
    r.daily.forEach((d, i) => {
        const n = i + 2;
        day.addRow({
            ...d, total: { formula: `H${n}+I${n}` },
            homeUsedPct: { formula: `IF(M${n}=0,"",L${n}/M${n})` },
            homePct: { formula: `IF(J${n}=0,"",K${n}/J${n})` },
        });
        if (d.clientGroup && d.otherHours > d.homeHours) day.getCell(`P${n}`).font = { name: FONT, size: 10, bold: true, color: { argb: "FFC00000" } };
    });
    const yN = Math.max(2, r.daily.length + 1);
    const Y = (key: string) => `'Daily Utilisation'!$${letter(day, key)}$2:$${letter(day, key)}$${yN}`;

    // ── Monthly Summary ──────────────────────────────────────────────────
    const mon = sheet(wb, "Monthly Summary", [
        { header: "Month", key: "month", width: 9 }, { header: "Client", key: "client", width: 15 }, { header: "Client Home Group", key: "clientGroup", width: 15 },
        { header: "Home Team Size", key: "homeTeamSize", width: 9, fmt: INT },
        { header: "Days With Work", key: "days", width: 9, fmt: INT }, { header: "Tasks Worked", key: "tasksWorked", width: 9, fmt: INT },
        { header: "New Tasks", key: "newTasks", width: 9, fmt: INT },
        { header: "Total Hrs", key: "total", width: 10, fmt: H }, { header: "Home Team Hrs", key: "home", width: 10, fmt: H },
        { header: "Other-Team Hrs", key: "other", width: 10, fmt: H }, { header: "Management Hrs", key: "mgmt", width: 10, fmt: H },
        { header: "Not-in-Roster Hrs", key: "unlisted", width: 10, fmt: H }, { header: "% by Home Team", key: "pct", width: 9, fmt: PCT },
        { header: "Home Members Used", key: "homeMembersUsed", width: 10, fmt: INT },
        { header: "Other People Used", key: "otherMembersUsed", width: 10, fmt: INT },
        { header: "Avg Hrs / Work Day", key: "avg", width: 10, fmt: H },
        { header: "Home Hrs Lent Out", key: "lent", width: 10, fmt: H, note: "Hours this client's team booked on other clients" },
        { header: "Main Helper Groups (hrs)", key: "topHelpers", width: 50 },
        { header: "Home Members on Training", key: "trainingMembers", width: 10, fmt: INT, note: "Distinct home-team members with training hours this month" },
        { header: "Home Team Training Hrs", key: "training", width: 10, fmt: H },
        { header: "Home Team Task + Training Hrs", key: "homeAll", width: 11, fmt: H, note: "Home team hours on its own client + its training hours" },
    ], { freezeCols: 2, tab: "FF548235" });
    r.monthly.forEach((m, i) => {
        const n = i + 2, crit = `${Y("month")},$A${n},${Y("client")},$B${n}`;
        mon.addRow({
            ...m,
            days: { formula: `COUNTIFS(${crit},${Y("total")},">0")` },
            newTasks: { formula: `SUMIFS(${Y("newTasks")},${crit})` },
            total: { formula: `SUMIFS(${Y("total")},${crit})` },
            home: { formula: `SUMIFS(${Y("homeHours")},${crit})` },
            other: { formula: `SUMIFS(${Y("otherHours")},${crit})` },
            mgmt: { formula: `SUMIFS(${Y("mgmtHours")},${crit})` },
            unlisted: { formula: `SUMIFS(${Y("unlistedHours")},${crit})` },
            pct: { formula: `IF(H${n}=0,"",I${n}/H${n})` },
            avg: { formula: `IF(E${n}=0,"",H${n}/E${n})` },
            lent: { formula: `SUMIFS(${Y("lentHours")},${crit})` },
            training: { formula: `SUMIFS(${Y("trainingHours")},${crit})` },
            homeAll: { formula: `I${n}+T${n}` },
        });
    });
    const mN = Math.max(2, r.monthly.length + 1);
    const M = (col: string) => `'Monthly Summary'!$${col}$2:$${col}$${mN}`;

    // ── Month Totals ─────────────────────────────────────────────────────
    const mt = sheet(wb, "Month Totals", [
        { header: "Month", key: "month", width: 10 }, { header: "Total Client Hrs", key: "total", width: 12, fmt: H },
        { header: "Home Team Hrs", key: "home", width: 12, fmt: H }, { header: "Other-Team Hrs", key: "other", width: 12, fmt: H },
        { header: "Management Hrs", key: "mgmt", width: 12, fmt: H }, { header: "Not-in-Roster Hrs", key: "unlisted", width: 12, fmt: H },
        { header: "% by Home Team", key: "pct", width: 10, fmt: PCT }, { header: "% Cross-Team Help", key: "cross", width: 10, fmt: PCT },
        { header: "Tasks Assigned", key: "newTasks", width: 10, fmt: INT },
        { header: "Training Hrs (all staff)", key: "training", width: 11, fmt: H },
        { header: "Members on Training", key: "trainees", width: 10, fmt: INT, note: "Distinct people with training hours in the month" },
        { header: "Task + Training Hrs", key: "all", width: 11, fmt: H },
        { header: "Training % of Task + Training", key: "trainPct", width: 11, fmt: PCT },
    ], { tab: "FF548235" });
    r.months.forEach((month, i) => {
        const n = i + 2;
        mt.addRow({
            month, total: { formula: `SUMIFS(${M("H")},${M("A")},$A${n})` }, home: { formula: `SUMIFS(${M("I")},${M("A")},$A${n})` },
            other: { formula: `SUMIFS(${M("J")},${M("A")},$A${n})` }, mgmt: { formula: `SUMIFS(${M("K")},${M("A")},$A${n})` },
            unlisted: { formula: `SUMIFS(${M("L")},${M("A")},$A${n})` },
            pct: { formula: `IF(B${n}=0,"",C${n}/B${n})` }, cross: { formula: `IF(B${n}=0,"",D${n}/B${n})` },
            newTasks: { formula: `SUMIFS(${M("G")},${M("A")},$A${n})` },
            training: { formula: `SUMIFS(${T("hours")},${T("month")},$A${n})` },
            trainees: r.trainingMembersByMonth[month] || 0,
            all: { formula: `B${n}+J${n}` }, trainPct: { formula: `IF(L${n}=0,"",J${n}/L${n})` },
        });
    });
    const mtLast = r.months.length + 1, mtTot = mt.addRow({
        month: "TOTAL", total: { formula: `SUM(B2:B${mtLast})` }, home: { formula: `SUM(C2:C${mtLast})` }, other: { formula: `SUM(D2:D${mtLast})` },
        mgmt: { formula: `SUM(E2:E${mtLast})` }, unlisted: { formula: `SUM(F2:F${mtLast})` },
        pct: { formula: `IF(B${mtLast + 1}=0,"",C${mtLast + 1}/B${mtLast + 1})` }, cross: { formula: `IF(B${mtLast + 1}=0,"",D${mtLast + 1}/B${mtLast + 1})` },
        newTasks: { formula: `SUM(I2:I${mtLast})` },
        training: { formula: `SUM(J2:J${mtLast})` }, all: { formula: `SUM(L2:L${mtLast})` },
        trainPct: { formula: `IF(L${mtLast + 1}=0,"",J${mtLast + 1}/L${mtLast + 1})` },
    });
    styleRow(mtTot, TOTAL_FILL);
    mt.addRow({});
    const chk = mt.addRow({ month: "Check", total: { formula: `IF(ABS(B${mtLast + 1}-SUM(${D("total")}))<0.01,"OK — ties to Detail","MISMATCH vs Detail")` },
        training: { formula: `IF(ABS(J${mtLast + 1}-SUM(${T("hours")}))<0.01,"OK — ties to Training Detail","MISMATCH")` } });
    chk.getCell(2).font = { name: FONT, size: 10, italic: true };

    // ── Period Summary (by client) ───────────────────────────────────────
    const ps = sheet(wb, "Period Summary", [
        { header: "Client", key: "client", width: 16 }, { header: "Client Home Group", key: "group", width: 16 },
        { header: "Home Team Size", key: "size", width: 9, fmt: INT }, { header: "Total Hrs", key: "total", width: 11, fmt: H },
        { header: "Home Team Hrs", key: "home", width: 11, fmt: H }, { header: "Other-Team Hrs", key: "other", width: 11, fmt: H },
        { header: "Management Hrs", key: "mgmt", width: 11, fmt: H }, { header: "Not-in-Roster Hrs", key: "unlisted", width: 11, fmt: H },
        { header: "% by Home Team", key: "pct", width: 9, fmt: PCT }, { header: "Share of All Client Hrs", key: "share", width: 10, fmt: PCT },
        { header: "Tasks Assigned", key: "newTasks", width: 10, fmt: INT }, { header: "Days With Work", key: "days", width: 9, fmt: INT },
        { header: "Home Hrs Lent Out", key: "lent", width: 11, fmt: H }, { header: "Net Help (received − lent)", key: "net", width: 12, fmt: H, note: "Positive: the client needed more help than its team gave away" },
        { header: "Home Team Training Hrs", key: "training", width: 11, fmt: H },
    ], { freezeCols: 1, tab: "FFC55A11" });
    const cLast = r.clients.length + 1;
    r.clients.forEach((client, i) => {
        const n = i + 2, grp = r.monthly.find((m) => m.client === client)?.clientGroup || "";
        ps.addRow({
            client, group: grp || "— no home team", size: r.monthly.find((m) => m.client === client)?.homeTeamSize || 0,
            total: { formula: `SUMIFS(${M("H")},${M("B")},$A${n})` }, home: { formula: `SUMIFS(${M("I")},${M("B")},$A${n})` },
            other: { formula: `SUMIFS(${M("J")},${M("B")},$A${n})` }, mgmt: { formula: `SUMIFS(${M("K")},${M("B")},$A${n})` },
            unlisted: { formula: `SUMIFS(${M("L")},${M("B")},$A${n})` },
            pct: { formula: `IF(D${n}=0,"",E${n}/D${n})` }, share: { formula: `IF($D$${cLast + 1}=0,"",D${n}/$D$${cLast + 1})` },
            newTasks: { formula: `SUMIFS(${M("G")},${M("B")},$A${n})` }, days: { formula: `SUMIFS(${M("E")},${M("B")},$A${n})` },
            lent: { formula: `SUMIFS(${M("Q")},${M("B")},$A${n})` }, net: { formula: `F${n}-M${n}` },
            training: { formula: `SUMIFS(${M("T")},${M("B")},$A${n})` },
        });
    });
    const psTot = ps.addRow({
        client: "TOTAL", total: { formula: `SUM(D2:D${cLast})` }, home: { formula: `SUM(E2:E${cLast})` }, other: { formula: `SUM(F2:F${cLast})` },
        mgmt: { formula: `SUM(G2:G${cLast})` }, unlisted: { formula: `SUM(H2:H${cLast})` }, pct: { formula: `IF(D${cLast + 1}=0,"",E${cLast + 1}/D${cLast + 1})` },
        newTasks: { formula: `SUM(K2:K${cLast})` }, training: { formula: `SUM(O2:O${cLast})` },
    });
    styleRow(psTot, TOTAL_FILL);

    // ── Team Lending Matrix (period) ─────────────────────────────────────
    const rowsG = [...r.groups, "Not in roster"];
    const lm = wb.addWorksheet("Team Lending Matrix", { views: [{ state: "frozen", xSplit: 1, ySplit: 2 }], properties: { tabColor: { argb: "FF7030A0" } } });
    lm.getCell("A1").value = "Hours booked by each employee group (rows) on each client (columns). Green = the group's own client.";
    lm.getCell("A1").font = { name: FONT, size: 10, italic: true };
    const hdr = lm.getRow(2);
    ["Employee Group ↓ / Client →", ...r.clients, "Total", "On Own Client %"].forEach((v, i) => (hdr.getCell(i + 1).value = v));
    hdr.height = 30;
    hdr.eachCell((c) => { c.font = { name: FONT, size: 10, bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD_FILL } }; c.alignment = { wrapText: true, horizontal: "center", vertical: "middle" }; });
    lm.getColumn(1).width = 24;
    const totCol = r.clients.length + 2;
    rowsG.forEach((g, gi) => {
        const n = gi + 3, row = lm.getRow(n);
        row.getCell(1).value = g; row.getCell(1).font = { name: FONT, size: 10, bold: true };
        r.clients.forEach((c, ci) => {
            const cell = row.getCell(ci + 2), col = lm.getColumn(ci + 2).letter;
            cell.value = { formula: `SUMIFS(${D("total")},${D("employeeGroup")},$A${n},${D("client")},${col}$2)` } as any;
            cell.numFmt = H; cell.font = { name: FONT, size: 10 };
            if (c === g) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HOME_FILL } };
        });
        const last = lm.getColumn(totCol - 1).letter, own = r.clients.indexOf(g);
        row.getCell(totCol).value = { formula: `SUM(B${n}:${last}${n})` } as any;
        row.getCell(totCol).numFmt = H; row.getCell(totCol).font = { name: FONT, size: 10, bold: true };
        const tl = lm.getColumn(totCol).letter;
        row.getCell(totCol + 1).value = own >= 0 ? ({ formula: `IF(${tl}${n}=0,"",${lm.getColumn(own + 2).letter}${n}/${tl}${n})` } as any) : "";
        row.getCell(totCol + 1).numFmt = PCT; row.getCell(totCol + 1).font = { name: FONT, size: 10 };
    });
    const lmT = lm.getRow(rowsG.length + 3);
    lmT.getCell(1).value = "Total";
    for (let ci = 2; ci <= totCol; ci++) {
        const col = lm.getColumn(ci).letter;
        lmT.getCell(ci).value = { formula: `SUM(${col}3:${col}${rowsG.length + 2})` } as any;
        lmT.getCell(ci).numFmt = H;
    }
    styleRow(lmT, TOTAL_FILL);
    for (let ci = 2; ci <= totCol + 1; ci++) lm.getColumn(ci).width = 11;

    // ── Lending by Month (long table: month × employee group × client) ───
    const lbm = sheet(wb, "Lending by Month", [
        { header: "Month", key: "month", width: 9 }, { header: "Employee Group", key: "group", width: 16 }, { header: "Worked On Client", key: "client", width: 16 },
        { header: "Own Client?", key: "own", width: 9 }, { header: "Hours", key: "hours", width: 10, fmt: H }, { header: "People", key: "people", width: 8, fmt: INT },
    ], { tab: "FF7030A0" });
    const lend = new Map<string, Set<string>>();
    r.detail.forEach((d) => { const k = `${d.month}|${d.employeeGroup}|${d.client}`; if (!lend.has(k)) lend.set(k, new Set()); lend.get(k)!.add(d.employee); });
    [...lend.keys()].sort().forEach((k, i) => {
        const [month, group, client] = k.split("|"), n = i + 2;
        lbm.addRow({
            month, group, client, own: group === client ? "Yes" : "No",
            hours: { formula: `SUMIFS(${D("total")},${D("month")},$A${n},${D("employeeGroup")},$B${n},${D("client")},$C${n})` },
            people: lend.get(k)!.size,
        });
    });

    // ── Employee Monthly ─────────────────────────────────────────────────
    const em = sheet(wb, "Employee Monthly", [
        { header: "Month", key: "month", width: 9 }, { header: "Employee", key: "name", width: 22 }, { header: "Initials", key: "initials", width: 8 },
        { header: "Home Group", key: "group", width: 15 }, { header: "Designation", key: "designation", width: 22 },
        { header: "Client Hrs", key: "client", width: 10, fmt: H }, { header: "On Own Client", key: "own", width: 10, fmt: H },
        { header: "On Other Clients", key: "other", width: 10, fmt: H }, { header: "% Own Client", key: "pct", width: 9, fmt: PCT },
        { header: "Main Other Client (hrs)", key: "mainOtherClient", width: 22 },
        { header: "Training Hrs", key: "training", width: 9, fmt: H }, { header: "Management Hrs", key: "management", width: 10, fmt: H },
        { header: "IT Hrs", key: "it", width: 8, fmt: H }, { header: "Leave Hrs", key: "leave", width: 9, fmt: H },
        { header: "Total Booked + Leave", key: "all", width: 11, fmt: H },
    ], { freezeCols: 2, tab: "FFBF8F00" });
    r.employeeMonths.forEach((e, i) => {
        const n = i + 2;
        em.addRow({
            month: e.month, name: e.person.name, initials: e.person.initials, group: e.person.group, designation: e.person.designation,
            client: { formula: `SUMIFS(${D("total")},${D("employee")},$B${n},${D("month")},$A${n})` },
            own: { formula: `SUMIFS(${D("total")},${D("employee")},$B${n},${D("month")},$A${n},${D("relation")},"Home team")` },
            other: { formula: `F${n}-G${n}` }, pct: { formula: `IF(F${n}=0,"",G${n}/F${n})` },
            mainOtherClient: e.mainOtherClient, training: e.training, management: e.management, it: e.it, leave: e.leave,
            all: { formula: `F${n}+K${n}+L${n}+M${n}+N${n}` },
        });
    });

    // ── Non-Client Time ──────────────────────────────────────────────────
    const nc = sheet(wb, "Non-Client Time", [
        { header: "Month", key: "month", width: 9 }, { header: "Employee Group", key: "group", width: 16 },
        { header: "Training Hrs", key: "training", width: 10, fmt: H }, { header: "Management Hrs", key: "management", width: 11, fmt: H },
        { header: "IT Hrs", key: "it", width: 9, fmt: H }, { header: "Leave Hrs", key: "leave", width: 10, fmt: H },
        { header: "Total", key: "total", width: 10, fmt: H }, { header: "Client Hrs (same group)", key: "client", width: 12, fmt: H },
    ], { tab: "FFBF8F00" });
    r.nonClient.forEach((x, i) => {
        const n = i + 2;
        nc.addRow({ ...x, total: { formula: `SUM(C${n}:F${n})` }, client: { formula: `SUMIFS(${D("total")},${D("employeeGroup")},$B${n},${D("month")},$A${n})` } });
    });

    // ── Checks ───────────────────────────────────────────────────────────
    const ck = wb.addWorksheet("Checks", { properties: { tabColor: { argb: "FFC00000" } } });
    ck.getColumn(1).width = 30; ck.getColumn(2).width = 26; ck.getColumn(3).width = 14;
    const block = (title: string, head: string[], rows: any[][]) => {
        const t = ck.addRow([title]); t.getCell(1).font = { name: FONT, size: 11, bold: true };
        const h = ck.addRow(head); styleRow(h, SUB_FILL);
        if (!rows.length) ck.addRow(["None"]).getCell(1).font = { name: FONT, size: 10, italic: true };
        rows.forEach((x) => ck.addRow(x).eachCell((c) => (c.font = { name: FONT, size: 10 })));
        ck.addRow([]);
    };
    block("Client → home group mapping (add aliases in the script if a client is unmatched)", ["Client", "Home Group"], r.checks.clientMap.map((c) => [c.client, c.group]));
    block("Clients with hours but no matching roster group", ["Client", "Hours"], r.checks.clientsWithoutTeam.map((c) => [c.client, c.hours]));
    block("People with hours who are not in the roster", ["Name", "Initials", "Hours"], r.checks.unmatchedPeople.map((p) => [p.name, p.initials, p.hours]));
    block("Roster members with no client hours in the period", ["Name", "Group", "Designation"], r.checks.idleRoster.map((p) => [p.name, p.group, p.designation]));

    // Put the summaries first.
    const order = ["README", "Period Summary", "Monthly Summary", "Month Totals", "Daily Utilisation", "Team Lending Matrix", "Lending by Month", "Employee Monthly", "Non-Client Time", "Detail", "Training Detail", "Checks"];
    order.forEach((n, i) => { const w = wb.getWorksheet(n); if (w) (w as any).orderNo = i; });
    return wb;
}
