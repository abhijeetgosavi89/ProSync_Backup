"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import { ChevronLeft, Bell, Download, Users, BarChart3, Settings, CheckCircle2, Clock, CircleSlash, Search, Info, Lock, ThumbsUp, Target, MessageSquareQuote, Eye, EyeOff, CalendarPlus, XCircle, RotateCcw, Copy, AlertTriangle, CalendarRange, Briefcase } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall, PatchCall } from "@/app/assets/apicall";
import { useReportDownload } from "@/app/hooks/useReportDownload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { Avatar, Ring, useAccent, fmtDate, daysLeftLabel, scoreColor } from "@/app/components/survey/surveyUi";
import { AssignmentTasksDrawer } from "@/app/components/survey/coWorkUi";
import SectionBoundary from "@/app/components/SectionBoundary";
import AnswersSheet from "@/app/components/survey/AnswersSheet";

const TABS = [
    { key: "progress", label: "Progress", icon: Users },
    { key: "insights", label: "Insights", icon: BarChart3 },
    { key: "settings", label: "Settings", icon: Settings },
];
const STATUS = {
    pending: { label: "Not started", icon: Clock, cls: "bg-muted text-muted-foreground" },
    in_progress: { label: "In progress", icon: Clock, cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
    submitted: { label: "Submitted", icon: CheckCircle2, cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
    excused: { label: "Excused", icon: CircleSlash, cls: "bg-muted text-muted-foreground line-through" },
};

export default function SurveyDetailPage() {
    const { id } = useParams();
    const router = useRouter();
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccent();
    const [data, setData] = useState(null);
    const [tab, setTab] = useState("progress");
    const report = useReportDownload();

    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall(`survey/surveys/${id}`, null, user.token, { suppressErrorToast: true })
            .then((r) => { if (r.data.survey.status === "draft") router.replace(`/survey/new?id=${id}`); else setData(r.data); })
            .catch((err) => { toast.error(err?.response?.data?.message || "Couldn't load the survey"); router.push("/survey"); });
    }, [user?.token, id, router]);
    useEffect(() => { load(); }, [load]);

    const post = async (path, body, fallback) => {
        try {
            const r = await PostCall(`survey/${path}`, body || {}, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || fallback);
            load();
            return r?.data;
        } catch (err) { toast.error(err?.response?.data?.message || "Something went wrong"); return null; }
    };
    const exportExcel = () => report.download({ endpoint: `survey/surveys/${id}/export`, filename: `360_${(data?.survey?.title || "Survey").replace(/[^\w\- ]+/g, "").replace(/\s+/g, "_")}.xlsx`, label: "360° Survey" });
    // Survey managers: same workbook with a "Rater" column on Responses.
    const exportWithNames = () => report.download({ endpoint: `survey/surveys/${id}/export?withNames=1`, filename: `360_${(data?.survey?.title || "Survey").replace(/[^\w\- ]+/g, "").replace(/\s+/g, "_")}_with_names.xlsx`, label: "360° Survey (with names)" });

    if (!data) return <SurveyShell title="Survey"><Skeleton className="h-[60vh] rounded-2xl" /></SurveyShell>;
    const s = data.survey, c = { total: 0, pending: 0, in_progress: 0, submitted: 0, excused: 0, completion: 0, ...(data.counts || {}) };
    const live = s.status === "live";

    return (
        <SurveyShell
            title={s.title}
            subtitle={<Link href="/survey" className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="h-4 w-4" /> All surveys</Link>}
            actions={
                <>
                    {live && <Button variant="outline" onClick={() => post(`surveys/${id}/remind`, {}, "Reminders sent")}><Bell className="h-4 w-4 mr-1.5" /> Remind pending</Button>}
                    <Button onClick={exportExcel} disabled={report.isRunning} className="text-white" style={{ background: accent }}><Download className="h-4 w-4 mr-1.5" /> {report.isRunning ? "Preparing…" : "Export Excel"}</Button>
                    {<Button variant="outline" onClick={exportWithNames} disabled={report.isRunning} title="Includes who wrote each response"><Download className="h-4 w-4 mr-1.5" /> Excel with names</Button>}
                </>
            }
        >
            <section className="rounded-2xl border bg-card p-4 flex flex-wrap items-center gap-5">
                <Ring percent={c.completion} size={72} stroke={7} color={c.completion === 100 ? "#10b981" : accent} />
                <div className="flex-1 min-w-[220px]">
                    <p className="text-sm text-muted-foreground">
                        {s.formMode === "auto"
                            ? <>Automatic forms by designation · {(data.forms || []).filter((f) => f.templateId !== "none").map((f) => `${f.name} (${f.pairs})`).join(" · ")}</>
                            : <>{s.templateSnapshot?.name} · {s.templateSnapshot?.raterLabel} → {s.templateSnapshot?.subjectLabel}</>}
                    </p>
                    {s.ratingPeriod?.from && <p className="text-sm font-semibold text-foreground mt-0.5 flex items-center gap-1.5"><CalendarRange className="h-4 w-4" style={{ color: accent }} /> Feedback on work during {s.ratingPeriod.label || `${fmtDate(s.ratingPeriod.from)} – ${fmtDate(s.ratingPeriod.to)}`}</p>}
                    <p className="text-sm text-foreground mt-0.5"><span className="text-muted-foreground">Open</span> {fmtDate(s.startAt)} → {fmtDate(s.endAt)} {live && <b className={new Date(s.endAt) < new Date() ? "text-red-600 dark:text-red-400" : ""}>· {daysLeftLabel(s.endAt)}</b>}</p>
                    <div className="flex flex-wrap gap-2 mt-2 text-xs">
                        <Pill cls={STATUS.submitted.cls}>{c.submitted} submitted</Pill>
                        <Pill cls={STATUS.in_progress.cls}>{c.in_progress} in progress</Pill>
                        <Pill cls={STATUS.pending.cls}>{c.pending} not started</Pill>
                        {c.excused > 0 && <Pill cls={STATUS.excused.cls}>{c.excused} excused</Pill>}
                        <Pill cls={live ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"}>{s.status}</Pill>
                        {s.resultsReleased && <Pill cls="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">results released</Pill>}
                    </div>
                </div>
            </section>

            <div className="flex gap-1 rounded-xl border bg-muted/40 p-1 w-fit">
                {TABS.map((t) => (
                    <button key={t.key} onClick={() => setTab(t.key)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.key ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`} style={tab === t.key ? { color: accent } : undefined}>
                        <t.icon className="h-4 w-4" /> {t.label}
                    </button>
                ))}
            </div>

            <SectionBoundary name={TABS.find((t) => t.key === tab)?.label || "This tab"} resetKey={`${id}:${tab}`}>
                {tab === "progress" && <ProgressTab data={data} post={post} accent={accent} />}
                {tab === "insights" && <InsightsTab id={id} accent={accent} />}
                {tab === "settings" && <SettingsTab data={data} post={post} reload={load} accent={accent} user={user} onExport={exportExcel} />}
            </SectionBoundary>
        </SurveyShell>
    );
}

const Pill = ({ cls, children }) => <span className={`rounded-full px-2 py-0.5 font-medium ${cls}`}>{children}</span>;

/* ── Progress (status only — never answers) ───────────────────────── */
function ProgressTab({ data, post, accent }) {
    const [filter, setFilter] = useState("all");
    const [q, setQ] = useState("");
    const [tasksFor, setTasksFor] = useState(null);
    const [viewForm, setViewForm] = useState(null);
    const live = data.survey.status === "live";
    const hasContext = data.assignments.some((a) => a.context?.computedAt);
    const multiForm = data.survey.formMode === "auto";
    const [formFilter, setFormFilter] = useState("all");
    const overdue = new Date(data.survey.endAt) < new Date();
    const rows = data.assignments.filter((a) =>
        (filter === "all" || (filter === "pending" ? ["pending", "in_progress"].includes(a.status) : filter === "overdue" ? overdue && ["pending", "in_progress"].includes(a.status) : a.status === filter))
        && (formFilter === "all" || String(a.templateId) === formFilter)
        && (!q || `${a.rater?.name} ${a.subject?.name} ${a.rater?.designation} ${a.formName || ""}`.toLowerCase().includes(q.toLowerCase())));

    return (
        <section className="rounded-2xl border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b">
                {[["all", "All"], ["pending", "Pending"], ["overdue", "Overdue"], ["submitted", "Submitted"], ["excused", "Excused"]].map(([k, l]) => (
                    <button key={k} onClick={() => setFilter(k)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${filter === k ? "text-white" : "text-muted-foreground hover:bg-muted"}`} style={filter === k ? { background: accent } : undefined}>{l}</button>
                ))}
                {multiForm && (
                    <select value={formFilter} onChange={(e) => setFormFilter(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none max-w-[240px]" aria-label="Filter by form">
                        <option value="all">All forms</option>
                        {(data.forms || []).filter((f) => f.templateId !== "none").map((f) => <option key={f.templateId} value={f.templateId}>{f.name} ({f.pairs})</option>)}
                    </select>
                )}
                <div className="relative ml-auto w-56"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="pl-8 h-9" /></div>
            </div>
            <p className="px-4 py-2 text-[11px] text-muted-foreground flex items-center gap-1.5 border-b"><Lock className="h-3.5 w-3.5" /> Shows who has responded, never what they answered.</p>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead><tr className="text-[11px] uppercase tracking-wide text-muted-foreground border-b"><th className="text-left font-medium px-4 py-2">Rater</th><th className="text-left font-medium px-4 py-2">Rating</th>{multiForm && <th className="text-left font-medium px-4 py-2">Form</th>}<th className="text-left font-medium px-4 py-2">Status</th>{hasContext && <th className="text-left font-medium px-4 py-2">Shared work</th>}<th className="text-left font-medium px-4 py-2">Progress</th><th className="text-left font-medium px-4 py-2">Last reminder</th><th /></tr></thead>
                    <tbody>
                        {rows.map((a) => {
                            const st = STATUS[a.status] || STATUS.pending; // unknown status → never crash the table
                            return (
                                <tr key={a._id} className="border-b last:border-0 hover:bg-muted/30">
                                    <td className="px-4 py-2"><span className="flex items-center gap-2"><Avatar person={a.rater} size={28} /><span><span className="block text-foreground">{a.rater?.name}</span><span className="block text-[11px] text-muted-foreground">{a.rater?.designation}</span></span></span></td>
                                    <td className="px-4 py-2 text-foreground">{a.subject?.name}<span className="block text-[11px] text-muted-foreground">{a.subject?.designation}</span></td>
                                    {multiForm && (
                                        <td className="px-4 py-2 text-xs text-foreground max-w-[220px]">
                                            <span className="block truncate" title={a.formName}>{a.formName || "—"}</span>
                                            {a.formSource === "closest" && <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300">closest form</span>}
                                            {a.formSource === "manual" && <span className="text-[10px] font-medium text-violet-700 dark:text-violet-300">picked by manager</span>}
                                        </td>
                                    )}
                                    <td className="px-4 py-2"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}><st.icon className="h-3 w-3" /> {st.label}</span></td>
                                    {hasContext && (
                                        <td className="px-4 py-2 whitespace-nowrap">
                                            {a.context?.sharedTasks > 0 ? (
                                                <button type="button" onClick={() => setTasksFor(a._id)} className="inline-flex items-center gap-1 text-xs font-semibold hover:underline" style={{ color: accent }}>
                                                    <Briefcase className="h-3.5 w-3.5" /> {a.context.sharedTasks} task{a.context.sharedTasks === 1 ? "" : "s"} · {a.context.hours}h
                                                </button>
                                            ) : <span className="text-[11px] text-amber-700 dark:text-amber-300">No shared work</span>}
                                        </td>
                                    )}
                                    <td className="px-4 py-2 w-40">{a.status === "submitted" ? <span className="text-[11px] text-muted-foreground">{fmtDate(a.submittedAt)}</span> : <span className="flex items-center gap-2"><span className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${a.progress}%`, background: accent }} /></span><span className="text-[11px] tabular-nums text-muted-foreground">{a.progress}%</span></span>}</td>
                                    <td className="px-4 py-2 text-[11px] text-muted-foreground">{a.lastRemindedAt ? new Date(a.lastRemindedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                                    <td className="px-4 py-2 text-right whitespace-nowrap">
                                        {a.status === "submitted" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setViewForm(String(a._id))}><Eye className="h-3.5 w-3.5 mr-1" /> View form</Button>}
                                        {live && ["pending", "in_progress"].includes(a.status) && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => post(`surveys/${data.survey._id}/remind`, { assignmentIds: [a._id] }, "Reminder sent")}><Bell className="h-3.5 w-3.5 mr-1" /> Remind</Button>}
                                        {a.status !== "submitted" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => post(`assignments/${a._id}/excuse`, { excused: a.status !== "excused" }, "Updated")}>{a.status === "excused" ? "Include" : "Excuse"}</Button>}
                                    </td>
                                </tr>
                            );
                        })}
                        {!rows.length && <tr><td colSpan={6 + (hasContext ? 1 : 0) + (multiForm ? 1 : 0)} className="py-10 text-center text-muted-foreground">Nobody here.</td></tr>}
                    </tbody>
                </table>
            </div>
            <AnswersSheet id={viewForm} onClose={() => setViewForm(null)} />
            <AssignmentTasksDrawer assignmentId={tasksFor} onClose={() => setTasksFor(null)} accent={accent} />
        </section>
    );
}

/* ── Insights ─────────────────────────────────────────────────────── */
function InsightsTab({ id, accent }) {
    const user = useSelector((s) => s.user?.user);
    const [ins, setIns] = useState(null);
    const [person, setPerson] = useState(null);
    const [formId, setFormId] = useState(null);
    useEffect(() => {
        if (!user?.token) return;
        setIns(null);
        GetCall(`survey/surveys/${id}/insights`, formId ? { templateId: formId } : null, user.token, { suppressErrorToast: true }).then((r) => setIns(r.data)).catch(() => setIns({ error: true }));
    }, [id, user?.token, formId]);
    // Mixed-form surveys: insights are per form (questions differ).
    const formTabs = (ins?.forms || []).length > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground mr-1">Form:</span>
            {ins.forms.map((f) => {
                const on = f.templateId === ins.formId;
                return (
                    <button key={f.templateId} type="button" onClick={() => { setPerson(null); setFormId(f.templateId); }}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? "text-white border-transparent" : "text-muted-foreground hover:text-foreground"}`} style={on ? { background: accent } : undefined}>
                        {f.name} <span className="opacity-80">· {f.responses}</span>
                    </button>
                );
            })}
        </div>
    ) : null;

    if (!ins) return <div className="grid gap-4 md:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}<Skeleton className="h-80 rounded-2xl md:col-span-4" /></div>;
    if (ins.error) return <p className="text-sm text-red-600">Couldn't load insights.</p>;
    if (!ins.responses) return <div className="space-y-4">{formTabs}<div className="rounded-3xl border bg-card py-16 text-center"><BarChart3 className="h-12 w-12 mx-auto text-muted-foreground mb-3" /><p className="font-semibold text-foreground">No responses yet</p><p className="text-sm text-muted-foreground mt-1">Insights appear as soon as feedback is submitted.</p></div></div>;

    const max = ins.template?.ratingScale?.length || 5;
    const cc = scoreColor(ins.companyAvg);
    return (
        <div className="space-y-5">
            {formTabs}
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <Tile label="Responses" value={ins.responses} />
                <Tile label="People rated" value={ins.people.length} />
                <Tile label="Team average" value={<span style={{ color: cc?.solid }}>{ins.companyAvg ?? "—"}</span>} sub={ins.companyLabel} />
                <Tile label="Low-sample people" value={ins.people.filter((p) => p.lowSample).length} sub="< 3 responses" />
            </div>

            {/* Heatmap: people × sections */}
            <section className="rounded-2xl border bg-card overflow-hidden">
                <div className="px-4 py-3 border-b flex items-center justify-between">
                    <p className="text-sm font-semibold text-foreground">People × areas</p>
                    <p className="text-[11px] text-muted-foreground">Click a person for details</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead><tr className="border-b text-[11px] text-muted-foreground">
                            <th className="text-left font-medium px-4 py-2 min-w-[200px]">Person</th>
                            <th className="font-medium px-2 py-2">Overall</th>
                            {ins.sections.map((s) => <th key={s.key} className="font-medium px-2 py-2 min-w-[90px]">{s.title}</th>)}
                        </tr></thead>
                        <tbody>
                            {ins.people.map((p) => (
                                <tr key={p.subjectId} className="border-b last:border-0 hover:bg-muted/30 cursor-pointer" onClick={() => setPerson(p)}>
                                    <td className="px-4 py-2"><span className="flex items-center gap-2"><Avatar person={p.subject} size={28} /><span className="min-w-0"><span className="block text-foreground truncate">{p.subject?.name}</span><span className="block text-[11px] text-muted-foreground">{p.subject?.designation} · {p.responses} resp.{p.avgSharedTasks != null && <> · ~{p.avgSharedTasks} shared tasks/rater</>}{p.lowSample && <span className="ml-1 text-amber-600 dark:text-amber-400">low sample</span>}</span></span></span></td>
                                    <HeatCell v={p.overall} bold />
                                    {p.sections.map((s) => <HeatCell key={s.key} v={s.avg} />)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border bg-card p-5">
                    <p className="text-sm font-semibold text-foreground mb-3">Questions, lowest first</p>
                    <div style={{ height: Math.max(220, ins.questions.length * 22) }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={[...ins.questions].filter((q) => q.avg !== null).sort((a, b) => a.avg - b.avg)} layout="vertical" margin={{ left: 10, right: 20 }}>
                                <XAxis type="number" domain={[0, max]} tick={{ fontSize: 11 }} />
                                <YAxis type="category" dataKey="title" width={170} tick={{ fontSize: 11 }} />
                                <Tooltip formatter={(v, k, p) => [`${v} · ${p.payload.pctGoodOrBetter}% good or better`, "Average"]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                                <Bar dataKey="avg" radius={[0, 6, 6, 0]} barSize={12}>
                                    {[...ins.questions].filter((q) => q.avg !== null).sort((a, b) => a.avg - b.avg).map((q) => <Cell key={q.key} fill={scoreColor(q.avg)?.solid || accent} />)}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </section>
                <section className="rounded-2xl border bg-card p-5 space-y-4">
                    <TopList icon={ThumbsUp} title="Strongest questions" items={ins.topQuestions} tone="text-emerald-600 dark:text-emerald-400" />
                    <TopList icon={Target} title="Needs most attention" items={ins.bottomQuestions} tone="text-amber-600 dark:text-amber-400" />
                    {ins.choices.map((ch) => (
                        <div key={ch.key}>
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">{ch.title}</p>
                            <div className="space-y-1">{ch.counts.map((o) => (
                                <div key={o.option} className="flex items-center gap-2 text-xs"><span className="w-36 truncate text-foreground">{o.option}</span><span className="h-2 flex-1 rounded-full bg-muted overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${(o.count / Math.max(...ch.counts.map((x) => x.count))) * 100}%`, background: accent }} /></span><span className="tabular-nums text-muted-foreground w-6 text-right">{o.count}</span></div>
                            ))}</div>
                        </div>
                    ))}
                </section>
            </div>

            <Sheet open={!!person} onOpenChange={(o) => !o && setPerson(null)}>
                <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
                    {person && (
                        <>
                            <SheetHeader>
                                <SheetTitle className="flex items-center gap-3"><Avatar person={person.subject} size={40} /> {person.subject?.name}</SheetTitle>
                                <SheetDescription>{person.subject?.designation} · {person.responses} response{person.responses === 1 ? "" : "s"} · overall <b>{person.overall}</b> ({person.overallLabel}){person.vsCompany !== null ? ` · ${person.vsCompany >= 0 ? "+" : ""}${person.vsCompany} vs team` : ""}{person.avgSharedTasks != null ? ` · raters shared ~${person.avgSharedTasks} tasks with them` : ""}</SheetDescription>
                            </SheetHeader>
                            {person.lowSample && <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5"><Info className="h-3.5 w-3.5" /> Fewer than 3 responses — scores are less reliable and a rater could be identifiable.</p>}
                            <div className="h-64 mt-4">
                                <ResponsiveContainer width="100%" height="100%">
                                    <RadarChart data={person.sections.map((s) => ({ area: s.title, score: s.avg ?? 0 }))} outerRadius="70%">
                                        <PolarGrid /><PolarAngleAxis dataKey="area" tick={{ fontSize: 10 }} /><PolarRadiusAxis domain={[0, max]} tickCount={max + 1} tick={{ fontSize: 9 }} />
                                        <Radar dataKey="score" stroke={accent} fill={accent} fillOpacity={0.3} />
                                    </RadarChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="flex h-3 rounded-full overflow-hidden mt-2" title="Distribution of all ratings">
                                {person.distribution.map((n, i) => n ? <span key={i} style={{ flex: n, background: scoreColor(i + 1)?.solid }} /> : null)}
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2 mt-5">
                                <TopList icon={ThumbsUp} title="Strongest" items={person.top} tone="text-emerald-600 dark:text-emerald-400" />
                                <TopList icon={Target} title="To develop" items={person.bottom} tone="text-amber-600 dark:text-amber-400" />
                            </div>
                            {person.choices.filter((c) => c.top).map((c) => <p key={c.key} className="text-sm mt-3"><span className="text-muted-foreground">{c.title}: </span><b className="text-foreground">{c.top}</b></p>)}
                            {person.comments.some((g) => g.answers.length) && (
                                <div className="mt-5 space-y-3">
                                    <p className="text-sm font-semibold text-foreground flex items-center gap-2"><MessageSquareQuote className="h-4 w-4 text-muted-foreground" /> Anonymous comments</p>
                                    {person.comments.filter((g) => g.answers.length).map((g) => (
                                        <div key={g.key}><p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">{g.title}</p>
                                            <ul className="space-y-1">{g.answers.map((t, i) => <li key={i} className="rounded-lg bg-muted/50 px-3 py-1.5 text-sm text-foreground">“{t}”</li>)}</ul></div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </SheetContent>
            </Sheet>
        </div>
    );
}

function HeatCell({ v, bold }) {
    const c = scoreColor(v);
    return <td className="px-2 py-2 text-center"><span className={`inline-block min-w-[46px] rounded-md px-1.5 py-1 tabular-nums text-xs ${bold ? "font-bold" : "font-medium"}`} style={c ? { background: c.soft, color: c.solid } : undefined}>{v ?? "—"}</span></td>;
}
function Tile({ label, value, sub }) {
    return <div className="rounded-2xl border bg-card p-4"><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-2xl font-bold text-foreground mt-1 tabular-nums">{value}</p>{sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}</div>;
}
function TopList({ icon: Icon, title, items, tone }) {
    return (
        <div>
            <p className={`text-xs font-semibold uppercase tracking-wide mb-1.5 flex items-center gap-1.5 ${tone}`}><Icon className="h-3.5 w-3.5" /> {title}</p>
            <ul className="space-y-1">{(items || []).map((q) => <li key={q.key} className="flex items-center justify-between gap-2 text-sm"><span className="text-foreground truncate">{q.title}</span><span className="tabular-nums font-semibold" style={{ color: scoreColor(q.avg)?.solid }}>{q.avg}</span></li>)}</ul>
        </div>
    );
}

/* ── Settings ─────────────────────────────────────────────────────── */
function SettingsTab({ data, post, reload, accent, user, onExport }) {
    const s = data.survey;
    const router = useRouter();
    const [endAt, setEndAt] = useState(new Date(s.endAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
    const [allowLate, setAllowLate] = useState(!!s.allowLate);
    const [confirm, setConfirm] = useState(null);
    const save = async () => {
        try {
            await PatchCall(`survey/surveys/${s._id}`, { endAt, allowLate }, user.token, { suppressErrorToast: true });
            toast.success("Saved", { description: new Date(endAt) > new Date(s.endAt) ? "Pending raters were told about the new date." : undefined });
            reload();
        } catch (err) { toast.error(err?.response?.data?.message || "Couldn't save"); }
    };
    const closed = ["closed", "cancelled"].includes(s.status);
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border bg-card p-5 space-y-3">
                <p className="font-semibold text-foreground flex items-center gap-2"><CalendarPlus className="h-4 w-4 text-muted-foreground" /> Deadline</p>
                <label className="block space-y-1"><span className="text-xs text-muted-foreground">End date</span><Input type="date" value={endAt} onChange={(e) => setEndAt(e.target.value)} disabled={s.status === "cancelled"} /></label>
                <label className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2"><span className="text-sm text-foreground">Accept late submissions</span><Switch checked={allowLate} onCheckedChange={setAllowLate} /></label>
                <Button onClick={save} disabled={s.status === "cancelled"} className="text-white" style={{ background: accent }}>Save</Button>
            </section>
            <section className="rounded-2xl border bg-card p-5 space-y-3">
                <p className="font-semibold text-foreground flex items-center gap-2">{s.resultsReleased ? <Eye className="h-4 w-4 text-muted-foreground" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />} Results for the people rated</p>
                <p className="text-sm text-muted-foreground">When released, each person sees their own averages, strengths and anonymous comments on <b>My results</b>. Nobody sees who wrote what.</p>
                <Button variant={s.resultsReleased ? "outline" : "default"} className={s.resultsReleased ? "" : "text-white"} style={s.resultsReleased ? undefined : { background: accent }} onClick={() => setConfirm(s.resultsReleased ? "unrelease" : "release")}>
                    {s.resultsReleased ? "Hide results again" : "Release results"}
                </Button>
            </section>
            <section className="rounded-2xl border bg-card p-5 space-y-3 lg:col-span-2">
                <p className="font-semibold text-foreground">Survey</p>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={onExport}><Download className="h-4 w-4 mr-1.5" /> Export Excel</Button>
                    <Button variant="outline" onClick={async () => { const d = await post(`surveys/${s._id}/copy`, {}, "Copied"); if (d?.survey?._id) router.push(`/survey/new?id=${d.survey._id}`); }}><Copy className="h-4 w-4 mr-1.5" /> Rerun (copy with same pairs)</Button>
                    {s.status === "live" && <Button variant="outline" onClick={() => setConfirm("close")}><XCircle className="h-4 w-4 mr-1.5" /> Close now</Button>}
                    {s.status === "closed" && <Button variant="outline" onClick={() => post(`surveys/${s._id}/status`, { status: "live" }, "Reopened")}><RotateCcw className="h-4 w-4 mr-1.5" /> Reopen</Button>}
                    {!closed && <Button variant="ghost" className="text-red-600" onClick={() => setConfirm("cancel")}><AlertTriangle className="h-4 w-4 mr-1.5" /> Cancel survey</Button>}
                </div>
            </section>

            <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{{ release: "Release results?", unrelease: "Hide results?", close: "Close this survey?", cancel: "Cancel this survey?" }[confirm]}</DialogTitle>
                        <DialogDescription>
                            {{
                                release: "Each person rated is notified and can see their own averages, strengths and anonymous comments. People with fewer than 3 responses may be able to guess who rated them.",
                                unrelease: "People will no longer see their results.",
                                close: "No more answers are accepted. Drafts that weren't submitted are not counted.",
                                cancel: "The survey stops and raters no longer see it. Responses already submitted are kept.",
                            }[confirm]}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirm(null)}>Back</Button>
                        <Button variant={confirm === "cancel" ? "destructive" : "default"} className={confirm === "cancel" ? "" : "text-white"} style={confirm === "cancel" ? undefined : { background: accent }}
                            onClick={async () => {
                                const c = confirm; setConfirm(null);
                                if (c === "release" || c === "unrelease") await post(`surveys/${s._id}/release`, { release: c === "release" }, "Updated");
                                else await post(`surveys/${s._id}/status`, { status: c === "close" ? "closed" : "cancelled" }, "Updated");
                            }}>
                            Confirm
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
