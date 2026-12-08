"use client";
import React, { useMemo, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ArrowDownAZ, ArrowUpAZ, ChevronDown, EyeOff, Filter, Pin, PinOff, RotateCcw, Search, X } from "lucide-react";
import { BLANK, DATE_PRESETS, isFilterActive, valueOptions } from "./ganttTable";

/**
 * Excel-style header menu for one Gantt column: sort, filter (values / date / number / text),
 * pin (freeze up to here), hide, reset layout.
 */
export default function ColumnMenu({ col, getTasks, filter, sortDir, isPinned, onSort, onFilter, onPin, onHide, onResetLayout }) {
    const [open, setOpen] = useState(false);
    const active = isFilterActive(filter);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    draggable={false}
                    className={cn(
                        "shrink-0 inline-flex items-center justify-center w-5 h-5 rounded transition-colors",
                        active
                            ? "text-white bg-sky-500/90 hover:bg-sky-500"
                            : "text-slate-300 opacity-0 group-hover/th:opacity-100 focus:opacity-100 hover:bg-white/15 hover:text-white",
                        open && "opacity-100"
                    )}
                    title={`${col.label} — sort & filter`}
                    aria-label={`${col.label} column menu`}
                >
                    {active ? <Filter className="w-3 h-3" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
            </PopoverTrigger>
            <PopoverContent
                className="w-64 p-0 overflow-hidden"
                align="start"
                // The popover is portalled, but React still bubbles its events to the header cell
                // (sort on click/Enter, column drag) — keep them inside the menu.
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}
                onDragStart={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="px-3 py-2 border-b border-border bg-muted/40 flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-foreground">{col.label}</span>
                    {active && (
                        <button type="button" className="text-[11px] font-semibold text-blue-600 hover:underline" onClick={() => onFilter(null)}>
                            Clear filter
                        </button>
                    )}
                </div>
                <div className="p-1.5 border-b border-border grid grid-cols-2 gap-1">
                    <MenuButton active={sortDir === "asc"} onClick={() => { onSort(sortDir === "asc" ? null : "asc"); }} icon={ArrowDownAZ} label={col.filter === "date" ? "Oldest first" : col.filter === "number" ? "Low → High" : "Sort A → Z"} />
                    <MenuButton active={sortDir === "desc"} onClick={() => { onSort(sortDir === "desc" ? null : "desc"); }} icon={ArrowUpAZ} label={col.filter === "date" ? "Newest first" : col.filter === "number" ? "High → Low" : "Sort Z → A"} />
                </div>
                <div className="p-2.5 border-b border-border">
                    {col.filter === "values" && <ValuesFilter col={col} getTasks={getTasks} filter={filter} onFilter={onFilter} />}
                    {col.filter === "date" && <DateFilter filter={filter} onFilter={onFilter} />}
                    {col.filter === "number" && <NumberFilter col={col} filter={filter} onFilter={onFilter} />}
                    {col.filter === "text" && <TextFilter col={col} filter={filter} onFilter={onFilter} />}
                </div>
                <div className="p-1.5 grid gap-0.5">
                    <MenuButton onClick={() => { onPin(); setOpen(false); }} icon={isPinned ? PinOff : Pin} label={isPinned ? "Unfreeze from here" : "Freeze up to this column"} wide />
                    <MenuButton onClick={() => { onHide(); setOpen(false); }} icon={EyeOff} label="Hide column" wide />
                    <MenuButton onClick={() => { onResetLayout(); setOpen(false); }} icon={RotateCcw} label="Reset to default layout" wide />
                </div>
            </PopoverContent>
        </Popover>
    );
}

function MenuButton({ icon: Icon, label, onClick, active, wide }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                "flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium text-left transition-colors",
                active ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300" : "hover:bg-muted text-foreground",
                wide && "w-full"
            )}
        >
            <Icon className="w-3.5 h-3.5 shrink-0 opacity-70" />
            <span className="truncate">{label}</span>
        </button>
    );
}

