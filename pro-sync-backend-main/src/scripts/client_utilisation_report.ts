/**
 * Client Utilisation Report — READ-ONLY (only find() queries; nothing is written to the database).
 *
 *   npx ts-node src/scripts/client_utilisation_report.ts --roster "/path/list 1.xlsx"
 *   npx ts-node src/scripts/client_utilisation_report.ts --roster roster.xlsx --from 2026-01-01 --to 2026-11-05 --out report.xlsx
 *
 * Roster sheet (first sheet): A = employee name, B = home client group, C = initials, D = designation.
 * Defaults: --from 1 Jan of this year, --to today (IST), --out Client_Utilisation_<from>_to_<to>.xlsx.
 * --mgmt "PM"            roster groups that are management rather than a client team (comma separated)
 * --alias "Thermal system=TS|Thermal Systems"   extra client spellings for a roster group (repeatable)
 * --roster can be repeated (e.g. the main list + a filled-in mapping list for former / unlisted staff).
 * --mapping-list         don't build the report; list people and clients that still need a client group
 *                        (Client_Mapping_Needed.xlsx, same A–D layout as the roster so it can be passed back as --roster).
 */
import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";
import moment from "moment-timezone";
import ExcelJS from "exceljs";
import Task from "../models/taskModel/task.model";
import Employee from "../models/employeeModel/employee.model";
import Client from "../models/clientModel/client.model";
import Leave from "../models/leaveModel/leaveModel";
import { buildUtilisation, DEFAULT_ALIASES, IST, RosterRow } from "../services/clientUtilisation/logic";
import { buildUtilisationWorkbook } from "../services/clientUtilisation/workbook";

dotenv.config();

function args() {
    const a = process.argv.slice(2), get = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
    const aliases: Record<string, string[]> = { ...DEFAULT_ALIASES };
    a.forEach((v, i) => {
        if (v !== "--alias") return;
        const [g, list] = String(a[i + 1] || "").split("=");
        if (g && list) aliases[g.trim()] = [...(aliases[g.trim()] || []), ...list.split("|").map((s) => s.trim())];
    });
    const today = moment.tz(IST);
    const from = get("--from") || today.clone().startOf("year").format("YYYY-MM-DD");
    const to = get("--to") || today.format("YYYY-MM-DD");
    return {
        rosters: a.flatMap((v, i) => (v === "--roster" && a[i + 1] ? [a[i + 1]] : [])), from, to,
        mappingList: a.includes("--mapping-list"),
        out: get("--out") || `Client_Utilisation_${from}_to_${to}.xlsx`,
        mgmt: (get("--mgmt") || "PM").split(",").map((s) => s.trim()).filter(Boolean), aliases,
    };
}

export async function readRoster(file: string): Promise<RosterRow[]> {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    const ws = wb.worksheets[0];
    const rows: RosterRow[] = [];
    const txt = (v: any) => String(v?.text ?? v?.result ?? v ?? "").replace(/\s+/g, " ").trim();
    ws.eachRow((row) => {
        const [name, group, initials, designation] = [1, 2, 3, 4].map((c) => txt(row.getCell(c).value));
        if (!name || !group || /^name$/i.test(name)) return;
        rows.push({ name, group, initials: initials.toUpperCase(), designation });
    });
    return rows;
}

