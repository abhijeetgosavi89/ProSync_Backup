"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Lock, Type, Hash, ListChecks, List, ToggleLeft, Calendar, Link2 } from "lucide-react";

export const FIELD_TYPE_META = {
    text: { label: "Text", icon: Type, hint: "Any text, e.g. Finish code" },
    number: { label: "Number", icon: Hash, hint: "With an optional unit, e.g. 600 mm" },
    select: { label: "One of a list", icon: List, hint: "Pick one option" },
    multiselect: { label: "Several from a list", icon: ListChecks, hint: "Pick any options" },
    boolean: { label: "Yes / No", icon: ToggleLeft, hint: "e.g. Fire rated" },
    date: { label: "Date", icon: Calendar, hint: "e.g. Certificate expiry" },
    url: { label: "Link", icon: Link2, hint: "Supplier page or spec URL" },
};
const keyOf = (label) => String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);

/**
 * Custom fields for a category. Sub-categories inherit their parent's fields (shown locked);
 * a field here with the same key overrides the parent's.
 */
export default function FieldTemplateEditor({ value = [], onChange, inherited = [], accent }) {
    const [optDraft, setOptDraft] = useState({});
    const set = (i, patch) => onChange(value.map((f, j) => (j === i ? { ...f, ...patch } : f)));
    const move = (i, d) => { const n = [...value]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n.map((f, j) => ({ ...f, order: j }))); };
    const add = () => onChange([...value, { key: "", label: "", type: "text", unit: "", options: [], required: false, filterable: false, showOnCard: false, order: value.length }]);
    const ownKeys = new Set(value.map((f) => f.key || keyOf(f.label)));

    return (
        <div className="space-y-3">
            {inherited.length > 0 && (
                <div className="rounded-xl border border-dashed border-border p-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Lock className="h-3.5 w-3.5" /> Inherited from parent categories</div>
                    <div className="flex flex-wrap gap-1.5">
                        {inherited.map((f) => {
                            const I = FIELD_TYPE_META[f.type]?.icon || Type;
                            const overridden = ownKeys.has(f.key);
                            return (
                                <span key={f.key} className={`inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-foreground ${overridden ? "line-through opacity-60" : ""}`} title={overridden ? "Overridden by a field below" : FIELD_TYPE_META[f.type]?.label}>
                                    <I className="h-3 w-3 text-muted-foreground" /> {f.label}{f.unit ? ` (${f.unit})` : ""}
                                </span>
                            );
                        })}
                    </div>
                </div>
            )}

            {!value.length && <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No custom fields yet. Add the specs people look for — size, finish, fire rating…</div>}

            {value.map((f, i) => {
                const meta = FIELD_TYPE_META[f.type] || FIELD_TYPE_META.text;
                const isList = f.type === "select" || f.type === "multiselect";
                return (
                    <div key={i} className="rounded-xl border border-border bg-card p-3">
                        <div className="flex flex-wrap items-start gap-2">
                            <div className="min-w-[160px] flex-1">
                                <label className="text-[11px] font-medium text-muted-foreground">Field name</label>
                                <input value={f.label} onChange={(e) => set(i, { label: e.target.value })} placeholder="e.g. Size"
                                    className="mt-0.5 h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary/50" />
                            </div>
                            <div className="w-[170px]">
                                <label className="text-[11px] font-medium text-muted-foreground">Type</label>
                                <select value={f.type} onChange={(e) => set(i, { type: e.target.value })} className="mt-0.5 h-9 w-full rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-primary/50">
                                    {Object.entries(FIELD_TYPE_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                                </select>
                            </div>
                            {(f.type === "number" || f.type === "text") && (
                                <div className="w-[90px]">
                                    <label className="text-[11px] font-medium text-muted-foreground">Unit</label>
                                    <input value={f.unit || ""} onChange={(e) => set(i, { unit: e.target.value })} placeholder="mm" className="mt-0.5 h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary/50" />
                                </div>
                            )}
                            <div className="ml-auto flex items-center gap-0.5 pt-5">
                                <IconBtn onClick={() => move(i, -1)} disabled={i === 0} label="Move up"><ArrowUp className="h-4 w-4" /></IconBtn>
                                <IconBtn onClick={() => move(i, 1)} disabled={i === value.length - 1} label="Move down"><ArrowDown className="h-4 w-4" /></IconBtn>
                                <IconBtn onClick={() => onChange(value.filter((_, j) => j !== i))} label="Remove field" danger><Trash2 className="h-4 w-4" /></IconBtn>
                            </div>
                        </div>
                        {isList && (
                            <div className="mt-2">
                                <label className="text-[11px] font-medium text-muted-foreground">Options</label>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background p-1.5">
                                    {(f.options || []).map((o) => (
                                        <span key={o} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs text-foreground">
                                            {o}<button type="button" onClick={() => set(i, { options: f.options.filter((x) => x !== o) })} className="text-muted-foreground hover:text-red-600" aria-label={`Remove ${o}`}>×</button>
                                        </span>
                                    ))}
                                    <input value={optDraft[i] || ""} onChange={(e) => setOptDraft({ ...optDraft, [i]: e.target.value })}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === ",") {
                                                e.preventDefault();
                                                const vals = String(optDraft[i] || "").split(",").map((x) => x.trim()).filter(Boolean);
                                                if (vals.length) set(i, { options: [...new Set([...(f.options || []), ...vals])] });
                                                setOptDraft({ ...optDraft, [i]: "" });
                                            }
                                            if (e.key === "Backspace" && !optDraft[i] && f.options?.length) set(i, { options: f.options.slice(0, -1) });
                                        }}
                                        onBlur={() => { const vals = String(optDraft[i] || "").split(",").map((x) => x.trim()).filter(Boolean); if (vals.length) { set(i, { options: [...new Set([...(f.options || []), ...vals])] }); setOptDraft({ ...optDraft, [i]: "" }); } }}
                                        placeholder={f.options?.length ? "Add…" : "Type an option, press Enter"} className="h-7 min-w-[140px] flex-1 bg-transparent px-1 text-sm outline-none" />
                                </div>
                                {!f.options?.length && <div className="mt-1 text-[11px] text-amber-600">Add at least one option.</div>}
                            </div>
                        )}
                        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
                            <Toggle on={f.required} onClick={() => set(i, { required: !f.required })} accent={accent} label="Required" hint="Must be filled before the material can be published" />
                            <Toggle on={f.filterable} onClick={() => set(i, { filterable: !f.filterable })} accent={accent} label="Filter in catalog" hint="Shows as a filter when browsing this category" />
                            <Toggle on={f.showOnCard} onClick={() => set(i, { showOnCard: !f.showOnCard })} accent={accent} label="Show on card" hint="Shown on catalog cards (up to 3)" />
                            <span className="ml-auto self-center text-[11px] text-muted-foreground">{meta.hint}</span>
                        </div>
                    </div>
                );
            })}
            <button type="button" onClick={add} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed px-3 text-sm font-medium transition hover:bg-muted" style={{ color: accent, borderColor: `color-mix(in srgb, ${accent} 45%, transparent)` }}>
                <Plus className="h-4 w-4" /> Add field
            </button>
        </div>
    );
}

function IconBtn({ onClick, disabled, label, danger, children }) {
    return <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label} className={`rounded-md p-1.5 text-muted-foreground transition hover:bg-muted disabled:opacity-30 ${danger ? "hover:text-red-600" : "hover:text-foreground"}`}>{children}</button>;
}

export function Toggle({ on, onClick, label, hint, accent }) {
    return (
        <button type="button" onClick={onClick} title={hint} role="switch" aria-checked={!!on} className="inline-flex items-center gap-2 text-xs text-foreground">
            <span className={`relative h-4 w-7 rounded-full transition ${on ? "" : "bg-muted-foreground/30"}`} style={on ? { background: accent } : undefined}>
                <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${on ? "left-3.5" : "left-0.5"}`} />
            </span>
            {label}
        </button>
    );
}
