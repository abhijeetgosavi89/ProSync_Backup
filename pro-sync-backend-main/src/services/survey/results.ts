import moment from "moment-timezone";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import { Survey, SurveyResponse } from "../../models/surveyModel/survey.models";
import Employee from "../../models/employeeModel/employee.model";
import { decrypt } from "../../utils/fieldCrypto";
import { responseScore, labelFor } from "./logic";

/**
 * 360° Results — every submitted form, scored, grouped by person and by month.
 * Visible to survey managers WITH rater names (decision Oct 2026).
 *
 * Month of a response = the month of its survey's rating period (what the feedback is
 * about); surveys without a rating period use the submission day.
 */

const IST = "Asia/Kolkata";
const r2 = (n: number) => Math.round(n * 100) / 100;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const nameOf = (e: any) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || "—";

export interface Scored {
    responseId: string; surveyId: string; surveyTitle: string; month: string;
    subjectId: string; raterId: string; assignmentId: string;
    templateId: string; formName: string; score: number | null; label: string;
    sections: { title: string; avg: number | null }[]; submittedOn: Date | null; tpl: any;
}

const formOfSurvey = (s: any, templateId?: any) => (s?.formMode === "auto" ? s?.formSnapshots?.[String(templateId)] : s?.templateSnapshot) || null;

/** Pure: score one response's sections. */
export function sectionScores(tpl: any, answers: any) {
    return (tpl?.sections || [])
        .filter((sec: any) => (sec.questions || []).some((q: any) => q.type === "rating" && q.key !== "overall"))
        .map((sec: any) => {
            const vals = (sec.questions || []).filter((q: any) => q.type === "rating" && q.key !== "overall").map((q: any) => answers?.[q.key]?.value).filter((v: any) => Number.isInteger(v));
            const m = mean(vals);
            return { title: sec.title, avg: m === null ? null : r2(m) };
        });
}

/** Months "YYYY-MM" from `fromMonth` to `toMonth` inclusive. */
export function monthsBetween(fromMonth: string, toMonth: string) {
    const out: string[] = [];
    let m = moment.tz(`${fromMonth}-01`, IST);
    const end = moment.tz(`${toMonth}-01`, IST);
    while (m.isSameOrBefore(end) && out.length < 60) { out.push(m.format("YYYY-MM")); m = m.add(1, "month"); }
    return out;
}

/** All scored responses whose month is within [fromMonth, toMonth]. */
async function loadScored(fromMonth: string, toMonth: string): Promise<Scored[]> {
    const from = moment.tz(`${fromMonth}-01`, IST).startOf("month").toDate();
    const to = moment.tz(`${toMonth}-01`, IST).endOf("month").toDate();
    const surveys: any[] = await Survey.find({
        status: { $ne: "cancelled" },
        $or: [
            { "ratingPeriod.from": { $lte: to }, "ratingPeriod.to": { $gte: from } },
            { ratingPeriod: { $exists: false }, startAt: { $lte: to }, endAt: { $gte: moment(from).subtract(2, "months").toDate() } },
            { "ratingPeriod.from": null, startAt: { $lte: to }, endAt: { $gte: moment(from).subtract(2, "months").toDate() } },
        ],
    }).select("title formMode formSnapshots templateSnapshot templateId ratingPeriod startAt").lean();
    if (!surveys.length) return [];
    const sById = new Map(surveys.map((s) => [String(s._id), s]));
    const rows: any[] = await SurveyResponse.find({ surveyId: { $in: surveys.map((s) => s._id) } }).lean();
    const out: Scored[] = [];
    for (const r of rows) {
        const s = sById.get(String(r.surveyId));
        const tpl = formOfSurvey(s, r.templateId || s?.templateId);
        let answers: any = {};
        try { answers = JSON.parse(r.encrypted ? decrypt(r.payload) : r.payload); } catch { continue; }
        const month = s?.ratingPeriod?.from ? moment.tz(s.ratingPeriod.from, IST).format("YYYY-MM") : moment.tz(r.submittedOn, IST).format("YYYY-MM");
        if (month < fromMonth || month > toMonth) continue;
        const score = tpl ? responseScore(tpl, answers) : null;
        out.push({
            responseId: String(r._id), surveyId: String(r.surveyId), surveyTitle: s?.title || "", month,
            subjectId: String(r.subjectId), raterId: r.raterId ? String(r.raterId) : "", assignmentId: r.assignmentId ? String(r.assignmentId) : "",
            templateId: String(r.templateId || ""), formName: tpl?.name || "", score: score === null ? null : r2(score), label: tpl ? labelFor(tpl, score) : "—",
            sections: tpl ? sectionScores(tpl, answers) : [], submittedOn: r.submittedOn || null, tpl,
        });
    }
    return out;
}

async function names(ids: string[]) {
    const list: any[] = await Employee.find({ _id: { $in: ids.filter((x) => mongoose.isValidObjectId(x)) } }).select("firstName lastName designation color initials").lean();
    return new Map(list.map((e) => [String(e._id), { name: nameOf(e), designation: e.designation || "", color: e.color || "", initials: e.initials || "" }]));
}

