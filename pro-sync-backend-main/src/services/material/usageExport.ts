import ExcelJS from "exceljs";
import moment from "moment-timezone";

/**
 * Material usage → Excel.
 * Summary · Top materials · By month · By client · By category · Untracked tags · Task list
 */

const IST = "Asia/Kolkata";
const BRAND = "FF4F46E5";
const border: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFE5E7EB" } }, left: { style: "thin", color: { argb: "FFE5E7EB" } },
    bottom: { style: "thin", color: { argb: "FFE5E7EB" } }, right: { style: "thin", color: { argb: "FFE5E7EB" } },
};
const d = (v: any) => (v ? moment.tz(v, IST).format("DD MMM YYYY") : "");
const mLabel = (k: string) => moment.tz(`${k}-01`, "YYYY-MM-DD", IST).format("MMM YYYY");
const head = (row: ExcelJS.Row) => {
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.alignment = { vertical: "middle", wrapText: true };
    row.height = 28;
    row.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } }; c.border = border; });
};
const sheet = (wb: ExcelJS.Workbook, name: string, cols: { header: string; key: string; width: number }[]) => {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = cols;
    head(ws.getRow(1));
    return ws;
};
/** Shade a count cell from white to brand-light by its share of the max. */
const heat = (cell: ExcelJS.Cell, v: number, max: number) => {
    if (!v || !max) return;
    const t = Math.min(1, v / max);
    const mix = (a: number, b: number) => Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${mix(255, 165)}${mix(255, 180)}${mix(255, 252)}` } };
};

export function buildUsageWorkbook(r: any, opts: { generatedBy?: string; filters?: string } = {}) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync";
    wb.created = new Date();
    const mats: any[] = r.materials || [];
    const months: string[] = r.months || [];

    // Summary
    const s = wb.addWorksheet("Summary");
    s.columns = [{ width: 34 }, { width: 22 }, { width: 22 }];
    s.addRow(["Material usage report"]).font = { bold: true, size: 16, color: { argb: BRAND } };
    s.addRow([`${d(r.range.from)} – ${d(r.range.to)}`]);
    s.addRow([`Compared with ${d(r.previous.from)} – ${d(r.previous.to)}`]).font = { color: { argb: "FF6B7280" } };
    if (opts.filters) s.addRow([`Filters: ${opts.filters}`]).font = { color: { argb: "FF6B7280" } };
    s.addRow([`Generated ${moment.tz(IST).format("DD MMM YYYY, HH:mm")}${opts.generatedBy ? ` by ${opts.generatedBy}` : ""}`]).font = { color: { argb: "FF6B7280" } };
    s.addRow([]);
    head(s.addRow(["Figure", "This period", "Previous period"]));
    const sm = r.summary || {};
    for (const [k, a, b] of [
        ["Materials used", sm.materialsUsed, ""], ["Library materials used", sm.libraryMaterialsUsed, ""],
        ["Tagged tasks", sm.taggedTasks, sm.prevTaggedTasks], ["Uses (task × material)", sm.uses, sm.prevUses],
        ["Top material", sm.top ? `${sm.top.code}${sm.top.name ? ` · ${sm.top.name}` : ""} (${sm.top.tasks})` : "—", ""],
        ["Library coverage (uses that are library items)", sm.coverage === null ? "—" : `${sm.coverage}%`, ""],
    ]) s.addRow([k, a, b]).eachCell((c) => { c.border = border; });
    s.addRow([]);
    s.addRow(["How it's counted: one task counts once per material, in the month the tag was first added (aliases count as their item)."]).font = { italic: true, color: { argb: "FF6B7280" } };

    // Top materials
    const t = sheet(wb, "Top materials", [
        { header: "#", key: "n", width: 5 }, { header: "Code", key: "code", width: 18 }, { header: "Name", key: "name", width: 34 },
        { header: "Category", key: "category", width: 22 }, { header: "In library", key: "lib", width: 11 }, { header: "Tasks", key: "tasks", width: 9 },
        { header: "Share %", key: "share", width: 9 }, { header: "Clients", key: "clients", width: 9 }, { header: "First used", key: "first", width: 14 },
        { header: "Last used", key: "last", width: 14 }, { header: "Previous", key: "prev", width: 10 }, { header: "Change", key: "change", width: 10 },
    ]);
    mats.forEach((m, i) => {
        const row = t.addRow({ n: i + 1, code: m.code, name: m.name || "", category: m.category || (m.inLibrary ? "Uncategorized" : "—"), lib: m.inLibrary ? "Yes" : "No", tasks: m.tasks, share: m.share, clients: m.clients, first: d(m.first), last: d(m.last), prev: m.prev, change: m.change });
        const c = row.getCell("change");
        c.numFmt = "+0;-0;0";
        if (m.change) c.font = { color: { argb: m.change > 0 ? "FF047857" : "FFB91C1C" }, bold: true };
        if (!m.inLibrary) row.getCell("lib").font = { color: { argb: "FFB45309" } };
    });
    if (mats.length) { const row = t.addRow({ code: "Total", tasks: r.summary.uses }); row.font = { bold: true }; }

    // By month
    const bm = sheet(wb, "By month", [{ header: "Code", key: "code", width: 18 }, { header: "Name", key: "name", width: 30 }, ...months.map((k) => ({ header: mLabel(k), key: k, width: 11 })), { header: "Total", key: "total", width: 9 }]);
    const maxM = Math.max(0, ...mats.flatMap((m) => months.map((k) => m.byMonth?.[k] || 0)));
    for (const m of mats) {
        const row = bm.addRow({ code: m.code, name: m.name || "", ...Object.fromEntries(months.map((k) => [k, m.byMonth?.[k] || 0])), total: m.tasks });
        months.forEach((k) => heat(row.getCell(k), m.byMonth?.[k] || 0, maxM));
    }
    if (mats.length) bm.addRow({ code: "Total", ...Object.fromEntries(months.map((k) => [k, (r.trend || []).find((x: any) => x.month === k)?.uses || 0])), total: r.summary.uses }).font = { bold: true };

    // By client (material × client)
    const clients: string[] = (r.clients || []).map((c: any) => c.client);
    const bc = sheet(wb, "By client", [{ header: "Code", key: "code", width: 18 }, { header: "Name", key: "name", width: 30 }, ...clients.map((c, i) => ({ header: c, key: `c${i}`, width: 14 })), { header: "Total", key: "total", width: 9 }]);
    const maxC = Math.max(0, ...mats.flatMap((m) => clients.map((c) => m.byClient?.[c] || 0)));
    for (const m of mats) {
        const row = bc.addRow({ code: m.code, name: m.name || "", ...Object.fromEntries(clients.map((c, i) => [`c${i}`, m.byClient?.[c] || 0])), total: m.tasks });
        clients.forEach((c, i) => heat(row.getCell(`c${i}`), m.byClient?.[c] || 0, maxC));
    }
    if (mats.length) bc.addRow({ code: "Tagged tasks", ...Object.fromEntries((r.clients || []).map((c: any, i: number) => [`c${i}`, c.tasks])) }).font = { bold: true };

    // By category
    const cat = sheet(wb, "By category", [{ header: "Category", key: "name", width: 30 }, { header: "Level", key: "lvl", width: 10 }, { header: "Uses", key: "tasks", width: 10 }, { header: "Materials", key: "materials", width: 11 }]);
    for (const c of r.categories || []) cat.addRow({ name: c.name, lvl: c.parentId ? "Sub" : "Top", tasks: c.tasks, materials: c.materials });
    cat.addRow([]);
    cat.addRow(["Sub-category uses also count towards their parent."]).font = { italic: true, color: { argb: "FF6B7280" } };

    // Untracked tags
    const u = sheet(wb, "Untracked tags", [{ header: "Tag", key: "tag", width: 24 }, { header: "Tasks", key: "tasks", width: 10 }, { header: "Clients", key: "clients", width: 10 }]);
    for (const x of r.untracked || []) u.addRow(x);
    if (!(r.untracked || []).length) u.addRow({ tag: "Every tag in this period is a library item." }).font = { italic: true, color: { argb: "FF047857" } };

    // Task list
    const tl = sheet(wb, "Task list", [
        { header: "Project #", key: "projectNumber", width: 14 }, { header: "Project", key: "projectName", width: 36 }, { header: "Client", key: "client", width: 20 },
        { header: "Status", key: "status", width: 14 }, { header: "Material", key: "material", width: 18 }, { header: "Material name", key: "materialName", width: 28 },
        { header: "In library", key: "lib", width: 11 }, { header: "First tagged", key: "first", width: 14 }, { header: "Tagged by", key: "taggedBy", width: 20 },
    ]);
    for (const x of r.taskList || []) tl.addRow({ ...x, lib: x.inLibrary ? "Yes" : "No", first: d(x.firstTagged) });
    tl.autoFilter = { from: "A1", to: "I1" };
    return wb;
}
