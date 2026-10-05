"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import { Search, ZoomIn, ZoomOut, Maximize2, ChevronDown, ChevronRight, Users, Crosshair, Pencil, X, UserRoundX } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";

/**
 * Org chart built from employee.reportingTo. Pure Tailwind tree:
 * branches (people who manage someone) fan out horizontally; leaf reports
 * stack in a compact list so wide teams stay readable.
 */
export default function OrgChartView({ editable = false }) {
    const user = useSelector((s) => s.user?.user);
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const soft = `hsl(${currentColors?.primary || "217 91% 60%"} / 0.12)`;

    const [people, setPeople] = useState(null);
    const [collapsed, setCollapsed] = useState(() => new Set());
    const [focusId, setFocusId] = useState(null);
    const [highlight, setHighlight] = useState(null);
    const [dept, setDept] = useState("");
    const [q, setQ] = useState("");
    const [zoom, setZoom] = useState(1);
    const [editing, setEditing] = useState(null);
    const [newManager, setNewManager] = useState("");
    const [saving, setSaving] = useState(false);
    const scrollRef = useRef(null);

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/org-chart", null, user.token, { suppressErrorToast: true });
            setPeople(r?.data?.people || []);
        } catch (err) { toastApiError(err, "Couldn't load the org chart"); setPeople([]); }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const { byId, childrenOf, roots, loners, departments } = useMemo(() => {
        const byId = new Map((people || []).map((p) => [String(p._id), p]));
        const childrenOf = new Map();
        for (const p of people || []) {
            if (!p.managerId) continue;
            if (!childrenOf.has(p.managerId)) childrenOf.set(p.managerId, []);
            childrenOf.get(p.managerId).push(p);
        }
        const top = (people || []).filter((p) => !p.managerId);
        return {
            byId,
            childrenOf,
            roots: top.filter((p) => childrenOf.has(String(p._id))),
            loners: top.filter((p) => !childrenOf.has(String(p._id))),
            departments: [...new Set((people || []).map((p) => p.department).filter(Boolean))].sort(),
        };
    }, [people]);

    const chainOf = useCallback((id) => {
        const chain = [];
        let cur = byId.get(String(id));
        const seen = new Set();
        while (cur?.managerId && !seen.has(cur.managerId)) {
            seen.add(cur.managerId);
            cur = byId.get(cur.managerId);
            if (cur) chain.unshift(cur);
        }
        return chain;
    }, [byId]);

    const teamSize = useCallback((id) => {
        let n = 0;
        const stack = [...(childrenOf.get(String(id)) || [])];
        while (stack.length) { const c = stack.pop(); n++; stack.push(...(childrenOf.get(String(c._id)) || [])); }
        return n;
    }, [childrenOf]);

    const matches = useMemo(() => {
        const t = q.trim().toLowerCase();
        if (!t) return [];
        return (people || []).filter((p) => `${p.name} ${p.designation || ""} ${p.department || ""}`.toLowerCase().includes(t)).slice(0, 8);
    }, [q, people]);

    const jumpTo = (p) => {
        const id = String(p._id);
        // Un-collapse the chain above, clear a focus that would hide them.
        setCollapsed((cur) => { const next = new Set(cur); chainOf(id).forEach((c) => next.delete(String(c._id))); return next; });
        if (focusId && focusId !== id && !chainOf(id).some((c) => String(c._id) === focusId)) setFocusId(null);
        setHighlight(id);
        setQ("");
        setTimeout(() => document.getElementById(`org-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" }), 120);
        setTimeout(() => setHighlight((h) => (h === id ? null : h)), 4000);
    };

    const myTeam = () => {
        const me = byId.get(String(user?._id));
        if (!me) return;
        const hasReports = childrenOf.has(String(me._id));
        setFocusId(hasReports ? String(me._id) : me.managerId || String(me._id));
        setHighlight(String(me._id));
    };

    const toggle = (id) => setCollapsed((cur) => { const next = new Set(cur); next.has(id) ? next.delete(id) : next.add(id); return next; });

    // Drag-to-pan on the canvas background.
    const drag = useRef(null);
    const onPointerDown = (e) => {
        if (e.target.closest("[data-node]")) return;
        drag.current = { x: e.clientX, y: e.clientY, left: scrollRef.current.scrollLeft, top: scrollRef.current.scrollTop };
    };
    const onPointerMove = (e) => {
        if (!drag.current) return;
        scrollRef.current.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
        scrollRef.current.scrollTop = drag.current.top - (e.clientY - drag.current.y);
    };
    const endDrag = () => { drag.current = null; };
    const onWheel = (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        setZoom((z) => Math.min(1.5, Math.max(0.4, +(z - e.deltaY * 0.001).toFixed(2))));
    };

    const saveManager = async () => {
        setSaving(true);
        try {
            const r = await PutCall(`hr/employees/${editing._id}/manager`, { managerId: newManager || null }, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Reporting line updated", color: "success" });
            setEditing(null);
            load();
        } catch (err) { toastApiError(err, "Couldn't update"); }
        finally { setSaving(false); }
    };

    if (people === null) return <Skeleton className="h-[60vh] rounded-2xl" />;

    const focus = focusId ? byId.get(focusId) : null;
    const ctx = { childrenOf, collapsed, toggle, highlight, dept, accent, soft, editable, teamSize, meId: String(user?._id), onEdit: (p) => { setEditing(p); setNewManager(p.managerId || ""); }, onFocus: setFocusId };

    return (
        <div className="space-y-3">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                    <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person…" className="pl-8 h-9" />
                    {matches.length > 0 && (
                        <div className="absolute z-30 mt-1 w-full rounded-xl border border-border bg-popover shadow-lg overflow-hidden">
                            {matches.map((p) => (
                                <button key={p._id} onClick={() => jumpTo(p)} className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-muted">
                                    <Dot p={p} />
                                    <span className="min-w-0">
                                        <span className="block text-sm text-foreground truncate">{p.name}</span>
                                        <span className="block text-[11px] text-muted-foreground truncate">{p.designation || p.department}</span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <select value={dept} onChange={(e) => setDept(e.target.value)} className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
                    <option value="">All departments</option>
                    {departments.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <Button variant="outline" size="sm" onClick={myTeam}><Users className="h-4 w-4 mr-1.5" /> My team</Button>
                {focusId && <Button variant="ghost" size="sm" onClick={() => setFocusId(null)}><X className="h-4 w-4 mr-1" /> Whole company</Button>}
                <div className="ml-auto flex items-center gap-1 rounded-lg border border-border p-0.5">
                    <button className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-muted" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))} aria-label="Zoom out"><ZoomOut className="h-4 w-4" /></button>
                    <span className="text-xs text-muted-foreground w-10 text-center">{Math.round(zoom * 100)}%</span>
                    <button className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-muted" onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))} aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></button>
                    <button className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-muted" onClick={() => { setZoom(1); setCollapsed(new Set()); }} aria-label="Reset"><Maximize2 className="h-4 w-4" /></button>
                </div>
            </div>

            {focus && (
                <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    {chainOf(focusId).map((c) => (
                        <React.Fragment key={c._id}>
                            <button onClick={() => setFocusId(String(c._id))} className="hover:underline hover:text-foreground">{c.name}</button>
                            <ChevronRight className="h-3 w-3" />
                        </React.Fragment>
                    ))}
                    <span className="font-medium text-foreground">{focus.name}</span>
                </div>
            )}

            {/* Canvas */}
            <div
                ref={scrollRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerLeave={endDrag}
                onWheel={onWheel}
                className="rounded-2xl border border-border bg-muted/20 overflow-auto h-[68vh] cursor-grab active:cursor-grabbing select-none"
                style={{ backgroundImage: "radial-gradient(hsl(var(--border)) 1px, transparent 1px)", backgroundSize: "20px 20px" }}
            >
                <div className="inline-flex flex-col items-center gap-10 p-8 min-w-full origin-top" style={{ transform: `scale(${zoom})` }}>
                    {focus ? (
                        <Branch person={focus} ctx={ctx} />
                    ) : (
                        <>
                            {!roots.length && !loners.length && <p className="text-sm text-muted-foreground py-20">No employees yet.</p>}
                            <div className="flex gap-12 items-start">
                                {roots.map((r) => <Branch key={r._id} person={r} ctx={ctx} />)}
                            </div>
                            {loners.length > 0 && (
                                <div className="w-full max-w-5xl rounded-2xl border border-dashed border-border bg-card/70 p-4" data-node>
                                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                                        <UserRoundX className="h-3.5 w-3.5" /> No manager set · {loners.length}
                                        {editable && <span className="normal-case font-normal tracking-normal"> — click someone to set who they report to</span>}
                                    </p>
                                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                                        {loners.map((p) => <PersonCard key={p._id} person={p} ctx={ctx} compact />)}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
            <p className="text-[11px] text-muted-foreground">Drag to pan · Ctrl + scroll to zoom{editable ? " · Click a person to change their manager" : ""}</p>

            <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Reports to</DialogTitle>
                        <DialogDescription>Who does {editing?.name} report to? Reporting loops are blocked automatically.</DialogDescription>
                    </DialogHeader>
                    <EmployeeCombobox value={newManager} onChange={setNewManager} exclude={editing ? [editing._id] : []} placeholder="No manager (top level)" />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button onClick={saveManager} disabled={saving} className="text-white" style={{ background: accent }}>{saving ? "Saving…" : "Save"}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

const Dot = ({ p, size = 8 }) => (
    <span className="rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0" style={{ background: p.color || "#64748b", height: size * 4, width: size * 4 }}>
        {p.initials || p.name?.[0]}
    </span>
);

function PersonCard({ person, ctx, compact = false }) {
    const id = String(person._id);
    const reports = ctx.childrenOf.get(id) || [];
    const hl = ctx.highlight === id;
    const dim = ctx.dept && person.department !== ctx.dept;
    const me = ctx.meId === id;
    return (
        <motion.div
            id={`org-${id}`}
            data-node
            onClick={() => ctx.editable && ctx.onEdit(person)}
            className={`group relative rounded-xl border bg-card text-left transition-all ${compact ? "px-3 py-2 w-full" : "px-4 py-3 w-56"} ${ctx.editable ? "cursor-pointer hover:shadow-md" : "cursor-default"} ${dim ? "opacity-35" : ""}`}
            style={{ borderColor: hl || me ? ctx.accent : undefined, boxShadow: hl ? `0 0 0 3px ${ctx.soft}` : undefined }}
        >
            <div className="flex items-center gap-2.5">
                <Dot p={person} size={compact ? 7 : 9} />
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground truncate">{person.name}{me && <span className="ml-1 text-[10px] font-medium" style={{ color: ctx.accent }}>You</span>}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{person.designation || "—"}</p>
                    {!compact && person.department && <p className="text-[10px] text-muted-foreground/80 truncate">{person.department}</p>}
                </div>
                {ctx.editable && <Pencil className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100" />}
            </div>
            {!compact && reports.length > 0 && (
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-border">
                    <button onClick={(e) => { e.stopPropagation(); ctx.toggle(id); }} className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground">
                        {ctx.collapsed.has(id) ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        {reports.length} direct · {ctx.teamSize(id)} total
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); ctx.onFocus(id); }} title="Focus on this team" className="text-muted-foreground hover:text-foreground"><Crosshair className="h-3.5 w-3.5" /></button>
                </div>
            )}
        </motion.div>
    );
}

function Branch({ person, ctx }) {
    const id = String(person._id);
    const reports = ctx.childrenOf.get(id) || [];
    const branches = reports.filter((r) => ctx.childrenOf.has(String(r._id)));
    const leaves = reports.filter((r) => !ctx.childrenOf.has(String(r._id)));
    const open = !ctx.collapsed.has(id);
    // Leaves render as one stacked column, joined like another branch.
    const columns = [...branches.map((b) => ({ kind: "branch", p: b })), ...(leaves.length ? [{ kind: "leaves", list: leaves }] : [])];

    return (
        <div className="flex flex-col items-center">
            <PersonCard person={person} ctx={ctx} />
            <AnimatePresence initial={false}>
                {open && columns.length > 0 && (
                    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="flex flex-col items-center">
                        <div className="w-px h-5 bg-border" />
                        <div className="flex items-start">
                            {columns.map((c, i) => (
                                <div key={c.kind === "branch" ? c.p._id : "leaves"} className="relative flex flex-col items-center px-3">
                                    {columns.length > 1 && (
                                        <div className="absolute top-0 h-px bg-border" style={{ left: i === 0 ? "50%" : 0, right: i === columns.length - 1 ? "50%" : 0 }} />
                                    )}
                                    <div className="w-px h-5 bg-border" />
                                    {c.kind === "branch" ? (
                                        <Branch person={c.p} ctx={ctx} />
                                    ) : (
                                        <div className="flex flex-col gap-1.5 w-56 rounded-xl border border-border bg-card/60 p-1.5" data-node>
                                            {c.list.map((p) => <PersonCard key={p._id} person={p} ctx={ctx} compact />)}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
