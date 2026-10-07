"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    Search, X, AlertTriangle, ClipboardPaste, UserPlus, Sparkles, Briefcase, CalendarRange, Users, ArrowDownWideNarrow, CheckSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, fmtDate } from "./surveyUi";
import { periodLabel, SharedTasksDrawer } from "./coWorkUi";
import { formForPair, SOURCE_STYLE } from "./formRouting";

const nameOf = (e) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || e?.email || "—";
const person = (e) => ({ _id: String(e?._id), name: nameOf(e), color: e?.color, initials: e?.initials, designation: e?.designation });

/**
 * Who rates whom. Pick a rater (left) → the right side lists the people they
 * worked with during the rating period, with shared task counts and hours.
 * `coWork` = { loading, matrix: { raterId: { subjectId: { t, h, rh, sh, rr, sr, lw } } }, error }.
 */
export default function PairsPicker({ employees, empById, pairs, setPairs, tpl, accent, soft, period, coWork, auto = false, pairForm, setPairForm, templates = [], resolver }) {
    const [rater, setRater] = useState(null);
    const [qL, setQL] = useState("");
    const [qR, setQR] = useState("");
    const [raterSort, setRaterSort] = useState("name"); // name | coworkers
    const [tab, setTab] = useState("worked"); // worked | everyone
    const [desig, setDesig] = useState("all");
    const [minTasks, setMinTasks] = useState(3);
    const [paste, setPaste] = useState(false);
    const [pasteText, setPasteText] = useState("");
    const [suggest, setSuggest] = useState(false);
    const [drawer, setDrawer] = useState(null); // { rater, subject }

    const matrix = coWork?.matrix || null;
    const label = periodLabel(period?.from, period?.to);
    const active = useMemo(() => employees.filter((e) => !e.isDeleted).sort((a, b) => nameOf(a).localeCompare(nameOf(b))), [employees]);
    const designations = useMemo(() => [...new Set(active.map((e) => e.designation).filter(Boolean))].sort(), [active]);
    const match = (e, q) => !q || `${nameOf(e)} ${e.designation || ""} ${e.department || ""} ${e.email || ""}`.toLowerCase().includes(q.toLowerCase());
    const pairCount = (id) => pairs.filter((p) => p.raterId === id).length;
    const coworkersOf = (id) => (matrix?.[id] ? Object.values(matrix[id]).filter((x) => x.t > 0).length : 0);
    const shared = (r, s) => matrix?.[r]?.[s] || null;
    const raterSubjects = new Set(pairs.filter((p) => p.raterId === rater).map((p) => p.subjectId));

    const raters = useMemo(() => {
        const list = active.filter((e) => match(e, qL));
        if (raterSort === "coworkers") list.sort((a, b) => coworkersOf(String(b._id)) - coworkersOf(String(a._id)) || nameOf(a).localeCompare(nameOf(b)));
        return list;
    }, [active, qL, raterSort, matrix]); // eslint-disable-line react-hooks/exhaustive-deps

    // Right side: worked-with first (by shared tasks), or everyone.
    const right = useMemo(() => {
        if (!rater) return [];
        const row = matrix?.[rater] || {};
        let list = active.filter((e) => String(e._id) !== rater && match(e, qR) && (desig === "all" || e.designation === desig));
        if (tab === "worked") list = list.filter((e) => row[String(e._id)]?.t > 0);
        return list.sort((a, b) => (row[String(b._id)]?.t || 0) - (row[String(a._id)]?.t || 0) || nameOf(a).localeCompare(nameOf(b)));
    }, [rater, matrix, active, qR, desig, tab]); // eslint-disable-line react-hooks/exhaustive-deps
    const maxT = Math.max(1, ...right.map((e) => shared(rater, String(e._id))?.t || 0));
    useEffect(() => {
        if (auto && rater && resolver) resolver.request(right.slice(0, 400).map((e) => ({ raterId: rater, subjectId: String(e._id) })));
    }, [auto, rater, right]); // eslint-disable-line react-hooks/exhaustive-deps
    const candidateForm = (subjectId) => {
        const existing = pairs.find((p) => p.raterId === rater && p.subjectId === subjectId);
        return existing ? pairForm?.(existing) : formForPair({ raterId: rater, subjectId }, resolver?.cache, templates);
    };
    const workedCount = rater && matrix?.[rater] ? Object.keys(matrix[rater]).filter((k) => empById.has(k) && matrix[rater][k].t > 0).length : 0;

    const toggle = (subjectId) => {
        if (!rater || subjectId === rater) return;
        setPairs((ps) => (ps.some((p) => p.raterId === rater && p.subjectId === subjectId) ? ps.filter((p) => !(p.raterId === rater && p.subjectId === subjectId)) : [...ps, { raterId: rater, subjectId }]));
    };
    /** Add pairs (skips self and duplicates); returns how many were new. */
    const addMany = (list) => {
        const have = new Set(pairs.map((p) => `${p.raterId}|${p.subjectId}`));
        const next = [...pairs];
        let added = 0;
        for (const p of list) { const k = `${p.raterId}|${p.subjectId}`; if (p.raterId !== p.subjectId && !have.has(k)) { have.add(k); next.push(p); added++; } }
        if (added) setPairs(next);
        return added;
    };
    const selectAtLeast = () => {
        const list = right.filter((e) => (shared(rater, String(e._id))?.t || 0) >= minTasks).map((e) => ({ raterId: rater, subjectId: String(e._id) }));
        const n = addMany(list);
        toast.success(n ? `Added ${n} person(s) with ${minTasks}+ shared tasks` : "Everyone matching is already selected");
    };

    const byEmail = useMemo(() => new Map(active.map((e) => [String(e.email || "").toLowerCase(), e])), [active]);
    const applyPaste = () => {
        let bad = 0;
        const list = [];
        for (const line of pasteText.split(/\r?\n/)) {
            const [a, b] = line.split(/[,\t;]/).map((x) => x.trim().toLowerCase());
            if (!a || !b) continue;
            const r = byEmail.get(a), s = byEmail.get(b);
            if (!r || !s || r._id === s._id) { bad++; continue; }
            list.push({ raterId: String(r._id), subjectId: String(s._id) });
        }
        const added = addMany(list);
        setPaste(false);
        setPasteText("");
        toast.success(`${added} pair(s) added${bad ? ` · ${bad} line(s) not recognised` : ""}`);
    };

    const noShared = matrix ? pairs.filter((p) => !(shared(p.raterId, p.subjectId)?.t > 0)).length : 0;

    return (
        <div className="space-y-4">
            {/* Context strip */}
            <div className="rounded-xl border px-4 py-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-2" style={{ background: soft }}>
                <span className="inline-flex items-center gap-1.5"><b className="text-foreground">{tpl?.raterLabel || "Rater"}</b><span className="text-muted-foreground">rates</span><b className="text-foreground">{tpl?.subjectLabel || "person"}</b></span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-0.5 text-xs font-medium" style={{ color: accent }}><CalendarRange className="h-3.5 w-3.5" /> Work during {label}</span>
                {coWork?.loading && <span className="text-xs text-muted-foreground">Finding who worked together…</span>}
                {coWork?.error && <span className="text-xs text-red-600 dark:text-red-400">{coWork.error}</span>}
                <div className="ml-auto flex gap-1">
                    <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={!matrix} onClick={() => setSuggest(true)}><Sparkles className="h-3.5 w-3.5 mr-1" /> Auto-suggest pairs</Button>
                    <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setPaste(true)}><ClipboardPaste className="h-3.5 w-3.5 mr-1" /> Paste list</Button>
                </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                {/* Raters */}
                <section className="rounded-2xl border bg-card overflow-hidden">
                    <div className="px-4 py-3 border-b space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-foreground">1. Rater ({tpl?.raterLabel || "who gives feedback"})</p>
                            <button type="button" onClick={() => setRaterSort((s) => (s === "name" ? "coworkers" : "name"))} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                                <ArrowDownWideNarrow className="h-3.5 w-3.5" /> {raterSort === "name" ? "A–Z" : "Most co-workers"}
                            </button>
                        </div>
                        <div className="relative"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={qL} onChange={(e) => setQL(e.target.value)} placeholder="Search name, designation…" className="pl-8 h-9" /></div>
                    </div>
                    <ul className="max-h-[56vh] overflow-y-auto divide-y">
                        {raters.map((e) => {
                            const id = String(e._id), on = rater === id, n = pairCount(id), cw = coworkersOf(id);
                            return (
                                <li key={id}>
                                    <button type="button" onClick={() => { setRater(id); setTab(matrix && !coworkersOf(id) ? "everyone" : "worked"); }}
                                        className={`w-full flex items-center gap-3 px-4 py-2 text-left ${on ? "" : "hover:bg-muted/50"}`} style={on ? { background: soft, boxShadow: `inset 3px 0 0 ${accent}` } : undefined}>
                                        <Avatar person={{ name: nameOf(e), color: e.color, initials: e.initials }} size={32} />
                                        <span className="flex-1 min-w-0">
                                            <span className="block text-sm font-medium text-foreground truncate">{nameOf(e)}</span>
                                            <span className="block text-[11px] text-muted-foreground truncate">{e.designation || "—"}{matrix ? ` · ${cw ? `${cw} co-worker${cw === 1 ? "" : "s"}` : "no shared tasks"}` : ""}</span>
                                        </span>
                                        {n > 0 && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white" style={{ background: accent }} title="Pairs added">{n}</span>}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </section>

                {/* People to rate */}
                <section className="rounded-2xl border bg-card overflow-hidden">
                    <div className="px-4 py-3 border-b space-y-2">
                        <p className="text-sm font-semibold text-foreground">2. {rater ? <>People <span style={{ color: accent }}>{nameOf(empById.get(rater))}</span> will rate</> : `${tpl?.subjectLabel || "People"} to rate`}</p>
                        {rater && (
                            <>
                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="flex gap-1 rounded-lg border bg-muted/40 p-0.5">
                                        {[["worked", `Worked with${matrix ? ` (${workedCount})` : ""}`], ["everyone", "Everyone"]].map(([k, l]) => (
                                            <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${tab === k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`} style={tab === k ? { color: accent } : undefined}>{l}</button>
                                        ))}
                                    </div>
                                    <select value={desig} onChange={(e) => setDesig(e.target.value)} className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground outline-none max-w-[180px]">
                                        <option value="all">All designations</option>
                                        {designations.map((d) => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                    {tab === "worked" && matrix && (
                                        <span className="ml-auto inline-flex items-center gap-1 text-xs">
                                            <span className="text-muted-foreground">Select all with</span>
                                            <input type="number" min={1} max={999} value={minTasks} onChange={(e) => setMinTasks(Math.max(1, Number(e.target.value) || 1))} className="h-7 w-12 rounded-md border border-border bg-background px-1.5 text-center text-xs" aria-label="Minimum shared tasks" />
                                            <span className="text-muted-foreground">+ tasks</span>
                                            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={selectAtLeast}><CheckSquare className="h-3.5 w-3.5 mr-1" /> Add</Button>
                                        </span>
                                    )}
                                </div>
                                <div className="relative"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={qR} onChange={(e) => setQR(e.target.value)} placeholder="Search…" className="pl-8 h-9" /></div>
                            </>
                        )}
                    </div>
                    {!rater ? (
                        <div className="py-16 text-center text-sm text-muted-foreground"><UserPlus className="h-8 w-8 mx-auto mb-2" />Choose a rater on the left. You&apos;ll see who they worked with during {label}.</div>
                    ) : coWork?.loading && tab === "worked" ? (
                        <div className="p-3 space-y-2">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
                    ) : !right.length ? (
                        <div className="py-14 text-center text-sm text-muted-foreground px-6">
                            <Briefcase className="h-8 w-8 mx-auto mb-2" />
                            {tab === "worked" ? <>No shared live tasks during {label}{desig !== "all" ? ` with a ${desig}` : ""}. <button type="button" className="font-medium underline" style={{ color: accent }} onClick={() => setTab("everyone")}>Show everyone</button></> : "Nobody matches."}
                        </div>
                    ) : (
                        <ul className="max-h-[56vh] overflow-y-auto divide-y">
                            {right.map((e) => {
                                const id = String(e._id), on = raterSubjects.has(id), w = shared(rater, id);
                                return (
                                    <li key={id} className={on ? "" : "hover:bg-muted/40"} style={on ? { background: soft } : undefined}>
                                        <div className="flex items-center gap-3 px-4 py-2">
                                            <input type="checkbox" checked={on} onChange={() => toggle(id)} className="h-4 w-4 shrink-0 cursor-pointer" aria-label={`Rate ${nameOf(e)}`} />
                                            <button type="button" onClick={() => toggle(id)} className="flex flex-1 min-w-0 items-center gap-3 text-left">
                                                <Avatar person={{ name: nameOf(e), color: e.color, initials: e.initials }} size={32} />
                                                <span className="flex-1 min-w-0">
                                                    <span className="block text-sm text-foreground truncate">{nameOf(e)}</span>
                                                    <span className="block text-[11px] text-muted-foreground truncate">
                                                        {e.designation || "—"}
                                                        {w?.t > 0 && <> · {w.sr?.length ? `their role: ${w.sr.join(", ")}` : ""}{w.lw ? ` · last ${fmtDate(w.lw, { day: "numeric", month: "short" })}` : ""}</>}
                                                    </span>
                                                    {w?.t > 0 && <span className="mt-1 block h-1 rounded-full bg-muted overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${Math.max(6, (w.t / maxT) * 100)}%`, background: accent }} /></span>}
                                                    {auto && <FormChip f={candidateForm(id)} />}
                                                </span>
                                            </button>
                                            {w?.t > 0 ? (
                                                <button type="button" onClick={() => setDrawer({ rater: person(empById.get(rater)), subject: person(e) })}
                                                    className="shrink-0 text-right rounded-lg px-2 py-1 hover:bg-background/80" title="See the shared tasks">
                                                    <span className="block text-sm font-bold tabular-nums" style={{ color: accent }}>{w.t} task{w.t === 1 ? "" : "s"}</span>
                                                    <span className="block text-[10px] text-muted-foreground tabular-nums">{w.h}h together</span>
                                                </button>
                                            ) : matrix ? <span className="shrink-0 text-[10px] text-muted-foreground">no shared tasks</span> : null}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>

            {pairs.length > 0 && (
                <section className="rounded-2xl border bg-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b">
                        <p className="text-sm font-semibold text-foreground">Pairs ({pairs.length})</p>
                        {auto && (() => {
                            const fs = pairs.map((p) => pairForm?.(p));
                            const guesses = fs.filter((f) => f?.source === "closest").length, none = fs.filter((f) => f?.source === "none").length;
                            return (guesses || none) ? <span className="text-[11px] text-muted-foreground">{guesses ? `${guesses} closest-form guess(es) — check the Form column` : ""}{guesses && none ? " · " : ""}{none ? <b className="text-red-600 dark:text-red-400">{none} without a form</b> : null}</span> : null;
                        })()}
                        <div className="flex items-center gap-2">
                            {noShared > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5" /> {noShared} with no shared work</span>}
                            <Button size="sm" variant="ghost" className="h-8 text-xs text-red-600" onClick={() => setPairs([])}>Clear all</Button>
                        </div>
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-card"><tr className="text-[11px] uppercase tracking-wide text-muted-foreground"><th className="text-left font-medium px-4 py-2">Rater</th><th /><th className="text-left font-medium px-4 py-2">Rates</th>{auto && <th className="text-left font-medium px-4 py-2">Form</th>}<th className="text-right font-medium px-4 py-2">Shared · {label}</th><th /></tr></thead>
                            <tbody>
                                {pairs.map((p, i) => {
                                    const r = empById.get(p.raterId), s = empById.get(p.subjectId), w = shared(p.raterId, p.subjectId);
                                    return (
                                        <tr key={`${p.raterId}|${p.subjectId}`} className="border-t">
                                            <td className="px-4 py-1.5"><span className="text-foreground">{r ? nameOf(r) : <span className="text-red-600 inline-flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> inactive</span>}</span> <span className="text-[11px] text-muted-foreground">{r?.designation}</span></td>
                                            <td className="text-muted-foreground">→</td>
                                            <td className="px-4 py-1.5"><span className="text-foreground">{s ? nameOf(s) : <span className="text-red-600">inactive</span>}</span> <span className="text-[11px] text-muted-foreground">{s?.designation}</span></td>
                                            {auto && (
                                                <td className="px-4 py-1.5">
                                                    <FormSelect f={pairForm?.(p)} templates={templates} manual={p.manual ? p.templateId : ""} onChange={(tid) => setPairForm(p.raterId, p.subjectId, tid)} />
                                                </td>
                                            )}
                                            <td className="px-4 py-1.5 text-right whitespace-nowrap">
                                                {!matrix ? <span className="text-muted-foreground">…</span> : w?.t > 0 ? (
                                                    <button type="button" className="text-xs font-semibold hover:underline" style={{ color: accent }} onClick={() => setDrawer({ rater: person(r), subject: person(s) })}>{w.t} task{w.t === 1 ? "" : "s"} · {w.h}h</button>
                                                ) : <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">No shared work</span>}
                                            </td>
                                            <td className="px-2"><button type="button" aria-label="Remove pair" onClick={() => setPairs((ps) => ps.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-red-600"><X className="h-4 w-4" /></button></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <SharedTasksDrawer open={!!drawer} onClose={() => setDrawer(null)} period={period} rater={drawer?.rater} subject={drawer?.subject} accent={accent} />

            {suggest && <SuggestDialog active={active} designations={designations} matrix={matrix} label={label} accent={accent} soft={soft} existing={pairs} onClose={() => setSuggest(false)} onApply={(list) => { const n = addMany(list); toast.success(`${n} pair(s) added from shared work`); setSuggest(false); }} />}

            <Dialog open={paste} onOpenChange={setPaste}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Paste pairs</DialogTitle>
                        <DialogDescription>One pair per line: <code>rater email, person-rated email</code> (comma, tab or semicolon). Copy two columns straight from Excel.</DialogDescription>
                    </DialogHeader>
                    <textarea rows={8} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={"ravi@stepron.com, asha@stepron.com\nmina@stepron.com, asha@stepron.com"}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none" />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPaste(false)}>Cancel</Button>
                        <Button onClick={applyPaste} disabled={!pasteText.trim()} className="text-white" style={{ background: accent }}>Add pairs</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

/** Build pairs from shared work: raters of one designation → people of another, min N shared tasks. */
function SuggestDialog({ active, designations, matrix, label, accent, soft, existing, onClose, onApply }) {
    const [raterDesig, setRaterDesig] = useState("all");
    const [subjectDesig, setSubjectDesig] = useState("all");
    const [min, setMin] = useState(3);
    const byId = useMemo(() => new Map(active.map((e) => [String(e._id), e])), [active]);
    const have = useMemo(() => new Set(existing.map((p) => `${p.raterId}|${p.subjectId}`)), [existing]);
    const list = useMemo(() => {
        const out = [];
        for (const [r, row] of Object.entries(matrix || {})) {
            const re = byId.get(r);
            if (!re || (raterDesig !== "all" && re.designation !== raterDesig)) continue;
            for (const [s, w] of Object.entries(row)) {
                const se = byId.get(s);
                if (!se || w.t < min || (subjectDesig !== "all" && se.designation !== subjectDesig)) continue;
                out.push({ raterId: r, subjectId: s, t: w.t, isNew: !have.has(`${r}|${s}`) });
            }
        }
        return out.sort((a, b) => b.t - a.t);
    }, [matrix, byId, raterDesig, subjectDesig, min, have]);
    const fresh = list.filter((p) => p.isNew);
    const raters = new Set(fresh.map((p) => p.raterId)).size, subjects = new Set(fresh.map((p) => p.subjectId)).size;
    const nameOf2 = (id) => nameOf(byId.get(id));

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5" style={{ color: accent }} /> Auto-suggest pairs</DialogTitle>
                    <DialogDescription>Pair people who actually worked together during {label}. Existing pairs are kept.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-3 sm:grid-cols-3">
                    <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">Raters (designation)</span>
                        <select value={raterDesig} onChange={(e) => setRaterDesig(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"><option value="all">Anyone</option>{designations.map((d) => <option key={d}>{d}</option>)}</select></label>
                    <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">People rated (designation)</span>
                        <select value={subjectDesig} onChange={(e) => setSubjectDesig(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"><option value="all">Anyone</option>{designations.map((d) => <option key={d}>{d}</option>)}</select></label>
                    <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">At least … shared tasks</span>
                        <Input type="number" min={1} value={min} onChange={(e) => setMin(Math.max(1, Number(e.target.value) || 1))} className="h-9" /></label>
                </div>
                <div className="rounded-xl p-3 text-sm" style={{ background: soft }}>
                    <p className="font-semibold text-foreground flex items-center gap-2"><Users className="h-4 w-4" style={{ color: accent }} /> {fresh.length} new pair(s) · {raters} rater(s) · {subjects} person(s) rated</p>
                    {list.length > fresh.length && <p className="text-xs text-muted-foreground mt-0.5">{list.length - fresh.length} matching pair(s) are already added.</p>}
                </div>
                <ul className="max-h-60 overflow-y-auto divide-y rounded-xl border border-border text-sm">
                    {fresh.slice(0, 200).map((p) => (
                        <li key={`${p.raterId}|${p.subjectId}`} className="flex items-center justify-between gap-2 px-3 py-1.5">
                            <span className="truncate text-foreground">{nameOf2(p.raterId)} <span className="text-muted-foreground">→</span> {nameOf2(p.subjectId)}</span>
                            <span className="shrink-0 text-xs font-semibold tabular-nums" style={{ color: accent }}>{p.t} tasks</span>
                        </li>
                    ))}
                    {!fresh.length && <li className="py-6 text-center text-muted-foreground">No new pairs match. Try a lower minimum or other designations.</li>}
                    {fresh.length > 200 && <li className="py-2 text-center text-xs text-muted-foreground">…and {fresh.length - 200} more</li>}
                </ul>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button disabled={!fresh.length} onClick={() => onApply(fresh.map(({ raterId, subjectId }) => ({ raterId, subjectId })))} className="text-white" style={{ background: accent }}>Add {fresh.length} pair(s)</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Small "which form" chip shown on each person in the picker. */
function FormChip({ f }) {
    if (!f) return <span className="mt-1 block text-[10px] text-muted-foreground">Form: …</span>;
    const st = SOURCE_STYLE[f.source] || SOURCE_STYLE.auto;
    return (
        <span className="mt-1 flex items-center gap-1 min-w-0" title={st.hint}>
            <span className={`shrink-0 rounded px-1 text-[9px] font-semibold uppercase ${st.cls}`}>{st.label}</span>
            <span className="truncate text-[10px] text-muted-foreground">{f.name}</span>
        </span>
    );
}

/** Pairs table: shows the picked form and lets the manager override it. "" = automatic. */
function FormSelect({ f, templates, manual, onChange }) {
    const st = f ? SOURCE_STYLE[f.source] || SOURCE_STYLE.auto : null;
    return (
        <span className="flex items-center gap-1.5 min-w-[230px]">
            {st && <span className={`shrink-0 rounded px-1 text-[9px] font-semibold uppercase ${st.cls}`} title={st.hint}>{st.label}</span>}
            <select value={manual || ""} onChange={(e) => onChange(e.target.value || null)} aria-label="Form for this pair"
                className="h-7 w-full rounded-md border border-border bg-background px-1.5 text-xs text-foreground outline-none">
                <option value="">{f && f.source !== "manual" ? `Automatic — ${f.name}` : "Automatic"}</option>
                {templates.map((t) => <option key={t._id} value={String(t._id)}>{t.name}</option>)}
            </select>
        </span>
    );
}
