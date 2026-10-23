"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import { Plus, ChevronRight, ArrowUp, ArrowDown, Archive, ArchiveRestore, Loader2, FolderPlus, Layers } from "lucide-react";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { CATEGORY_ICONS, CATEGORY_COLORS, CategoryIcon } from "./materialUtils";
import FieldTemplateEditor from "./FieldTemplateEditor";
import { orderedCategories } from "./ItemEditor";

const BLANK = { name: "", parentId: "", icon: "Layers", color: "#6366f1", description: "", fields: [] };

/** Categories & custom fields (Super Admin, Super Developer). */
export default function CategoryManager({ accent, onChanged }) {
    const user = useSelector((s) => s.user?.user);
    const [data, setData] = useState(null);
    const [showArchived, setShowArchived] = useState(false);
    const [sel, setSel] = useState(null); // id | "new"
    const [form, setForm] = useState(BLANK);
    const [inherited, setInherited] = useState([]);
    const [saving, setSaving] = useState(false);
    const [open, setOpen] = useState(new Set());
    const [dirty, setDirty] = useState(false);

    const load = async () => {
        try { const r = await GetCall("materials/categories", { archived: showArchived ? "1" : "" }, user?.token); setData(r.data); return r.data; } catch { setData({ tree: [], flat: [] }); return null; }
    };
    useEffect(() => { load(); }, [showArchived]); // eslint-disable-line react-hooks/exhaustive-deps

    const flat = data?.flat || [];
    const byId = useMemo(() => new Map(flat.map((c) => [String(c._id), c])), [flat]);
    const ordered = useMemo(() => orderedCategories(data?.tree || []), [data]);

    // Inherited fields = parent chain's fields.
    useEffect(() => {
        const pid = form.parentId;
        if (!pid) { setInherited([]); return; }
        GetCall(`materials/categories/${pid}/fields`, null, user?.token, { suppressErrorToast: true }).then((r) => setInherited(r.data?.fields || [])).catch(() => setInherited([]));
    }, [form.parentId, user?.token]);

    const pick = (id) => {
        if (dirty && !window.confirm("Discard unsaved changes to this category?")) return;
        setDirty(false);
        if (id === "new" || (typeof id === "object" && id?.parentId !== undefined)) {
            const parentId = typeof id === "object" ? id.parentId : "";
            const parent = parentId ? byId.get(parentId) : null;
            setSel("new");
            setForm({ ...BLANK, parentId, color: parent?.color || CATEGORY_COLORS[(data?.tree?.length || 0) % CATEGORY_COLORS.length], icon: parent?.icon || "Layers" });
            if (parentId) setOpen((o) => new Set([...o, parentId]));
            return;
        }
        const c = byId.get(String(id));
        if (!c) return;
        setSel(String(id));
        setForm({ name: c.name, parentId: c.parentId ? String(c.parentId) : "", icon: c.icon || "Layers", color: c.color || "#6366f1", description: c.description || "", fields: c.fields || [] });
    };
    const set = (patch) => { setDirty(true); setForm((f) => ({ ...f, ...patch })); };

    const save = async () => {
        if (!form.name.trim()) { addToast({ title: "Name needed", description: "Give the category a name.", color: "warning" }); return; }
        const badList = form.fields.find((f) => ["select", "multiselect"].includes(f.type) && !f.options?.length);
        if (badList) { addToast({ title: "Options needed", description: `“${badList.label || "A list field"}” needs at least one option.`, color: "warning" }); return; }
        if (form.fields.some((f) => !String(f.label || "").trim())) { addToast({ title: "Field name needed", description: "Every custom field needs a name.", color: "warning" }); return; }
        setSaving(true);
        try {
            const body = { ...form, parentId: form.parentId || null };
            const r = sel === "new" ? await PostCall("materials/categories", body, user?.token) : await PutCall(`materials/categories/${sel}`, body, user?.token);
            setDirty(false);
            addToast({ title: "Saved", description: r.data.category.name, color: "success", timeout: 2000 });
            await load();
            // Take the saved copy — new fields now have their permanent keys (renaming a label later keeps the key).
            const c = r.data.category;
            setSel(String(c._id));
            setForm({ name: c.name, parentId: c.parentId ? String(c.parentId) : "", icon: c.icon || "Layers", color: c.color || "#6366f1", description: c.description || "", fields: c.fields || [] });
            onChanged?.();
        } catch { /* toasted */ } finally { setSaving(false); }
    };

    const reorder = async (c, d) => {
        const sibs = flat.filter((x) => String(x.parentId || "") === String(c.parentId || "")).sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
        const i = sibs.findIndex((x) => String(x._id) === String(c._id));
        if (i + d < 0 || i + d >= sibs.length) return;
        [sibs[i], sibs[i + d]] = [sibs[i + d], sibs[i]];
        try { await PostCall("materials/categories/reorder", { order: sibs.map((x, j) => ({ id: x._id, order: j })) }, user?.token); await load(); onChanged?.(); } catch { /* toasted */ }
    };
    const archive = async (c, archived) => {
        try { await PostCall(`materials/categories/${c._id}/archive`, { archived }, user?.token); await load(); onChanged?.(); addToast({ title: archived ? "Archived" : "Restored", description: c.name, color: "success", timeout: 2000 }); } catch { /* toasted */ }
    };

    const Node = ({ n, depth }) => {
        const id = String(n._id);
        const kids = n.children || [];
        const isOpen = open.has(id);
        const active = sel === id;
        return (
            <li>
                <div className={`group flex items-center gap-1 rounded-lg pr-1 ${active ? "" : "hover:bg-muted/60"} ${n.archived ? "opacity-50" : ""}`} style={active ? { background: `color-mix(in srgb, ${accent} 12%, transparent)` } : undefined}>
                    <button onClick={() => setOpen((o) => { const s = new Set(o); s.has(id) ? s.delete(id) : s.add(id); return s; })} className={`flex h-8 w-6 items-center justify-center text-muted-foreground ${kids.length ? "" : "invisible"}`} style={{ marginLeft: depth * 14 }} aria-label="Toggle">
                        <ChevronRight className={`h-3.5 w-3.5 transition ${isOpen ? "rotate-90" : ""}`} />
                    </button>
                    <button onClick={() => pick(id)} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-sm">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md" style={{ background: `${n.color}22`, color: n.color }}><CategoryIcon name={n.icon} className="h-3.5 w-3.5" /></span>
                        <span className="truncate font-medium text-foreground">{n.name}</span>
                        {n.fields?.length > 0 && <span className="shrink-0 text-[10px] text-muted-foreground">{n.fields.length} field{n.fields.length === 1 ? "" : "s"}</span>}
                    </button>
                    <span className="text-[10px] tabular-nums text-muted-foreground">{n.count}</span>
                    <div className="flex opacity-0 transition group-hover:opacity-100">
                        {depth < 2 && !n.archived && <Mini onClick={() => pick({ parentId: id })} label="Add sub-category"><FolderPlus className="h-3.5 w-3.5" /></Mini>}
                        <Mini onClick={() => reorder(n, -1)} label="Move up"><ArrowUp className="h-3.5 w-3.5" /></Mini>
                        <Mini onClick={() => reorder(n, 1)} label="Move down"><ArrowDown className="h-3.5 w-3.5" /></Mini>
                        {n.archived ? <Mini onClick={() => archive(n, false)} label="Restore"><ArchiveRestore className="h-3.5 w-3.5" /></Mini> : <Mini onClick={() => archive(n, true)} label="Archive"><Archive className="h-3.5 w-3.5" /></Mini>}
                    </div>
                </div>
                {kids.length > 0 && isOpen && <ul>{kids.map((k) => <Node key={k._id} n={k} depth={depth + 1} />)}</ul>}
            </li>
        );
    };

    const parentOptions = ordered.filter((c) => c.depth < 2 && String(c._id) !== sel && !(c.path || []).map(String).includes(sel) && !c.archived);
    const editing = sel === "new" ? null : byId.get(sel);

    return (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
            <div className="rounded-2xl border border-border bg-card p-3">
                <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold text-foreground">Category tree</span>
                    <button onClick={() => pick("new")} className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-white" style={{ background: accent }}><Plus className="h-3.5 w-3.5" /> Category</button>
                </div>
                {!data ? <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-muted/50" />)}</div>
                    : !data.tree.length ? <p className="py-6 text-center text-sm text-muted-foreground">No categories yet — start with broad groups like Flooring, Ceilings, Walls.</p>
                        : <ul>{data.tree.map((n) => <Node key={n._id} n={n} depth={0} />)}</ul>}
                <label className="mt-3 flex items-center gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
                    <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="h-3.5 w-3.5" /> Show archived
                </label>
                <p className="mt-2 text-[11px] text-muted-foreground">Up to 3 levels, e.g. Flooring › Tiles › Porcelain. Sub-categories inherit their parent&apos;s fields.</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
                {!sel ? (
                    <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center">
                        <Layers className="mb-2 h-10 w-10 text-muted-foreground/50" />
                        <div className="text-sm font-semibold text-foreground">Pick a category to edit its details and fields</div>
                        <p className="mt-1 max-w-sm text-sm text-muted-foreground">Custom fields become the specification table on each material, and can be catalog filters.</p>
                    </div>
                ) : (
                    <div className="space-y-5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-semibold text-foreground">{sel === "new" ? (form.parentId ? `New sub-category of ${byId.get(form.parentId)?.name || ""}` : "New category") : `Edit ${editing?.name || ""}`}</h3>
                            {editing?.count > 0 && <span className="text-xs text-muted-foreground">{editing.count} material{editing.count === 1 ? "" : "s"}</span>}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-foreground">Name</label>
                                <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Tiles" autoFocus className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary/50" />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-foreground">Inside</label>
                                <select value={form.parentId} onChange={(e) => set({ parentId: e.target.value })} className="h-10 w-full rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-primary/50">
                                    <option value="">— Top level —</option>
                                    {parentOptions.map((c) => <option key={c._id} value={c._id}>{"   ".repeat(c.depth)}{c.depth ? "└ " : ""}{c.name}</option>)}
                                </select>
                            </div>
                            <div className="sm:col-span-2">
                                <label className="mb-1 block text-xs font-medium text-foreground">Description</label>
                                <input value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Optional — what belongs here" className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary/50" />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-foreground">Colour</label>
                                <div className="flex flex-wrap gap-1.5">
                                    {CATEGORY_COLORS.map((c) => <button key={c} type="button" onClick={() => set({ color: c })} className={`h-7 w-7 rounded-full ring-offset-2 ring-offset-background transition ${form.color === c ? "ring-2" : ""}`} style={{ background: c, "--tw-ring-color": c }} aria-label={`Colour ${c}`} />)}
                                </div>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-foreground">Icon</label>
                                <div className="flex max-h-[76px] flex-wrap gap-1 overflow-y-auto">
                                    {Object.keys(CATEGORY_ICONS).map((k) => (
                                        <button key={k} type="button" onClick={() => set({ icon: k })} title={k} className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${form.icon === k ? "" : "border-transparent hover:bg-muted"}`}
                                            style={form.icon === k ? { borderColor: form.color, background: `${form.color}1f`, color: form.color } : undefined}><CategoryIcon name={k} className="h-4 w-4" /></button>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div>
                            <div className="mb-2">
                                <h4 className="text-sm font-semibold text-foreground">Custom fields</h4>
                                <div className="text-xs text-muted-foreground">The specifications every material in this category has.</div>
                            </div>
                            <FieldTemplateEditor value={form.fields} onChange={(fields) => set({ fields })} inherited={inherited} accent={accent} />
                        </div>
                        <div className="flex justify-end gap-2 border-t border-border pt-3">
                            <button onClick={() => { setDirty(false); setSel(null); }} className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted">Cancel</button>
                            <button onClick={save} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg px-5 text-sm font-semibold text-white disabled:opacity-60" style={{ background: accent }}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}{sel === "new" ? "Create category" : "Save changes"}</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function Mini({ onClick, label, children }) {
    return <button type="button" onClick={onClick} title={label} aria-label={label} className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground">{children}</button>;
}
