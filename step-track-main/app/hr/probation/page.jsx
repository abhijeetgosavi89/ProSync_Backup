"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import {
    CalendarClock, UserRoundCheck, Scale, CheckCircle2, Play, ArrowRight, Search, AlertTriangle, Hourglass, Users, PartyPopper, Gavel, HelpCircle,
} from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import HrShell, { useAccentColors } from "../components/HrShell";
import { fmtDate, personName, daysUntil, Avatar } from "../components/hrUtils";
import DecisionForm, { initialDecision, decisionError, decisionBody } from "./components/DecisionForm";

const DECISION = {
    confirm: { label: "Confirmed", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
    extend: { label: "Extended", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
    terminate: { label: "Not confirmed", cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" },
};

/** Days-left pill: red once ended, amber within 30 days. */
function DuePill({ end, days }) {
    const d = days ?? daysUntil(end);
    if (d === null || d === undefined) return null;
    const cls = d < 0 ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : d <= 30 ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" : "bg-muted text-muted-foreground";
    return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${cls}`}>{d < 0 ? `Ended ${-d}d ago` : d === 0 ? "Ends today" : `${d}d left`}</span>;
}

/** Joining → end of probation progress. */
function ProbationBar({ start, end }) {
    if (!start || !end) return null;
    const total = new Date(end) - new Date(start);
    const pct = total > 0 ? Math.max(0, Math.min(100, ((Date.now() - new Date(start)) / total) * 100)) : 100;
    return (
        <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden" title={`${Math.round(pct)}% of probation done`}>
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 100 ? "#ef4444" : pct >= 83 ? "#f59e0b" : "#10b981" }} />
        </div>
    );
}

/** Probation board: who is on probation, reviews in progress, HR decisions — with a one-click "Decide". */
export default function ProbationBoardPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [data, setData] = useState(null);
    const [starting, setStarting] = useState(null);
    const [q, setQ] = useState("");
    const [window30, setWindow30] = useState(false);
    const [deciding, setDeciding] = useState(null); // { employee, end, recommendation, recommendedExtendMonths, needsStatus }

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/probation", null, user.token, { suppressErrorToast: true });
            setData({ reviews: r?.data?.reviews || [], upcoming: r?.data?.upcoming || [], needsStatus: r?.data?.needsStatus || [], stats: r?.data?.stats || {}, months: r?.data?.defaultMonths ?? 6 });
        } catch (err) { toastApiError(err, "Couldn't load"); setData({ reviews: [], upcoming: [], needsStatus: [], stats: {}, months: 6 }); }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const start = async (employeeId) => {
        setStarting(employeeId);
        try {
            const r = await PostCall(`hr/probation/start/${employeeId}`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Review opened", description: "The manager has been notified.", color: "success" });
            load();
        } catch (err) { toastApiError(err, "Couldn't start the review"); }
        finally { setStarting(null); }
    };

    const match = useCallback((p) => !q.trim() || `${personName(p)} ${p?.designation || ""} ${p?.department || ""}`.toLowerCase().includes(q.trim().toLowerCase()), [q]);
    const by = (s) => (data?.reviews || []).filter((r) => r.status === s && r.employeeId && match(r.employeeId));
    const upcoming = useMemo(() => (data?.upcoming || []).filter((u) => match(u.employee) && (!window30 || (u.daysLeft ?? 99) <= 30)), [data, match, window30]);
    const needsStatus = useMemo(() => (data?.needsStatus || []).filter((u) => match(u.employee)), [data, match]);
    const st = data?.stats || {};

    const columns = [
        { key: "upcoming", title: "On probation", hint: "Reviews open automatically 30 days before the end", icon: CalendarClock, items: upcoming },
        { key: "awaiting_manager", title: "Awaiting manager", icon: UserRoundCheck, items: by("awaiting_manager") },
        { key: "awaiting_hr", title: "Awaiting HR decision", icon: Scale, items: by("awaiting_hr") },
        { key: "decided", title: "Decided", icon: CheckCircle2, items: by("decided").sort((a, b) => new Date(b.decidedAt) - new Date(a.decidedAt)).slice(0, 30) },
    ];

    const tiles = [
        { label: "On probation", value: st.onProbation, icon: Users, tone: "#3b82f6" },
        { label: "Ending in 30 days", value: st.dueIn30, icon: Hourglass, tone: "#f59e0b", onClick: () => setWindow30(true) },
        { label: "Ended — no decision", value: st.overdue, icon: AlertTriangle, tone: "#ef4444", onClick: () => setWindow30(true) },
        { label: "Awaiting manager", value: st.awaitingManager, icon: UserRoundCheck, tone: "#8b5cf6" },
        { label: "Awaiting HR", value: st.awaitingHr, icon: Gavel, tone: "#0ea5e9" },
        { label: "Confirmed this month", value: st.confirmedThisMonth, icon: PartyPopper, tone: "#10b981" },
    ];

    return (
        <HrShell
            title="Probation & confirmation"
            subtitle={`Every new joiner is on probation for ${data?.months ?? 6} months. Managers review before it ends; HR confirms (with the date), extends or ends employment.`}
            actions={
                <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" className="pl-8 h-9 w-56" />
                </div>
            }
        >
            {!data ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-96 rounded-2xl" />)}</div>
            ) : (
                <div className="space-y-4">
                    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                        {tiles.map((t) => (
                            <button key={t.label} type="button" onClick={t.onClick} disabled={!t.onClick}
                                className="rounded-2xl border border-border bg-card p-3 text-left transition-colors enabled:hover:bg-muted/40 disabled:cursor-default">
                                <div className="flex items-center justify-between">
                                    <t.icon className="h-4 w-4" style={{ color: t.tone }} />
                                    <span className="text-2xl font-bold tabular-nums text-foreground">{t.value ?? 0}</span>
                                </div>
                                <p className="mt-1 text-[11px] font-medium text-muted-foreground">{t.label}</p>
                            </button>
                        ))}
                    </div>

                    {needsStatus.length > 0 && (
                        <section className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <p className="text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2"><HelpCircle className="h-4 w-4" /> Probation status missing · {needsStatus.length}</p>
                                    <p className="text-xs text-amber-800/80 dark:text-amber-300/80">Their probation ended a while ago but no status was ever recorded. Set it once — confirm (with the date), extend, or mark &quot;No probation&quot;.</p>
                                </div>
                            </div>
                            <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                                {needsStatus.map((u) => (
                                    <div key={u.employee._id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-900 bg-card p-2.5">
                                        <Person p={u.employee} />
                                        <div className="flex flex-col items-end gap-1 shrink-0">
                                            <span className="text-[10px] text-muted-foreground">ended {fmtDate(u.probationEndDate)}</span>
                                            <Button size="sm" className="h-7 text-xs text-white" style={{ background: accent }}
                                                onClick={() => setDeciding({ employee: u.employee, end: u.probationEndDate, needsStatus: true })}>Set status</Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        {columns.map((c) => (
                            <section key={c.key} className="rounded-2xl border border-border bg-card flex flex-col max-h-[68vh]">
                                <div className="px-4 py-3 border-b border-border">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-sm font-semibold text-foreground flex items-center gap-2"><c.icon className="h-4 w-4" style={{ color: accent }} /> {c.title} <span className="text-muted-foreground font-normal">{c.items.length}</span></p>
                                        {c.key === "upcoming" && (
                                            <div className="inline-flex rounded-md border p-0.5 text-[10px]">
                                                {[[false, "All"], [true, "≤ 30 days"]].map(([k, l]) => (
                                                    <button key={l} type="button" onClick={() => setWindow30(k)} className={`rounded px-1.5 py-0.5 ${window30 === k ? "text-white" : "text-muted-foreground hover:bg-muted"}`} style={window30 === k ? { background: accent } : undefined}>{l}</button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    {c.hint && <p className="text-[11px] text-muted-foreground mt-0.5">{c.hint}</p>}
                                </div>
                                <div className="p-2 space-y-2 overflow-y-auto">
                                    {!c.items.length && <p className="text-xs text-muted-foreground text-center py-8">Nothing here.</p>}
                                    {c.key === "upcoming"
                                        ? c.items.map((u) => (
                                            <div key={u.employee._id} className={`rounded-xl border p-3 ${u.phase === "overdue" ? "border-red-300 dark:border-red-900" : u.phase === "due_soon" ? "border-amber-300 dark:border-amber-900" : "border-border"}`}>
                                                <Person p={u.employee} />
                                                <ProbationBar start={u.employee.dateOfJoining} end={u.probationEndDate} />
                                                <div className="flex items-center justify-between mt-2 gap-1">
                                                    <span className="text-[11px] text-muted-foreground">Ends {fmtDate(u.probationEndDate)}{u.extended ? " · extended" : ""}</span>
                                                    <DuePill end={u.probationEndDate} days={u.daysLeft} />
                                                </div>
                                                <div className="flex items-center justify-end gap-1 mt-2">
                                                    <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={starting === u.employee._id} onClick={() => start(u.employee._id)} title="Ask the manager for a review now">
                                                        <Play className="h-3 w-3 mr-1" /> Start review
                                                    </Button>
                                                    <Button size="sm" className="h-7 text-xs text-white" style={{ background: accent }} onClick={() => setDeciding({ employee: u.employee, end: u.probationEndDate })}>
                                                        <Gavel className="h-3 w-3 mr-1" /> Decide
                                                    </Button>
                                                </div>
                                                {!u.employee.reportingTo && <p className="text-[10px] text-muted-foreground mt-1">No manager set — HR reviews directly.</p>}
                                            </div>
                                        ))
                                        : c.items.map((r) => (
                                            <div key={r._id} className="rounded-xl border border-border p-3 hover:bg-muted/40 transition-colors">
                                                <Link href={`/hr/probation/review/${r._id}`} className="block">
                                                    <Person p={r.employeeId} />
                                                    <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
                                                        <p className="flex items-center justify-between gap-1">Probation ends {fmtDate(r.probationEndDate)} {r.status !== "decided" && <DuePill end={r.probationEndDate} />}</p>
                                                        {r.reviewerId && <p>Reviewer: {personName(r.reviewerId)}</p>}
                                                        {r.recommendation && <p>Manager recommends: <span className="font-medium text-foreground capitalize">{r.recommendation === "terminate" ? "do not confirm" : r.recommendation}</span></p>}
                                                        {r.status === "decided" && r.hrDecision === "confirm" && r.employeeId?.dateOfConfirmation && <p>Confirmed from {fmtDate(r.employeeId.dateOfConfirmation)}</p>}
                                                    </div>
                                                </Link>
                                                <div className="flex items-center justify-between mt-2">
                                                    {r.status === "decided"
                                                        ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${DECISION[r.hrDecision]?.cls}`}>{DECISION[r.hrDecision]?.label}{r.extendMonths ? ` +${r.extendMonths} mo` : ""}</span>
                                                        : <Link href={`/hr/probation/review/${r._id}`} className="text-[11px] font-medium inline-flex items-center gap-0.5" style={{ color: accent }}>Open <ArrowRight className="h-3 w-3" /></Link>}
                                                    {r.status !== "decided" && (
                                                        <Button size="sm" className="h-7 text-xs text-white" style={{ background: accent }}
                                                            onClick={() => setDeciding({ employee: r.employeeId, end: r.probationEndDate, recommendation: r.recommendation, recommendedExtendMonths: r.recommendedExtendMonths })}>
                                                            <Gavel className="h-3 w-3 mr-1" /> Decide
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                </div>
                            </section>
                        ))}
                    </div>
                </div>
            )}

            <DecideDialog target={deciding} token={user?.token} accent={accent} onClose={() => setDeciding(null)} onDone={() => { setDeciding(null); load(); }} />
        </HrShell>
    );
}

