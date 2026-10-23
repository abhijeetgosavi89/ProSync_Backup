"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, Search, Check } from "lucide-react";

/**
 * Faceted filters: OR within a group, AND across groups. Counts come from the server and
 * are computed without the group's own selection, so they always show what you'd get.
 */
export default function FilterPanel({ facets, state, onChange, accent, showStatus }) {
    if (!facets) return null;
    const set = (patch) => onChange({ ...state, ...patch, page: 1 });
    const toggleIn = (arr = [], v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
    const fieldVal = (f, v) => (f.type === "boolean" ? (v === "true" ? "Yes" : "No") : `${v}${f.unit ? ` ${f.unit}` : ""}`);

    return (
        <div className="space-y-1">
            {(facets.fields || []).map((f) => (
                <Group key={f.key} title={f.label} count={(state.fields?.[f.key] || []).length}>
                    <Values accent={accent} values={f.values} selected={state.fields?.[f.key] || []} label={(v) => fieldVal(f, v)}
                        onToggle={(v) => set({ fields: { ...state.fields, [f.key]: toggleIn(state.fields?.[f.key], v) } })} />
                </Group>
            ))}
            {facets.tags?.length > 0 && (
                <Group title="Tags" count={state.tags.length}>
                    <Values accent={accent} values={facets.tags} selected={state.tags} onToggle={(v) => set({ tags: toggleIn(state.tags, v) })} />
                </Group>
            )}
            {facets.manufacturers?.length > 0 && (
                <Group title="Manufacturer" count={state.manufacturer.length}>
                    <Values accent={accent} values={facets.manufacturers} selected={state.manufacturer} onToggle={(v) => set({ manufacturer: toggleIn(state.manufacturer, v) })} />
                </Group>
            )}
            <Group title="Files" count={(state.hasImage ? 1 : 0) + (state.hasPdf ? 1 : 0)}>
                <Check1 accent={accent} label="Has images" count={facets.files?.image} on={state.hasImage} onClick={() => set({ hasImage: !state.hasImage })} />
                <Check1 accent={accent} label="Has PDF documents" count={facets.files?.pdf} on={state.hasPdf} onClick={() => set({ hasPdf: !state.hasPdf })} />
            </Group>
            {facets.status?.length > 0 && (
                <Group title="Status" count={state.status.length} defaultOpen={false}>
                    <Values accent={accent} values={facets.status.filter((s) => showStatus || s.value !== "draft")} selected={state.status}
                        label={(v) => ({ active: "Active", discontinued: "Discontinued", draft: "Draft" }[v] || v)} onToggle={(v) => set({ status: toggleIn(state.status, v) })} />
                </Group>
            )}
        </div>
    );
}

function Group({ title, count, defaultOpen = true, children }) {
    const [open, setOpen] = useState(defaultOpen || count > 0);
    return (
        <div className="border-b border-border/70 py-2 last:border-0">
            <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between py-1 text-left">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}{count > 0 && <span className="ml-1.5 rounded-full bg-foreground/10 px-1.5 text-[10px] text-foreground">{count}</span>}</span>
                <ChevronDown className={`h-4 w-4 text-muted-foreground transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open && <div className="mt-1 space-y-0.5">{children}</div>}
        </div>
    );
}

function Values({ values = [], selected = [], onToggle, label = (v) => v, accent }) {
    const [q, setQ] = useState("");
    const [more, setMore] = useState(false);
    // Keep selected values visible even if their count dropped to 0.
    const all = useMemo(() => {
        const have = new Set(values.map((v) => String(v.value)));
        return [...values.map((v) => ({ ...v, value: String(v.value) })), ...selected.filter((s) => !have.has(String(s))).map((s) => ({ value: String(s), count: 0 }))];
    }, [values, selected]);
    const shown = all.filter((v) => !q || label(v.value).toLowerCase().includes(q.toLowerCase()));
    const limit = more || q ? shown.length : 6;
    return (
        <>
            {all.length > 8 && (
                <div className="relative mb-1">
                    <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find…" className="h-8 w-full rounded-md border border-border bg-background pl-7 pr-2 text-xs outline-none focus:border-primary/50" />
                </div>
            )}
            {shown.slice(0, limit).map((v) => (
                <Check1 key={v.value} accent={accent} label={label(v.value)} count={v.count} on={selected.map(String).includes(v.value)} onClick={() => onToggle(v.value)} />
            ))}
            {!shown.length && <div className="px-1 py-1 text-xs text-muted-foreground">No matches</div>}
            {shown.length > 6 && !q && (
                <button type="button" onClick={() => setMore(!more)} className="px-1 pt-1 text-xs font-medium hover:underline" style={{ color: accent }}>
                    {more ? "Show less" : `Show ${shown.length - 6} more`}
                </button>
            )}
        </>
    );
}

function Check1({ label, count, on, onClick, accent }) {
    const dim = !on && !count;
    return (
        <button type="button" onClick={onClick} role="checkbox" aria-checked={on}
            className={`flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm transition hover:bg-muted/70 ${dim ? "opacity-50" : ""}`}>
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-transparent text-white" : "border-border"}`} style={on ? { background: accent } : undefined}>
                {on && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1 truncate text-foreground">{label}</span>
            {count !== undefined && <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{count}</span>}
        </button>
    );
}

/** Applied filters as removable chips. */
export function AppliedChips({ state, onChange, facets, categoryName, accent }) {
    const chips = [];
    const set = (patch) => onChange({ ...state, ...patch, page: 1 });
    if (state.q) chips.push({ k: "q", label: `“${state.q}”`, off: () => set({ q: "" }) });
    if (state.category && categoryName) chips.push({ k: "cat", label: categoryName, off: () => set({ category: "", fields: {} }) });
    for (const t of state.tags) chips.push({ k: `t${t}`, label: `#${t}`, off: () => set({ tags: state.tags.filter((x) => x !== t) }) });
    for (const m of state.manufacturer) chips.push({ k: `m${m}`, label: m, off: () => set({ manufacturer: state.manufacturer.filter((x) => x !== m) }) });
    for (const s of state.status) chips.push({ k: `s${s}`, label: s[0].toUpperCase() + s.slice(1), off: () => set({ status: state.status.filter((x) => x !== s) }) });
    if (state.hasImage) chips.push({ k: "img", label: "Has images", off: () => set({ hasImage: false }) });
    if (state.hasPdf) chips.push({ k: "pdf", label: "Has PDF", off: () => set({ hasPdf: false }) });
    for (const [key, vals] of Object.entries(state.fields || {})) {
        const def = (facets?.fields || []).find((f) => f.key === key);
        for (const v of vals || []) chips.push({ k: `f${key}${v}`, label: `${def?.label || key}: ${def?.type === "boolean" ? (v === "true" ? "Yes" : "No") : v}${def?.unit && def.type !== "boolean" ? ` ${def.unit}` : ""}`, off: () => set({ fields: { ...state.fields, [key]: vals.filter((x) => x !== v) } }) });
    }
    if (!chips.length) return null;
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
                <button key={c.k} type="button" onClick={c.off} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:opacity-80"
                    style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 30%, transparent)`, background: `color-mix(in srgb, ${accent} 8%, transparent)` }} title="Remove filter">
                    {c.label} <span aria-hidden className="text-sm leading-none">×</span>
                </button>
            ))}
            <button type="button" onClick={() => onChange({ ...state, q: "", category: "", tags: [], manufacturer: [], status: [], hasImage: false, hasPdf: false, fields: {}, page: 1 })}
                className="px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline">Clear all</button>
        </div>
    );
}
