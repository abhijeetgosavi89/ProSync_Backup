"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { ChevronLeft, ChevronRight, Download, Search, Users, MessageSquareText, TrendingUp, TrendingDown, Minus, Eye, UserCheck, Info, BarChart3 } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { useReportDownload } from "@/app/hooks/useReportDownload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import SurveyShell from "@/app/components/survey/SurveyShell";
import AnswersSheet from "@/app/components/survey/AnswersSheet";
import { useAccent, fmtDate, scoreColor, Avatar } from "@/app/components/survey/surveyUi";

const monthKey = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
const shiftMonth = (m, n) => { const [y, mo] = m.split("-").map(Number); const d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const monthLabel = (m, long = true) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-IN", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" }); };

/** Score pill: coloured by the 1–5 scale. */
function Score({ v, label, big = false }) {
    if (v === null || v === undefined) return <span className="text-muted-foreground">-</span>;
    const c = scoreColor(v);
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 font-bold tabular-nums ${big ? "text-2xl" : "text-sm"}`} style={{ background: c?.soft, color: c?.solid }}>
            {v}{label && <span className={`font-medium ${big ? "text-sm" : "text-[11px]"}`}>{label}</span>}
        </span>
    );
}
function Delta({ d }) {
    if (d === null || d === undefined) return <span className="text-xs text-muted-foreground">-</span>;
    if (d === 0) return <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground"><Minus className="h-3 w-3" /> 0</span>;
    return d > 0
        ? <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400"><TrendingUp className="h-3.5 w-3.5" /> +{d}</span>
        : <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-red-600 dark:text-red-400"><TrendingDown className="h-3.5 w-3.5" /> {d}</span>;
}

/**
 * 360° Results — every filled form scored, per person and per month.
 * Survey managers see rater names and can open each filled form.
 */
export default function SurveyResultsPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccent();
    const report = useReportDownload();
    const [month, setMonth] = useState(() => shiftMonth(monthKey(), -1));
    const [form, setForm] = useState("");
    const [data, setData] = useState(null);
    const [tab, setTab] = useState("people");
    const [q, setQ] = useState("");
    const [sort, setSort] = useState({ k: "avg", dir: -1 });
    const [person, setPerson] = useState(null); // subjectId
    const [answers, setAnswers] = useState(null); // assignmentId

    useEffect(() => {
        if (!user?.token) return;
        setData(null);
        GetCall("survey/results", { month, ...(form ? { form } : {}) }, user.token, { suppressErrorToast: true })
            .then((r) => setData(r?.data || {}))
            .catch(() => setData({ error: true }));
    }, [user?.token, month, form]);

    const subjects = useMemo(() => {
        const s = q.trim().toLowerCase();
        const v = (x) => (sort.k === "name" ? x.name?.toLowerCase() : x[sort.k] ?? -999);
        return (data?.subjects || []).filter((x) => !s || `${x.name} ${x.designation}`.toLowerCase().includes(s))
            .sort((a, b) => (v(a) > v(b) ? 1 : v(a) < v(b) ? -1 : 0) * sort.dir);
    }, [data, q, sort]);
    const raters = useMemo(() => { const s = q.trim().toLowerCase(); return (data?.raters || []).filter((x) => !s || `${x.name} ${x.designation}`.toLowerCase().includes(s)); }, [data, q]);
    const team = data?.team || {};
    const H = ({ k, children, right }) => (
        <th className={`px-3 py-2 font-medium cursor-pointer select-none whitespace-nowrap ${right ? "text-right" : "text-left"}`} onClick={() => setSort((x) => ({ k, dir: x.k === k ? -x.dir : -1 }))}>
            {children}{sort.k === k ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
        </th>
    );

    return (
        <SurveyShell
            title="Results"
            subtitle="Every filled form, scored. See each person's average for the month, how it changed, and open any form to see who rated them and what they said."
            actions={<Button variant="outline" disabled={report.isRunning || !data?.team?.responses} onClick={() => report.download({ endpoint: "survey/results/excel", params: { month, ...(form ? { form } : {}) }, filename: `360_Results_${month}.xlsx`, label: "360° Results" })}><Download className="h-4 w-4 mr-1.5" /> Excel</Button>}
        >
            {/* Month + form */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-xl border bg-card">
                    <button type="button" className="p-2 hover:bg-muted rounded-l-xl" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
                    <Input type="month" value={month} max={monthKey()} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-9 w-40 border-0 text-center font-semibold" />
                    <button type="button" className="p-2 hover:bg-muted rounded-r-xl disabled:opacity-30" disabled={month >= monthKey()} onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
                </div>
                <select value={form} onChange={(e) => setForm(e.target.value)} className="h-10 rounded-xl border border-border bg-card px-3 text-sm text-foreground max-w-[280px]" aria-label="Form">
                    <option value="">All forms</option>
                    {(data?.forms || []).map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 ml-1"><Info className="h-3.5 w-3.5" /> Month = the rating period the feedback is about. Scores are 1–5 (the form&apos;s Overall rating, or the average of its ratings).</p>
            </div>

            {!data ? <div className="grid gap-3 md:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}<Skeleton className="h-72 rounded-2xl md:col-span-4" /></div>
                : data.error ? <p className="text-sm text-red-600">Couldn&apos;t load results.</p> : (
                <>
                    {/* KPIs */}
                    <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-2xl border bg-card p-4">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Team average · {monthLabel(month)}</p>
                            <div className="mt-2 flex items-center gap-2"><Score v={team.avg} big /><Delta d={team.avg != null && team.prevAvg != null ? Math.round((team.avg - team.prevAvg) * 100) / 100 : null} /></div>
                            <p className="text-[11px] text-muted-foreground mt-1">{monthLabel(data.previousMonth, false)}: {team.prevAvg ?? "-"}</p>
                        </div>
                        <Kpi icon={MessageSquareText} label="Forms filled" value={team.responses || 0} sub={team.unlinked ? `${team.unlinked} older without rater name` : undefined} accent={accent} soft={soft} />
                        <Kpi icon={Users} label="People rated" value={team.people || 0} accent={accent} soft={soft} />
                        <Kpi icon={UserCheck} label="Raters" value={team.raters || 0} accent={accent} soft={soft} />
                    </div>

                    {/* Trend */}
                    <section className="rounded-2xl border bg-card p-4">
                        <p className="text-sm font-semibold text-foreground mb-2">Monthly average · last 12 months</p>
                        <div className="h-56">
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={(data.trend || []).map((t) => ({ ...t, label: monthLabel(t.month, false) }))}>
                                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                                    <YAxis yAxisId="s" domain={[1, 5]} tick={{ fontSize: 11 }} />
                                    <YAxis yAxisId="n" orientation="right" allowDecimals={false} tick={{ fontSize: 11 }} />
                                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Bar yAxisId="n" dataKey="responses" name="Forms filled" fill={soft} stroke={accent} radius={[4, 4, 0, 0]} />
                                    <Line yAxisId="s" dataKey="avg" name="Team average" stroke={accent} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                    </section>

                    {/* People / Raters */}
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex gap-1 rounded-xl border bg-muted/40 p-1">
                            {[["people", `People rated (${data.subjects?.length || 0})`], ["raters", `Raters (${data.raters?.length || 0})`]].map(([k, l]) => (
                                <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? "bg-background shadow-sm" : "text-muted-foreground"}`} style={tab === k ? { color: accent } : undefined}>{l}</button>
                            ))}
                        </div>
                        <div className="relative ml-auto w-64"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name…" className="pl-8 h-9" /></div>
                    </div>

                    {tab === "people" ? (
                        <section className="rounded-2xl border bg-card overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
                                    <tr><H k="name">Person</H><H k="avg">Average</H><H k="delta">vs {monthLabel(data.previousMonth, false)}</H><H k="responses" right>Forms</H><H k="raters" right>Raters</H><th className="px-3 py-2 text-left font-medium">Range</th><th className="px-3 py-2 text-left font-medium">Forms used</th><th /></tr>
                                </thead>
                                <tbody className="divide-y">
                                    {subjects.map((s) => (
                                        <tr key={s.subjectId} className="hover:bg-muted/30 cursor-pointer" onClick={() => setPerson(s.subjectId)}>
                                            <td className="px-3 py-2"><span className="flex items-center gap-2"><Avatar person={s} size={30} /><span><span className="block font-medium text-foreground">{s.name}</span><span className="block text-[11px] text-muted-foreground">{s.designation}</span></span></span></td>
                                            <td className="px-3 py-2"><Score v={s.avg} label={s.label} /></td>
                                            <td className="px-3 py-2"><Delta d={s.delta} /></td>
                                            <td className="px-3 py-2 text-right tabular-nums">{s.responses}</td>
                                            <td className="px-3 py-2 text-right tabular-nums">{s.raters}</td>
                                            <td className="px-3 py-2 text-xs text-muted-foreground tabular-nums">{s.min ?? "-"} – {s.max ?? "-"}</td>
                                            <td className="px-3 py-2 text-xs text-muted-foreground max-w-[260px] truncate">{(s.forms || []).map((f) => `${f.name} (${f.count})`).join(" · ")}</td>
                                            <td className="px-3 py-2 text-right"><Button size="sm" variant="ghost" className="h-8 text-xs" style={{ color: accent }}>Open <ChevronRight className="h-3.5 w-3.5" /></Button></td>
                                        </tr>
                                    ))}
                                    {!subjects.length && <tr><td colSpan={8} className="py-14 text-center text-muted-foreground"><BarChart3 className="h-8 w-8 mx-auto mb-2" />No forms were filled for {monthLabel(month)}{form ? ` on “${form}”` : ""}.</td></tr>}
                                </tbody>
                            </table>
                        </section>
                    ) : (
                        <section className="rounded-2xl border bg-card overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
                                    <tr><th className="px-3 py-2 text-left font-medium">Rater</th><th className="px-3 py-2 text-right font-medium">Forms filled</th><th className="px-3 py-2 text-right font-medium">People rated</th><th className="px-3 py-2 text-left font-medium">Average given</th><th className="px-3 py-2 text-left font-medium">vs other raters</th></tr>
                                </thead>
                                <tbody className="divide-y">
                                    {raters.map((r) => (
                                        <tr key={r.raterId} className="hover:bg-muted/30">
                                            <td className="px-3 py-2"><span className="flex items-center gap-2"><Avatar person={r} size={28} /><span><span className="block text-foreground">{r.name}</span><span className="block text-[11px] text-muted-foreground">{r.designation}</span></span></span></td>
                                            <td className="px-3 py-2 text-right tabular-nums">{r.given}</td>
                                            <td className="px-3 py-2 text-right tabular-nums">{r.people}</td>
                                            <td className="px-3 py-2"><Score v={r.avgGiven} /></td>
                                            <td className="px-3 py-2 text-xs">
                                                {r.vsOthers === null ? <span className="text-muted-foreground">no overlap</span>
                                                    : Math.abs(r.vsOthers) < 0.3 ? <span className="text-muted-foreground">in line ({r.vsOthers > 0 ? "+" : ""}{r.vsOthers})</span>
                                                        : r.vsOthers > 0 ? <span className="font-medium text-amber-700 dark:text-amber-300">rates higher (+{r.vsOthers})</span>
                                                            : <span className="font-medium text-blue-700 dark:text-blue-300">rates lower ({r.vsOthers})</span>}
                                            </td>
                                        </tr>
                                    ))}
                                    {!raters.length && <tr><td colSpan={5} className="py-14 text-center text-muted-foreground">No rater names for this month yet.</td></tr>}
                                </tbody>
                            </table>
                            <p className="px-4 py-2 text-[11px] text-muted-foreground border-t">“vs other raters” compares each score with what other raters gave the same person this month — useful to spot generous or strict raters.</p>
                        </section>
                    )}
                </>
            )}

            <PersonSheet subjectId={person} month={month} onClose={() => setPerson(null)} onOpenForm={setAnswers} accent={accent} soft={soft} />
            <AnswersSheet id={answers} onClose={() => setAnswers(null)} />
        </SurveyShell>
    );
}