const avgOf = (list: Scored[]) => { const m = mean(list.map((x) => x.score).filter((v): v is number => v !== null)); return m === null ? null : r2(m); };
const prevMonth = (m: string) => moment.tz(`${m}-01`, IST).subtract(1, "month").format("YYYY-MM");

/** Month overview: people, raters, team average and 12-month trend. */
export async function resultsOverview(opts: { month: string; formName?: string }) {
    const month = /^\d{4}-\d{2}$/.test(opts.month || "") ? opts.month : moment.tz(IST).subtract(1, "month").format("YYYY-MM");
    const fromMonth = moment.tz(`${month}-01`, IST).subtract(11, "months").format("YYYY-MM");
    let all = await loadScored(fromMonth, month);
    const forms = [...new Set(all.filter((x) => x.month === month).map((x) => x.formName).filter(Boolean))].sort();
    if (opts.formName) all = all.filter((x) => x.formName === opts.formName);
    const cur = all.filter((x) => x.month === month);
    const prev = all.filter((x) => x.month === prevMonth(month));
    const people = await names([...new Set([...cur.map((x) => x.subjectId), ...cur.map((x) => x.raterId)].filter(Boolean))]);

    const bySubject = new Map<string, Scored[]>();
    for (const x of cur) { if (!bySubject.has(x.subjectId)) bySubject.set(x.subjectId, []); bySubject.get(x.subjectId)!.push(x); }
    const subjects = [...bySubject.entries()].map(([id, list]) => {
        const avg = avgOf(list);
        const p = avgOf(prev.filter((x) => x.subjectId === id));
        const scores = list.map((x) => x.score).filter((v): v is number => v !== null);
        const formsUsed = new Map<string, Scored[]>();
        for (const x of list) { if (!formsUsed.has(x.formName)) formsUsed.set(x.formName, []); formsUsed.get(x.formName)!.push(x); }
        return {
            subjectId: id, ...(people.get(id) || { name: "Unknown", designation: "" }),
            responses: list.length, raters: new Set(list.map((x) => x.raterId).filter(Boolean)).size,
            avg, label: list[0]?.tpl ? labelFor(list[0].tpl, avg) : "—", min: scores.length ? Math.min(...scores) : null, max: scores.length ? Math.max(...scores) : null,
            prevAvg: p, delta: avg !== null && p !== null ? r2(avg - p) : null,
            forms: [...formsUsed.entries()].map(([name, l]) => ({ name, count: l.length, avg: avgOf(l) })),
            lastSubmitted: list.map((x) => x.submittedOn).filter(Boolean).sort().pop() || null,
        };
    }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));

    const teamAvg = avgOf(cur);
    const byRater = new Map<string, Scored[]>();
    for (const x of cur) { if (!x.raterId) continue; if (!byRater.has(x.raterId)) byRater.set(x.raterId, []); byRater.get(x.raterId)!.push(x); }
    const raters = [...byRater.entries()].map(([id, list]) => {
        const given = avgOf(list);
        // How this rater scores compared with what OTHER raters gave the same people.
        const diffs: number[] = [];
        for (const x of list) {
            const others = cur.filter((y) => y.subjectId === x.subjectId && y.raterId !== id && y.score !== null);
            const o = mean(others.map((y) => y.score as number));
            if (o !== null && x.score !== null) diffs.push(x.score - o);
        }
        const vsOthers = diffs.length ? r2(mean(diffs) as number) : null;
        return { raterId: id, ...(people.get(id) || { name: "Unknown", designation: "" }), given: list.length, avgGiven: given, vsOthers, people: new Set(list.map((x) => x.subjectId)).size };
    }).sort((a, b) => b.given - a.given);

    const trend = monthsBetween(fromMonth, month).map((m) => {
        const l = all.filter((x) => x.month === m);
        return { month: m, avg: avgOf(l), responses: l.length, people: new Set(l.map((x) => x.subjectId)).size };
    });

    return {
        month, previousMonth: prevMonth(month), forms,
        team: { avg: teamAvg, prevAvg: avgOf(prev), responses: cur.length, people: subjects.length, raters: raters.length, unlinked: cur.filter((x) => !x.raterId).length },
        subjects, raters, trend,
    };
}

