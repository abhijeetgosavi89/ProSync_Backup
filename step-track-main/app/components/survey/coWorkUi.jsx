"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { CalendarRange, Briefcase, Clock, Search, ArrowUpDown, FolderKanban } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { fmtDate } from "./surveyUi";

/**
 * Rating period + "worked together" building blocks for the 360° Survey.
 * A shared task = a live task where both people are on the team and at least
 * one of them logged hours during the rating period. Every task is counted.
 */

// ── Dates (IST, "YYYY-MM-DD") ─────────────────────────────────────────
export const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const ymd = (y, m, d) => new Date(Date.UTC(y, m, d, 12)).toISOString().slice(0, 10);
const parts = (key) => key.split("-").map(Number); // [y, m(1-12), d]
export const addDays = (key, n) => { const [y, m, d] = parts(key); return ymd(y, m - 1, d + n); };
const monthStart = (key) => { const [y, m] = parts(key); return ymd(y, m - 1, 1); };
const monthEnd = (key) => { const [y, m] = parts(key); return ymd(y, m, 0); };
const minKey = (a, b) => (a < b ? a : b);

export const PERIOD_PRESETS = [
    { key: "last_month", label: "Last month" },
    { key: "this_month", label: "This month so far" },
    { key: "last_30", label: "Last 30 days" },
    { key: "last_quarter", label: "Last quarter" },
    { key: "month", label: "Pick a month" },
    { key: "custom", label: "Custom dates" },
];

/** Range for a preset ("month" needs `month` = "YYYY-MM"). */
export function presetRange(preset, month) {
    const today = istToday();
    const [y, m] = parts(today);
    switch (preset) {
        case "last_month": return { from: ymd(y, m - 2, 1), to: ymd(y, m - 1, 0) };
        case "this_month": return { from: monthStart(today), to: today };
        case "last_30": return { from: addDays(today, -29), to: today };
        case "last_quarter": {
            const q = Math.floor((m - 1) / 3); // current quarter 0..3
            return { from: ymd(y, (q - 1) * 3, 1), to: ymd(y, q * 3, 0) };
        }
        case "month": {
            if (!/^\d{4}-\d{2}$/.test(month || "")) return null;
            const from = `${month}-01`;
            return { from, to: minKey(monthEnd(from), today) };
        }
        default: return null;
    }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Same wording as the server's periodLabel(). */
export function periodLabel(from, to) {
    if (!from || !to) return "";
    const [fy, fm, fd] = parts(from), [ty, tm, td] = parts(to);
    const wholeMonths = fd === 1 && to === monthEnd(to);
    if (wholeMonths) {
        if (fy === ty && fm === tm) return `${LONG[fm - 1]} ${fy}`;
        return fy === ty ? `${MONTHS[fm - 1]} – ${MONTHS[tm - 1]} ${ty}` : `${MONTHS[fm - 1]} ${fy} – ${MONTHS[tm - 1]} ${ty}`;
    }
    return fy === ty ? `${fd} ${MONTHS[fm - 1]} – ${td} ${MONTHS[tm - 1]} ${ty}` : `${fd} ${MONTHS[fm - 1]} ${fy} – ${td} ${MONTHS[tm - 1]} ${ty}`;
}

/** Problem with a period, or null. */
export function periodError(p) {
    if (!p?.from || !p?.to) return "Choose the period this feedback is about.";
    if (p.to < p.from) return "The period ends before it starts.";
    if (p.from > istToday()) return "The period can't start in the future.";
    const days = (Date.parse(`${p.to}T12:00:00Z`) - Date.parse(`${p.from}T12:00:00Z`)) / 864e5 + 1;
    if (days > 366) return "Keep the period to 12 months or less.";
    return null;
}

/** Server value (Dates) → "YYYY-MM-DD" keys in IST. */
export const periodFromServer = (rp) => (rp?.from && rp?.to ? {
    from: new Date(rp.from).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
    to: new Date(rp.to).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
    preset: rp.preset || "custom",
    month: rp.preset === "month" ? new Date(rp.from).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7) : undefined,
} : null);

