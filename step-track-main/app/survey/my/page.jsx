"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { CheckCircle2, Lock, ArrowRight, BarChart3, Inbox, CalendarRange, Briefcase } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Avatar, Ring, useAccent, fmtDate, daysLeftLabel } from "@/app/components/survey/surveyUi";

/** My 360° surveys — what I need to fill in, grouped by survey. */
export default function MySurveysPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccent();
    const [list, setList] = useState(null);
    const [filter, setFilter] = useState("todo");

    useEffect(() => {
        if (!user?.token) return;
        GetCall("survey/my", null, user.token, { suppressErrorToast: true })
            .then((r) => setList(r?.data?.assignments || []))
            .catch(() => setList([]));
    }, [user?.token]);

    const groups = useMemo(() => {
        const items = (list || []).filter((a) => (filter === "todo" ? a.status !== "submitted" && a.open : filter === "done" ? a.status === "submitted" : true));
        const m = new Map();
        for (const a of items) {
            const k = String(a.survey._id);
            if (!m.has(k)) m.set(k, { survey: a.survey, items: [] });
            m.get(k).items.push(a);
        }
        return [...m.values()].sort((a, b) => new Date(a.survey.endAt) - new Date(b.survey.endAt));
    }, [list, filter]);

    const todo = (list || []).filter((a) => a.status !== "submitted" && a.open).length;
    const done = (list || []).filter((a) => a.status === "submitted").length;

    return (
        <div className="max-w-5xl mx-auto p-3 md:p-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>360° Feedback</p>
                    <h1 className="text-2xl font-bold text-foreground">My surveys</h1>
                    <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-1"><Lock className="h-3.5 w-3.5" /> Confidential — the person you rate never sees your name. Survey managers can see who submitted each form.</p>
                </div>
                <Button asChild variant="outline"><Link href="/survey/my/results"><BarChart3 className="h-4 w-4 mr-1.5" /> My results</Link></Button>
            </div>

            <div className="flex gap-1 rounded-xl border bg-muted/40 p-1 w-fit">
                {[["todo", `To do${todo ? ` · ${todo}` : ""}`], ["done", `Submitted${done ? ` · ${done}` : ""}`], ["all", "All"]].map(([k, l]) => (
                    <button key={k} onClick={() => setFilter(k)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${filter === k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`} style={filter === k ? { color: accent } : undefined}>{l}</button>
                ))}
            </div>

            {list === null ? (
                <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
            ) : !groups.length ? (
                <div className="rounded-3xl border bg-card py-16 text-center">
                    {filter === "todo" ? <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-500 mb-3" /> : <Inbox className="h-12 w-12 mx-auto text-muted-foreground mb-3" />}
                    <p className="font-semibold text-foreground">{filter === "todo" ? "You're all caught up" : "Nothing here yet"}</p>
                    <p className="text-sm text-muted-foreground mt-1">{filter === "todo" ? "No feedback is waiting for you." : "Surveys you're part of will appear here."}</p>
                </div>
            ) : groups.map((g) => {
                const pct = Math.round((g.items.filter((a) => a.status === "submitted").length / g.items.length) * 100);
                const overdue = new Date(g.survey.endAt).getTime() < Date.now();
                return (
                    <section key={g.survey._id} className="rounded-2xl border bg-card overflow-hidden">
                        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b" style={{ backgroundImage: `linear-gradient(90deg, ${soft}, transparent 70%)` }}>
                            <Ring percent={pct} color={pct === 100 ? "#10b981" : accent} />
                            <div className="flex-1 min-w-[200px]">
                                <p className="font-semibold text-foreground">{g.survey.title}</p>
                                <p className="text-xs text-muted-foreground">{new Set(g.items.map((x) => x.survey.formName)).size > 1 ? "Forms matched to each person" : g.survey.formName} · {g.items.length} {g.items.length === 1 ? "person" : "people"}</p>
                                {g.survey.ratingPeriod && <p className="text-xs font-medium mt-0.5 inline-flex items-center gap-1" style={{ color: accent }}><CalendarRange className="h-3.5 w-3.5" /> Feedback on work during {g.survey.ratingPeriod.label}</p>}
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${overdue ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-muted text-muted-foreground"}`}>
                                Due {fmtDate(g.survey.endAt)} · {daysLeftLabel(g.survey.endAt)}
                            </span>
                        </div>
                        <ul className="divide-y">
                            {g.items.map((a) => (
                                <li key={a._id}>
                                    <Link href={`/survey/my/${a._id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40 transition-colors">
                                        <Avatar person={a.subject} size={40} />
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-foreground truncate">{a.subject?.name}</p>
                                            <p className="text-xs text-muted-foreground truncate">
                                                {a.subject?.designation || a.survey.subjectLabel}
                                                {new Set(g.items.map((x) => x.survey.formName)).size > 1 && <span className="ml-1.5">· {a.survey.formName}</span>}
                                                {a.context && <span className="ml-1.5 inline-flex items-center gap-1"><Briefcase className="h-3 w-3" />{a.context.sharedTasks ? `${a.context.sharedTasks} task${a.context.sharedTasks === 1 ? "" : "s"} together · ${a.context.hours}h` : "no shared tasks"}</span>}
                                            </p>
                                        </div>
                                        {a.status === "submitted" ? (
                                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" /> Submitted</span>
                                        ) : !a.open ? (
                                            <span className="text-xs text-muted-foreground">Closed</span>
                                        ) : (
                                            <>
                                                {a.progress > 0 && <span className="hidden sm:flex items-center gap-2 w-28"><span className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${a.progress}%`, background: accent }} /></span><span className="text-[11px] text-muted-foreground tabular-nums">{a.progress}%</span></span>}
                                                <span className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: accent }}>{a.progress > 0 ? "Continue" : "Start"} <ArrowRight className="h-4 w-4" /></span>
                                            </>
                                        )}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                );
            })}
        </div>
    );
}