/** People with client hours who aren't on the roster, and clients that match no roster group — for the user to fill in. */
async function buildMappingList(result: ReturnType<typeof buildUtilisation>, employees: any[], clients: any[], roster: RosterRow[]) {
    const nm = (e: any) => (e.name || [e.firstName, e.lastName].filter(Boolean).join(" ")).replace(/\s+/g, " ").trim();
    const docByName = new Map(employees.map((e) => [nm(e), e]));
    const wb = new ExcelJS.Workbook();
    const head = (ws: ExcelJS.Worksheet) => ws.getRow(1).eachCell((c) => { c.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3864" } }; });
    const yellow = (c: ExcelJS.Cell) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } });

    const ws = wb.addWorksheet("People to map", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = [
        { header: "Employee Name", width: 26 }, { header: "Client Group (FILL IN)", width: 22 }, { header: "Initials", width: 9 },
        { header: "Designation", width: 26 }, { header: "Status in ProSync", width: 16 }, { header: "Client Hrs (period)", width: 12 },
        { header: "First Booked", width: 12 }, { header: "Last Booked", width: 12 }, { header: "Clients Worked (hrs)", width: 60 },
    ];
    head(ws);
    for (const p of result.checks.unmatchedPeople) {
        const rows = result.detail.filter((d) => d.employee === p.name && d.relation === "Not in roster");
        const doc = docByName.get(p.name);
        const status = !doc ? "Not found" : doc.isDeleted ? "Left (deleted)" : doc.employmentStatus === "exited" ? "Exited" : doc.employmentStatus === "notice" ? "On notice" : "Active";
        const byClient = new Map<string, number>();
        rows.forEach((d) => byClient.set(d.client, (byClient.get(d.client) || 0) + d.drafting + d.qc));
        const dates = rows.map((d) => d.date).sort();
        const row = ws.addRow([p.name, "", p.initials, doc?.designation || "", status, p.hours, dates[0] || "", dates[dates.length - 1] || "",
            [...byClient.entries()].sort((a, b) => b[1] - a[1]).map(([c, h]) => `${c} ${+h.toFixed(1)}h`).join("; ")]);
        yellow(row.getCell(2));
    }

    const cs = wb.addWorksheet("Clients to map", { views: [{ state: "frozen", ySplit: 1 }] });
    cs.columns = [{ header: "Client Name (in ProSync)", width: 30 }, { header: "Short Name", width: 12 }, { header: "Client Hrs (period)", width: 14 }, { header: "Roster Group it belongs to (FILL IN, or 'none')", width: 40 }];
    head(cs);
    const shortOf = new Map(clients.map((c) => [String(c.name || "").toLowerCase(), c.shortName || ""]));
    result.checks.clientsWithoutTeam.forEach((c) => yellow(cs.addRow([c.client, shortOf.get(c.client.toLowerCase()) || "", c.hours, ""]).getCell(4)));

    const mp = wb.addWorksheet("Client mapping used", { views: [{ state: "frozen", ySplit: 1 }] });
    mp.columns = [{ header: "Client Name (in ProSync)", width: 30 }, { header: "Short Name", width: 12 }, { header: "Matched Roster Group", width: 22 }];
    head(mp);
    result.checks.clientMap.forEach((c) => mp.addRow([c.client, shortOf.get(c.client.toLowerCase()) || "", c.group]));

    const rs = wb.addWorksheet("Roster not in ProSync");
    rs.columns = [{ header: "Roster Name", width: 26 }, { header: "Group", width: 16 }, { header: "Initials", width: 9 }, { header: "Note", width: 60 }];
    head(rs);
    const byInit = new Set(employees.map((e) => String(e.initials || "").toUpperCase()).filter(Boolean));
    const names = new Set(employees.map((e) => nm(e).toLowerCase()));
    roster.filter((r) => !byInit.has(r.initials) && !names.has(r.name.toLowerCase()))
        .forEach((r) => rs.addRow([r.name, r.group, r.initials, "No ProSync employee with these initials or this name — check spelling / initials"]));

    const g = wb.addWorksheet("Groups");
    g.addRow(["Valid client groups (from the roster)"]).font = { name: "Arial", bold: true };
    [...new Set(roster.map((r) => r.group))].forEach((x) => g.addRow([x]));
    g.getColumn(1).width = 36;
    return wb;
}

