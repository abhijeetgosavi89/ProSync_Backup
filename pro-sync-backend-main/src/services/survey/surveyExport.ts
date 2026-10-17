import ExcelJS from "exceljs";
import moment from "moment-timezone";
import { questionsOf, computeInsights, labelFor, responseScore, LOW_SAMPLE, Answers } from "./logic";

/**
 * 360° Survey Excel: Summary · Per Person · Question Analysis · Responses ·
 * Comments · Participation. Responses and comments carry NO rater column and
 * are shuffled. `buildSurveyWorkbook` is pure so it can be tested without a DB.
 */

const IST = "Asia/Kolkata";
const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
const border: Partial<ExcelJS.Borders> = ["top", "bottom", "left", "right"].reduce((b: any, k) => ({ ...b, [k]: { style: "thin", color: { argb: "FFE5E7EB" } } }), {});
const fmtDate = (d: any) => (d ? moment.tz(d, IST).format("DD MMM YYYY") : "");
const SCORE_FILLS = ["FFFEE2E2", "FFFEF3C7", "FFFEF9C3", "FFDCFCE7", "FFBBF7D0"]; // NI → E

function shuffle<T>(arr: T[]): T[] { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function header(ws: ExcelJS.Worksheet, row: ExcelJS.Row) {
    row.eachCell((c) => {
        c.fill = HEADER_FILL;
        c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
        c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        c.border = border;
    });
    row.height = 32;
}

/** Colour a 1–5 average cell from red to green. */
function scoreFill(cell: ExcelJS.Cell, v: number | null | undefined) {
    if (v === null || v === undefined || !Number.isFinite(v)) return;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SCORE_FILLS[Math.min(4, Math.max(0, Math.round(v) - 1))] } };
    cell.numFmt = "0.00";
}

export interface SurveyExportInput {
    survey: { title: string; status: string; startAt?: Date; endAt?: Date; launchedAt?: Date; resultsReleased?: boolean };
    template: any;
    responses: { subjectId: string; submittedOn?: Date; answers: Answers }[];
    subjects: Map<string, { name: string; designation?: string; department?: string }>;
    participation: { rater: string; designation?: string; invited: number; submitted: number; pending: number; excused: number; lastRemindedAt?: Date | null; sharedTasks?: number; noSharedWork?: number }[];
    ratingPeriod?: { from: Date; to: Date; label: string } | null;
    /** Per pair shared work (rater ↔ subject) — status only, never answers. */
    sharedWork?: { rater: string; raterDesignation?: string; subject: string; subjectDesignation?: string; status: string; sharedTasks: number; raterHours: number; subjectHours: number; raterRoles: string; subjectRoles: string; lastWorked: Date | null }[];
    counts: { total: number; submitted: number; pending: number; in_progress: number; excused: number; completion: number };
    generatedBy?: string;
    includeLowSample?: boolean;
    /** Multi-form surveys: add this form's sheets to an existing workbook, names prefixed (e.g. "F1 "). */
    workbook?: ExcelJS.Workbook;
    prefix?: string;
    /** Include the survey-wide sheets (Participation, Shared Work). Default true. */
    surveyWide?: boolean;
    /** Export with names: raterId → name, adds a "Rater" column to Responses. */
    raterNames?: Map<string, string>;
}

