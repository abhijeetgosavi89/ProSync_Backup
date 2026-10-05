"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { CalendarClock, UserRoundCheck, Scale, CheckCircle2, Play, ArrowRight } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import HrShell, { useAccentColors } from "../components/HrShell";
import { fmtDate, personName, daysUntil, Avatar } from "../components/hrUtils";

const DECISION = {
    confirm: { label: "Confirmed", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
    extend: { label: "Extended", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
    terminate: { label: "Not confirmed", cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" },
};

/** Probation board: upcoming ends → manager review → HR decision. */
export default function ProbationBoardPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [data, setData] = useState(null);
    const [starting, setStarting] = useState(null);

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/probation", null, user.token, { suppressErrorToast: true });
            setData({ reviews: r?.data?.reviews || [], upcoming: r?.data?.upcoming || [] });
        } catch (err) { toastApiError(err, "Couldn't load"); setData({ reviews: [], upcoming: [] }); }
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

    const by = (s) => (data?.reviews || []).filter((r) => r.status === s && r.employeeId);
    const columns = [
        { key: "upcoming", title: "Probation ending soon", hint: "Next 90 days — reviews open automatically 30 days before", icon: CalendarClock, items: data?.upcoming || [] },
        { key: "awaiting_manager", title: "Awaiting manager", icon: UserRoundCheck, items: by("awaiting_manager") },
        { key: "awaiting_hr", title: "Awaiting HR decision", icon: Scale, items: by("awaiting_hr") },
        { key: "decided", title: "Decided", icon: CheckCircle2, items: by("decided").sort((a, b) => new Date(b.decidedAt) - new Date(a.decidedAt)).slice(0, 30) },
    ];

    return (
        <HrShell title="Probation & confirmation" subtitle="Managers review people before their probation ends; HR confirms, extends or ends employment.">
            {!data ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-96 rounded-2xl" />)}</div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {columns.map((c) => (
                        <section key={c.key} className="rounded-2xl border border-border bg-card flex flex-col max-h-[72vh]">
                            <div className="px-4 py-3 border-b border-border">
                                <p className="text-sm font-semibold text-foreground flex items-center gap-2"><c.icon className="h-4 w-4" style={{ color: accent }} /> {c.title} <span className="text-muted-foreground font-normal">{c.items.length}</span></p>
                                {c.hint && <p className="text-[11px] text-muted-foreground mt-0.5">{c.hint}</p>}
                            </div>
                            <div className="p-2 space-y-2 overflow-y-auto">
                                {!c.items.length && <p className="text-xs text-muted-foreground text-center py-8">Nothing here.</p>}
                                {c.key === "upcoming"
                                    ? c.items.map((u) => {
                                        const d = daysUntil(u.probationEndDate);
                                        return (
                                            <div key={u.employee._id} className="rounded-xl border border-border p-3">
                                                <Person p={u.employee} />
                                                <div className="flex items-center justify-between mt-2">
                                                    <span className={`text-[11px] font-medium ${d < 0 ? "text-red-600 dark:text-red-400" : d <= 30 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                                                        {d < 0 ? `Ended ${-d}d ago` : `Ends ${fmtDate(u.probationEndDate)} · ${d}d`}
                                                    </span>
                                                    <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={starting === u.employee._id} onClick={() => start(u.employee._id)}>
                                                        <Play className="h-3 w-3 mr-1" /> Start review
                                                    </Button>
                                                </div>
                                                {!u.employee.reportingTo && <p className="text-[10px] text-muted-foreground mt-1">No manager set — HR will review directly.</p>}
                                            </div>
                                        );
                                    })
                                    : c.items.map((r) => {
                                        const d = daysUntil(r.probationEndDate);
                                        return (
                                            <Link key={r._id} href={`/hr/probation/review/${r._id}`} className="block rounded-xl border border-border p-3 hover:bg-muted/50 transition-colors">
                                                <Person p={r.employeeId} />
                                                <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
                                                    <p>Probation ends {fmtDate(r.probationEndDate)}{r.status !== "decided" && d !== null ? ` · ${d < 0 ? `${-d}d overdue` : `${d}d left`}` : ""}</p>
                                                    {r.reviewerId && <p>Reviewer: {personName(r.reviewerId)}</p>}
                                                    {r.recommendation && <p>Manager recommends: <span className="font-medium text-foreground capitalize">{r.recommendation}</span></p>}
                                                </div>
                                                <div className="flex items-center justify-between mt-2">
                                                    {r.status === "decided"
                                                        ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${DECISION[r.hrDecision]?.cls}`}>{DECISION[r.hrDecision]?.label}{r.extendMonths ? ` +${r.extendMonths} mo` : ""}</span>
                                                        : <span />}
                                                    <span className="text-[11px] font-medium inline-flex items-center gap-0.5" style={{ color: accent }}>{r.status === "awaiting_hr" ? "Decide" : "Open"} <ArrowRight className="h-3 w-3" /></span>
                                                </div>
                                            </Link>
                                        );
                                    })}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </HrShell>
    );
}

const Person = ({ p }) => (
    <div className="flex items-center gap-2.5">
        <Avatar person={p} />
        <div className="min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{personName(p)}</p>
            <p className="text-[11px] text-muted-foreground truncate">{p?.designation || p?.department || "—"} · joined {fmtDate(p?.dateOfJoining)}</p>
        </div>
    </div>
);
