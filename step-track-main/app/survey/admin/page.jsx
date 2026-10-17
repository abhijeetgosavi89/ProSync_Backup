"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import {
    Search, Eye, RotateCcw, Trash2, Link2, CalendarRange, AlertTriangle, CheckCircle2, Clock, CircleDashed, CircleSlash, Eraser, X, ShieldAlert,
} from "lucide-react";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { useAccent, fmtDate } from "@/app/components/survey/surveyUi";
import AnswersSheet from "@/app/components/survey/AnswersSheet";
import { presetRange, periodLabel, istToday } from "@/app/components/survey/coWorkUi";

const STATUS = {
    submitted: { label: "Submitted", icon: CheckCircle2, cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
    in_progress: { label: "In progress", icon: Clock, cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
    pending: { label: "Not started", icon: CircleDashed, cls: "bg-muted text-muted-foreground" },
    excused: { label: "Excused", icon: CircleSlash, cls: "bg-muted text-muted-foreground line-through" },
};

/**
 * Survey admin (Super Developer only): every rater → person pair with names,
 * the answers, and tools to reset, remove or clear a whole period.
 */
export default function SurveyAdminPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccent();
    const [period, setPeriod] = useState(() => ({ preset: "last_month", ...presetRange("last_month") }));
    const [person, setPerson] = useState("");
    const [role, setRole] = useState("either");
    const [status, setStatus] = useState("all");
    const [q, setQ] = useState("");
    const [people, setPeople] = useState([]);
    const [data, setData] = useState(null);
    const [selected, setSelected] = useState(() => new Set());
    const [view, setView] = useState(null); // assignment id
    const [confirm, setConfirm] = useState(null); // { mode, ids }
    const [busy, setBusy] = useState(false);
    const [fresh, setFresh] = useState(false);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("survey/admin/people", null, user.token, { suppressErrorToast: true, silent: true }).then((r) => setPeople(r?.data?.people || [])).catch(() => {});
    }, [user?.token]);

    const load = useCallback(() => {
        if (!user?.token) return;
        setData(null);
        const params = { from: period.from, to: period.to, status, ...(person ? { userId: person, role } : {}) };
        GetCall("survey/admin/submissions", params, user.token, { suppressErrorToast: true })
            .then((r) => { setData(r?.data || { rows: [] }); setSelected(new Set()); })
            .catch((e) => { toast.error(e?.response?.data?.message || "Couldn't load submissions"); setData({ rows: [] }); });
    }, [user?.token, period.from, period.to, person, role, status]);
    useEffect(() => { load(); }, [load]);

    const rows = useMemo(() => {
        const s = q.trim().toLowerCase();
        return (data?.rows || []).filter((r) => !s || `${r.rater?.name} ${r.subject?.name} ${r.surveyTitle} ${r.formName}`.toLowerCase().includes(s));
    }, [data, q]);
    const counts = useMemo(() => {
        const c = { submitted: 0, in_progress: 0, pending: 0, excused: 0 };
        for (const r of data?.rows || []) c[r.status] = (c[r.status] || 0) + 1;
        return c;
    }, [data]);
    // Same rater → person more than once in the period = duplicates to clean up.
    const dupKeys = useMemo(() => {
        const m = new Map();
        for (const r of data?.rows || []) { const k = `${r.rater?._id}|${r.subject?._id}`; m.set(k, (m.get(k) || 0) + 1); }
        return m;
    }, [data]);
    const dupRows = rows.filter((r) => (dupKeys.get(`${r.rater?._id}|${r.subject?._id}`) || 0) > 1);

    const toggle = (id) => setSelected((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const allOn = rows.length > 0 && rows.every((r) => selected.has(String(r._id)));

    const runPairs = async () => {
        setBusy(true);
        try {
            const r = await PostCall("survey/admin/pairs", { ids: confirm.ids, mode: confirm.mode }, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || "Done");
            setConfirm(null);
            load();
        } catch (e) { toast.error(e?.response?.data?.message || "Something went wrong"); }
        finally { setBusy(false); }
    };
    const linkOlder = async () => {
        setBusy(true);
        try {
            const r = await PostCall("survey/admin/link-older", {}, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || "Done");
            load();
        } catch (e) { toast.error(e?.response?.data?.message || "Couldn't link"); }
        finally { setBusy(false); }
    };
    /** Keep the newest pair of each duplicate group, select the rest. */
    const selectDuplicates = () => {
        const groups = new Map();
        for (const r of data?.rows || []) { const k = `${r.rater?._id}|${r.subject?._id}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
        const pick = new Set();
        for (const list of groups.values()) {
            if (list.length < 2) continue;
            // keep a submitted one if any, else the most recently saved
            const keep = [...list].sort((a, b) => (b.status === "submitted") - (a.status === "submitted") || new Date(b.lastSavedAt || 0) - new Date(a.lastSavedAt || 0))[0];
            for (const r of list) if (r !== keep) pick.add(String(r._id));
        }
        setSelected(pick);
        toast.info(`Selected ${pick.size} duplicate pair(s) — kept one per rater → person (a submitted one where possible).`);
    };

    const personName = people.find((p) => String(p._id) === person)?.name;

    return (
        <SurveyShell
            superDevOnly
            title="Submissions"
            subtitle="Super Developer only — every rater → person pair with names and answers. Reset, remove or clear a period."
            actions={<Button variant="outline" onClick={() => setFresh(true)}><Eraser className="h-4 w-4 mr-1.5" /> Start fresh…</Button>}
        >
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" /> Names are shown here only. Managers, insights, Excel and the people rated never see who wrote what.
            </p>

            {/* Filters */}
            <section className="rounded-2xl border bg-card p-4 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                    <label className="space-y-1"><span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1"><CalendarRange className="h-3.5 w-3.5" /> Rating period</span>
                        <div className="flex items-center gap-1.5">
                            <Input type="date" value={period.from} max={istToday()} onChange={(e) => setPeriod((p) => ({ ...p, preset: "custom", from: e.target.value }))} className="h-9 w-40" />
                            <span className="text-muted-foreground">→</span>
                            <Input type="date" value={period.to} min={period.from} onChange={(e) => setPeriod((p) => ({ ...p, preset: "custom", to: e.target.value }))} className="h-9 w-40" />
                        </div>
                    </label>
                    <div className="flex flex-wrap gap-1">
                        {["last_month", "this_month", "last_30", "last_quarter"].map((k) => {
                            const r = presetRange(k);
                            const on = period.from === r.from && period.to === r.to;
                            return <button key={k} type="button" onClick={() => setPeriod({ preset: k, ...r })} className="rounded-full border px-2.5 py-1 text-xs" style={on ? { background: soft, borderColor: accent, color: accent } : undefined}>{periodLabel(r.from, r.to)}</button>;
                        })}
                    </div>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                    <label className="space-y-1 min-w-[220px]"><span className="text-[11px] font-medium text-muted-foreground">Person</span>
                        <select value={person} onChange={(e) => setPerson(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground">
                            <option value="">All users</option>
                            {people.map((p) => <option key={p._id} value={p._id}>{p.name}{p.designation ? ` — ${p.designation}` : ""}</option>)}
                        </select>
                    </label>
                    {person && (
                        <div className="flex gap-1 rounded-lg border bg-muted/40 p-0.5">
                            {[["either", "Rater or rated"], ["rater", "As rater"], ["subject", "As person rated"]].map(([k, l]) => (
                                <button key={k} type="button" onClick={() => setRole(k)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${role === k ? "bg-background shadow-sm" : "text-muted-foreground"}`} style={role === k ? { color: accent } : undefined}>{l}</button>
                            ))}
                        </div>
                    )}
                    <label className="space-y-1"><span className="text-[11px] font-medium text-muted-foreground">Status</span>
                        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
                            <option value="all">All</option>
                            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                    </label>
                    <div className="relative flex-1 min-w-[200px]"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rater, person, survey…" className="pl-8 h-9" /></div>
                </div>
            </section>

            {/* Summary */}
            {data && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full border px-2.5 py-1 text-foreground"><b>{data.rows?.length || 0}</b> pairs</span>
                    {Object.entries(STATUS).map(([k, v]) => counts[k] ? <span key={k} className={`rounded-full px-2.5 py-1 font-medium ${v.cls}`}>{counts[k]} {v.label.toLowerCase()}</span> : null)}
                    {dupRows.length > 0 && (
                        <button type="button" onClick={selectDuplicates} className="rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-800 hover:underline dark:bg-amber-500/15 dark:text-amber-300">
                            <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />{dupRows.length} pairs repeat the same rater → person — select duplicates
                        </button>
                    )}
                    {data.unlinkedOld > 0 && (
                        <span className="ml-auto inline-flex items-center gap-2 text-muted-foreground">
                            {data.unlinkedOld} older response(s) aren&apos;t linked to a rater yet.
                            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy} onClick={linkOlder}><Link2 className="h-3.5 w-3.5 mr-1" /> Link older submissions</Button>
                        </span>
                    )}
                </div>
            )}

            {selected.size > 0 && (
                <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 backdrop-blur px-4 py-2 shadow-sm">
                    <span className="text-sm font-medium text-foreground">{selected.size} selected</span>
                    <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}><X className="h-3.5 w-3.5 mr-1" /> Clear</Button>
                    <div className="ml-auto flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => setConfirm({ mode: "reset", ids: [...selected] })}><RotateCcw className="h-4 w-4 mr-1.5" /> Reset — fill again</Button>
                        <Button size="sm" variant="destructive" onClick={() => setConfirm({ mode: "remove", ids: [...selected] })}><Trash2 className="h-4 w-4 mr-1.5" /> Remove pairs</Button>
                    </div>
                </div>
            )}

            {/* Table */}
            <section className="rounded-2xl border bg-card overflow-x-auto">
                {!data ? <div className="p-4 space-y-2">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : (
                    <table className="w-full text-sm">
                        <thead className="bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
                            <tr>
                                <th className="w-8 px-3"><input type="checkbox" checked={allOn} onChange={() => setSelected(allOn ? new Set() : new Set(rows.map((r) => String(r._id))))} aria-label="Select all" /></th>
                                <th className="text-left font-medium px-3 py-2">Rater</th><th className="text-left font-medium px-3 py-2">Person rated</th>
                                <th className="text-left font-medium px-3 py-2">Survey · period</th><th className="text-left font-medium px-3 py-2">Status</th>
                                <th className="text-left font-medium px-3 py-2">Submitted</th><th className="px-3" />
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {rows.map((r) => {
                                const st = STATUS[r.status] || STATUS.pending;
                                const dup = (dupKeys.get(`${r.rater?._id}|${r.subject?._id}`) || 0) > 1;
                                return (
                                    <tr key={r._id} className="hover:bg-muted/30" style={selected.has(String(r._id)) ? { background: soft } : undefined}>
                                        <td className="px-3"><input type="checkbox" checked={selected.has(String(r._id))} onChange={() => toggle(String(r._id))} aria-label="Select pair" /></td>
                                        <td className="px-3 py-2"><span className="block text-foreground">{r.rater?.name}</span><span className="block text-[11px] text-muted-foreground">{r.rater?.designation}</span></td>
                                        <td className="px-3 py-2"><span className="block text-foreground">{r.subject?.name}</span><span className="block text-[11px] text-muted-foreground">{r.subject?.designation}</span></td>
                                        <td className="px-3 py-2 min-w-[220px]">
                                            <Link href={`/survey/${r.surveyId}`} className="block text-foreground hover:underline truncate max-w-[280px]" title={r.surveyTitle}>{r.surveyTitle}</Link>
                                            <span className="block text-[11px] text-muted-foreground">{r.period?.label}{r.formName ? ` · ${r.formName}` : ""}{r.surveyStatus && r.surveyStatus !== "live" ? ` · ${r.surveyStatus}` : ""}{dup ? <b className="ml-1 text-amber-700 dark:text-amber-300">· duplicate</b> : null}</span>
                                        </td>
                                        <td className="px-3 py-2"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}><st.icon className="h-3 w-3" /> {st.label}{r.status === "in_progress" ? ` · ${r.progress}%` : ""}</span></td>
                                        <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">{r.submittedAt ? fmtDate(r.submittedAt) : "—"}</td>
                                        <td className="px-3 py-2 whitespace-nowrap text-right">
                                            <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={!r.hasAnswers} title={r.hasAnswers ? "View answers" : "No answers yet"} onClick={() => setView(String(r._id))}><Eye className="h-3.5 w-3.5 mr-1" /> Answers</Button>
                                            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title="Reset — the rater fills it again" onClick={() => setConfirm({ mode: "reset", ids: [String(r._id)] })}><RotateCcw className="h-4 w-4" /></Button>
                                            <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-red-600" title="Remove pair" onClick={() => setConfirm({ mode: "remove", ids: [String(r._id)] })}><Trash2 className="h-4 w-4" /></Button>
                                        </td>
                                    </tr>
                                );
                            })}
                            {!rows.length && <tr><td colSpan={7} className="py-14 text-center text-muted-foreground">No pairs in {periodLabel(period.from, period.to)}{personName ? ` for ${personName}` : ""}.</td></tr>}
                        </tbody>
                    </table>
                )}
            </section>

            <AnswersSheet id={view} endpoint="survey/admin/pairs" onClose={() => setView(null)} />

            <Dialog open={!!confirm} onOpenChange={(o) => { if (!o && !busy) setConfirm(null); }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className={confirm?.mode === "remove" ? "text-red-600" : ""}>{confirm?.mode === "remove" ? `Remove ${confirm?.ids.length} pair(s)?` : `Reset ${confirm?.ids.length} pair(s)?`}</DialogTitle>
                        <DialogDescription>
                            {confirm?.mode === "remove"
                                ? "The pairs and any submitted answers are deleted. The raters won't be asked for this feedback any more."
                                : "Submitted answers and drafts are deleted and each rater is asked to fill the feedback again."}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirm(null)} disabled={busy}>Keep</Button>
                        <Button onClick={runPairs} disabled={busy} variant={confirm?.mode === "remove" ? "destructive" : "default"} className={confirm?.mode === "remove" ? "" : "text-white"} style={confirm?.mode === "remove" ? undefined : { background: accent }}>
                            {busy ? "Working…" : confirm?.mode === "remove" ? "Remove" : "Reset"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {fresh && <StartFreshDialog period={period} person={person} personName={personName} role={role} accent={accent} onClose={() => setFresh(false)} onDone={() => { setFresh(false); load(); }} />}
        </SurveyShell>
    );
}