function Kpi({ icon: Icon, label, value, sub, accent, soft }) {
    return (
        <div className="rounded-2xl border bg-card p-4">
            <div className="flex items-center justify-between"><span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span><span className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: soft, color: accent }}><Icon className="h-4 w-4" /></span></div>
            <p className="mt-2 text-2xl font-bold text-foreground tabular-nums">{value}</p>
            {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
        </div>
    );
}

/** One person: month average, trend, section averages and every filled form with its rater. */
function PersonSheet({ subjectId, month, onClose, onOpenForm, accent, soft }) {
    const user = useSelector((s) => s.user?.user);
    const [d, setD] = useState(null);
    useEffect(() => {
        if (!subjectId || !user?.token) return;
        setD(null);
        GetCall(`survey/results/person/${subjectId}`, { month }, user.token, { suppressErrorToast: true }).then((r) => setD(r?.data)).catch(() => setD({ error: true }));
    }, [subjectId, month, user?.token]);
    return (
        <Sheet open={!!subjectId} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full sm:max-w-3xl overflow-y-auto">
                <SheetHeader>
                    <SheetTitle className="flex items-center gap-3">{d?.person && <Avatar person={d.person} size={40} />} {d?.person?.name || "…"}</SheetTitle>
                    <SheetDescription>{d?.person?.designation} · {monthLabel(month)}</SheetDescription>
                </SheetHeader>
                {!d ? <Skeleton className="mt-4 h-96 rounded-xl" /> : d.error ? <p className="mt-4 text-sm text-red-600">Couldn&apos;t load.</p> : (
                    <div className="mt-4 space-y-4">
                        <div className="grid grid-cols-3 gap-2">
                            <div className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground">Average</p><div className="mt-1"><Score v={d.avg} big /></div></div>
                            <div className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground">Team average</p><p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{d.teamAvg ?? "-"}</p></div>
                            <div className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground">Forms filled</p><p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{d.responses?.length || 0}</p></div>
                        </div>
                        <section className="rounded-xl border p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Monthly average vs team</p>
                            <div className="h-44">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={(d.trend || []).map((t) => ({ ...t, label: monthLabel(t.month, false) }))}>
                                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                                        <YAxis domain={[1, 5]} tick={{ fontSize: 10 }} />
                                        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Line dataKey="avg" name={d.person?.name?.split(" ")[0] || "Average"} stroke={accent} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                                        <Line dataKey="teamAvg" name="Team" stroke="#94a3b8" strokeDasharray="4 4" dot={false} connectNulls />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </section>
                        {(d.sections || []).map((f) => (
                            <section key={f.form} className="rounded-xl border p-3">
                                <p className="text-xs font-semibold text-foreground mb-2">{f.form} <span className="font-normal text-muted-foreground">· {f.responses} form(s) · average {f.avg ?? "-"}</span></p>
                                <div className="space-y-1.5">
                                    {f.sections.map((s) => {
                                        const c = scoreColor(s.avg);
                                        return (
                                            <div key={s.title} className="flex items-center gap-2 text-xs">
                                                <span className="w-48 truncate text-foreground" title={s.title}>{s.title}</span>
                                                <span className="flex-1 h-2 rounded-full bg-muted overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${((s.avg || 0) / 5) * 100}%`, background: c?.solid || accent }} /></span>
                                                <span className="w-8 text-right tabular-nums font-semibold" style={{ color: c?.solid }}>{s.avg ?? "-"}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        ))}
                        <section className="rounded-xl border overflow-hidden">
                            <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground border-b" style={{ background: soft }}>Filled forms</p>
                            <ul className="divide-y">
                                {(d.responses || []).map((r) => (
                                    <li key={r.responseId} className="flex items-center gap-3 px-3 py-2.5">
                                        {r.rater ? <Avatar person={r.rater} size={30} /> : <span className="h-[30px] w-[30px] rounded-full bg-muted" />}
                                        <span className="flex-1 min-w-0">
                                            <span className="block text-sm text-foreground truncate">{r.rater ? r.rater.name : "Rater not linked"} <span className="text-muted-foreground">→ {d.person?.name?.split(" ")[0]}</span></span>
                                            <span className="block text-[11px] text-muted-foreground truncate">{r.formName} · {r.surveyTitle}{r.submittedOn ? ` · ${fmtDate(r.submittedOn)}` : ""}</span>
                                        </span>
                                        <Score v={r.score} label={r.label} />
                                        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={!r.assignmentId} title={r.assignmentId ? "Open the filled form" : "Older form without a rater link"} onClick={() => onOpenForm(r.assignmentId)}>
                                            <Eye className="h-3.5 w-3.5 mr-1" /> Form
                                        </Button>
                                    </li>
                                ))}
                                {!d.responses?.length && <li className="py-10 text-center text-sm text-muted-foreground">No forms filled for this month.</li>}
                            </ul>
                        </section>
                    </div>
                )}
            </SheetContent>
        </Sheet>
    );
}
