import ExcelJS from "exceljs";
import moment from "moment-timezone";
import Task from "../../models/taskModel/task.model";
import TaskReviewForm from "../../models/taskModel/taskReviewForm.model";
import { VERIFICATION_POINTS, REWORK_CAUSES, TITLE } from "./template";
import { reviewMatch, ReviewFilter } from "./taskReviewService";

/**
 * "QC Review Forms" Excel: Summary · Review Forms (one row per task) · Revisions.
 * `buildReviewWorkbook` is pure (no DB) so it can be tested; `exportReviewForms` loads data.
 */

const IST = "Asia/Kolkata";
const fmtDate = (d: any) => (d ? moment.tz(d, IST).format("DD MMM YYYY") : "");
const fmtDateTime = (d: any) => (d ? moment.tz(d, IST).format("DD MMM YYYY HH:mm") : "");
const names = (list: any[] | undefined) => (list || []).map((p) => p?.name).filter(Boolean).join(", ");

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
const ANSWER_FILL: Record<string, ExcelJS.Fill> = {
    yes: { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } },
    no: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } },
    na: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } },
};
const ANSWER_LABEL: Record<string, string> = { yes: "Yes", no: "No", na: "N/A" };
const border: Partial<ExcelJS.Borders> = { top: { style: "thin", color: { argb: "FFE5E7EB" } }, bottom: { style: "thin", color: { argb: "FFE5E7EB" } }, left: { style: "thin", color: { argb: "FFE5E7EB" } }, right: { style: "thin", color: { argb: "FFE5E7EB" } } };

function styleHeader(row: ExcelJS.Row) {
    row.eachCell((c) => {
        c.fill = HEADER_FILL;
        c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
        c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        c.border = border;
    });
    row.height = 34;
}

const shortQ = (q: string) => (q.length > 48 ? `${q.slice(0, 45)}…` : q);

export interface ExportMeta { from?: string; to?: string; filters?: string; generatedBy?: string }

