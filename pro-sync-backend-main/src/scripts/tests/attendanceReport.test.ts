/**
 * Monthly biometric attendance report (HR template).
 *   TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only src/scripts/tests/attendanceReport.test.ts
 */
import assert from "assert";
import { planDays, leaveValue, inOut, excelTime, col, rowFormulas, lateFromTime } from "../../services/attendance/monthlyReportLogic";
import { buildRows, buildWorkbook, reportTitle } from "../../services/attendance/monthlyReport";

let passed = 0;
const t = async (name: string, fn: () => void | Promise<void>) => { await fn(); passed++; console.log("ok -", name); };
const ist = (s: string) => new Date(`${s}+05:30`);

(async () => {
    await t("column letters", () => {
        assert.deepStrictEqual([1, 2, 26, 27, 38, 39, 52, 62].map(col), ["A", "B", "Z", "AA", "AL", "AM", "AZ", "BJ"]);
    });

    await t("days: working days in, Sundays / holidays / quiet days out, worked Saturdays in", () => {
        const stats = [
            { date: "2026-11-06", punched: 40, off: 0, records: 50 },   // Fri, normal
            { date: "2026-11-07", punched: 2, off: 48, records: 50 },   // Sat off
            { date: "2026-11-08", punched: 0, off: 50, records: 50 },   // Sun
            { date: "2026-11-09", punched: 1, off: 50, records: 50 },   // Diwali
            { date: "2026-11-12", punched: 2, off: 0, records: 50 },    // not synced
            { date: "2026-11-21", punched: 39, off: 50, records: 50 },  // working Saturday
        ];
        const days = planDays({ from: "2026-11-06", to: "2026-11-21", stats, holidays: [{ date: "2026-11-09", name: "Diwali" }], headcount: 50, today: "2026-12-08" });
        const sel = days.filter((d) => d.selected).map((d) => d.date);
        assert.deepStrictEqual(sel, ["2026-11-06", "2026-11-21"]);
        assert.match(days.find((d) => d.date === "2026-11-09")!.reason, /Diwali/);
        assert.match(days.find((d) => d.date === "2026-11-12")!.reason, /not synced/);
        assert.match(days.find((d) => d.date === "2026-11-21")!.reason, /Weekly off — 78% worked/);
    });

    await t("days: future days are never pre-selected", () => {
        const d = planDays({ from: "2026-12-07", to: "2026-12-09", stats: [{ date: "2026-12-09", punched: 50, off: 0, records: 50 }], holidays: [], headcount: 50, today: "2026-12-08" });
        assert.strictEqual(d[2].selected, false);
        assert.strictEqual(d[2].future, true);
    });

    await t("leave value: full 1, half 0.5, short 0, multi-day range, outside range 0", () => {
        const L = [
            { from: ist("2026-11-16T00:00:00"), to: ist("2026-11-18T00:00:00"), durationType: "Full Day" },
            { from: ist("2026-11-20T00:00:00"), to: ist("2026-11-20T00:00:00"), durationType: "Half Day" },
            { from: ist("2026-11-23T00:00:00"), to: ist("2026-11-23T00:00:00"), durationType: "Short Leave" },
        ];
        assert.deepStrictEqual(["2026-11-15", "2026-11-16", "2026-11-18", "2026-11-20", "2026-11-23"].map((d) => leaveValue(L, d)), [0, 1, 1, 0.5, 0]);
    });

    await t("times: IST fraction of a day; out only with a second, later punch", () => {
        assert.strictEqual(excelTime(ist("2026-11-16T09:00:00")), 0.375);
        assert.deepStrictEqual(inOut({ firstPunch: ist("2026-11-16T09:00:00"), lastPunch: ist("2026-11-16T18:00:00"), totalPunches: 4 }), { in: 0.375, out: 0.75 });
        assert.deepStrictEqual(inOut({ firstPunch: ist("2026-11-16T09:00:00"), lastPunch: ist("2026-11-16T09:00:00"), totalPunches: 1 }), { in: 0.375, out: null });
        assert.deepStrictEqual(inOut(undefined), { in: null, out: null });
    });

    await t("late from = shift start + 1 min (+ grace)", () => {
        assert.strictEqual(lateFromTime("08:45", 0), "TIME(8,46,0)");
        assert.strictEqual(lateFromTime("08:45", 15), "TIME(9,1,0)");
    });

    await t("formulas: averages skip blanks; late % over the days in the sheet", () => {
        const f = rowFormulas(3, { first: "C", last: "AL", inAvg: "AM", outAvg: "AN", late: "AP", leaveFirst: "AS", leaveLast: "BJ", lateFrom: "TIME(8,46,0)", lateTo: "TIME(11,59,0)" });
        assert.match(f.avgIn, /ISNUMBER\(C3:AL3\)/);
        assert.match(f.avgIn, /=0\)/);
        assert.match(f.avgOut, /=1\)/);
        assert.strictEqual(f.workHours, 'IF(OR(AM3="",AN3=""),"",AN3-AM3)');
        assert.strictEqual(f.lateMarks, "SUMPRODUCT((MOD(COLUMN(C3:AL3)-COLUMN(C3),2)=0)*(C3:AL3>=TIME(8,46,0))*(C3:AL3<=TIME(11,59,0)))");
        assert.strictEqual(f.latePct, "IFERROR((AP3/COUNT($C$1:$AL$1))*100,0)");
        assert.strictEqual(f.leaves, "SUM(AS3:BJ3)");
    });

    await t("rows: punches per day, leave flags, attendance 'on leave' without a leave record = 1", () => {
        const recs = new Map([["e1", new Map<string, any>([
            ["2026-11-16", { firstPunch: ist("2026-11-16T08:57:12"), lastPunch: ist("2026-11-16T18:30:00"), totalPunches: 2, status: "present" }],
            ["2026-11-18", { status: "on_leave" }],
        ])]]);
        const leaves = new Map([["e1", [{ from: ist("2026-11-17T00:00:00"), to: ist("2026-11-17T00:00:00"), durationType: "Half Day" }]]]);
        const rows = buildRows([{ _id: "e1", firstName: "Adesh", lastName: "Koke", initials: "amd" }], ["2026-11-16", "2026-11-17", "2026-11-18"], recs, leaves);
        assert.strictEqual(rows[0].initials, "AMD");
        assert.strictEqual(rows[0].name, "Adesh Koke");
        assert.strictEqual(rows[0].cells.length, 6);
        assert.ok(Math.abs(rows[0].cells[0]! - (8 * 3600 + 57 * 60 + 12) / 86400) < 1e-12);
        assert.deepStrictEqual(rows[0].cells.slice(2), [null, null, null, null]);
        assert.deepStrictEqual(rows[0].leaves, [0, 0.5, 1]);
    });

    await t("workbook: template layout — hidden columns, merged headers, formulas, freeze, zoom, CF", async () => {
        const days = ["2026-11-16", "2026-11-17"];
        const wb = buildWorkbook({ title: "Design", days, rows: [{ initials: "AMD", name: "Adesh Koke", cells: [0.375, 0.75, null, null], leaves: [0, 1] }] });
        const ws = wb.worksheets[0];
        // A init, B name, C-F day pairs, G-L summary, M-N leave flags
        assert.strictEqual(ws.getColumn(1).hidden, true);
        assert.strictEqual(ws.getColumn(2).hidden, false);
        for (const c of [3, 4, 5, 6, 13, 14]) assert.strictEqual(ws.getColumn(c).hidden, true, `col ${c}`);
        for (const c of [7, 8, 9, 10, 11, 12]) assert.strictEqual(ws.getColumn(c).hidden, false, `col ${c}`);
        assert.strictEqual(ws.getCell("G1").value, "Average In Time");
        assert.strictEqual(ws.getCell("L1").value, "Leaves");
        assert.strictEqual(ws.getCell("C2").value, "InTime");
        assert.strictEqual(ws.getCell("D2").value, "OutTime");
        assert.ok(ws.getCell("C1").value instanceof Date);
        assert.strictEqual(ws.getCell("C1").numFmt, "d-mmm-yy");
        assert.strictEqual(ws.getCell("C1").isMerged && ws.getCell("D1").isMerged, true);
        assert.strictEqual((ws.getCell("L3").value as any).formula, "SUM(M3:N3)");
        assert.strictEqual((ws.getCell("K3").value as any).formula, "IFERROR((J3/COUNT($C$1:$F$1))*100,0)");
        assert.strictEqual(ws.getCell("N3").value, 1);
        assert.strictEqual(ws.getCell("C3").numFmt, "h:mm:ss");
        assert.strictEqual(ws.getCell("G3").numFmt, "h:mm");
        assert.strictEqual(ws.getCell("B3").font.name, "Aptos Narrow");
        assert.strictEqual(ws.getCell("G1").font.bold, true);
        const v: any = ws.views[0];
        assert.strictEqual(v.state, "frozen"); assert.strictEqual(v.xSplit, 2); assert.strictEqual(v.ySplit, 2); assert.strictEqual(v.zoomScale, 80);
        const cf = (ws as any).conditionalFormattings.map((x: any) => x.ref);
        assert.deepStrictEqual(cf, ["C3:F3", "I3:I3", "K3:K3"]);
        const buf = await wb.xlsx.writeBuffer();
        assert.ok(buf.byteLength > 1000);
    });

    await t("title: whole month vs part of a month", () => {
        assert.strictEqual(reportTitle("2026-11-01", "2026-11-30", ["Design Team"]), "Design Team - November 2026");
        assert.strictEqual(reportTitle("2026-11-16", "2026-11-30", []), "All Teams - 16 Nov - 30 Nov 2026");
    });

    console.log(`\n${passed} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
