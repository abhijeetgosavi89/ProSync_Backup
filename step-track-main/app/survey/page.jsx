"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { Plus, Send, Bell, Download, Users, CheckCircle2, AlarmClock, Activity, ClipboardList, Copy, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useReportDownload } from "@/app/hooks/useReportDownload";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { Ring, useAccent, fmtDate, daysLeftLabel } from "@/app/components/survey/surveyUi";

const STATUS = {
    draft: { label: "Draft", cls: "bg-muted text-muted-foreground" },
    live: { label: "Live", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
    closed: { label: "Closed", cls: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
    cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground line-through" },
};

/** 360° Survey dashboard — KPIs and every survey with quick actions. */
export default function SurveyDashboardPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccent();
    const [surveys, setSurveys] = useState(null);
    const [filter, setFilter] = useState("active");
    const [busy, setBusy] = useState(null);
    const report = useReportDownload();

    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall("survey/surveys", { status: "all" }, user.token, { suppressErrorToast: true })
            .then((r) => setSurveys(r?.data?.surveys || []))
            .catch(() => setSurveys([]));
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const shown = useMemo(() => (surveys || []).filter((s) => filter === "all" ? true : filter === "active" ? ["draft", "live"].includes(s.status) : s.status === filter), [surveys, filter]);
    const kpi = useMemo(() => {
        const live = (surveys || []).filter((s) => s.status === "live");
        const expected = live.reduce((a, s) => a + s.counts.total - s.counts.excused, 0);
        const submitted = live.reduce((a, s) => a + s.counts.submitted, 0);
        return { live: live.length, completion: expected ? Math.round((submitted / expected) * 100) : 0, overdue: live.reduce((a, s) => a + (s.overdue || 0), 0), pending: live.reduce((a, s) => a + s.counts.pending + s.counts.in_progress, 0) };
    }, [surveys]);

    const act = async (s, path, body, okMsg) => {
        setBusy(`${s._id}:${path}`);
        try {
            const r = await PostCall(`survey/surveys/${s._id}/${path}`, body || {}, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || okMsg);
            load();
            return r?.data;
        } catch (err) { toast.error(err?.response?.data?.message || "Something went wrong"); }
        finally { setBusy(null); }
    };

    return (
        <SurveyShell
            title="Surveys"
            subtitle="Launch 360° feedback, track who has responded, and read the insights."
            actions={<Button asChild className="text-white" style={{ background: accent }}><Link href="/survey/new"><Plus className="h-4 w-4 mr-1.5" /> New survey</Link></Button>}
        >
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <Kpi icon={Activity} label="Live surveys" value={kpi.live} accent={accent} />
                <Kpi icon={CheckCircle2} label="Completion (live)" value={`${kpi.completion}%`} accent={accent} />
                <Kpi icon={Users} label="Awaiting response" value={kpi.pending} accent={accent} />
                <Kpi icon={AlarmClock} label="Overdue" value={kpi.overdue} accent={kpi.overdue ? "#ef4444" : accent} />
            </div>

            <div className="flex gap-1 rounded-xl border bg-muted/40 p-1 w-fit">
                {[["active", "Active"], ["closed", "Closed"], ["all", "All"]].map(([k, l]) => (
                    <button key={k} onClick={() => setFilter(k)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${filter === k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`} style={filter === k ? { color: accent } : undefined}>{l}</button>
                ))}
            </div>

            {surveys === null ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-52 rounded-2xl" />)}</div>
            ) : !shown.length ? (
                <div className="rounded-3xl border bg-card py-16 text-center">
                    <ClipboardList className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                    <p className="font-semibold text-foreground">{filter === "active" ? "No active surveys" : "Nothing here"}</p>
                    <p className="text-sm text-muted-foreground mt-1">Pick a form, choose who rates whom, and launch.</p>
                    <Button asChild className="mt-4 text-white" style={{ background: accent }}><Link href="/survey/new"><Plus className="h-4 w-4 mr-1.5" /> Launch your first survey</Link></Button>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {shown.map((s) => {
                        const st = STATUS[s.status] || STATUS.draft;
                        const href = s.status === "draft" ? `/survey/new?id=${s._id}` : `/survey/${s._id}`;
                        return (
                            <div key={s._id} className="rounded-2xl border bg-card flex flex-col hover:shadow-md transition-shadow">
                                <Link href={href} className="p-4 flex gap-3 flex-1">
                                    <Ring percent={s.counts.completion} size={56} stroke={6} color={s.counts.completion === 100 ? "#10b981" : accent} />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="font-semibold text-foreground line-clamp-2">{s.title}</p>
                                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.cls}`}>{st.label}</span>
                                        </div>
                                        <p className="text-xs text-muted-foreground truncate">{s.formName}</p>
                                        <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" /> {fmtDate(s.startAt, { day: "numeric", month: "short" })} → {fmtDate(s.endAt, { day: "numeric", month: "short" })}{s.status === "live" ? ` · ${daysLeftLabel(s.endAt)}` : ""}</p>
                                        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-muted-foreground">
                                            <span><b className="text-foreground">{s.counts.submitted}</b> submitted</span>
                                            <span><b className="text-foreground">{s.counts.pending + s.counts.in_progress}</b> pending</span>
                                            {s.overdue > 0 && <span className="text-red-600 dark:text-red-400 font-medium">{s.overdue} overdue</span>}
                                            {s.resultsReleased && <span className="text-emerald-600 dark:text-emerald-400 font-medium">results released</span>}
                                        </div>
                                    </div>
                                </Link>
                                <div className="flex flex-wrap gap-1 border-t px-3 py-2">
                                    {s.status === "live" && <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={busy === `${s._id}:remind`} onClick={() => act(s, "remind", {}, "Reminders sent")}><Bell className="h-3.5 w-3.5 mr-1" /> Remind pending</Button>}
                                    {s.status === "draft" && <Button size="sm" variant="ghost" className="h-8 text-xs" asChild><Link href={`/survey/new?id=${s._id}`}><Send className="h-3.5 w-3.5 mr-1" /> Continue setup</Link></Button>}
                                    {s.status !== "draft" && <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={report.isRunning} onClick={() => report.download({ endpoint: `survey/surveys/${s._id}/export`, filename: `360_${s.title.replace(/[^\w\- ]+/g, "").replace(/\s+/g, "_")}.xlsx`, label: "360° Survey" })}><Download className="h-3.5 w-3.5 mr-1" /> Excel</Button>}
                                    {s.status !== "draft" && <Button size="sm" variant="ghost" className="h-8 text-xs ml-auto" disabled={busy === `${s._id}:copy`} onClick={async () => { const d = await act(s, "copy", {}, "Copied"); if (d?.survey?._id) window.location.href = `/survey/new?id=${d.survey._id}`; }}><Copy className="h-3.5 w-3.5 mr-1" /> Rerun</Button>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </SurveyShell>
    );
}

function Kpi({ icon: Icon, label, value, accent }) {
    return (
        <div className="rounded-2xl border bg-card p-4">
            <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
                <span className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}><Icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-2 text-2xl font-bold text-foreground tabular-nums">{value}</p>
        </div>
    );
}
