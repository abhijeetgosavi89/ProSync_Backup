"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Legend, Cell } from "recharts";
import { Download, Loader2, TrendingUp, TrendingDown, Package, Boxes, ListChecks, Trophy, ShieldCheck, Plus, X, ArrowUpDown } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { useReportDownload } from "@/app/hooks/useReportDownload";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { fileSrc, fmtDate, fmtMonth, MaterialImg } from "./materialUtils";
import { orderedCategories } from "./ItemEditor";
import MaterialQuickView from "./MaterialQuickView";

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function preset(k) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    if (k === "this") return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
    if (k === "last") return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    if (k === "3m") return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m + 1, 0))];
    if (k === "6m") return [iso(new Date(y, m - 5, 1)), iso(new Date(y, m + 1, 0))];
    return [iso(new Date(y, 0, 1)), iso(new Date(y, 11, 31))];
}
const PRESETS = [["this", "This month"], ["last", "Last month"], ["3m", "Last 3 months"], ["6m", "Last 6 months"], ["year", "This year"]];
const LINE_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#0ea5e9"];

/**
 * Material usage — which materials appear most in tasks, by client and month.
 * A task counts once per material, in the month the tag was first added; aliases count as their item.
 */
export default function MaterialUsageReport() {
    const user = useSelector((s) => s.user?.user);
    const isManager = ["Super", "Super Developer"].includes(user?.userRole);
    const { currentColors, theme } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const dark = theme === "dark";
    const report = useReportDownload();

    const [range, setRange] = useState(() => preset("3m"));
    const [presetKey, setPresetKey] = useState("3m");
    const [client, setClient] = useState("");
    const [category, setCategory] = useState("");
    const [tag, setTag] = useState("");
    const [libraryOnly, setLibraryOnly] = useState(false);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [cats, setCats] = useState([]);
    const [tags, setTags] = useState([]);
    const [picked, setPicked] = useState(null); // materials compared on the trend
    const [sort, setSort] = useState({ k: "tasks", dir: -1 });
    const [showTasks, setShowTasks] = useState(null);
    const [quick, setQuick] = useState(null);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("materials/categories", null, user.token, { suppressErrorToast: true }).then((r) => setCats(orderedCategories(r.data?.tree || []))).catch(() => undefined);
        GetCall("materials/tags", null, user.token, { suppressErrorToast: true }).then((r) => setTags((r.data?.tags || []).map((t) => t.tag))).catch(() => undefined);
    }, [user?.token]);

    const params = useMemo(() => ({ from: range[0], to: range[1], ...(client ? { client } : {}), ...(category ? { category } : {}), ...(tag ? { tag } : {}), ...(libraryOnly ? { libraryOnly: "1" } : {}) }), [range, client, category, tag, libraryOnly]);
    useEffect(() => {
        if (!user?.token || !range[0] || !range[1] || range[1] < range[0]) return;
        let live = true;
        setLoading(true);
        GetCall("materials/reports/usage", params, user.token, { timeout: 120000 })
            .then((r) => { if (live) { setData(r.data); setPicked(null); } })
            .catch(() => { if (live) setData(null); })
            .finally(() => live && setLoading(false));
        return () => { live = false; };
    }, [params, user?.token]);

    const mats = data?.materials || [];
    const trendIds = picked || mats.slice(0, 3).map((m) => m.id);
    const trendData = useMemo(() => (data?.months || []).map((k) => {
        const row = { month: fmtMonth(k), All: data.trend.find((t) => t.month === k)?.uses || 0 };
        for (const id of trendIds) { const m = mats.find((x) => x.id === id); if (m) row[m.code] = m.byMonth?.[k] || 0; }
        return row;
    }), [data, trendIds, mats]);

    const sorted = useMemo(() => {
        const val = (m) => (sort.k === "code" ? m.code.toLowerCase() : sort.k === "last" ? new Date(m.last).getTime() : m[sort.k] ?? 0);
        return [...mats].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir);
    }, [mats, sort]);

    // Heatmap: top materials × clients
    const heat = useMemo(() => {
        const ms = mats.slice(0, 12);
        const cs = (data?.clients || []).slice(0, 14).map((c) => c.client);
        const max = Math.max(1, ...ms.flatMap((m) => cs.map((c) => m.byClient?.[c] || 0)));
        return { ms, cs, max };
    }, [mats, data]);

    const exportExcel = () => report.download({
        endpoint: "materials/reports/usage/excel", method: "post",
        data: { ...params, categoryName: cats.find((c) => String(c._id) === category)?.name },
        filename: `Material_Usage_${range[0]}_${range[1]}.xlsx`, label: "Material usage Excel",
    });

    const sm = data?.summary;
    const delta = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
    const grid = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";
    const axis = dark ? "#94a3b8" : "#64748b";

    return (
        <div className="space-y-4">
            {/* Controls */}
            <div className="rounded-2xl border border-border bg-card p-3">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1">
                        {PRESETS.map(([k, l]) => (
                            <button key={k} onClick={() => { setPresetKey(k); setRange(preset(k)); }} className={`h-8 rounded-lg px-3 text-xs font-medium transition ${presetKey === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>
                        ))}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <input type="date" value={range[0]} max={range[1]} onChange={(e) => { setPresetKey("custom"); setRange([e.target.value, range[1]]); }} className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground" aria-label="From" />
                        <span>to</span>
                        <input type="date" value={range[1]} min={range[0]} onChange={(e) => { setPresetKey("custom"); setRange([range[0], e.target.value]); }} className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground" aria-label="To" />
                    </div>
                    <button onClick={exportExcel} disabled={report.isRunning || !data} className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-white disabled:opacity-60" style={{ background: accent }}>
                        {report.isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Excel
                    </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Sel value={client} onChange={setClient} label="All clients" options={(data?.clientOptions || []).map((c) => [c, c])} />
                    <Sel value={category} onChange={setCategory} label="All categories" options={cats.map((c) => [String(c._id), `${"  ".repeat(c.depth)}${c.depth ? "└ " : ""}${c.name}`])} />
                    <Sel value={tag} onChange={setTag} label="All tags" options={tags.map((t) => [t, `#${t}`])} />
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                        <input type="checkbox" checked={libraryOnly} onChange={(e) => setLibraryOnly(e.target.checked)} className="h-4 w-4 rounded" /> Library items only
                    </label>
                    {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>
            </div>

            {!data ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[...Array(4)].map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted/50" />)}</div>
            ) : !mats.length ? (
                <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
                    <Package className="mx-auto mb-2 h-10 w-10 text-muted-foreground/60" />
                    <div className="text-base font-semibold text-foreground">No @material tags in tasks for this period</div>
                    <p className="mt-1 text-sm text-muted-foreground">Try a longer range or clear the filters.</p>
                </div>
            ) : (
                <div className={loading ? "space-y-4 opacity-60 transition" : "space-y-4 transition"}>
                    {/* KPIs */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Kpi icon={Boxes} label="Materials used" value={sm.materialsUsed} sub={`${sm.libraryMaterialsUsed} in the library`} accent={accent} />
                        <Kpi icon={ListChecks} label="Tagged tasks" value={sm.taggedTasks} sub={`vs ${sm.prevTaggedTasks} previous period`} delta={delta(sm.taggedTasks, sm.prevTaggedTasks)} accent={accent} />
                        <Kpi icon={Trophy} label="Top material" value={sm.top?.code || "—"} sub={sm.top ? `${sm.top.tasks} tasks${sm.top.name ? ` · ${sm.top.name}` : ""}` : ""} accent={accent} mono />
                        <Kpi icon={ShieldCheck} label="Library coverage" value={sm.coverage === null ? "—" : `${sm.coverage}%`} sub="of tags are library items" accent={accent} warn={sm.coverage !== null && sm.coverage < 80} />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-2">
                        {/* Top materials */}
                        <Card title="Top materials" sub="Tasks tagged in the period — click a bar for details">
                            <ResponsiveContainer width="100%" height={Math.max(220, Math.min(10, mats.length) * 30 + 30)}>
                                <BarChart data={mats.slice(0, 10)} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
                                    <CartesianGrid horizontal={false} stroke={grid} />
                                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: axis }} />
                                    <YAxis type="category" dataKey="code" width={96} tick={{ fontSize: 11, fill: axis, fontFamily: "ui-monospace, monospace" }} />
                                    <Tooltip cursor={{ fill: grid }} content={<BarTip />} />
                                    <Bar dataKey="tasks" radius={[0, 6, 6, 0]} onClick={(d) => { const x = d?.payload || d; if (x?.inLibrary) setQuick(x.itemId); }} cursor="pointer">
                                        {mats.slice(0, 10).map((m) => <Cell key={m.id} fill={m.inLibrary ? accent : "#94a3b8"} />)}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                            <div className="mt-1 flex gap-3 text-[11px] text-muted-foreground"><Dot c={accent} /> In library <Dot c="#94a3b8" /> Not in library</div>
                        </Card>

                        {/* Trend */}
                        <Card title="Monthly trend" sub="All tags, plus up to 5 materials to compare"
                            right={
                                <select value="" onChange={(e) => { const v = e.target.value; if (v && !trendIds.includes(v)) setPicked([...trendIds, v].slice(-5)); }} className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground" aria-label="Add material to compare">
                                    <option value="">+ Compare…</option>
                                    {mats.filter((m) => !trendIds.includes(m.id)).slice(0, 50).map((m) => <option key={m.id} value={m.id}>{m.code}</option>)}
                                </select>
                            }>
                            <div className="mb-2 flex flex-wrap gap-1.5">
                                {trendIds.map((id, i) => { const m = mats.find((x) => x.id === id); return m ? <span key={id} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 font-mono text-[11px] text-foreground"><Dot c={LINE_COLORS[i]} />{m.code}<button onClick={() => setPicked(trendIds.filter((x) => x !== id))} aria-label={`Remove ${m.code}`} className="text-muted-foreground hover:text-foreground"><X className="h-3 w-3" /></button></span> : null; })}
                            </div>
                            <ResponsiveContainer width="100%" height={240}>
                                <LineChart data={trendData} margin={{ left: -16, right: 12, top: 8, bottom: 0 }}>
                                    <CartesianGrid stroke={grid} vertical={false} />
                                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: axis }} />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axis }} />
                                    <Tooltip contentStyle={{ background: dark ? "#0f172a" : "#fff", border: "1px solid rgba(148,163,184,.3)", borderRadius: 10, fontSize: 12 }} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                    <Line type="monotone" dataKey="All" stroke={axis} strokeDasharray="4 3" strokeWidth={1.5} dot={false} />
                                    {trendIds.map((id, i) => { const m = mats.find((x) => x.id === id); return m ? <Line key={id} type="monotone" dataKey={m.code} stroke={LINE_COLORS[i]} strokeWidth={2.2} dot={{ r: 3 }} /> : null; })}
                                </LineChart>
                            </ResponsiveContainer>
                        </Card>
                    </div>

                    {/* Heatmap */}
                    {heat.cs.length > 0 && (
                        <Card title="By client" sub="Top materials × clients — darker means used in more tasks">
                            <div className="overflow-x-auto">
                                <table className="w-full border-separate" style={{ borderSpacing: 3 }}>
                                    <thead>
                                        <tr>
                                            <th className="sticky left-0 bg-card text-left text-[11px] font-medium text-muted-foreground" style={{ padding: "4px 8px" }}>Material</th>
                                            {heat.cs.map((c) => <th key={c} className="max-w-[90px] truncate text-[11px] font-medium text-muted-foreground" style={{ padding: "4px 6px" }} title={c}>{c.length > 12 ? `${c.slice(0, 11)}…` : c}</th>)}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {heat.ms.map((m) => (
                                            <tr key={m.id}>
                                                <td className="sticky left-0 bg-card font-mono text-xs text-foreground" style={{ padding: "4px 8px" }}>{m.code}</td>
                                                {heat.cs.map((c) => {
                                                    const v = m.byClient?.[c] || 0;
                                                    const t = v / heat.max;
                                                    return (
                                                        <td key={c} title={`${m.code} · ${c}: ${v} task${v === 1 ? "" : "s"}`} className="rounded-md text-center text-[11px] font-semibold tabular-nums"
                                                            style={{ padding: "6px 4px", minWidth: 44, background: v ? `color-mix(in srgb, ${accent} ${Math.round(12 + t * 78)}%, transparent)` : (dark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.025)"), color: t > 0.55 ? "#fff" : undefined }}>
                                                            {v || ""}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    )}

                    <div className="grid gap-4 lg:grid-cols-3">
                        <Card title="Rising" sub="Biggest increase vs the previous period" className="lg:col-span-1">
                            <Movers list={data.rising} up />
                        </Card>
                        <Card title="Falling" sub="Biggest decrease vs the previous period" className="lg:col-span-1">
                            <Movers list={data.falling} />
                        </Card>
                        <Card title="Not in the library" sub="Most-used free tags" className="lg:col-span-1">
                            {!data.untracked.length ? <p className="text-sm text-emerald-600">Every tag in this period is a library item. 🎉</p> : (
                                <ul className="space-y-1.5">
                                    {data.untracked.slice(0, 6).map((u) => (
                                        <li key={u.tag} className="flex items-center gap-2 text-sm">
                                            <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">{u.tag}</span>
                                            <span className="text-xs tabular-nums text-muted-foreground">{u.tasks}</span>
                                            {isManager && <Link href={`/super-admin/settings/materials?tab=untracked&create=${encodeURIComponent(u.tag)}`} className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium hover:bg-muted" style={{ color: accent }}><Plus className="h-3 w-3" /> Create</Link>}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </div>

                    {/* Table */}
                    <Card title="All materials" sub={`${mats.length} material${mats.length === 1 ? "" : "s"} · ${fmtDate(data.range.from)} – ${fmtDate(data.range.to)}, compared with ${fmtDate(data.previous.from)} – ${fmtDate(data.previous.to)}`}>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                                        {[["code", "Material"], ["tasks", "Tasks"], ["share", "Share"], ["clients", "Clients"], ["last", "Last used"], ["change", "Change"]].map(([k, l]) => (
                                            <th key={k} className={`font-medium ${k === "code" ? "" : "text-right"}`}>
                                                <button onClick={() => setSort({ k, dir: sort.k === k ? -sort.dir : k === "code" ? 1 : -1 })} className="inline-flex items-center gap-1 hover:text-foreground">{l}<ArrowUpDown className={`h-3 w-3 ${sort.k === k ? "opacity-100" : "opacity-30"}`} /></button>
                                            </th>
                                        ))}
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {sorted.map((m) => (
                                        <tr key={m.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                                            <td>
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-border bg-muted/40">{m.cover ? <MaterialImg rel={m.cover} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Package className="m-auto mt-2 h-4 w-4 text-muted-foreground/60" />}</div>
                                                    <div className="min-w-0">
                                                        <button onClick={() => m.inLibrary && setQuick(m.itemId)} className={`font-mono text-xs font-semibold ${m.inLibrary ? "hover:underline" : "cursor-default"}`} style={{ color: m.inLibrary ? accent : undefined }}>{m.code}</button>
                                                        <div className="max-w-[260px] truncate text-xs text-muted-foreground">{m.inLibrary ? [m.name, m.category].filter(Boolean).join(" · ") : <span className="text-amber-600">Not in library</span>}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="text-right font-semibold tabular-nums text-foreground">{m.tasks}</td>
                                            <td className="text-right tabular-nums text-muted-foreground">{m.share}%</td>
                                            <td className="text-right tabular-nums text-muted-foreground">{m.clients}</td>
                                            <td className="text-right text-xs text-muted-foreground">{fmtDate(m.last)}</td>
                                            <td className="text-right"><Change m={m} /></td>
                                            <td className="text-right"><button onClick={() => setShowTasks(m)} className="text-xs font-medium hover:underline" style={{ color: accent }}>Show tasks</button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                    <p className="text-[11px] text-muted-foreground">How it&apos;s counted: one task counts once per material, in the month the tag was first added (the comment&apos;s date). Aliases count as their material.{String(user?.userRole || "").toLowerCase() === "admin" ? " You see your assigned clients' tasks." : ""}</p>
                </div>
            )}

            <TasksDialog m={showTasks} params={params} token={user?.token} onClose={() => setShowTasks(null)} />
            <MaterialQuickView code={quick} onClose={() => setQuick(null)} />
        </div>
    );
}

function Sel({ value, onChange, label, options }) {
    return (
        <select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 max-w-[200px] rounded-lg border border-border bg-background px-2 text-xs text-foreground" aria-label={label}>
            <option value="">{label}</option>
            {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
    );
}
const Dot = ({ c }) => <span className="inline-block h-2 w-2 rounded-full" style={{ background: c }} />;

function Kpi({ icon: I, label, value, sub, delta, accent, mono, warn }) {
    return (
        <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${warn ? "#f59e0b" : accent} 12%, transparent)`, color: warn ? "#f59e0b" : accent }}><I className="h-4 w-4" /></span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
                <span className={`truncate text-2xl font-bold text-foreground ${mono ? "font-mono text-xl" : "tabular-nums"}`}>{value}</span>
                {delta !== null && delta !== undefined && <span className={`text-xs font-semibold ${delta >= 0 ? "text-emerald-600" : "text-red-600"}`}>{delta >= 0 ? "+" : ""}{delta}%</span>}
            </div>
            {sub && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{sub}</div>}
        </div>
    );
}

function Card({ title, sub, right, className = "", children }) {
    return (
        <div className={`rounded-2xl border border-border bg-card p-4 ${className}`}>
            <div className="mb-3 flex items-start justify-between gap-2">
                <div><h3 className="text-sm font-semibold text-foreground">{title}</h3>{sub && <div className="text-[11px] text-muted-foreground">{sub}</div>}</div>
                {right}
            </div>
            {children}
        </div>
    );
}

function Change({ m }) {
    if (!m.change) return <span className="text-xs text-muted-foreground">—</span>;
    const up = m.change > 0;
    return (
        <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${up ? "text-emerald-600" : "text-red-600"}`} title={`${m.prev} in the previous period`}>
            {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{up ? "+" : ""}{m.change}{m.changePct !== null && m.changePct !== undefined && <span className="font-normal opacity-70"> ({up ? "+" : ""}{m.changePct}%)</span>}
        </span>
    );
}

function Movers({ list = [], up }) {
    if (!list.length) return <p className="text-sm text-muted-foreground">No changes.</p>;
    return (
        <ul className="space-y-1.5">
            {list.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate"><span className="font-mono text-xs text-foreground">{m.code}</span>{m.name && <span className="ml-1.5 text-xs text-muted-foreground">{m.name}</span>}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{m.prev} → {m.tasks}</span>
                    <span className={`w-10 text-right text-xs font-semibold ${up ? "text-emerald-600" : "text-red-600"}`}>{up ? "+" : ""}{m.change}</span>
                </li>
            ))}
        </ul>
    );
}

function BarTip({ active, payload }) {
    if (!active || !payload?.length) return null;
    const m = payload[0].payload;
    return (
        <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
            <div className="font-mono font-semibold text-foreground">{m.code}</div>
            {m.name && <div className="text-muted-foreground">{m.name}</div>}
            <div className="mt-1 text-foreground">{m.tasks} task{m.tasks === 1 ? "" : "s"} · {m.share}% · {m.clients} client{m.clients === 1 ? "" : "s"}</div>
            {!m.inLibrary && <div className="mt-0.5 text-amber-600">Not in library</div>}
        </div>
    );
}

function TasksDialog({ m, params, token, onClose }) {
    const [list, setList] = useState(null);
    useEffect(() => {
        if (!m || !token) return;
        setList(null);
        GetCall("materials/reports/usage", { ...params, material: m.id }, token, { suppressErrorToast: true, timeout: 120000 })
            .then((r) => setList(r.data?.taskList || [])).catch(() => setList([]));
    }, [m, params, token]);
    return (
        <Dialog open={!!m} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle><span className="font-mono">{m?.code}</span>{m?.name ? ` · ${m.name}` : ""}</DialogTitle>
                    <DialogDescription>Tasks first tagged with this material in the period.</DialogDescription>
                </DialogHeader>
                {!list ? <div className="flex h-32 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : (
                    <div className="max-h-[60vh] overflow-auto rounded-xl border border-border">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-muted/80 text-left text-[11px] uppercase tracking-wide text-muted-foreground backdrop-blur">
                                <tr><th>Project #</th><th>Project</th><th>Client</th><th>Status</th><th>First tagged</th><th>By</th></tr>
                            </thead>
                            <tbody>
                                {list.map((t) => (
                                    <tr key={`${t.taskId}`} className="border-t border-border/60">
                                        <td className="font-mono text-xs text-muted-foreground">{t.projectNumber || "—"}</td>
                                        <td className="max-w-[260px] truncate text-foreground" title={t.projectName}>{t.projectName}</td>
                                        <td className="text-xs text-muted-foreground">{t.client}</td>
                                        <td className="text-xs text-muted-foreground">{t.status}</td>
                                        <td className="text-xs text-muted-foreground">{fmtDate(t.firstTagged)}</td>
                                        <td className="text-xs text-muted-foreground">{t.taggedBy || "—"}</td>
                                    </tr>
                                ))}
                                {!list.length && <tr><td colSpan={6} className="py-6 text-center text-sm text-muted-foreground">No tasks.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
