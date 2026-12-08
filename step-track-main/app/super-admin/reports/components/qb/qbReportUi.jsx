"use client";
/** Small shared pieces for the QuickBase reports (Estimate vs Actual, Client SLA). */
import React from "react";
import Link from "next/link";
import { Loader2, Download, RefreshCw, Info } from "lucide-react";

const ymd = (d) => d.toISOString().slice(0, 10);
export const defaultRange = () => {
    const to = new Date();
    const from = new Date(to.getTime() - 89 * 86400000);
    return { from: ymd(from), to: ymd(to) };
};

export const PRESETS = [
    ["30 days", 29],
    ["90 days", 89],
    ["6 months", 182],
    ["This year", "year"],
];

export function RangeBar({ range, setRange, onRun, loading, onExport, canExport, children }) {
    const preset = (p) => {
        const to = new Date();
        const from = p === "year" ? new Date(to.getFullYear(), 0, 1) : new Date(to.getTime() - p * 86400000);
        setRange({ from: ymd(from), to: ymd(to) });
    };
    return (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-white dark:bg-gray-800 p-3">
            <label className="text-xs">
                <span className="block text-gray-500 mb-0.5">From</span>
                <input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className="h-9 rounded-md border px-2 text-sm bg-background" />
            </label>
            <label className="text-xs">
                <span className="block text-gray-500 mb-0.5">To</span>
                <input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className="h-9 rounded-md border px-2 text-sm bg-background" />
            </label>
            <div className="flex gap-1">
                {PRESETS.map(([label, p]) => (
                    <button key={label} type="button" onClick={() => preset(p)} className="h-9 rounded-md border px-2 text-xs hover:bg-gray-50 dark:hover:bg-gray-700">{label}</button>
                ))}
            </div>
            {children}
            <div className="ml-auto flex gap-2">
                <button type="button" onClick={onRun} disabled={loading} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Run
                </button>
                <button type="button" onClick={onExport} disabled={!canExport} className="inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm hover:bg-gray-50 disabled:opacity-50">
                    <Download className="h-4 w-4" /> Excel
                </button>
            </div>
        </div>
    );
}

export function Stat({ label, value, sub, tone = "slate" }) {
    const tones = {
        slate: "text-slate-900 dark:text-white",
        green: "text-emerald-600",
        red: "text-red-600",
        amber: "text-amber-600",
        blue: "text-blue-600",
    };
    return (
        <div className="rounded-xl border bg-white dark:bg-gray-800 p-3">
            <p className="text-[11px] text-gray-500">{label}</p>
            <p className={`text-2xl font-black ${tones[tone] || tones.slate}`}>{value ?? "—"}</p>
            {sub && <p className="text-[11px] text-gray-500">{sub}</p>}
        </div>
    );
}

/** Shown when no tasks carry a QuickBase link yet. */
export function LinkNotice({ data }) {
    if (!data || data.linkedTasks > 0) return null;
    return (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
                No ProSync task is linked to a QuickBase task yet, so this report is empty. Links are made when the QuickBase
                backfill is applied and, from then on, by <Link href="/super-admin/settings/quickbase" className="font-semibold underline">QuickBase auto-add</Link>.
            </div>
        </div>
    );
}

const fmtPct = (v) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v}%`);
const fmtH = (v) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v} h`);
export { fmtPct, fmtH };

/** A sortable-looking simple table (first column = group name). */
export function Table({ columns, rows, empty = "No data", maxHeight = 420, rowClass }) {
    return (
        <div className="overflow-auto rounded-xl border bg-white dark:bg-gray-800" style={{ maxHeight }}>
            <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-800 text-white">
                    <tr>
                        {columns.map((c) => (
                            <th key={c.key} className={`px-2 py-2 font-semibold whitespace-nowrap ${c.align === "right" ? "text-right" : "text-left"}`}>{c.label}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.length === 0 && (
                        <tr><td colSpan={columns.length} className="px-2 py-6 text-center text-gray-500">{empty}</td></tr>
                    )}
                    {rows.map((r, i) => (
                        <tr key={r.key || r.taskId || i} className={`border-t border-slate-100 dark:border-gray-700 ${rowClass ? rowClass(r) : ""}`}>
                            {columns.map((c) => (
                                <td key={c.key} className={`px-2 py-1.5 whitespace-nowrap ${c.align === "right" ? "text-right tabular-nums" : ""}`}>
                                    {c.render ? c.render(r) : r[c.key] ?? "—"}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function Tabs({ tabs, value, onChange }) {
    return (
        <div className="flex flex-wrap gap-1">
            {tabs.map(([k, label]) => (
                <button key={k} type="button" onClick={() => onChange(k)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${value === k ? "bg-blue-600 text-white" : "bg-white dark:bg-gray-800 border hover:bg-gray-50"}`}>
                    {label}
                </button>
            ))}
        </div>
    );
}