async function main() {
    const o = args();
    if (!o.rosters.length) throw new Error('Pass the roster file: --roster "/path/list 1.xlsx"');
    if (!moment(o.from, "YYYY-MM-DD", true).isValid() || !moment(o.to, "YYYY-MM-DD", true).isValid()) throw new Error("--from / --to must be YYYY-MM-DD");
    const roster: RosterRow[] = [];
    for (const f of o.rosters) {
        const seen = new Set(roster.map((r) => r.initials || r.name.toLowerCase()));
        (await readRoster(f)).forEach((r) => { if (!seen.has(r.initials || r.name.toLowerCase())) roster.push(r); });
    }
    console.log(`Roster: ${roster.length} people in ${new Set(roster.map((r) => r.group)).size} groups`);

    const uri = process.env.DB_URI_PROD || process.env.DB_URI_DEV || "";
    if (!uri) throw new Error("DB_URI_PROD / DB_URI_DEV is not set");
    await mongoose.connect(uri);

    const start = moment.tz(o.from, IST).startOf("day").toDate(), end = moment.tz(o.to, IST).endOf("day").toDate();
    console.log(`Reading tasks with work logs between ${o.from} and ${o.to} …`);
    const [tasks, employees, clients, leaves] = await Promise.all([
        Task.find(
            { isDeleted: { $ne: true }, $or: [{ "employee.workLogs.date": { $gte: start, $lte: end } }, { assignedDate: { $gte: start, $lte: end } }] },
            {
                assignedDate: 1, draftingStatus: 1, scheduleType: 1, isITTask: 1, project: 1,
                "employee._id": 1, "employee.name": 1, "employee.firstName": 1, "employee.lastName": 1,
                "employee.initial": 1, "employee.workType": 1, "employee.workLogs": 1,
            },
        ).maxTimeMS(600000).lean(),
        Employee.find({}, { name: 1, firstName: 1, lastName: 1, initials: 1, designation: 1, isDeleted: 1, employmentStatus: 1 }).lean(),
        Client.find({}, { name: 1, shortName: 1 }).lean(),
        Leave.find({ status: "Approved", isDeleted: { $ne: true }, from: { $lte: end }, to: { $gte: start } },
            { employeeId: 1, employeeName: 1, from: 1, to: 1, durationType: 1, hours: 1, type: 1 }).lean(),
    ]);
    console.log(`Tasks: ${tasks.length} · employees: ${employees.length} · clients: ${clients.length} · approved leaves: ${leaves.length}`);

    const result = buildUtilisation({
        tasks, employees: employees as any, clients: clients as any, roster, leaves: leaves as any,
        options: { from: o.from, to: o.to, managementGroups: o.mgmt, groupAliases: o.aliases },
    });
    if (o.mappingList) {
        const file = o.out.startsWith("Client_Utilisation_") ? "Client_Mapping_Needed.xlsx" : o.out;
        await (await buildMappingList(result, employees, clients, roster)).xlsx.writeFile(file);
        console.log(`People to map: ${result.checks.unmatchedPeople.length} · clients without a group: ${result.checks.clientsWithoutTeam.length}`);
        console.log(`
Saved: ${path.resolve(file)}`);
        return;
    }
    const wb = buildUtilisationWorkbook(result, { generatedAt: moment.tz(IST).format("YYYY-MM-DD HH:mm") + " IST", rosterFile: o.rosters.map((f) => path.basename(f)).join(" + ") });
    await wb.xlsx.writeFile(o.out);

    const total = result.detail.reduce((s, d) => s + d.drafting + d.qc, 0);
    const home = result.detail.filter((d) => d.relation === "Home team").reduce((s, d) => s + d.drafting + d.qc, 0);
    console.log(`\nClient hours: ${total.toFixed(1)} · by home team: ${total ? ((home / total) * 100).toFixed(1) : 0}%`);
    console.log(`Daily rows: ${result.daily.length} · monthly rows: ${result.monthly.length} · detail rows: ${result.detail.length}`);
    if (result.checks.clientsWithoutTeam.length) console.log(`Clients with no matching roster group: ${result.checks.clientsWithoutTeam.map((c) => c.client).join(", ")}`);
    if (result.checks.unmatchedPeople.length) console.log(`People not in roster: ${result.checks.unmatchedPeople.map((p) => p.name).join(", ")}`);
    console.log(`\nSaved: ${path.resolve(o.out)}`);
}

if (require.main === module) {
    main().then(() => mongoose.disconnect()).catch(async (e) => { console.error(e?.message || e); await mongoose.disconnect(); process.exit(1); });
}