/** Clear a period for everyone or one person: preview first, then confirm. */
function StartFreshDialog({ period, person, personName, role, accent, onClose, onDone }) {
    const user = useSelector((s) => s.user?.user);
    const [mode, setMode] = useState("reset");
    const [preview, setPreview] = useState(null);
    const [typed, setTyped] = useState("");
    const [busy, setBusy] = useState(false);
    const body = { from: period.from, to: period.to, mode, ...(person ? { userId: person, role } : {}) };
    useEffect(() => {
        setPreview(null); setTyped("");
        PostCall("survey/admin/clear", body, user.token, { suppressErrorToast: true }).then((r) => setPreview(r?.data?.preview || null)).catch((e) => toast.error(e?.response?.data?.message || "Couldn't preview"));
    }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
    const need = preview ? `CLEAR ${preview.pairs}` : "";
    const apply = async () => {
        setBusy(true);
        try {
            const r = await PostCall("survey/admin/clear", { ...body, apply: true, confirm: typed }, user.token, { suppressErrorToast: true });
            toast.success(r?.data?.message || "Done");
            onDone();
        } catch (e) { toast.error(e?.response?.data?.message || "Couldn't clear"); }
        finally { setBusy(false); }
    };
    const MODES = [
        { k: "reset", t: "Clear answers — raters fill again", d: "Submitted answers and drafts are deleted; pairs go back to “Not started”." },
        { k: "remove", t: "Remove the pairs", d: "Pairs and answers are deleted; nobody is asked again." },
        ...(person ? [] : [{ k: "delete-surveys", t: "Delete the surveys entirely", d: "Every survey in this period is removed with its pairs and answers." }]),
    ];
    return (
        <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Eraser className="h-5 w-5" style={{ color: accent }} /> Start fresh</DialogTitle>
                    <DialogDescription>{periodLabel(period.from, period.to)} · {person ? `${personName} (${role === "rater" ? "as rater" : role === "subject" ? "as person rated" : "as rater or rated"})` : "all users"}</DialogDescription>
                </DialogHeader>
                <div className="space-y-2">
                    {MODES.map((m) => (
                        <label key={m.k} className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer" style={mode === m.k ? { borderColor: accent } : undefined}>
                            <input type="radio" checked={mode === m.k} onChange={() => setMode(m.k)} className="mt-1" />
                            <span><span className="block text-sm font-medium text-foreground">{m.t}</span><span className="block text-xs text-muted-foreground">{m.d}</span></span>
                        </label>
                    ))}
                </div>
                <div className="rounded-xl bg-muted/50 p-3 text-sm">
                    {!preview ? <Skeleton className="h-10" /> : (
                        <p className="text-foreground">Affects <b>{preview.surveys}</b> survey(s) · <b>{preview.pairs}</b> pair(s) (<b>{preview.submitted}</b> submitted, {preview.inProgress} in progress) · <b>{preview.responses}</b> response(s).</p>
                    )}
                </div>
                {preview?.pairs > 0 && (
                    <label className="block space-y-1.5">
                        <span className="text-xs text-muted-foreground">Type <b className="font-mono text-foreground">{need}</b> to confirm — this can&apos;t be undone:</span>
                        <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={need} />
                    </label>
                )}
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
                    <Button variant="destructive" onClick={apply} disabled={busy || !preview?.pairs || typed.trim().toUpperCase() !== need}>{busy ? "Clearing…" : "Clear"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