export function buildSurveyWorkbook(input: SurveyExportInput) {
    const { survey, template: tpl, subjects } = input;
    const ins = computeInsights(tpl, input.responses, subjects as any);
    const scale = tpl?.ratingScale || [];
    const ratingQs = questionsOf(tpl).filter((q) => q.type === "rating" && q.key !== "overall");
    const people = ins.people.filter((p) => input.includeLowSample !== false || !p.lowSample);

    const wb = input.workbook || new ExcelJS.Workbook();
    if (!input.workbook) { wb.creator = "ProSync"; wb.created = new Date(); }
    const pfx = input.prefix || "";

    // ── 1. Summary ──
    const sum = wb.addWorksheet(`${pfx}Summary`);
    sum.columns = [{ width: 46 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }];
    const t = sum.addRow([`${survey.title} — 360° Survey report`]);
    t.font = { bold: true, size: 15, color: { argb: "FF1E3A8A" } };
    sum.addRow([`Form: ${tpl?.name || ""} (${tpl?.raterLabel || "Rater"} → ${tpl?.subjectLabel || "Person"})`]);
    if (input.ratingPeriod) sum.addRow([`Feedback about work during: ${input.ratingPeriod.label} (${fmtDate(input.ratingPeriod.from)} → ${fmtDate(input.ratingPeriod.to)})`]).font = { bold: true };
    sum.addRow([`Open for answers: ${fmtDate(survey.startAt)} → ${fmtDate(survey.endAt)} · Status: ${survey.status}${survey.resultsReleased ? " · Results released" : ""}`]);
    sum.addRow([`Generated ${moment.tz(IST).format("DD MMM YYYY HH:mm")}${input.generatedBy ? ` by ${input.generatedBy}` : ""} · Responses are anonymous`]).font = { italic: true, color: { argb: "FF6B7280" } };
    sum.addRow([]);

    const block = (title: string, cols: string[]) => {
        sum.addRow([]);
        const r = sum.addRow([title, ...cols]);
        r.eachCell((c) => { c.fill = HEADER_FILL; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.border = border; });
    };
    const kv = (k: string, v: any) => { const r = sum.addRow([k, v]); r.getCell(1).font = { bold: true }; r.eachCell((c) => (c.border = border)); return r; };

    block("Participation", ["Value"]);
    const expected = input.counts.total - input.counts.excused;
    kv("Pairs invited", input.counts.total);
    kv("Submitted", input.counts.submitted);
    kv("In progress", input.counts.in_progress);
    kv("Not started", input.counts.pending);
    kv("Excused", input.counts.excused);
    kv("Completion", `${expected ? Math.round((input.counts.submitted / expected) * 100) : 0}%`);
    kv("People rated (with responses)", ins.people.length);

    block("Scores", ["Value"]);
    const avgRow = kv("Company average (overall)", ins.companyAvg);
    scoreFill(avgRow.getCell(2), ins.companyAvg as number);
    kv("Company rating", ins.companyLabel);

    block("Rating distribution (all rating answers)", ["Count", "Share"]);
    const totalRatings = ins.distribution.reduce((a, b) => a + b, 0);
    scale.forEach((s: any, i: number) => {
        const r = sum.addRow([`${s.value}. ${s.label}`, ins.distribution[i] || 0, totalRatings ? (ins.distribution[i] || 0) / totalRatings : 0]);
        r.getCell(3).numFmt = "0%";
        r.eachCell((c) => (c.border = border));
    });

    block("Section averages", ["Average", "Rating"]);
    ins.sections.forEach((s) => { const r = sum.addRow([s.title, s.avg, labelFor(tpl, s.avg)]); scoreFill(r.getCell(2), s.avg as number); r.eachCell((c) => (c.border = border)); });

    block("Strongest questions (company-wide)", ["Average", "% Good+"]);
    ins.topQuestions.forEach((q) => { const r = sum.addRow([q.title, q.avg, q.pctGoodOrBetter !== null ? q.pctGoodOrBetter / 100 : null]); scoreFill(r.getCell(2), q.avg as number); r.getCell(3).numFmt = "0%"; r.eachCell((c) => (c.border = border)); });
    block("Needs most attention (company-wide)", ["Average", "% Good+"]);
    ins.bottomQuestions.forEach((q) => { const r = sum.addRow([q.title, q.avg, q.pctGoodOrBetter !== null ? q.pctGoodOrBetter / 100 : null]); scoreFill(r.getCell(2), q.avg as number); r.getCell(3).numFmt = "0%"; r.eachCell((c) => (c.border = border)); });

    for (const ch of ins.choices) {
        block(ch.title, ["Count"]);
        ch.counts.forEach((c) => sum.addRow([c.option, c.count]).eachCell((x) => (x.border = border)));
    }

    // Key insights (plain-language bullets)
    block("Key insights", []);
    const bullets: string[] = [];
    if (ins.companyAvg !== null) bullets.push(`Overall the team is rated ${ins.companyLabel} (${ins.companyAvg} / ${scale.length || 5}).`);
    if (ins.topQuestions[0]) bullets.push(`Strongest area: “${ins.topQuestions[0].title}” (${ins.topQuestions[0].avg}).`);
    if (ins.bottomQuestions[0]) bullets.push(`Biggest opportunity: “${ins.bottomQuestions[0].title}” (${ins.bottomQuestions[0].avg}).`);
    const sortedSections = [...ins.sections].filter((s) => s.avg !== null).sort((a, b) => (b.avg as number) - (a.avg as number));
    if (sortedSections.length > 1) bullets.push(`Best section: ${sortedSections[0].title}; weakest: ${sortedSections[sortedSections.length - 1].title}.`);
    const low = ins.people.filter((p) => p.lowSample).length;
    if (low) bullets.push(`${low} person(s) have fewer than ${LOW_SAMPLE} responses — treat their scores with care (and the rater may be identifiable).`);
    if (expected && input.counts.submitted < expected) bullets.push(`${expected - input.counts.submitted} feedback(s) still outstanding.`);
    bullets.forEach((b) => sum.addRow([`• ${b}`]).getCell(1).alignment = { wrapText: true });

    // ── 2. Per Person ──
    const pp = wb.addWorksheet(`${pfx}Per Person`, { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });
    const ppCols = [
        { header: "Person", key: "name", width: 24 },
        { header: "Designation", key: "designation", width: 18 },
        { header: "Department", key: "department", width: 16 },
        { header: "Responses", key: "n", width: 11 },
        { header: "Low sample", key: "low", width: 11 },
        { header: "Overall avg", key: "overall", width: 12 },
        { header: "Rating", key: "label", width: 16 },
        { header: "vs company", key: "vs", width: 11 },
        ...ins.sections.map((s, i) => ({ header: s.title, key: `sec${i}`, width: 16 })),
        { header: "Strongest question", key: "top", width: 30 },
        { header: "Weakest question", key: "bottom", width: 30 },
        ...ins.choices.map((c, i) => ({ header: `${c.title} (most chosen)`, key: `ch${i}`, width: 22 })),
    ];
    pp.columns = ppCols;
    header(pp, pp.getRow(1));
    for (const p of people) {
        const row: any = {
            name: p.subject?.name || "—", designation: p.subject?.designation || "", department: p.subject?.department || "",
            n: p.responses, low: p.lowSample ? "Yes" : "", overall: p.overall, label: p.overallLabel, vs: p.vsCompany,
            top: p.top[0] ? `${p.top[0].title} (${p.top[0].avg})` : "", bottom: p.bottom[0] ? `${p.bottom[0].title} (${p.bottom[0].avg})` : "",
        };
        p.sections.forEach((s, i) => (row[`sec${i}`] = s.avg));
        p.choices.forEach((c, i) => (row[`ch${i}`] = c.top || ""));
        const r = pp.addRow(row);
        r.eachCell((c) => (c.border = border));
        scoreFill(r.getCell("overall"), p.overall as number);
        p.sections.forEach((s, i) => scoreFill(r.getCell(`sec${i}`), s.avg as number));
        if (p.vsCompany !== null) { r.getCell("vs").numFmt = "+0.00;-0.00;0.00"; r.getCell("vs").font = { color: { argb: (p.vsCompany as number) >= 0 ? "FF047857" : "FFB91C1C" } }; }
        if (p.lowSample) r.getCell("low").font = { bold: true, color: { argb: "FFB45309" } };
    }
    if (people.length) pp.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ppCols.length } };

    // ── 3. Question Analysis ──
    const qa = wb.addWorksheet(`${pfx}Question Analysis`, { views: [{ state: "frozen", ySplit: 1 }] });
    qa.columns = [
        { header: "#", key: "i", width: 5 }, { header: "Section", key: "section", width: 22 }, { header: "Question", key: "title", width: 34 },
        { header: "Full question", key: "prompt", width: 60 }, { header: "Answers", key: "n", width: 9 }, { header: "Average", key: "avg", width: 10 },
        { header: "Std dev", key: "sd", width: 9 },
        ...scale.map((s: any) => ({ header: s.label, key: `d${s.value}`, width: 12 })),
        { header: "% Good or better", key: "good", width: 12 },
    ];
    header(qa, qa.getRow(1));
    const firstQ = 2;
    ins.questions.forEach((q, i) => {
        const row: any = { i: i + 1, section: q.section, title: q.title, prompt: q.prompt, n: q.n, avg: q.avg, sd: q.sd, good: q.pctGoodOrBetter !== null ? q.pctGoodOrBetter / 100 : null };
        scale.forEach((s: any, k: number) => (row[`d${s.value}`] = q.dist[k] || 0));
        const r = qa.addRow(row);
        r.getCell("prompt").alignment = { wrapText: true, vertical: "top" };
        r.getCell("good").numFmt = "0%";
        scoreFill(r.getCell("avg"), q.avg as number);
        r.eachCell((c) => (c.border = border));
    });
    if (ins.questions.length) {
        const avgCol = qa.getColumn("avg").letter;
        qa.addConditionalFormatting({ ref: `${avgCol}${firstQ}:${avgCol}${firstQ + ins.questions.length - 1}`, rules: [{ type: "dataBar", priority: 1, cfvo: [{ type: "num", value: 1 }, { type: "num", value: scale.length || 5 }], color: { argb: "FF60A5FA" } } as any] });
    }

    // ── 4. Responses (anonymous, shuffled) ──
    const rs = wb.addWorksheet(`${pfx}Responses`, { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });
    const allQs = questionsOf(tpl);
    const rsCols: any[] = [
        ...(input.raterNames ? [{ header: "Rater", key: "rater", width: 24 }] : []),
        { header: "Person rated", key: "person", width: 24 }, { header: "Designation", key: "designation", width: 18 },
        { header: "Submitted (day)", key: "day", width: 14 }, { header: "Score", key: "score", width: 9 },
    ];
    allQs.forEach((q) => {
        if (q.type === "rating") rsCols.push({ header: q.title, key: q.key, width: 14 });
        else if (q.type === "single_choice") { rsCols.push({ header: q.title, key: q.key, width: 20 }); if (q.allowOther) rsCols.push({ header: `${q.title} — other`, key: `${q.key}_o`, width: 22 }); }
        else rsCols.push({ header: q.title, key: q.key, width: 40 });
    });
    rs.columns = rsCols;
    header(rs, rs.getRow(1));
    allQs.forEach((q, i) => { if (q.prompt) rs.getRow(1).getCell(rsCols.findIndex((c) => c.key === q.key) + 1).note = q.prompt; });
    const peopleIds = new Set(people.map((p) => p.subjectId));
    for (const resp of shuffle(input.responses.filter((r) => peopleIds.has(String(r.subjectId))))) {
        const subj = subjects.get(String(resp.subjectId));
        const row: any = { person: subj?.name || "—", designation: subj?.designation || "", day: fmtDate(resp.submittedOn), score: responseScore(tpl, resp.answers) };
        if (input.raterNames) row.rater = input.raterNames.get(String((resp as any).raterId || "")) || "(not linked)";
        for (const q of allQs) {
            const a = resp.answers[q.key];
            if (!a) continue;
            if (q.type === "rating") row[q.key] = a.value !== undefined ? `${a.value} · ${labelFor(tpl, a.value as number)}` : "";
            else if (q.type === "single_choice") { row[q.key] = a.value === "__other" ? "Other" : a.value; if (a.value === "__other") row[`${q.key}_o`] = a.text || ""; }
            else row[q.key] = a.text || "";
        }
        const r = rs.addRow(row);
        scoreFill(r.getCell("score"), row.score);
        allQs.forEach((q) => {
            const cell = r.getCell(q.key);
            if (q.type === "rating") { const v = resp.answers[q.key]?.value as number; if (v) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SCORE_FILLS[Math.min(4, v - 1)] } }; }
            if (q.type === "text") cell.alignment = { wrapText: true, vertical: "top" };
        });
    }
    if (rs.rowCount > 1) rs.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: rsCols.length } };

    // ── 5. Comments (grouped by person, shuffled) ──
    const cm = wb.addWorksheet(`${pfx}Comments`, { views: [{ state: "frozen", ySplit: 1 }] });
    cm.columns = [{ header: "Person", key: "p", width: 24 }, { header: "Designation", key: "d", width: 18 }, { header: "Question", key: "q", width: 30 }, { header: "Comment", key: "c", width: 80 }];
    header(cm, cm.getRow(1));
    for (const p of people) {
        for (const group of p.comments) for (const text of group.answers) {
            const r = cm.addRow({ p: p.subject?.name || "—", d: p.subject?.designation || "", q: group.title, c: text });
            r.getCell("c").alignment = { wrapText: true, vertical: "top" };
        }
        for (const ch of p.choices) for (const text of ch.otherTexts) cm.addRow({ p: p.subject?.name || "—", d: p.subject?.designation || "", q: `${ch.title} — Other`, c: text });
    }
    if (cm.rowCount === 1) cm.addRow({ p: "No written comments." });

    if (input.surveyWide !== false) {
    // ── 6. Participation (status only) ──
    const pt = wb.addWorksheet("Participation", { views: [{ state: "frozen", ySplit: 1 }] });
    pt.columns = [
        { header: "Rater", key: "r", width: 24 }, { header: "Designation", key: "d", width: 18 }, { header: "Invited", key: "i", width: 9 },
        { header: "Submitted", key: "s", width: 10 }, { header: "Pending", key: "p", width: 9 }, { header: "Excused", key: "e", width: 9 },
        { header: "Last reminder", key: "lr", width: 16 }, { header: "Overdue", key: "o", width: 9 },
        { header: "Shared tasks (all pairs)", key: "st", width: 22 }, { header: "Pairs with no shared work", key: "ns", width: 24 },
    ];
    header(pt, pt.getRow(1));
    const overdue = survey.endAt ? new Date(survey.endAt).getTime() < Date.now() : false;
    for (const x of [...input.participation].sort((a, b) => b.pending - a.pending || a.rater.localeCompare(b.rater))) {
        const r = pt.addRow({ r: x.rater, d: x.designation || "", i: x.invited, s: x.submitted, p: x.pending, e: x.excused, lr: fmtDate(x.lastRemindedAt), o: overdue && x.pending ? "Yes" : "", st: x.sharedTasks ?? "", ns: x.noSharedWork || "" });
        if (x.noSharedWork) r.getCell("ns").font = { bold: true, color: { argb: "FFB45309" } };
        if (x.pending) r.getCell("p").font = { bold: true, color: { argb: "FFB45309" } };
        r.eachCell((c) => (c.border = border));
    }
    pt.addRow([]);
    pt.addRow(["Shows who has submitted — never what anyone answered."]).font = { italic: true, color: { argb: "FF6B7280" } };

    // ── 7. Shared work (who worked with whom in the rating period) ──
    if (input.sharedWork?.length) {
        const sw = wb.addWorksheet("Shared Work", { views: [{ state: "frozen", ySplit: 1 }] });
        sw.columns = [
            { header: "Rater", key: "r", width: 24 }, { header: "Rater designation", key: "rd", width: 18 }, { header: "Rater role(s)", key: "rr", width: 20 },
            { header: "Person rated", key: "s", width: 24 }, { header: "Designation", key: "sd", width: 18 }, { header: "Their role(s)", key: "sr", width: 20 },
            { header: "Shared tasks", key: "t", width: 13 }, { header: "Rater hours", key: "rh", width: 12 }, { header: "Their hours", key: "sh", width: 12 },
            { header: "Last worked together", key: "lw", width: 20 }, { header: "Status", key: "st", width: 12 },
        ];
        header(sw, sw.getRow(1));
        const STATUS: Record<string, string> = { submitted: "Submitted", pending: "Not started", in_progress: "In progress", excused: "Excused" };
        for (const x of [...input.sharedWork].sort((a, b) => a.rater.localeCompare(b.rater) || b.sharedTasks - a.sharedTasks)) {
            const r = sw.addRow({ r: x.rater, rd: x.raterDesignation || "", rr: x.raterRoles, s: x.subject, sd: x.subjectDesignation || "", sr: x.subjectRoles, t: x.sharedTasks, rh: x.raterHours, sh: x.subjectHours, lw: fmtDate(x.lastWorked), st: STATUS[x.status] || x.status });
            if (!x.sharedTasks) r.getCell("t").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
            r.eachCell((c) => (c.border = border));
        }
        sw.addRow([]);
        sw.addRow([`Live tasks where both people are on the team and at least one logged hours during ${input.ratingPeriod?.label || "the rating period"}. Frozen at launch. Never shows answers.`]).font = { italic: true, color: { argb: "FF6B7280" } };
    }

    }

    return { workbook: wb, insights: ins };
}
