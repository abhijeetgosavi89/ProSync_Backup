"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import { ClipboardCheck, Download, FileSpreadsheet, Building2, X, Search, Inbox, ListChecks, Sparkles, UserCheck } from "lucide-react";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { useReportDownload } from "@/app/hooks/useReportDownload";
import { istTodayKey } from "@/app/utilities/globalFunctions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import ReportProgress from "./ReportProgress";

/** "YYYY-MM-DD" arithmetic on IST calendar days (no timezone drift). */
const shift = (key, days) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const monthStart = (key) => `${key.slice(0, 7)}-01`;
const prevMonth = (key) => { const d = new Date(`${monthStart(key)}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); };
const monthEnd = (key) => { const d = new Date(`${monthStart(key)}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
const quarterStart = (key) => { const m = Number(key.slice(5, 7)); const q = Math.floor((m - 1) / 3) * 3 + 1; return `${key.slice(0, 4)}-${String(q).padStart(2, "0")}-01`; };
const pretty = (key) => (key ? new Date(`${key}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");

const PRESETS = [
    { key: "this-month", label: "This month", range: (t) => [monthStart(t), t] },
    { key: "last-month", label: "Last month", range: (t) => [prevMonth(t), monthEnd(prevMonth(t))] },
    { key: "last-30", label: "Last 30 days", range: (t) => [shift(t, -29), t] },
    { key: "this-quarter", label: "This quarter", range: (t) => [quarterStart(t), t] },
    { key: "custom", label: "Custom" },
];

/** QC Review Forms — preview + Excel export for a date range, with client / reviewer filters. */
export default function ReviewFormReport() {
    const user = useSelector((s) => s.user?.user);
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const soft = `hsl(${currentColors?.primary || "217 91% 60%"} / 0.12)`;
    const allowed = ["admin", "super", "super developer"].includes(String(user?.userRole || "").toLowerCase()) || !!user?.isHrAccess;

    const today = istTodayKey();
    const [preset, setPreset] = useState("this-month");
    const [from, setFrom] = useState(monthStart(today));
    const [to, setTo] = useState(today);
    const [clients, setClients] = useState([]);
    const [clientIds, setClientIds] = useState([]);
    const [reviewerIds, setReviewerIds] = useState([]);
    const [preview, setPreview] = useState(null);
    const [previewError, setPreviewError] = useState(null);
    const report = useReportDownload();

    const params = useMemo(() => ({
        from, to,
        ...(clientIds.length ? { clientIds: clientIds.join(",") } : {}),
        ...(reviewerIds.length ? { reviewerIds: reviewerIds.join(",") } : {}),
    }), [from, to, clientIds, reviewerIds]);

    const pickPreset = (key) => {
        setPreset(key);
        const p = PRESETS.find((x) => x.key === key);
        if (p?.range) { const [f, t] = p.range(today); setFrom(f); setTo(t); }
    };

    useEffect(() => {
        if (!user?.token || !allowed) return;
        PostCall("client/get-all-clients-v2", { page: 1, limit: 500, search: "", filter: "all" }, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setClients((r?.data?.clients || []).map((c) => ({ _id: c._id, name: c.name, mode: ["mandatory", "optional", "off"].includes(c.taskReviewFormMode) ? c.taskReviewFormMode : c.taskReviewFormEnabled ? "mandatory" : "optional" }))))
            .catch(() => setClients([]));
    }, [user?.token, allowed]);

    // Live preview of what the Excel will contain.
    useEffect(() => {
        if (!user?.token || !allowed || !from || !to || to < from) return;
        setPreview(null);
        setPreviewError(null);
        const t = setTimeout(() => {
            GetCall("task-review/report", params, user.token, { suppressErrorToast: true })
                .then((r) => setPreview(r?.data || null))
                .catch((err) => setPreviewError(err?.response?.data?.message || "Couldn't load the preview."));
        }, 250);
        return () => clearTimeout(t);
    }, [user?.token, allowed, params, from, to]);

    const rangeError = !from || !to ? "Choose a start and end date." : to < from ? "The end date is before the start date." : null;

    const download = () => report.download({
        endpoint: "task-review/export",
        params,
        filename: `QC_Review_Forms_${from}_${to}.xlsx`,
        period: "month",
        label: "QC Review Forms",
    });

    if (!allowed) {
        return <div className="flex h-64 items-center justify-center text-muted-foreground">Only admins and HR can view QC review reports.</div>;
    }

    const causeData = (preview?.byCause || []).map((c) => ({ name: c._id, weight: Math.round(c.weight), forms: c.forms, avg: Math.round((c.avgPercent || 0) * 10) / 10 }));
    const topCause = causeData[0];
    const noQuestions = (preview?.byQuestion || []).filter((q) => q.no > 0).sort((a, b) => b.no - a.no).slice(0, 3);

    return (
        <div className="flex flex-col gap-5 w-full">
            {/* Header + filters */}
            <section className="rounded-2xl border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-bold text-foreground flex items-center gap-2"><ClipboardCheck className="h-5 w-5" style={{ color: accent }} /> QC Review Forms</h2>
                        <p className="text-sm text-muted-foreground mt-1">Tasks completed with the 2nd QC – Rework Cause Verification form. Download every answer, cause and remark as Excel.</p>
                    </div>
                    <Button onClick={download} disabled={!!rangeError || report.isRunning || preview?.total === 0} className="text-white gap-2" style={{ background: accent }}>
                        <Download className="h-4 w-4" /> {report.isRunning ? "Preparing…" : "Download Excel"}
                    </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                    {PRESETS.map((p) => (
                        <button key={p.key} type="button" onClick={() => pickPreset(p.key)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${preset === p.key ? "" : "border-border text-muted-foreground hover:text-foreground"}`}
                            style={preset === p.key ? { background: soft, borderColor: accent, color: accent } : undefined}>
                            {p.label}
                        </button>
                    ))}
                </div>

                <div className="grid gap-3 md:grid-cols-[auto_auto_1fr_1fr] items-end">
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">From</span>
                        <input type="date" value={from} max={to || today} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }}
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" />
                    </label>
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">To</span>
                        <input type="date" value={to} min={from} max={today} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }}
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" />
                    </label>
                    <div className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Clients</span>
                        <ClientPicker clients={clients} value={clientIds} onChange={setClientIds} accent={accent} soft={soft} />
                    </div>
                    <div className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Reviewers (2nd QC)</span>
                        <EmployeeCombobox multiple value={reviewerIds} onChange={setReviewerIds} placeholder="All reviewers" />
                    </div>
                </div>
                {rangeError && <p className="text-xs text-red-600 dark:text-red-400">{rangeError}</p>}
                <p className="text-xs text-muted-foreground">{pretty(from)} → {pretty(to)} · by submission date (IST)</p>

                <ReportProgress
                    phase={report.phase} percent={report.percent} elapsedMs={report.elapsedMs} estimateMs={report.estimateMs}
                    receivedBytes={report.receivedBytes} totalBytes={report.totalBytes} errorMessage={report.errorMessage}
                    formatDuration={report.formatDuration} formatBytes={report.formatBytes} onCancel={report.cancel}
                />
            </section>

            {/* Preview */}
            {previewError ? (
                <div className="rounded-2xl border bg-card p-8 text-center text-sm text-red-600 dark:text-red-400">{previewError}</div>
            ) : !preview && !rangeError ? (
                <div className="grid gap-4 md:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
            ) : preview?.total === 0 ? (
                <div className="rounded-2xl border bg-card py-14 text-center">
                    <Inbox className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
                    <p className="font-medium text-foreground">No review forms in this period</p>
                    <p className="text-sm text-muted-foreground mt-1">Try a wider date range or remove filters.</p>
                </div>
            ) : preview ? (
                <>
                    <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                        <Kpi icon={FileSpreadsheet} label="Review forms" value={preview.total} accent={accent} />
                        <Kpi icon={Sparkles} label="No rework" value={`${preview.total ? Math.round((preview.noRework / preview.total) * 100) : 0}%`} sub={`${preview.noRework} task(s)`} accent={accent} />
                        <Kpi icon={ListChecks} label="Top rework cause" value={topCause?.name || "—"} sub={topCause ? `${topCause.forms} form(s) · avg ${topCause.avg}%` : ""} accent={accent} small />
                        <Kpi icon={UserCheck} label="Top reviewer" value={preview.byReviewer?.[0]?._id || "—"} sub={preview.byReviewer?.[0] ? `${preview.byReviewer[0].forms} form(s)` : ""} accent={accent} small />
                    </div>

                    <div className="grid gap-4 lg:grid-cols-3">
                        <section className="rounded-2xl border bg-card p-5 lg:col-span-2">
                            <p className="text-sm font-semibold text-foreground mb-3">Rework cause mix (sum of %)</p>
                            {causeData.length ? (
                                <div style={{ height: Math.max(180, causeData.length * 34) }}>
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={causeData} layout="vertical" margin={{ left: 10, right: 20 }}>
                                            <XAxis type="number" tick={{ fontSize: 11 }} />
                                            <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 12 }} />
                                            <Tooltip formatter={(v, k, p) => [`${v}% total · ${p.payload.forms} form(s) · avg ${p.payload.avg}%`, "Weight"]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                                            <Bar dataKey="weight" radius={[0, 6, 6, 0]} barSize={16}>
                                                {causeData.map((c, i) => <Cell key={c.name} fill={accent} fillOpacity={1 - i * 0.08} />)}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : <p className="text-sm text-muted-foreground py-8 text-center">Every task in this period had no rework. 🎉</p>}
                        </section>
                        <section className="rounded-2xl border bg-card p-5 space-y-4">
                            <div>
                                <p className="text-sm font-semibold text-foreground mb-2">Most “No” answers</p>
                                {noQuestions.length ? noQuestions.map((q) => (
                                    <div key={q._id.key} className="py-1.5 border-b last:border-0">
                                        <p className="text-xs text-foreground line-clamp-2">{q._id.q}</p>
                                        <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">{q.no} × No</p>
                                    </div>
                                )) : <p className="text-xs text-muted-foreground">No “No” answers.</p>}
                            </div>
                            <div>
                                <p className="text-sm font-semibold text-foreground mb-2">By client</p>
                                {(preview.byClient || []).slice(0, 6).map((c) => (
                                    <div key={c._id || "—"} className="flex items-center justify-between py-1 text-xs">
                                        <span className="text-foreground truncate">{c._id || "—"}</span>
                                        <span className="text-muted-foreground tabular-nums">{c.forms}</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        The Excel has three sheets: <b>Summary</b>, <b>Review Forms</b> (one row per task with all 10 answers + comments, every cause % and remark, total and 2nd QC remarks) and <b>Revisions</b> (override edits).
                    </p>
                </>
            ) : null}
        </div>
    );
}

function Kpi({ icon: Icon, label, value, sub, accent, small = false }) {
    return (
        <div className="rounded-2xl border bg-card p-4">
            <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
                <span className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}><Icon className="h-4 w-4" /></span>
            </div>
            <p className={`mt-2 font-bold text-foreground truncate ${small ? "text-base" : "text-2xl tabular-nums"}`} title={String(value)}>{value}</p>
            {sub && <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>}
        </div>
    );
}