// ── Period picker ─────────────────────────────────────────────────────
export function RatingPeriodPicker({ value, onChange, accent, soft }) {
    const preset = value?.preset || "last_month";
    const month = value?.month || istToday().slice(0, 7);
    const set = (patch) => {
        const next = { ...value, ...patch };
        const r = next.preset === "custom" ? { from: next.from, to: next.to } : presetRange(next.preset, next.month);
        onChange({ ...next, ...(r || {}) });
    };
    const err = periodError(value);
    const days = value?.from && value?.to && !err ? (Date.parse(`${value.to}T12:00:00Z`) - Date.parse(`${value.from}T12:00:00Z`)) / 864e5 + 1 : null;

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Rating period">
                {PERIOD_PRESETS.map((p) => {
                    const on = preset === p.key;
                    const r = p.key === "month" || p.key === "custom" ? null : presetRange(p.key);
                    return (
                        <button key={p.key} type="button" role="radio" aria-checked={on} onClick={() => set({ preset: p.key, month })}
                            className={`rounded-xl border px-3 py-1.5 text-left text-xs transition-colors ${on ? "" : "hover:bg-muted/60"}`}
                            style={on ? { background: soft, borderColor: accent } : undefined}>
                            <span className="block font-semibold" style={on ? { color: accent } : undefined}>{p.label}</span>
                            {r && <span className="block text-[10px] text-muted-foreground">{periodLabel(r.from, r.to)}</span>}
                        </button>
                    );
                })}
            </div>
            {preset === "month" && (
                <label className="block max-w-xs space-y-1"><span className="text-xs font-medium text-muted-foreground">Month</span>
                    <Input type="month" value={month} max={istToday().slice(0, 7)} onChange={(e) => set({ month: e.target.value })} /></label>
            )}
            {preset === "custom" && (
                <div className="grid gap-3 sm:grid-cols-2 max-w-lg">
                    <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">From</span>
                        <Input type="date" value={value?.from || ""} max={istToday()} onChange={(e) => set({ from: e.target.value })} /></label>
                    <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">To</span>
                        <Input type="date" value={value?.to || ""} min={value?.from} max={istToday()} onChange={(e) => set({ to: e.target.value })} /></label>
                </div>
            )}
            {err ? (
                <p className="text-xs text-red-600 dark:text-red-400">{err}</p>
            ) : (
                <p className="text-sm text-foreground flex items-center gap-2">
                    <CalendarRange className="h-4 w-4 shrink-0" style={{ color: accent }} />
                    <span>Raters will judge work done during <b>{periodLabel(value.from, value.to)}</b> <span className="text-muted-foreground">({fmtDate(value.from)} – {fmtDate(value.to)} · {days} days)</span>.</span>
                </p>
            )}
        </div>
    );
}

// ── Data ──────────────────────────────────────────────────────────────
/** rater → subject → { t, h, rh, sh, rr, sr, lw } for a period. */
export function useCoWorkMatrix(period) {
    const user = useSelector((s) => s.user?.user);
    const [state, setState] = useState({ loading: false, matrix: null, error: null });
    const from = period?.from, to = period?.to;
    const valid = !periodError(period);
    useEffect(() => {
        if (!user?.token || !valid) { setState({ loading: false, matrix: null, error: null }); return; }
        let alive = true;
        setState((s) => ({ ...s, loading: true, error: null }));
        GetCall("survey/co-work/matrix", { from, to }, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => alive && setState({ loading: false, matrix: r?.data?.matrix || {}, error: null }))
            .catch((e) => alive && setState({ loading: false, matrix: null, error: e?.response?.data?.message || "Couldn't load who worked together." }));
        return () => { alive = false; };
    }, [user?.token, from, to, valid]);
    return state;
}

// ── Task list ─────────────────────────────────────────────────────────
const SORTS = { recent: "Most recent", hours: "Most hours", project: "Project" };