function ValuesFilter({ col, getTasks, filter, onFilter }) {
    const [q, setQ] = useState("");
    // Options reflect every OTHER active filter (like Excel); computed only while the menu is open.
    const options = useMemo(() => valueOptions(getTasks ? getTasks() : [], col), [getTasks, col]);
    const selected = new Set(filter?.values || []);
    const shown = options.filter((o) => !q || o.value.toLowerCase().includes(q.toLowerCase()));
    const toggle = (v) => {
        const next = new Set(selected);
        if (next.has(v)) next.delete(v); else next.add(v);
        onFilter(next.size ? { values: [...next] } : null);
    };
    return (
        <div className="space-y-2">
            {options.length > 6 && (
                <div className="relative">
                    <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                        autoFocus
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={`Search ${col.label.toLowerCase()}…`}
                        className="w-full h-7 pl-6 pr-2 rounded-md border border-input bg-background text-xs"
                    />
                </div>
            )}
            <div className="flex items-center justify-between text-[11px]">
                <button type="button" className="text-blue-600 font-semibold hover:underline" onClick={() => onFilter({ values: shown.map((o) => o.value) })}>Select all{q ? " shown" : ""}</button>
                <button type="button" className="text-muted-foreground hover:underline" onClick={() => onFilter(null)}>Clear</button>
            </div>
            <div className="max-h-56 overflow-y-auto -mx-1 pr-1">
                {shown.length === 0 && <p className="text-xs text-muted-foreground px-1 py-2">No matches</p>}
                {shown.map((o) => (
                    <label key={o.value} className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-muted/60 cursor-pointer text-xs">
                        <input type="checkbox" className="h-3.5 w-3.5 accent-blue-600" checked={selected.has(o.value)} onChange={() => toggle(o.value)} />
                        <span className={cn("flex-1 truncate", o.value === BLANK && "italic text-muted-foreground")}>{o.value}</span>
                        <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">{o.count}</span>
                    </label>
                ))}
            </div>
        </div>
    );
}

function DateFilter({ filter, onFilter }) {
    const f = filter || {};
    return (
        <div className="space-y-2">
            <div className="flex flex-wrap gap-1">
                {DATE_PRESETS.map((p) => (
                    <button
                        key={p.id}
                        type="button"
                        onClick={() => onFilter(f.preset === p.id ? null : { preset: p.id })}
                        className={cn(
                            "px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors",
                            f.preset === p.id ? "bg-blue-600 text-white border-blue-600" : "border-border hover:bg-muted"
                        )}
                    >
                        {p.label}
                    </button>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
                <label className="text-[10px] font-semibold text-muted-foreground space-y-0.5">
                    From
                    <input type="date" value={f.preset ? "" : f.from || ""} onChange={(e) => onFilter(e.target.value || f.to ? { from: e.target.value, to: f.preset ? "" : f.to || "" } : null)} className="w-full h-7 px-1.5 rounded-md border border-input bg-background text-xs" />
                </label>
                <label className="text-[10px] font-semibold text-muted-foreground space-y-0.5">
                    To
                    <input type="date" value={f.preset ? "" : f.to || ""} onChange={(e) => onFilter(e.target.value || f.from ? { from: f.preset ? "" : f.from || "", to: e.target.value } : null)} className="w-full h-7 px-1.5 rounded-md border border-input bg-background text-xs" />
                </label>
            </div>
        </div>
    );
}

function NumberFilter({ col, filter, onFilter }) {
    const f = filter || {};
    const set = (k, v) => {
        const next = { min: f.min ?? "", max: f.max ?? "", [k]: v };
        onFilter(next.min === "" && next.max === "" ? null : next);
    };
    return (
        <div className="grid grid-cols-2 gap-1.5">
            <label className="text-[10px] font-semibold text-muted-foreground space-y-0.5">
                Min {col.id === "leadTime" ? "(days)" : "(hrs)"}
                <input type="number" step="0.5" value={f.min ?? ""} onChange={(e) => set("min", e.target.value)} className="w-full h-7 px-1.5 rounded-md border border-input bg-background text-xs" />
            </label>
            <label className="text-[10px] font-semibold text-muted-foreground space-y-0.5">
                Max {col.id === "leadTime" ? "(days)" : "(hrs)"}
                <input type="number" step="0.5" value={f.max ?? ""} onChange={(e) => set("max", e.target.value)} className="w-full h-7 px-1.5 rounded-md border border-input bg-background text-xs" />
            </label>
        </div>
    );
}

function TextFilter({ col, filter, onFilter }) {
    return (
        <div className="relative">
            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
                autoFocus
                value={filter?.q || ""}
                onChange={(e) => onFilter(e.target.value ? { q: e.target.value } : null)}
                placeholder={`${col.label} contains…`}
                className="w-full h-7 pl-6 pr-6 rounded-md border border-input bg-background text-xs"
            />
            {filter?.q && (
                <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => onFilter(null)}>
                    <X className="w-3 h-3" />
                </button>
            )}
        </div>
    );
}