/** Confirm / extend / do not confirm straight from the board (uses the open review if there is one). */
function DecideDialog({ target, token, accent, onClose, onDone }) {
    const [v, setV] = useState(() => initialDecision(null));
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (target) setV(initialDecision(target.end, target.recommendation, target.recommendedExtendMonths));
    }, [target]);
    if (!target) return null;
    const ctx = { end: target.end, dateOfJoining: target.employee?.dateOfJoining };
    const err = v.decision === "not_applicable" ? null : decisionError(v, ctx);

    const save = async () => {
        setBusy(true);
        try {
            const body = v.decision === "not_applicable" ? { decision: "not_applicable" } : decisionBody(v, ctx);
            const r = await PostCall(`hr/probation/quick/${target.employee._id}`, body, token, { suppressErrorToast: true, timeout: 120000 });
            const d = r?.data || {};
            addToast({
                title: v.decision === "confirm" ? `${personName(target.employee)} confirmed 🎊` : v.decision === "extend" ? "Probation extended" : v.decision === "not_applicable" ? "Marked as no probation" : "Decision recorded",
                description: d.letter?.refNo ? `Letter ${d.letter.refNo} issued.` : d.letter?.error ? `Letter not generated: ${d.letter.error}` : d.exitCaseId ? "An exit case has been opened." : undefined,
                color: d.letter?.error ? "warning" : "success",
            });
            onDone();
        } catch (e) { toastApiError(e, "Couldn't save the decision"); }
        finally { setBusy(false); }
    };

    return (
        <Dialog open={!!target} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
            <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Gavel className="h-5 w-5" style={{ color: accent }} /> Probation decision</DialogTitle>
                    <DialogDescription asChild>
                        <div className="flex items-center gap-3 pt-2">
                            <Avatar person={target.employee} />
                            <div className="text-left">
                                <p className="text-sm font-semibold text-foreground">{personName(target.employee)}</p>
                                <p className="text-xs text-muted-foreground">
                                    {target.employee?.designation || "—"} · joined {fmtDate(target.employee?.dateOfJoining)} · probation {target.needsStatus ? "ended" : "ends"} {fmtDate(target.end)}
                                </p>
                            </div>
                        </div>
                    </DialogDescription>
                </DialogHeader>
                <DecisionForm value={v} onChange={setV} end={target.end} dateOfJoining={target.employee?.dateOfJoining} allowNotApplicable={!!target.needsStatus} recommendation={target.recommendation} />
                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
                    <Button onClick={save} disabled={busy || !v.decision || !!err}
                        variant={v.decision === "terminate" ? "destructive" : "default"}
                        className={v.decision === "terminate" ? "" : "text-white"} style={v.decision === "terminate" ? undefined : { background: accent }}>
                        {busy ? "Saving…" : v.decision === "confirm" ? "Confirm employee" : v.decision === "extend" ? "Extend probation" : "Save decision"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

const Person = ({ p }) => (
    <div className="flex items-center gap-2.5 min-w-0">
        <Avatar person={p} />
        <div className="min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{personName(p)}</p>
            <p className="text-[11px] text-muted-foreground truncate">{p?.designation || p?.department || "—"} · joined {fmtDate(p?.dateOfJoining)}</p>
        </div>
    </div>
);