/** Every shared task for a pair, searchable and sortable. `perspective`: "rater" = "You / Them". */
export function SharedTasksList({ tasks = [], perspective = "rater", raterName, subjectName, accent, maxHeight = "60vh" }) {
    const [q, setQ] = useState("");
    const [sort, setSort] = useState("recent");
    const you = perspective === "rater" ? "You" : raterName || "Rater";
    const them = perspective === "rater" ? subjectName || "Them" : subjectName || "Person";
    const shown = useMemo(() => {
        const s = q.trim().toLowerCase();
        const list = (tasks || []).filter((t) => !s || `${t.projectName} ${t.projectNumber} ${t.clientName} ${t.revision}`.toLowerCase().includes(s));
        return [...list].sort((a, b) => sort === "hours" ? (b.raterHours + b.subjectHours) - (a.raterHours + a.subjectHours)
            : sort === "project" ? String(a.projectName).localeCompare(String(b.projectName))
                : new Date(b.lastDate || 0) - new Date(a.lastDate || 0));
    }, [tasks, q, sort]);

    if (!tasks?.length) return <p className="py-8 text-center text-sm text-muted-foreground">No shared tasks in this period.</p>;
    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <div className="relative flex-1"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${tasks.length} tasks…`} className="pl-8 h-9" /></div>
                <button type="button" onClick={() => setSort((s) => (s === "recent" ? "hours" : s === "hours" ? "project" : "recent"))}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 text-xs text-muted-foreground hover:text-foreground" title="Change sort">
                    <ArrowUpDown className="h-3.5 w-3.5" /> {SORTS[sort]}
                </button>
            </div>
            <ul className="divide-y divide-border rounded-xl border border-border overflow-y-auto" style={{ maxHeight }}>
                {shown.map((t) => (
                    <li key={t.taskId} className="px-3 py-2.5">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate" title={t.projectName}>{t.projectName || "Untitled project"}</p>
                                <p className="text-[11px] text-muted-foreground truncate">
                                    <span className="font-mono">{t.projectNumber}</span>{t.clientName ? ` · ${t.clientName}` : ""} · <span className="font-semibold">{t.revision}</span>{t.status ? ` · ${t.status}` : ""}
                                </p>
                            </div>
                            <span className="shrink-0 text-[11px] text-muted-foreground">{t.lastDate ? fmtDate(t.lastDate, { day: "numeric", month: "short" }) : ""}</span>
                        </div>
                        <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px]">
                            <span className="rounded-md bg-muted/60 px-2 py-1 truncate"><b className="text-foreground">{you}</b> <span className="text-muted-foreground">· {t.raterRole || "—"} · {t.raterHours}h</span></span>
                            <span className="rounded-md px-2 py-1 truncate" style={{ background: `color-mix(in srgb, ${accent} 10%, transparent)` }}><b className="text-foreground">{them}</b> <span className="text-muted-foreground">· {t.subjectRole || "—"} · {t.subjectHours}h</span></span>
                        </div>
                    </li>
                ))}
                {!shown.length && <li className="py-6 text-center text-sm text-muted-foreground">No tasks match “{q}”.</li>}
            </ul>
        </div>
    );
}

/** Manager drawer: every shared task between a rater and a person for the period. */
export function SharedTasksDrawer({ open, onClose, period, rater, subject, accent }) {
    const user = useSelector((s) => s.user?.user);
    const [data, setData] = useState(null);
    useEffect(() => {
        if (!open || !user?.token || !rater || !subject) return;
        setData(null);
        GetCall("survey/co-work/tasks", { from: period.from, to: period.to, raterId: rater._id, subjectId: subject._id }, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setData(r?.data || { tasks: [] }))
            .catch(() => setData({ tasks: [], error: true }));
    }, [open, user?.token, period?.from, period?.to, rater, subject]);
    const s = data?.summary;
    return (
        <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
                <SheetHeader>
                    <SheetTitle className="flex items-center gap-2"><FolderKanban className="h-5 w-5" style={{ color: accent }} /> Shared tasks</SheetTitle>
                    <SheetDescription>{rater?.name} & {subject?.name} · {periodLabel(period?.from, period?.to)}</SheetDescription>
                </SheetHeader>
                <div className="mt-4 space-y-3">
                    {!data ? <Skeleton className="h-64 rounded-xl" /> : (
                        <>
                            {s && (
                                <div className="grid grid-cols-3 gap-2 text-center">
                                    <Fact icon={Briefcase} label="Shared tasks" value={s.sharedTasks} accent={accent} />
                                    <Fact icon={Clock} label={`${rater?.name?.split(" ")[0]}'s hours`} value={`${s.raterHours}h`} accent={accent} />
                                    <Fact icon={Clock} label={`${subject?.name?.split(" ")[0]}'s hours`} value={`${s.subjectHours}h`} accent={accent} />
                                </div>
                            )}
                            <SharedTasksList tasks={data.tasks} perspective="manager" raterName={rater?.name?.split(" ")[0]} subjectName={subject?.name?.split(" ")[0]} accent={accent} maxHeight="65vh" />
                        </>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}

export function Fact({ icon: Icon, label, value, accent }) {
    return (
        <div className="rounded-xl border border-border p-2.5">
            <Icon className="h-4 w-4 mx-auto mb-1" style={{ color: accent }} />
            <p className="text-lg font-bold tabular-nums text-foreground leading-none">{value}</p>
            <p className="text-[10px] text-muted-foreground mt-1 truncate">{label}</p>
        </div>
    );
}

/**
 * Rater-facing "your work together" card. `context` comes from the assignment
 * (frozen at launch): { sharedTasks, raterHours, subjectHours, raterRoles, subjectRoles, firstWorked, lastWorked, tasks }.
 */
