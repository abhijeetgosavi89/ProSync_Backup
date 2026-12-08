"use client";

/**
 * System Admin (IT) fields in Add / Edit Task, next to Category / Sub-category (ITTaskFields):
 *  - For: Office or a client (searchable);
 *  - Priority, Due date, Description;
 *  - "+ Add several": extra tasks created in the same project when the task is saved (new tasks only).
 * Controlled: reads `value`, reports `onChange(patch)`.
 */
import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Building2, Briefcase, Plus, Trash2, Rows3, Search, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { PostCall } from "@/app/assets/apicall";

const selectCls = "h-10 w-full rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
const inputCls = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
export const IT_PRIORITIES = ["Low", "Normal", "High", "Urgent"];

let clientCache = null;
function useClientList(enabled) {
    const token = useSelector((s) => s.user?.user?.token);
    const [clients, setClients] = useState(clientCache || []);
    useEffect(() => {
        if (!enabled || !token || clientCache) return;
        let alive = true;
        PostCall("client/get-all-clients-v2", { limit: 1000, filter: "all" }, token, { suppressErrorToast: true })
            .then((r) => {
                const list = r?.data?.clients || r?.data?.data || [];
                const seen = new Set();
                const out = [];
                for (const c of list) {
                    const name = c.clientName || c.name;
                    if (!name || seen.has(name)) continue;
                    seen.add(name);
                    out.push({ _id: c._id, name });
                }
                out.sort((a, b) => a.name.localeCompare(b.name));
                clientCache = out;
                if (alive) setClients(out);
            })
            .catch(() => undefined);
        return () => { alive = false; };
    }, [enabled, token]);
    return clients;
}

function ClientPicker({ value, onPick }) {
    const clients = useClientList(true);
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState("");
    const shown = useMemo(() => {
        const s = q.trim().toLowerCase();
        return (s ? clients.filter((c) => c.name.toLowerCase().includes(s)) : clients).slice(0, 80);
    }, [clients, q]);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button type="button" className={cn(selectCls, "flex items-center gap-2 text-left", !value && "text-muted-foreground")}>
                    <Briefcase className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span className="truncate">{value || "Choose client…"}</span>
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-2" align="start">
                <div className="relative mb-2">
                    <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients…" className={cn(inputCls, "pl-7")} />
                </div>
                <div className="max-h-64 overflow-y-auto overscroll-contain">
                    {!shown.length && <p className="px-2 py-3 text-xs text-muted-foreground">{clients.length ? "No client matches" : "Loading clients…"}</p>}
                    {shown.map((c) => (
                        <button key={c._id || c.name} type="button" onClick={() => { onPick(c); setOpen(false); setQ(""); }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted">
                            <span className="flex-1 truncate">{c.name}</span>
                            {value === c.name && <Check className="h-3.5 w-3.5 text-blue-600" />}
                        </button>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    );
}

export default function SystemAdminFields({ value = {}, onChange, categories = [], allowSeveral = false }) {
    const linkedTo = value.linkedTo || { kind: "office" };
    const isClient = linkedTo.kind === "client";
    const extra = value.extraTasks || [];
    const active = categories.filter((c) => c.isActive !== false);
    const setExtra = (list) => onChange({ extraTasks: list });

    return (
        <>
            {/* For: Office / Client */}
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">For <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-2 rounded-md border border-input p-0.5 h-10">
                    {[["office", "Office", Building2], ["client", "Client", Briefcase]].map(([k, label, Icon]) => (
                        <button key={k} type="button"
                            onClick={() => onChange({ linkedTo: k === "office" ? { kind: "office", clientId: null, clientName: "" } : { kind: "client", clientId: linkedTo.clientId || null, clientName: linkedTo.clientName || "" } })}
                            className={cn("inline-flex items-center justify-center gap-1.5 rounded text-xs font-semibold transition-colors",
                                linkedTo.kind === k || (k === "office" && !isClient) ? "bg-blue-600 text-white shadow-sm" : "text-muted-foreground hover:bg-muted")}>
                            <Icon className="h-3.5 w-3.5" /> {label}
                        </button>
                    ))}
                </div>
            </div>
            {isClient && (
                <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Client <span className="text-red-500">*</span></label>
                    <ClientPicker value={linkedTo.clientName} onPick={(c) => onChange({ linkedTo: { kind: "client", clientId: c._id || null, clientName: c.name } })} />
                </div>
            )}
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Priority</label>
                <select className={selectCls} value={value.itPriority || "Normal"} onChange={(e) => onChange({ itPriority: e.target.value })}>
                    {IT_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
            </div>
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Due date</label>
                <input type="date" className={selectCls} value={value.itDue ? String(value.itDue).slice(0, 10) : ""} onChange={(e) => onChange({ itDue: e.target.value || null })} />
            </div>

            <div className="lg:col-span-4 space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Description</label>
                <textarea rows={2} maxLength={5000} value={value.itDescription || ""} onChange={(e) => onChange({ itDescription: e.target.value })}
                    placeholder="What needs doing, links, versions, who asked…"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>

            {allowSeveral && (
                <div className="lg:col-span-4 rounded-lg border border-dashed border-input p-3 space-y-2">
                    <div className="flex items-center gap-2">
                        <Rows3 className="h-4 w-4 text-blue-600" />
                        <span className="text-xs font-semibold">More tasks in this project</span>
                        <span className="text-[11px] text-muted-foreground">— saved together with this one, same For / priority / due / people</span>
                        <button type="button" onClick={() => setExtra([...extra, { taskName: "", category: value.itCategory || "", subCategory: "" }])}
                            className="ml-auto inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs font-medium hover:bg-muted">
                            <Plus className="h-3.5 w-3.5" /> Add several
                        </button>
                    </div>
                    {extra.map((row, i) => {
                        const cat = categories.find((c) => c.name === row.category);
                        const patch = (p) => setExtra(extra.map((r, j) => (j === i ? { ...r, ...p } : r)));
                        return (
                            <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_180px_160px_auto] gap-2 items-center">
                                <input value={row.taskName} onChange={(e) => patch({ taskName: e.target.value })} placeholder={`Task ${i + 2} name…`} className={inputCls} />
                                <select className={inputCls} value={row.category} onChange={(e) => patch({ category: e.target.value, subCategory: "" })}>
                                    <option value="">Category…</option>
                                    {active.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                                </select>
                                <select className={inputCls} value={row.subCategory} disabled={!row.category} onChange={(e) => patch({ subCategory: e.target.value })}>
                                    <option value="">Sub-category</option>
                                    {(cat?.subCategories || []).map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                                <button type="button" onClick={() => setExtra(extra.filter((_, j) => j !== i))} className="h-9 w-9 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-600" aria-label="Remove row">
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </>
    );
}
