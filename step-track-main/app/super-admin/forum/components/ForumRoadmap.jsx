"use client";
/** Roadmap & What's new: Planned / In progress ideas, Done items by month, and a few insights. */
import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Loader2, Rocket, CalendarClock, BarChart3, Timer, Hammer, GitBranch } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { StatusPill, statusOf, TYPE_STYLE, topicOf, subTopicOf } from "../feedbackConstants";

const monthLabel = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
};

function Row({ p, onSelect }) {
    return (
        <button type="button" onClick={() => onSelect(p)} className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted">
            <span className="w-9 shrink-0 text-center text-xs font-bold text-primary">▲ {p.voteCount || 0}</span>
            <span className="truncate flex-1 text-sm">{p.title}</span>
            <span className="hidden sm:inline rounded bg-muted px-1.5 text-[10px]">{topicOf(p)}{subTopicOf(p) ? ` · ${subTopicOf(p)}` : ""}</span>
            <span className={`hidden sm:inline rounded border px-1 text-[10px] ${TYPE_STYLE[p.category] || TYPE_STYLE.General}`}>{p.category === "Bug Report" ? "Bug" : p.category}</span>
            <StatusPill status={statusOf(p)} />
        </button>
    );
}

const day = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }) : "");

function ReleaseRow({ v, onSelect }) {
    const done = !!v.completedAt;
    return (
        <button type="button" onClick={() => v.sourcePostId && onSelect({ _id: v.sourcePostId })} className="w-full flex items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted">
            <span className={`mt-0.5 shrink-0 rounded px-1.5 text-[10px] font-bold ${done ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>v{v.version}</span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{v.postTitle || v.taskName}</span>
                <span className="block truncate text-[10px] text-muted-foreground">
                    {v.projectName && <><GitBranch className="inline w-3 h-3 mr-0.5" />{v.projectName} · </>}
                    {v.people?.length ? `${v.people.join(", ")} · ` : ""}{v.hours ? `${v.hours} h · ` : ""}{done ? `released ${day(v.completedAt)}` : `started ${day(v.assignedDate || v.createdAt)}`}
                    {v.subTasks?.total ? ` · ${v.subTasks.done}/${v.subTasks.total} sub-tasks` : ""}
                </span>
            </span>
        </button>
    );
}

export default function ForumRoadmap({ onSelect, refreshKey }) {
    const token = useSelector((s) => s.user?.user?.token);
    const [data, setData] = useState(null);
    const [ins, setIns] = useState(null);
    const [rel, setRel] = useState(null);
    const [months, setMonths] = useState(6);

    useEffect(() => {
        if (!token) return;
        let gone = false;
        setData(null);
        Promise.all([
            GetCall("forum/roadmap", { months }, token, { suppressErrorToast: true }),
            GetCall("forum/insights", null, token, { suppressErrorToast: true }),
            GetCall("forum/releases", { months }, token, { suppressErrorToast: true }).catch(() => null),
        ]).then(([r, i, l]) => {
            if (gone) return;
            setRel(l?.data?.data || null);
            setData(r?.data?.data || { done: [], upcoming: [] });
            setIns(i?.data?.data || null);
        });
        return () => { gone = true; };
    }, [token, months, refreshKey]);

    const byMonth = useMemo(() => {
        const m = new Map();
        for (const p of data?.done || []) {
            const d = new Date(p.doneAt);
            const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
            if (!m.has(k)) m.set(k, []);
            m.get(k).push(p);
        }
        return [...m.entries()];
    }, [data]);

    if (!data) return <div className="flex items-center justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

    const upcoming = data.upcoming || [];
    const inProgress = upcoming.filter((p) => statusOf(p) === "In progress");
    const planned = upcoming.filter((p) => statusOf(p) === "Planned");
    const maxArea = Math.max(1, ...(ins?.byArea || []).map((a) => a.count));

    return (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2 space-y-4">
                {rel && (rel.releases.length > 0 || rel.inFlight.length > 0) && (
                    <section className="rounded-2xl border bg-card p-4">
                        <h3 className="font-bold text-sm flex items-center gap-2 mb-3"><Hammer className="w-4 h-4 text-violet-600" /> Release log - what was built</h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 text-center">
                            {[["Releases", rel.stats.releases], ["This month", rel.stats.releasesThisMonth], ["Revisions (v2+)", rel.stats.revisions], ["Hours spent", `${rel.stats.totalHours} h`]].map(([l, v]) => (
                                <div key={l} className="rounded-lg bg-muted/40 p-2"><p className="text-lg font-black">{v}</p><p className="text-[10px] text-muted-foreground">{l}</p></div>
                            ))}
                        </div>
                        <p className="text-[11px] text-muted-foreground mb-2">
                            Average {rel.stats.avgBuildHours ?? "-"} h per release · {rel.stats.avgDaysToRelease ?? "-"} days from start to release · {rel.stats.projects} project{rel.stats.projects === 1 ? "" : "s"}
                        </p>
                        {rel.inFlight.length > 0 && <p className="text-[11px] font-semibold text-muted-foreground mt-1">In build</p>}
                        {rel.inFlight.map((v) => <ReleaseRow key={v._id} v={v} onSelect={onSelect} />)}
                        {rel.releases.length > 0 && <p className="text-[11px] font-semibold text-muted-foreground mt-2">Released</p>}
                        {rel.releases.map((v) => <ReleaseRow key={v._id} v={v} onSelect={onSelect} />)}
                    </section>
                )}

                <section className="rounded-2xl border bg-card p-4">
                    <h3 className="font-bold text-sm flex items-center gap-2 mb-2"><CalendarClock className="w-4 h-4 text-amber-500" /> Coming up</h3>
                    {!upcoming.length && <p className="text-xs text-muted-foreground">Nothing planned yet.</p>}
                    {inProgress.length > 0 && <p className="text-[11px] font-semibold text-muted-foreground mt-1">In progress</p>}
                    {inProgress.map((p) => <Row key={p._id} p={p} onSelect={onSelect} />)}
                    {planned.length > 0 && <p className="text-[11px] font-semibold text-muted-foreground mt-2">Planned</p>}
                    {planned.map((p) => <Row key={p._id} p={p} onSelect={onSelect} />)}
                </section>

                <section className="rounded-2xl border bg-card p-4">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="font-bold text-sm flex items-center gap-2"><Rocket className="w-4 h-4 text-emerald-600" /> What&apos;s new</h3>
                        <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="h-7 rounded-md border px-1.5 text-xs bg-background">
                            {[3, 6, 12].map((m) => <option key={m} value={m}>Last {m} months</option>)}
                        </select>
                    </div>
                    {!byMonth.length && <p className="text-xs text-muted-foreground">Nothing finished in this period yet.</p>}
                    {byMonth.map(([ym, list]) => (
                        <div key={ym} className="mb-3">
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1">{monthLabel(ym)} · {list.length} done</p>
                            {list.map((p) => <Row key={p._id} p={p} onSelect={onSelect} />)}
                        </div>
                    ))}
                </section>
            </div>

            <section className="rounded-2xl border bg-card p-4 space-y-4 h-fit">
                <h3 className="font-bold text-sm flex items-center gap-2"><BarChart3 className="w-4 h-4 text-primary" /> Insights</h3>
                {!ins ? <p className="text-xs text-muted-foreground">No data.</p> : (
                    <>
                        <div className="grid grid-cols-2 gap-2 text-center">
                            <div className="rounded-lg bg-muted/40 p-2">
                                <p className="text-lg font-black">{ins.avgFirstResponseHours ?? "—"}{ins.avgFirstResponseHours != null && <span className="text-xs font-normal"> h</span>}</p>
                                <p className="text-[10px] text-muted-foreground flex items-center justify-center gap-1"><Timer className="w-3 h-3" /> avg. first response</p>
                            </div>
                            <div className="rounded-lg bg-muted/40 p-2">
                                <p className="text-lg font-black">{ins.byStatus?.Done || 0}</p>
                                <p className="text-[10px] text-muted-foreground">done in total</p>
                            </div>
                        </div>
                        <div>
                            <p className="text-[11px] font-semibold text-muted-foreground mb-1">Posts by status</p>
                            <div className="flex flex-wrap gap-1">
                                {Object.entries(ins.byStatus || {}).map(([k, v]) => (
                                    <span key={k} className="inline-flex items-center gap-1"><StatusPill status={k} /><span className="text-[11px]">{v}</span></span>
                                ))}
                            </div>
                        </div>
                        <div>
                            <p className="text-[11px] font-semibold text-muted-foreground mb-1">Posts by area</p>
                            {(ins.byArea || []).slice(0, 10).map((a) => (
                                <div key={a.area} className="flex items-center gap-2 text-[11px] mb-1">
                                    <span className="w-28 truncate">{a.area}</span>
                                    <span className="h-2 rounded-full bg-primary/60" style={{ width: `${Math.max(4, (a.count / maxArea) * 100)}%`, maxWidth: "55%" }} />
                                    <span className="text-muted-foreground">{a.count}</span>
                                </div>
                            ))}
                        </div>
                        {(ins.donePerMonth || []).length > 0 && (
                            <div>
                                <p className="text-[11px] font-semibold text-muted-foreground mb-1">Done per month</p>
                                <div className="flex items-end gap-1 h-16">
                                    {ins.donePerMonth.map((d) => {
                                        const max = Math.max(...ins.donePerMonth.map((x) => x.count));
                                        return (
                                            <div key={d.month} className="flex-1 flex flex-col items-center justify-end" title={`${monthLabel(d.month)}: ${d.count}`}>
                                                <div className="w-full rounded-t bg-emerald-400" style={{ height: `${(d.count / max) * 52}px` }} />
                                                <span className="text-[8px] text-muted-foreground">{d.month.slice(5)}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </section>
        </div>
    );
}