/** One person: every filled form in the month (with rater), section averages and their 12-month trend. */
export async function subjectResults(subjectId: string, month: string) {
    if (!mongoose.isValidObjectId(subjectId)) throw Object.assign(new Error("Invalid person."), { status: 400 });
    const fromMonth = moment.tz(`${month}-01`, IST).subtract(11, "months").format("YYYY-MM");
    const all = await loadScored(fromMonth, month);
    const mine = all.filter((x) => x.subjectId === subjectId);
    const cur = mine.filter((x) => x.month === month);
    const people = await names([subjectId, ...cur.map((x) => x.raterId).filter(Boolean)]);
    // Section averages per form for the month.
    const byForm = new Map<string, Scored[]>();
    for (const x of cur) { if (!byForm.has(x.formName)) byForm.set(x.formName, []); byForm.get(x.formName)!.push(x); }
    const sections = [...byForm.entries()].map(([form, list]) => ({
        form, responses: list.length, avg: avgOf(list),
        sections: (list[0]?.sections || []).map((s, i) => ({ title: s.title, avg: (() => { const m = mean(list.map((x) => x.sections[i]?.avg).filter((v): v is number => typeof v === "number")); return m === null ? null : r2(m); })() })),
    }));
    return {
        month, person: { subjectId, ...(people.get(subjectId) || { name: "Unknown", designation: "" }) },
        avg: avgOf(cur), teamAvg: avgOf(all.filter((x) => x.month === month)),
        responses: cur.map((x) => ({
            responseId: x.responseId, assignmentId: x.assignmentId, surveyId: x.surveyId, surveyTitle: x.surveyTitle, formName: x.formName,
            rater: x.raterId ? { _id: x.raterId, ...(people.get(x.raterId) || { name: "Unknown" }) } : null,
            score: x.score, label: x.label, submittedOn: x.submittedOn, sections: x.sections,
        })).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
        sections,
        trend: monthsBetween(fromMonth, month).map((m) => {
            const l = mine.filter((x) => x.month === m);
            return { month: m, avg: avgOf(l), responses: l.length, teamAvg: avgOf(all.filter((x) => x.month === m)) };
        }),
    };
}

/** Excel: People · Responses (with raters) · Raters · Trend. */
export async function resultsWorkbook(month: string, formName?: string) {
    const o = await resultsOverview({ month, formName });
    const fromMonth = moment.tz(`${o.month}-01`, IST).format("YYYY-MM");
    const cur = (await loadScored(fromMonth, fromMonth)).filter((x) => !formName || x.formName === formName);
    const ppl = await names([...new Set([...cur.map((x) => x.subjectId), ...cur.map((x) => x.raterId)].filter(Boolean))]);
    const wb = new ExcelJS.Workbook();
    wb.creator = "ProSync";
    const head = (ws: ExcelJS.Worksheet) => { const r = ws.getRow(1); r.font = { bold: true, color: { argb: "FFFFFFFF" } }; r.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } }; }); };
    const label = moment.tz(`${o.month}-01`, IST).format("MMMM YYYY");
    const p = wb.addWorksheet("People");
    p.columns = [{ header: "Person", key: "n", width: 26 }, { header: "Designation", key: "d", width: 22 }, { header: "Responses", key: "r", width: 11 }, { header: "Raters", key: "ra", width: 9 },
        { header: `Average (${label})`, key: "a", width: 16 }, { header: "Rating", key: "l", width: 14 }, { header: "Previous month", key: "pa", width: 15 }, { header: "Change", key: "c", width: 10 }, { header: "Lowest", key: "mi", width: 9 }, { header: "Highest", key: "ma", width: 9 }];
    head(p);
    for (const s of o.subjects) p.addRow({ n: s.name, d: s.designation, r: s.responses, ra: s.raters, a: s.avg, l: s.label, pa: s.prevAvg, c: s.delta, mi: s.min, ma: s.max });
    p.addRow({ n: "Team average", a: o.team.avg, pa: o.team.prevAvg, r: o.team.responses }).font = { bold: true, italic: true };
    const rs = wb.addWorksheet("Responses");
    rs.columns = [{ header: "Person rated", key: "s", width: 26 }, { header: "Rater", key: "r", width: 26 }, { header: "Form", key: "f", width: 36 }, { header: "Survey", key: "sv", width: 40 }, { header: "Submitted", key: "d", width: 13 }, { header: "Score", key: "sc", width: 8 }, { header: "Rating", key: "l", width: 14 }];
    head(rs);
    for (const x of cur) rs.addRow({ s: ppl.get(x.subjectId)?.name || "", r: x.raterId ? ppl.get(x.raterId)?.name || "" : "(not linked)", f: x.formName, sv: x.surveyTitle, d: x.submittedOn ? moment.tz(x.submittedOn, IST).format("DD MMM YYYY") : "", sc: x.score, l: x.label });
    const ra = wb.addWorksheet("Raters");
    ra.columns = [{ header: "Rater", key: "n", width: 26 }, { header: "Designation", key: "d", width: 22 }, { header: "Forms filled", key: "g", width: 13 }, { header: "People rated", key: "p", width: 13 }, { header: "Average given", key: "a", width: 14 }, { header: "vs other raters", key: "v", width: 15 }];
    head(ra);
    for (const r of o.raters) ra.addRow({ n: r.name, d: r.designation, g: r.given, p: r.people, a: r.avgGiven, v: r.vsOthers });
    const tr = wb.addWorksheet("Monthly trend");
    tr.columns = [{ header: "Month", key: "m", width: 14 }, { header: "Team average", key: "a", width: 14 }, { header: "Responses", key: "r", width: 11 }, { header: "People rated", key: "p", width: 13 }];
    head(tr);
    for (const t of o.trend) tr.addRow({ m: moment.tz(`${t.month}-01`, IST).format("MMM YYYY"), a: t.avg, r: t.responses, p: t.people });
    return { wb, month: o.month };
}

