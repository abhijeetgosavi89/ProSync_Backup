"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Tooltip, LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts";
import { BarChart3, ChevronLeft, Lock, ThumbsUp, Target, MessageSquareQuote, Info, TrendingUp, CalendarCheck, Users, CalendarRange } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useAccent, fmtDate, scoreColor, GradientHero, HeroEyebrow, HeroTitle, HeroPill } from "@/app/components/survey/surveyUi";

/** My released 360° results — averages, strengths and anonymous comments. */
export default function MyResultsPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccent();
    const [results, setResults] = useState(null);
    const [idx, setIdx] = useState(0);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("survey/my/results", null, user.token, { suppressErrorToast: true })
            .then((r) => setResults(r?.data?.results || []))
            .catch(() => setResults([]));
    }, [user?.token]);

    if (results === null) return <div className="max-w-5xl mx-auto p-6 space-y-4"><Skeleton className="h-48 rounded-3xl" /><Skeleton className="h-80 rounded-3xl" /></div>;
    if (!results.length) {
        return (
            <div className="max-w-lg mx-auto p-6">
                <div className="rounded-3xl border bg-card p-10 text-center space-y-3">
                    <BarChart3 className="h-12 w-12 mx-auto text-muted-foreground" />
                    <h1 className="text-xl font-bold text-foreground">No results yet</h1>
                    <p className="text-sm text-muted-foreground">Your 360° feedback appears here once a survey closes and its results are released.</p>
                    <Button asChild variant="outline"><Link href="/survey/my">My surveys</Link></Button>
                </div>
            </div>
        );
    }

    const r = results[idx];
    const max = r.scale.length || 5;
    const col = scoreColor(r.overall);
    const trend = [...results].reverse().map((x) => ({ name: x.survey.ratingPeriod?.label || fmtDate(x.survey.endAt, { month: "short", year: "2-digit" }), score: x.overall }));
    const bestSection = [...r.sections].filter((s) => s.avg !== null).sort((a, b) => b.avg - a.avg)[0];
    const worstSection = [...r.sections].filter((s) => s.avg !== null).sort((a, b) => a.avg - b.avg)[0];

    return (
        <div className="max-w-5xl mx-auto p-3 md:p-6 space-y-5">
            <Link href="/survey/my" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" /> My surveys</Link>

            {results.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                    {results.map((x, i) => (
                        <button key={`${x.survey._id}:${x.survey.formId || ""}`} onClick={() => setIdx(i)} className={`rounded-full border px-3 py-1 text-xs font-medium ${i === idx ? "text-white border-transparent" : "text-muted-foreground"}`} style={i === idx ? { background: accent } : undefined}>
                            {x.survey.title}{results.filter((y) => y.survey._id === x.survey._id).length > 1 ? ` · ${x.survey.formName}` : ""}
                        </button>
                    ))}
                </div>
            )}

            {/* Hero */}
            <section className="rounded-3xl border bg-card overflow-hidden">
                <GradientHero className="px-6 py-7 md:px-8">
                    <HeroEyebrow>360° Feedback · {r.survey.formName}</HeroEyebrow>
                    <HeroTitle className="mt-2">{r.survey.title}</HeroTitle>
                    <div className="mt-4 flex flex-wrap gap-2">
                        {r.survey.ratingPeriod && <HeroPill icon={CalendarRange}>Work during {r.survey.ratingPeriod.label}</HeroPill>}
                        <HeroPill icon={CalendarCheck}>Released {fmtDate(r.survey.releasedAt)}</HeroPill>
                        <HeroPill icon={Users}>{r.responses} response{r.responses === 1 ? "" : "s"}</HeroPill>
                        <HeroPill icon={Lock}>Anonymous</HeroPill>
                    </div>
                </GradientHero>
                <div className="p-6 grid gap-6 md:grid-cols-[auto_1fr] items-center">
                    <div className="text-center px-4">
                        <div className="mx-auto h-28 w-28 rounded-full flex flex-col items-center justify-center border-4" style={{ borderColor: col?.solid, background: col?.soft }}>
                            <span className="text-3xl font-bold tabular-nums" style={{ color: col?.solid }}>{r.overall ?? "—"}</span>
                            <span className="text-[11px] text-muted-foreground">out of {max}</span>
                        </div>
                        <p className="mt-2 font-semibold text-foreground">{r.overallLabel}</p>
                        {r.companyAvg !== null && <p className="text-xs text-muted-foreground">Team average {r.companyAvg}</p>}
                    </div>
                    <div className="space-y-2 text-sm">
                        <p className="text-foreground">
                            {bestSection && <>Your strongest area is <b>{bestSection.title}</b> ({bestSection.avg}). </>}
                            {worstSection && worstSection !== bestSection && <>The biggest opportunity is <b>{worstSection.title}</b> ({worstSection.avg}).</>}
                        </p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> Feedback is anonymous — you can't see who said what.</p>
                        {r.lowSample && <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5"><Info className="h-3.5 w-3.5" /> Based on few responses, so treat single scores with care.</p>}
                    </div>
                </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border bg-card p-5">
                    <p className="text-sm font-semibold text-foreground mb-2">By area</p>
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <RadarChart data={r.sections.map((s) => ({ area: s.title, score: s.avg ?? 0 }))} outerRadius="72%">
                                <PolarGrid />
                                <PolarAngleAxis dataKey="area" tick={{ fontSize: 11 }} />
                                <PolarRadiusAxis domain={[0, max]} tickCount={max + 1} tick={{ fontSize: 10 }} />
                                <Radar dataKey="score" stroke={accent} fill={accent} fillOpacity={0.3} />
                                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                            </RadarChart>
                        </ResponsiveContainer>
                    </div>
                </section>
                <section className="rounded-2xl border bg-card p-5 space-y-4">
                    <List icon={ThumbsUp} title="What you do best" items={r.top} tone="text-emerald-600 dark:text-emerald-400" />
                    <List icon={Target} title="Where to grow" items={r.bottom} tone="text-amber-600 dark:text-amber-400" />
                    {r.choices?.map((c) => c.top && (
                        <p key={c.key} className="text-sm"><span className="text-muted-foreground">{c.title}: </span><b className="text-foreground">{c.top}</b></p>
                    ))}
                </section>
            </div>

            {r.comments?.some((g) => g.answers.length) && (
                <section className="rounded-2xl border bg-card p-5 space-y-4">
                    <p className="text-sm font-semibold text-foreground flex items-center gap-2"><MessageSquareQuote className="h-4 w-4 text-muted-foreground" /> What people said</p>
                    {r.comments.filter((g) => g.answers.length).map((g) => (
                        <div key={g.key}>
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">{g.title}</p>
                            <ul className="space-y-1.5">{g.answers.map((t, i) => <li key={i} className="rounded-xl bg-muted/50 px-3 py-2 text-sm text-foreground">“{t}”</li>)}</ul>
                        </div>
                    ))}
                </section>
            )}

            {trend.length > 1 && (
                <section className="rounded-2xl border bg-card p-5">
                    <p className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2"><TrendingUp className="h-4 w-4 text-muted-foreground" /> Over time</p>
                    <div className="h-48">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={trend}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis domain={[1, max]} tick={{ fontSize: 11 }} /><Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} /><Line dataKey="score" stroke={accent} strokeWidth={2} dot={{ r: 4 }} /></LineChart>
                        </ResponsiveContainer>
                    </div>
                </section>
            )}
        </div>
    );
}

function List({ icon: Icon, title, items, tone }) {
    return (
        <div>
            <p className={`text-xs font-semibold uppercase tracking-wide mb-1.5 flex items-center gap-1.5 ${tone}`}><Icon className="h-3.5 w-3.5" /> {title}</p>
            <ul className="space-y-1">
                {(items || []).map((q) => (
                    <li key={q.key} className="flex items-center justify-between gap-2 text-sm"><span className="text-foreground truncate">{q.title}</span><span className="tabular-nums font-semibold text-foreground">{q.avg}</span></li>
                ))}
            </ul>
        </div>
    );
}