export function WorkTogetherCard({ context, period, subjectName, accent, soft, defaultOpen = false }) {
    const [open, setOpen] = useState(defaultOpen);
    const first = (subjectName || "them").split(" ")[0];
    const label = period?.label || "";
    if (!context) return null;
    const n = context.sharedTasks || 0;
    return (
        <section className="rounded-2xl border overflow-hidden" style={{ borderColor: `color-mix(in srgb, ${accent} 35%, transparent)` }}>
            <div className="p-4 space-y-3" style={{ background: soft }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: accent }}>Your work together</p>
                        <p className="text-sm text-foreground mt-0.5">
                            {n ? <>During <b>{label}</b> you worked on <b style={{ color: accent }}>{n} task{n === 1 ? "" : "s"}</b> with {first}.</>
                                : <>You didn&apos;t share any tasks with {first} during <b>{label}</b>. Rate what you saw of their work, or say so in a comment.</>}
                        </p>
                    </div>
                    {period?.from && <span className="inline-flex items-center gap-1 rounded-full bg-background/80 px-2.5 py-0.5 text-[11px] text-muted-foreground"><CalendarRange className="h-3.5 w-3.5" /> {fmtDate(period.from, { day: "numeric", month: "short" })} – {fmtDate(period.to)}</span>}
                </div>
                {n > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <Fact icon={Briefcase} label="Shared tasks" value={n} accent={accent} />
                        <Fact icon={Clock} label="Your hours" value={`${context.raterHours || 0}h`} accent={accent} />
                        <Fact icon={Clock} label={`${first}'s hours`} value={`${context.subjectHours || 0}h`} accent={accent} />
                        <Fact icon={CalendarRange} label="Last worked together" value={context.lastWorked ? fmtDate(context.lastWorked, { day: "numeric", month: "short" }) : "—"} accent={accent} />
                    </div>
                )}
                {n > 0 && (context.raterRoles?.length || context.subjectRoles?.length) ? (
                    <p className="text-xs text-muted-foreground">Your role: <b className="text-foreground">{(context.raterRoles || []).join(", ") || "—"}</b> · {first}&apos;s role: <b className="text-foreground">{(context.subjectRoles || []).join(", ") || "—"}</b></p>
                ) : null}
            </div>
            {n > 0 && (
                <div className="border-t bg-card">
                    <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-medium hover:bg-muted/40" aria-expanded={open}>
                        <span className="flex items-center gap-2 text-foreground"><FolderKanban className="h-4 w-4" style={{ color: accent }} /> {open ? "Hide" : "Show"} all {n} task{n === 1 ? "" : "s"}</span>
                        <span className="hidden sm:inline text-xs text-muted-foreground">Specific examples make feedback more useful</span>
                    </button>
                    {open && <div className="px-4 pb-4"><SharedTasksList tasks={context.tasks} subjectName={first} accent={accent} maxHeight="45vh" /></div>}
                </div>
            )}
        </section>
    );
}

/** Rater side sheet with every shared task (opened from the form header). */
export function WorkTogetherSheet({ open, onClose, context, period, subjectName, accent, soft }) {
    return (
        <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
                <SheetHeader>
                    <SheetTitle>Your work with {subjectName}</SheetTitle>
                    <SheetDescription>{period?.label} — use these to recall specific examples.</SheetDescription>
                </SheetHeader>
                <div className="mt-4"><WorkTogetherCard context={context || { sharedTasks: 0 }} period={period} subjectName={subjectName} accent={accent} soft={soft} defaultOpen /></div>
            </SheetContent>
        </Sheet>
    );
}

/** Manager drawer for a launched pair — shows the context frozen at launch. */
export function AssignmentTasksDrawer({ assignmentId, onClose, accent }) {
    const user = useSelector((s) => s.user?.user);
    const [data, setData] = useState(null);
    useEffect(() => {
        if (!assignmentId || !user?.token) return;
        setData(null);
        GetCall(`survey/assignments/${assignmentId}/context`, null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setData(r?.data || {}))
            .catch(() => setData({ error: true }));
    }, [assignmentId, user?.token]);
    const c = data?.context;
    const rFirst = (data?.rater?.name || "Rater").split(" ")[0], sFirst = (data?.subject?.name || "Person").split(" ")[0];
    return (
        <Sheet open={!!assignmentId} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
                <SheetHeader>
                    <SheetTitle className="flex items-center gap-2"><FolderKanban className="h-5 w-5" style={{ color: accent }} /> Shared tasks</SheetTitle>
                    <SheetDescription>{data?.rater?.name || "…"} → {data?.subject?.name || "…"}{data?.period ? ` · ${data.period.label}` : ""} · frozen at launch</SheetDescription>
                </SheetHeader>
                <div className="mt-4 space-y-3">
                    {!data ? <Skeleton className="h-64 rounded-xl" /> : !c ? (
                        <p className="py-10 text-center text-sm text-muted-foreground">No shared-work data for this pair{data?.period ? "" : " (survey launched without a rating period)"}.</p>
                    ) : (
                        <>
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <Fact icon={Briefcase} label="Shared tasks" value={c.sharedTasks} accent={accent} />
                                <Fact icon={Clock} label={`${rFirst}'s hours`} value={`${c.raterHours}h`} accent={accent} />
                                <Fact icon={Clock} label={`${sFirst}'s hours`} value={`${c.subjectHours}h`} accent={accent} />
                            </div>
                            <SharedTasksList tasks={c.tasks || []} perspective="manager" raterName={rFirst} subjectName={sFirst} accent={accent} maxHeight="65vh" />
                        </>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}