export function buildReviewWorkbook(forms: any[], tasksById: Map<string, any>, meta: ExportMeta = {}) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync";
    wb.created = new Date();

    // Sheet order: Summary · Review Forms · Revisions (Summary is filled in after the rows).
    const sum = wb.addWorksheet("Summary");

    // ── Sheet 2: Review Forms ──
    const ws = wb.addWorksheet("Review Forms", { views: [{ state: "frozen", xSplit: 3, ySplit: 1 }] });
    const cols: { header: string; key: string; width: number; note?: string; wrap?: boolean }[] = [
        { header: "Submitted on", key: "submitted", width: 17 },
        { header: "Client", key: "client", width: 22 },
        { header: "Project No.", key: "projectNo", width: 13 },
        { header: "Project name", key: "projectName", width: 30, wrap: true },
        { header: "Task assigned", key: "assigned", width: 13 },
        { header: "Task completed", key: "completed", width: 13 },
        { header: "Order type(s)", key: "orderType", width: 18, wrap: true },
        { header: "Team member(s)", key: "team", width: 22, wrap: true },
        { header: "1st QC", key: "firstQc", width: 18, wrap: true },
        { header: "2nd QC / reviewer", key: "reviewer", width: 18 },
        { header: "Reviewer role", key: "role", width: 16 },
    ];
    VERIFICATION_POINTS.forEach((p, i) => {
        cols.push({ header: `Q${i + 1} ${shortQ(p.question)}`, key: `${p.key}_a`, width: 12, note: p.question });
        cols.push({ header: `Q${i + 1} comment`, key: `${p.key}_c`, width: 30, wrap: true, note: p.question });
    });
    REWORK_CAUSES.forEach((c) => {
        if (c.other) cols.push({ header: "Other cause (describe)", key: `${c.key}_t`, width: 22, wrap: true });
        cols.push({ header: `${c.label} %`, key: `${c.key}_p`, width: 11 });
        cols.push({ header: `${c.label} remarks`, key: `${c.key}_r`, width: 24, wrap: true });
    });
    cols.push(
        { header: "No rework", key: "noRework", width: 10 },
        { header: "Total %", key: "total", width: 9 },
        { header: "2nd QC remarks", key: "remarks", width: 40, wrap: true },
        { header: "Edited", key: "edits", width: 8 },
        { header: "Last edited by", key: "lastEditBy", width: 18 },
        { header: "Last edited on", key: "lastEditOn", width: 17 },
    );
    ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
    styleHeader(ws.getRow(1));
    cols.forEach((c, i) => { if (c.note) ws.getRow(1).getCell(i + 1).note = c.note; });

    for (const f of forms) {
        const t = tasksById.get(String(f.taskId)) || {};
        const row: Record<string, any> = {
            submitted: fmtDateTime(f.submittedAt),
            client: f.clientName || t.project?.clientName || "",
            projectNo: f.projectNumber || t.project?.projectNumber || "",
            projectName: f.projectName || t.project?.projectName || "",
            assigned: fmtDate(t.assignedDate),
            completed: fmtDate(t.completedAt),
            orderType: (t.orderType || []).join(", "),
            team: names(f.header?.teamMembers),
            firstQc: names(f.header?.firstQc),
            reviewer: f.submittedByName || f.header?.secondQc?.name || "",
            role: f.submittedByRole || "",
            noRework: f.noRework ? "Yes" : "No",
            total: f.noRework ? 0 : f.totalPercent,
            remarks: f.remarks || "",
            edits: (f.revisions || []).length,
        };
        for (const a of f.answers || []) { row[`${a.key}_a`] = ANSWER_LABEL[a.answer] || a.answer; row[`${a.key}_c`] = a.comment || ""; }
        for (const c of f.causes || []) { row[`${c.key}_p`] = c.percent; row[`${c.key}_r`] = c.remarks || ""; if (c.otherText) row[`${c.key}_t`] = c.otherText; }
        const last = (f.revisions || [])[f.revisions?.length - 1];
        if (last) { row.lastEditBy = last.byName || ""; row.lastEditOn = fmtDateTime(last.at); }

        const r = ws.addRow(row);
        r.alignment = { vertical: "top" };
        cols.forEach((c, i) => {
            const cell = r.getCell(i + 1);
            cell.border = border;
            if (c.wrap) cell.alignment = { vertical: "top", wrapText: true };
            if (c.key.endsWith("_a")) {
                const k = String(cell.value || "").toLowerCase().replace("n/a", "na");
                if (ANSWER_FILL[k]) { cell.fill = ANSWER_FILL[k]; cell.alignment = { vertical: "top", horizontal: "center" }; cell.font = { bold: true, color: { argb: k === "no" ? "FFB91C1C" : k === "yes" ? "FF047857" : "FF4B5563" } }; }
            }
        });
    }
    if (forms.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };

    // ── Sheet 1: Summary ──
    sum.columns = [{ width: 44 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];
    const title = sum.addRow([`${TITLE} — Report`]);
    title.font = { bold: true, size: 15, color: { argb: "FF1E3A8A" } };
    sum.addRow([`Period: ${meta.from ? fmtDate(meta.from) : "…"} to ${meta.to ? fmtDate(meta.to) : "…"}`]);
    if (meta.filters) sum.addRow([`Filters: ${meta.filters}`]);
    sum.addRow([`Generated ${fmtDateTime(new Date())}${meta.generatedBy ? ` by ${meta.generatedBy}` : ""}`]).font = { italic: true, color: { argb: "FF6B7280" } };
    sum.addRow([]);

    const section = (label: string, headers: string[]) => {
        sum.addRow([]);
        const h = sum.addRow([label, ...headers.slice(1)]);
        h.eachCell((c) => { c.fill = HEADER_FILL; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.border = border; });
    };
    const kv = (k: string, v: any) => { const r = sum.addRow([k, v]); r.getCell(1).font = { bold: true }; };

    const noRework = forms.filter((f) => f.noRework).length;
    kv("Review forms", forms.length);
    kv("No rework", `${noRework}${forms.length ? ` (${Math.round((noRework / forms.length) * 100)}%)` : ""}`);

    // Forms by client
    const byClient = new Map<string, { n: number; noRework: number }>();
    forms.forEach((f) => { const k = f.clientName || "—"; const e = byClient.get(k) || { n: 0, noRework: 0 }; e.n++; if (f.noRework) e.noRework++; byClient.set(k, e); });
    section("Forms by client", ["Client", "Forms", "No rework"]);
    [...byClient.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([k, v]) => sum.addRow([k, v.n, v.noRework]).eachCell((c) => (c.border = border)));

    // Rework causes
    section("Rework causes", ["Cause", "Forms", "Total %", "Average %"]);
    const causeRows = REWORK_CAUSES.map((c) => {
        const hits = forms.flatMap((f) => (f.causes || []).filter((x: any) => x.key === c.key));
        const totalPct = hits.reduce((s: number, x: any) => s + (x.percent || 0), 0);
        return [c.label, hits.length, totalPct, hits.length ? Math.round((totalPct / hits.length) * 10) / 10 : 0];
    }).sort((a: any, b: any) => b[2] - a[2]);
    const firstCauseRow = sum.rowCount + 1;
    causeRows.forEach((r) => sum.addRow(r).eachCell((c) => (c.border = border)));
    if (causeRows.length && forms.length) {
        sum.addConditionalFormatting({
            ref: `C${firstCauseRow}:C${firstCauseRow + causeRows.length - 1}`,
            rules: [{ type: "dataBar", priority: 1, cfvo: [{ type: "min" }, { type: "max" }], color: { argb: "FF60A5FA" } } as any],
        });
    }

    // Verification points
    section("Verification points", ["Question", "Yes", "No", "N/A"]);
    VERIFICATION_POINTS.forEach((p, i) => {
        const answers = forms.map((f) => (f.answers || []).find((a: any) => a.key === p.key)?.answer);
        const r = sum.addRow([`Q${i + 1}. ${p.question}`, answers.filter((a) => a === "yes").length, answers.filter((a) => a === "no").length, answers.filter((a) => a === "na").length]);
        r.getCell(1).alignment = { wrapText: true, vertical: "top" };
        r.eachCell((c) => (c.border = border));
        if ((r.getCell(3).value as number) > 0) r.getCell(3).font = { bold: true, color: { argb: "FFB91C1C" } };
    });

    // Reviewers
    section("Reviewers", ["Reviewer", "Forms"]);
    const byReviewer = new Map<string, number>();
    forms.forEach((f) => byReviewer.set(f.submittedByName || "—", (byReviewer.get(f.submittedByName || "—") || 0) + 1));
    [...byReviewer.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v]) => sum.addRow([k, v]).eachCell((c) => (c.border = border)));

    // ── Sheet 3: Revisions ──
    const rev = wb.addWorksheet("Revisions", { views: [{ state: "frozen", ySplit: 1 }] });
    rev.columns = [
        { header: "Project No.", key: "p", width: 14 }, { header: "Client", key: "c", width: 22 },
        { header: "Edited on", key: "at", width: 18 }, { header: "Edited by", key: "by", width: 20 },
        { header: "Reason", key: "reason", width: 40 }, { header: "Changed fields", key: "fields", width: 50 },
    ];
    styleHeader(rev.getRow(1));
    forms.forEach((f) => (f.revisions || []).forEach((r: any) => {
        const row = rev.addRow({ p: f.projectNumber, c: f.clientName, at: fmtDateTime(r.at), by: r.byName, reason: r.reason, fields: (r.changes || []).map((c: any) => c.field).join(", ") });
        row.alignment = { vertical: "top", wrapText: true };
    }));
    if (rev.rowCount === 1) rev.addRow({ p: "No override edits in this period." });

    return wb;
}

export async function exportReviewForms(filter: ReviewFilter, meta: ExportMeta) {
    const forms: any[] = await TaskReviewForm.find(reviewMatch(filter)).sort({ submittedAt: 1 }).lean();
    const taskIds = [...new Set(forms.map((f) => String(f.taskId)))];
    const tasks: any[] = taskIds.length
        ? await Task.find({ _id: { $in: taskIds } }).select("assignedDate completedAt project orderType draftingStatus").lean()
        : [];
    const tasksById = new Map(tasks.map((t) => [String(t._id), t]));
    return { workbook: buildReviewWorkbook(forms, tasksById, meta), count: forms.length };
}