const MODE_ORDER = { mandatory: 0, optional: 1, off: 2 };
const MODE_BADGE = {
    mandatory: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    optional: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    off: "bg-muted text-muted-foreground",
};

function ClientPicker({ clients, value, onChange, accent, soft }) {
    const [q, setQ] = useState("");
    const selected = clients.filter((c) => value.includes(c._id));
    const list = clients.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => MODE_ORDER[a.mode] - MODE_ORDER[b.mode] || a.name.localeCompare(b.name));
    const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button type="button" className="h-10 w-full rounded-md border border-border bg-background px-3 text-left text-sm flex items-center gap-2 overflow-hidden">
                    <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                    {selected.length ? (
                        <span className="flex gap-1 overflow-hidden">
                            {selected.slice(0, 2).map((c) => <span key={c._id} className="rounded-full px-2 py-0.5 text-xs whitespace-nowrap" style={{ background: soft, color: accent }}>{c.name}</span>)}
                            {selected.length > 2 && <span className="text-xs text-muted-foreground">+{selected.length - 2}</span>}
                        </span>
                    ) : <span className="text-muted-foreground">All clients</span>}
                    {selected.length > 0 && (
                        <X className="h-4 w-4 ml-auto text-muted-foreground hover:text-foreground shrink-0" onClick={(e) => { e.stopPropagation(); onChange([]); }} />
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-2" align="start">
                <div className="relative mb-2">
                    <Search className="h-4 w-4 absolute left-2 top-2.5 text-muted-foreground" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients…" className="h-9 w-full rounded-md border border-border bg-background pl-8 pr-2 text-sm" />
                </div>
                <div className="max-h-64 overflow-y-auto space-y-0.5">
                    {list.map((c) => (
                        <label key={c._id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted cursor-pointer">
                            <input type="checkbox" checked={value.includes(c._id)} onChange={() => toggle(c._id)} />
                            <span className="flex-1 truncate text-foreground">{c.name}</span>
                            <span className={`text-[10px] rounded-full px-1.5 ${MODE_BADGE[c.mode]}`}>{c.mode}</span>
                        </label>
                    ))}
                    {!list.length && <p className="text-xs text-muted-foreground p-2">No clients match.</p>}
                </div>
            </PopoverContent>
        </Popover>
    );
}
