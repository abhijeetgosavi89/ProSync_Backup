"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { Plus, Send, Bell, Download, Users, CheckCircle2, AlarmClock, Activity, ClipboardList, Copy, CalendarClock, MoreHorizontal, Lock, Ban, Undo2, Trash2, History } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall, DeleteCall } from "@/app/assets/apicall";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
    const [confirm, setConfirm] = useState(null); // { kind: "close" | "cancel" | "delete", survey }
    const [typed, setTyped] = useState("");
    const [restoreHours, setRestoreHours] = useState(3);
    // Super Admin (Super / Super Developer): the only roles that see, restore or delete cancelled surveys.
    const isSuperAdmin = ["super", "super developer"].includes(String(user?.userRole || "").toLowerCase());
    const report = useReportDownload();

    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall("survey/surveys", { status: "all" }, user.token, { suppressErrorToast: true })
            .then((r) => setSurveys(r?.data?.surveys || []))
            .catch(() => setSurveys([]));
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const shown = useMemo(() => (surveys || []).filter((s) => filter === "all" ? true : filter === "active" ? ["draft", "live"].includes(s.status) : s.status === filter), [surveys, filter]);
    const tabCount = useMemo(() => ({
        active: (surveys || []).filter((s) => ["draft", "live"].includes(s.status)).length,
        closed: (surveys || []).filter((s) => s.status === "closed").length,
        cancelled: (surveys || []).filter((s) => s.status === "cancelled").length,
        all: (surveys || []).length,
    }), [surveys]);
    const recentlyCancelled = useMemo(() => {
        const since = Date.now() - restoreHours * 3600_000;
        return (surveys || []).filter((s) => s.status === "cancelled" && new Date(s.cancelledAt || s.updatedAt).getTime() >= since);
    }, [surveys, restoreHours]);
    const kpi = useMemo(() => {
        const live = (surveys || []).filter((s) => s.status === "live");
        const expected = live.reduce((a, s) => a + s.counts.total - s.counts.excused, 0);
        const submitted = live.reduce((a, s) => a + s.counts.submitted, 0);
        return { live: live.length, completion: expected ? Math.round((submitted / expected) * 100) : 0, overdue: live.reduce((a, s) => a + (s.overdue || 0), 0), pending: live.reduce((a, s) => a + s.counts.pending + s.counts.in_progress, 0) };
    }, [surveys]);

    const restoreRecent = async () => {
        setBusy("restore-recent");
        try {
            const r = await PostCall("survey/surveys/restore-recent", { hours: restoreHours }, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || "Restored", { description: (r?.data?.restored || []).map((x) => `${x.title} → ${x.status}`).join(" · ") || undefined });
            load();
            if (r?.data?.restored?.length) setFilter("all");
        } catch (err) { toast.error(err?.response?.data?.message || "Couldn't restore"); }
        finally { setBusy(null); }
    };
    const runConfirm = async () => {
        const { kind, survey: s } = confirm;
        setBusy(`${s._id}:${kind}`);
        try {
            if (kind === "delete") {
                const r = await DeleteCall(`survey/surveys/${s._id}`, { confirmTitle: typed }, user.token, { suppressErrorToast: true });
                toast.success(r?.data?.message || "Deleted");
            } else {
                const r = await PostCall(`survey/surveys/${s._id}/status`, { status: kind === "close" ? "closed" : "cancelled" }, user.token, { suppressErrorToast: true });
                toast.success(r?.data?.message || "Updated", kind === "cancel" ? { description: isSuperAdmin ? "Nothing is deleted — you can restore it from the Cancelled tab." : "Nothing is deleted — a Super Admin can restore it." } : undefined);
            }
            setConfirm(null); setTyped("");
            load();
        } catch (err) { toast.error(err?.response?.data?.message || "Something went wrong"); }
        finally { setBusy(null); }
    };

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
                {[["active", "Active"], ["closed", "Closed"], ...(isSuperAdmin ? [["cancelled", "Cancelled"]] : []), ["all", "All"]].map(([k, l]) => (
                    <button key={k} onClick={() => setFilter(k)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${filter === k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`} style={filter === k ? { color: accent } : undefined}>
                        {l}{surveys ? <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[10px] tabular-nums">{tabCount[k]}</span> : null}
                    </button>
                ))}
            </div>

            {/* Bring back recently cancelled surveys in one click */}
            {isSuperAdmin && tabCount.cancelled > 0 && (filter === "cancelled" || filter === "all") && (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-500/40 dark:bg-amber-500/10">
                    <History className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
                    <div className="flex-1 min-w-[220px]">
                        <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Cancelled by mistake?</p>
                        <p className="text-xs text-amber-800/90 dark:text-amber-300/90">Cancelling never deletes pairs, drafts or responses — restoring brings a survey back exactly as it was (live if still open, otherwise closed).</p>
                    </div>
                    <label className="flex items-center gap-1.5 text-xs text-amber-900 dark:text-amber-200">Cancelled in the last
                        <select value={restoreHours} onChange={(e) => setRestoreHours(Number(e.target.value))} className="h-8 rounded-md border border-amber-300 bg-background px-1.5 text-xs text-foreground">
                            {[1, 3, 6, 12, 24, 72, 168].map((h) => <option key={h} value={h}>{h < 24 ? `${h} hour${h === 1 ? "" : "s"}` : `${h / 24} day${h === 24 ? "" : "s"}`}</option>)}
                        </select>
                    </label>
                    <Button size="sm" disabled={!recentlyCancelled.length || busy === "restore-recent"} onClick={restoreRecent} className="text-white" style={{ background: accent }}>
                        <Undo2 className="h-4 w-4 mr-1.5" /> {busy === "restore-recent" ? "Restoring…" : `Restore ${recentlyCancelled.length} survey${recentlyCancelled.length === 1 ? "" : "s"}`}
                    </Button>
                </div>
            )}

            {surveys === null ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-52 rounded-2xl" />)}</div>
            ) : !shown.length ? (
                <div className="rounded-3xl border bg-card py-16 text-center">
                    <ClipboardList className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                    <p className="font-semibold text-foreground">{filter === "active" ? "No active surveys" : filter === "cancelled" ? "No cancelled surveys" : filter === "closed" ? "No closed surveys" : "Nothing here"}</p>
                    <p className="text-sm text-muted-foreground mt-1">Pick a form, choose who rates whom, and launch.</p>
                    <Button asChild className="mt-4 text-white" style={{ background: accent }}><Link href="/survey/new"><Plus className="h-4 w-4 mr-1.5" /> Launch your first survey</Link></Button>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {shown.map((s) => {
                        const st = STATUS[s.status] || STATUS.draft;
                        const href = s.status === "draft" ? `/survey/new?id=${s._id}` : `/survey/${s._id}`;
                        return (
                            <div key={s._id} className={`rounded-2xl border bg-card flex flex-col hover:shadow-md transition-shadow ${s.status === "cancelled" ? "opacity-80 border-dashed" : ""}`}>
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
                                            {s.status === "cancelled" && <span className="text-muted-foreground">cancelled {fmtDate(s.cancelledAt || s.updatedAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
                                        </div>
                                    </div>
                                </Link>
                                <div className="flex flex-wrap gap-1 border-t px-3 py-2">
                                    {s.status === "live" && <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={busy === `${s._id}:remind`} onClick={() => act(s, "remind", {}, "Reminders sent")}><Bell className="h-3.5 w-3.5 mr-1" /> Remind pending</Button>}
                                    {s.status === "draft" && <Button size="sm" variant="ghost" className="h-8 text-xs" asChild><Link href={`/survey/new?id=${s._id}`}><Send className="h-3.5 w-3.5 mr-1" /> Continue setup</Link></Button>}
                                    {s.status !== "draft" && <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={report.isRunning} onClick={() => report.download({ endpoint: `survey/surveys/${s._id}/export`, filename: `360_${s.title.replace(/[^\w\- ]+/g, "").replace(/\s+/g, "_")}.xlsx`, label: "360° Survey" })}><Download className="h-3.5 w-3.5 mr-1" /> Excel</Button>}
                                    {isSuperAdmin && s.status === "cancelled" && <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={busy === `${s._id}:restore`} onClick={() => act(s, "restore", {}, "Restored")}><Undo2 className="h-3.5 w-3.5 mr-1" /> Restore</Button>}
                                    {!["draft", "cancelled"].includes(s.status) && <Button size="sm" variant="ghost" className="h-8 text-xs ml-auto" disabled={busy === `${s._id}:copy`} onClick={async () => { const d = await act(s, "copy", {}, "Copied"); if (d?.survey?._id) window.location.href = `/survey/new?id=${d.survey._id}`; }}><Copy className="h-3.5 w-3.5 mr-1" /> Rerun</Button>}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button size="sm" variant="ghost" className={`h-8 w-8 p-0 ${["draft", "cancelled"].includes(s.status) ? "ml-auto" : ""}`} aria-label="More actions"><MoreHorizontal className="h-4 w-4" /></Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-52">
                                            <DropdownMenuItem asChild><Link href={href}>Open</Link></DropdownMenuItem>
                                            {s.status === "live" && <DropdownMenuItem onClick={() => setConfirm({ kind: "close", survey: s })}><Lock className="h-4 w-4 mr-2" /> Move to closed</DropdownMenuItem>}
                                            {s.status !== "cancelled" && <DropdownMenuItem onClick={() => setConfirm({ kind: "cancel", survey: s })}><Ban className="h-4 w-4 mr-2" /> Cancel survey</DropdownMenuItem>}
                                            {isSuperAdmin && s.status === "cancelled" && <DropdownMenuItem onClick={() => act(s, "restore", {}, "Restored")}><Undo2 className="h-4 w-4 mr-2" /> Restore</DropdownMenuItem>}
                                            {isSuperAdmin && (
                                                <>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onClick={() => { setTyped(""); setConfirm({ kind: "delete", survey: s }); }} className="text-red-600 focus:text-red-600"><Trash2 className="h-4 w-4 mr-2" /> Delete permanently</DropdownMenuItem>
                                                </>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            <Dialog open={!!confirm} onOpenChange={(o) => { if (!o && !busy) { setConfirm(null); setTyped(""); } }}>
                <DialogContent className="max-w-md">
                    {confirm && (
                        <>
                            <DialogHeader>
                                <DialogTitle className={confirm.kind === "delete" ? "text-red-600" : ""}>
                                    {confirm.kind === "delete" ? "Delete survey permanently?" : confirm.kind === "close" ? "Move to closed?" : "Cancel this survey?"}
                                </DialogTitle>
                                <DialogDescription>
                                    {confirm.kind === "delete"
                                        ? <>This removes “{confirm.survey.title}”, all {confirm.survey.counts?.total || 0} of its pairs (including saved drafts) and all {confirm.survey.counts?.submitted || 0} responses. Other surveys are not affected. <b>This can&apos;t be undone.</b></>
                                        : confirm.kind === "close"
                                            ? "Raters can no longer answer. Insights and Excel stay available, and you can reopen it later."
                                            : `Raters stop seeing it and no reminders are sent. Nothing is deleted${isSuperAdmin ? " — you can restore it from the Cancelled tab." : ". Only a Super Admin can see or restore cancelled surveys."}`}
                                </DialogDescription>
                            </DialogHeader>
                            {confirm.kind === "delete" && (
                                <label className="block space-y-1.5">
                                    <span className="text-xs text-muted-foreground">Type the survey title to confirm:</span>
                                    <span className="block rounded-md bg-muted px-2 py-1 font-mono text-xs text-foreground select-all">{confirm.survey.title}</span>
                                    <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus placeholder="Survey title" />
                                </label>
                            )}
                            <DialogFooter>
                                <Button variant="outline" onClick={() => { setConfirm(null); setTyped(""); }} disabled={!!busy}>Keep it</Button>
                                <Button onClick={runConfirm}
                                    disabled={!!busy || (confirm.kind === "delete" && typed.trim() !== confirm.survey.title.trim())}
                                    variant={confirm.kind === "delete" ? "destructive" : "default"}
                                    className={confirm.kind === "delete" ? "" : "text-white"} style={confirm.kind === "delete" ? undefined : { background: accent }}>
                                    {busy ? "Working…" : confirm.kind === "delete" ? "Delete permanently" : confirm.kind === "close" ? "Move to closed" : "Cancel survey"}
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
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
