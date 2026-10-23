"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { addToast } from "@heroui/toast";
import { Library, Plus, Search, Boxes, Layers, Tags, AlertTriangle, BarChart3, ExternalLink, Loader2, Package, Pencil, Link2, Check, X, ChevronLeft, ChevronRight, FileText, Image as ImageIcon } from "lucide-react";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import ItemEditor, { orderedCategories } from "@/app/components/materials/ItemEditor";
import CategoryManager from "@/app/components/materials/CategoryManager";
import MaterialUsageReport from "@/app/components/materials/MaterialUsageReport";
import { Cover } from "@/app/components/materials/MaterialCard";
import { STATUS_STYLE, fmtDate } from "@/app/components/materials/materialUtils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const TABS = [
    { k: "items", label: "Items", icon: Boxes },
    { k: "categories", label: "Categories & fields", icon: Layers },
    { k: "tags", label: "Tags", icon: Tags },
    { k: "untracked", label: "Untracked tags", icon: AlertTriangle },
    { k: "usage", label: "Usage", icon: BarChart3 },
];

export default function MaterialSettingsWrapper() {
    return <Suspense fallback={null}><MaterialSettings /></Suspense>;
}

/** Settings → Material Library (Super Admin, Super Developer). */
function MaterialSettings() {
    const user = useSelector((s) => s.user?.user);
    const isManager = ["Super", "Super Developer"].includes(user?.userRole);
    const router = useRouter();
    const pathname = usePathname();
    const sp = useSearchParams();
    const { currentColors } = useTheme();
    const p = currentColors?.primary || "217 91% 60%";
    const accent = `hsl(${p})`;
    const tab = TABS.some((t) => t.k === sp.get("tab")) ? sp.get("tab") : "items";
    const setTab = (k) => router.replace(`${pathname}?tab=${k}`, { scroll: false });

    const [tree, setTree] = useState([]);
    const [editor, setEditor] = useState(null); // { id } | { prefill }
    const [reloadKey, setReloadKey] = useState(0);
    const [untrackedCount, setUntrackedCount] = useState(null);

    const loadTree = useCallback(() => {
        if (!user?.token) return;
        GetCall("materials/categories", null, user.token, { suppressErrorToast: true }).then((r) => setTree(r.data?.tree || [])).catch(() => undefined);
    }, [user?.token]);
    useEffect(() => { loadTree(); }, [loadTree]);
    useEffect(() => {
        if (!user?.token || !isManager) return;
        GetCall("materials/admin/untracked", null, user.token, { suppressErrorToast: true }).then((r) => setUntrackedCount((r.data?.tags || []).length)).catch(() => undefined);
    }, [user?.token, isManager, reloadKey]);

    // Deep links: ?edit=<id> opens the editor, ?create=<tag> starts a new item from a tag.
    useEffect(() => {
        const edit = sp.get("edit"), create = sp.get("create");
        if (edit) setEditor({ id: edit });
        else if (create) setEditor({ prefill: { code: create, name: create } });
    }, [sp]);
    const closeEditor = () => {
        setEditor(null);
        if (sp.get("edit") || sp.get("create")) router.replace(`${pathname}?tab=${tab}`, { scroll: false });
    };

    if (user && !isManager) {
        return (
            <div className="mx-auto max-w-md p-6 text-center">
                <AlertTriangle className="mx-auto mb-2 h-9 w-9 text-amber-500" />
                <h1 className="text-lg font-semibold text-foreground">Super Admin and Super Developer only</h1>
                <p className="mt-1 text-sm text-muted-foreground">You can still browse the <Link href="/materials" className="text-primary hover:underline">Material Library</Link>.</p>
            </div>
        );
    }

    return (
        <div className="mx-auto w-full max-w-[1500px] space-y-4 p-3 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}><Library className="h-5 w-5" /></span>
                    <div>
                        <h1 className="text-xl font-bold text-foreground">Material Library</h1>
                        <div className="text-sm text-muted-foreground">Categories, custom fields, materials, files and @material tags</div>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Link href="/materials" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted"><ExternalLink className="h-4 w-4" /> Open catalog</Link>
                    <button onClick={() => setEditor({})} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-white" style={{ background: accent }}><Plus className="h-4 w-4" /> New material</button>
                </div>
            </div>

            <div className="flex gap-1 overflow-x-auto border-b border-border">
                {TABS.map((t) => (
                    <button key={t.k} onClick={() => setTab(t.k)} className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition ${tab === t.k ? "" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                        style={tab === t.k ? { borderColor: accent, color: accent } : undefined}>
                        <t.icon className="h-4 w-4" />{t.label}
                        {t.k === "untracked" && untrackedCount > 0 && <span className="rounded-full bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">{untrackedCount}</span>}
                    </button>
                ))}
            </div>

            {tab === "items" && <ItemsTab reload={reloadKey} tree={tree} accent={accent} onEdit={(id) => setEditor({ id })} onChanged={() => setReloadKey((k) => k + 1)} />}
            {tab === "categories" && <CategoryManager accent={accent} onChanged={loadTree} />}
            {tab === "tags" && <TagsTab />}
            {tab === "untracked" && <UntrackedTab reload={reloadKey} accent={accent} onCreate={(t) => setEditor({ prefill: { code: t, name: t } })} onChanged={() => setReloadKey((k) => k + 1)} />}
            {tab === "usage" && <MaterialUsageReport />}

            <ItemEditor open={!!editor} itemId={editor?.id || null} prefill={editor?.prefill} tree={tree} accent={accent} onClose={closeEditor}
                onSaved={() => setReloadKey((k) => k + 1)} />
        </div>
    );
}

// ── Items ────────────────────────────────────────────────────────────────
function ItemsTab({ tree, accent, onEdit, onChanged, reload }) {
    const user = useSelector((s) => s.user?.user);
    const cats = useMemo(() => orderedCategories(tree), [tree]);
    const catName = useMemo(() => new Map(cats.map((c) => [String(c._id), c.trail.join(" › ")])), [cats]);
    const [q, setQ] = useState("");
    const [qd, setQd] = useState("");
    const [category, setCategory] = useState("");
    const [status, setStatus] = useState("");
    const [page, setPage] = useState(1);
    const [res, setRes] = useState(null);
    const [sel, setSel] = useState(new Set());
    const [bulk, setBulk] = useState(null); // "category" | "tags" | "status"
    const [bulkVal, setBulkVal] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => { const t = setTimeout(() => { setQd(q); setPage(1); }, 250); return () => clearTimeout(t); }, [q]);
    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall("materials", { drafts: 1, q: qd, category, status, sort: qd ? "relevance" : "updated", page, limit: 48 }, user.token)
            .then((r) => setRes(r.data)).catch(() => setRes({ items: [], total: 0 }));
    }, [user?.token, qd, category, status, page, reload]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { load(); }, [load]);

    const items = res?.items || [];
    const allOn = items.length > 0 && items.every((i) => sel.has(i._id));
    const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const pages = Math.max(1, Math.ceil((res?.total || 0) / 48));

    const runBulk = async () => {
        if (!bulkVal) return;
        setBusy(true);
        try {
            const body = { ids: [...sel], ...(bulk === "category" ? { categoryId: bulkVal } : bulk === "tags" ? { addTags: bulkVal.split(",").map((t) => t.trim()).filter(Boolean) } : { status: bulkVal }) };
            const r = await PostCall("materials/items/bulk", body, user?.token);
            addToast({ title: "Updated", description: `${r.data.updated} material(s)`, color: "success", timeout: 2000 });
            setBulk(null); setBulkVal(""); setSel(new Set()); load(); onChanged?.();
        } catch { /* toasted */ } finally { setBusy(false); }
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, alias, tag…" className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-primary/50" />
                </div>
                <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-border bg-background px-2 text-sm text-foreground">
                    <option value="">All categories</option>
                    {cats.map((c) => <option key={c._id} value={c._id}>{"   ".repeat(c.depth)}{c.depth ? "└ " : ""}{c.name}</option>)}
                </select>
                <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-border bg-background px-2 text-sm text-foreground">
                    <option value="">Any status</option>
                    {Object.entries(STATUS_STYLE).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                </select>
            </div>

            {sel.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: `color-mix(in srgb, ${accent} 35%, transparent)`, background: `color-mix(in srgb, ${accent} 6%, transparent)` }}>
                    <span className="font-semibold text-foreground">{sel.size} selected</span>
                    {!bulk ? (
                        <>
                            <button onClick={() => setBulk("category")} className="rounded-md px-2 py-1 font-medium hover:bg-background" style={{ color: accent }}>Move to category</button>
                            <button onClick={() => setBulk("tags")} className="rounded-md px-2 py-1 font-medium hover:bg-background" style={{ color: accent }}>Add tags</button>
                            <button onClick={() => setBulk("status")} className="rounded-md px-2 py-1 font-medium hover:bg-background" style={{ color: accent }}>Set status</button>
                        </>
                    ) : (
                        <>
                            {bulk === "category" && <select value={bulkVal} onChange={(e) => setBulkVal(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-sm"><option value="">Choose…</option>{cats.filter((c) => !c.archived).map((c) => <option key={c._id} value={c._id}>{"   ".repeat(c.depth)}{c.name}</option>)}</select>}
                            {bulk === "tags" && <input value={bulkVal} onChange={(e) => setBulkVal(e.target.value)} placeholder="tag1, tag2" className="h-8 rounded-md border border-border bg-background px-2 text-sm" autoFocus />}
                            {bulk === "status" && <select value={bulkVal} onChange={(e) => setBulkVal(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-sm"><option value="">Choose…</option>{Object.entries(STATUS_STYLE).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select>}
                            <button onClick={runBulk} disabled={!bulkVal || busy} className="inline-flex h-8 items-center gap-1 rounded-md px-3 text-xs font-semibold text-white disabled:opacity-50" style={{ background: accent }}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Apply</button>
                            <button onClick={() => { setBulk(null); setBulkVal(""); }} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                        </>
                    )}
                    <button onClick={() => setSel(new Set())} className="ml-auto text-xs text-muted-foreground hover:text-foreground">Clear selection</button>
                </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                            <tr>
                                <th className="w-10"><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(items.map((i) => i._id)))} aria-label="Select all on this page" /></th>
                                <th>Material</th><th>Category</th><th>Status</th><th className="text-right">Files</th><th className="text-right">Used in</th><th>Updated</th><th />
                            </tr>
                        </thead>
                        <tbody>
                            {!res ? [...Array(6)].map((_, i) => <tr key={i}><td colSpan={8}><div className="h-9 animate-pulse rounded bg-muted/40" /></td></tr>)
                                : !items.length ? (
                                    <tr><td colSpan={8} className="py-14 text-center">
                                        <Package className="mx-auto mb-2 h-9 w-9 text-muted-foreground/50" />
                                        <div className="text-sm font-semibold text-foreground">{qd || category || status ? "No materials match" : "No materials yet"}</div>
                                        <div className="mt-1 text-xs text-muted-foreground">{qd || category || status ? "Try other filters." : "Add one with “New material”, or import the tags already used in tasks from “Untracked tags”."}</div>
                                    </td></tr>
                                ) : items.map((it) => {
                                    const st = STATUS_STYLE[it.status];
                                    const img = it.files.filter((f) => f.kind === "image").length, pdf = it.files.filter((f) => f.kind === "pdf").length;
                                    return (
                                        <tr key={it._id} className={`cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/30 ${sel.has(it._id) ? "bg-primary/5" : ""}`} onClick={() => onEdit(it._id)}>
                                            <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(it._id)} onChange={() => toggle(it._id)} aria-label={`Select ${it.code}`} /></td>
                                            <td>
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border"><Cover item={it} iconClass="h-4 w-4" /></div>
                                                    <div className="min-w-0">
                                                        <div className="max-w-[280px] truncate font-medium text-foreground">{it.name}</div>
                                                        <div className="font-mono text-[11px]" style={{ color: accent }}>{it.code}{it.aliases?.length ? <span className="text-muted-foreground"> · {it.aliases.join(", ")}</span> : null}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="max-w-[220px] truncate text-xs text-muted-foreground">{catName.get(String(it.categoryId)) || "Uncategorized"}</td>
                                            <td><span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.label}</span>{it.source === "imported" && <span className="ml-1 text-[10px] text-muted-foreground">imported</span>}</td>
                                            <td className="text-right text-xs text-muted-foreground"><span className="inline-flex items-center gap-2">{img > 0 && <span className="inline-flex items-center gap-0.5"><ImageIcon className="h-3.5 w-3.5" />{img}</span>}{pdf > 0 && <span className="inline-flex items-center gap-0.5"><FileText className="h-3.5 w-3.5" />{pdf}</span>}{!img && !pdf && "—"}</span></td>
                                            <td className="text-right tabular-nums text-muted-foreground">{it.usage?.tasks || 0}</td>
                                            <td className="text-xs text-muted-foreground">{fmtDate(it.updatedAt)}</td>
                                            <td className="text-right"><Pencil className="inline h-4 w-4 text-muted-foreground" /></td>
                                        </tr>
                                    );
                                })}
                        </tbody>
                    </table>
                </div>
            </div>
            {pages > 1 && (
                <div className="flex items-center justify-center gap-2">
                    <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="inline-flex h-8 items-center rounded-lg border border-border px-2 text-sm disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                    <span className="text-sm tabular-nums text-muted-foreground">Page {page} of {pages} · {res.total} materials</span>
                    <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="inline-flex h-8 items-center rounded-lg border border-border px-2 text-sm disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
                </div>
            )}
        </div>
    );
}

// ── Tags ─────────────────────────────────────────────────────────────────
function TagsTab() {
    const user = useSelector((s) => s.user?.user);
    const [tags, setTags] = useState(null);
    const [edit, setEdit] = useState(null);
    const [to, setTo] = useState("");
    const [q, setQ] = useState("");
    const load = useCallback(() => { GetCall("materials/tags", null, user?.token).then((r) => setTags(r.data?.tags || [])).catch(() => setTags([])); }, [user?.token]);
    useEffect(() => { load(); }, [load]);
    const rename = async () => {
        if (!to.trim() || to.trim() === edit) { setEdit(null); return; }
        const merging = tags.some((t) => t.tag.toLowerCase() === to.trim().toLowerCase() && t.tag !== edit);
        try {
            const r = await PostCall("materials/admin/rename-tag", { from: edit, to: to.trim() }, user?.token);
            addToast({ title: merging ? "Tags merged" : "Tag renamed", description: `${edit} → ${to.trim()} on ${r.data.updated} material(s)`, color: "success", timeout: 2500 });
            setEdit(null); load();
        } catch { /* toasted */ }
    };
    const shown = (tags || []).filter((t) => !q || t.tag.toLowerCase().includes(q.toLowerCase()));
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative max-w-xs flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a tag" className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none" /></div>
                <span className="text-xs text-muted-foreground">Rename a tag to an existing one to merge them.</span>
            </div>
            {!tags ? <div className="h-32 animate-pulse rounded-2xl bg-muted/40" /> : !tags.length ? <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No tags yet — add them on materials (e.g. Acoustic, Fire rated, Outdoor).</p> : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {shown.map((t) => (
                        <div key={t.tag} className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
                            {edit === t.tag ? (
                                <>
                                    <input value={to} onChange={(e) => setTo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") setEdit(null); }} autoFocus className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm" />
                                    <button onClick={rename} className="rounded p-1 text-emerald-600 hover:bg-muted" aria-label="Save"><Check className="h-4 w-4" /></button>
                                    <button onClick={() => setEdit(null)} className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Cancel"><X className="h-4 w-4" /></button>
                                </>
                            ) : (
                                <>
                                    <Link href={`/materials?tags=${encodeURIComponent(t.tag)}`} className="min-w-0 flex-1 truncate text-sm font-medium text-foreground hover:underline">#{t.tag}</Link>
                                    <span className="text-xs tabular-nums text-muted-foreground">{t.count}</span>
                                    <button onClick={() => { setEdit(t.tag); setTo(t.tag); }} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Rename ${t.tag}`}><Pencil className="h-3.5 w-3.5" /></button>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ── Untracked tags ───────────────────────────────────────────────────────
function UntrackedTab({ accent, onCreate, onChanged, reload }) {
    const user = useSelector((s) => s.user?.user);
    const [list, setList] = useState(null);
    const [sel, setSel] = useState(new Set());
    const [busy, setBusy] = useState(false);
    const [mapTag, setMapTag] = useState(null);
    const [confirmAll, setConfirmAll] = useState(false);
    const load = useCallback(() => { GetCall("materials/admin/untracked", null, user?.token).then((r) => setList(r.data?.tags || [])).catch(() => setList([])); }, [user?.token, reload]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { load(); }, [load]);

    const importTags = async (all) => {
        setBusy(true);
        try {
            const r = await PostCall("materials/admin/import-tags", all ? { all: true } : { tags: [...sel] }, user?.token, { timeout: 120000 });
            addToast({ title: `${r.data.created} draft material(s) created`, description: r.data.skipped?.length ? `Skipped: ${r.data.skipped.slice(0, 5).join(", ")}${r.data.skipped.length > 5 ? "…" : ""} (not valid codes)` : "Fill in their details and publish them from Items.", color: "success" });
            setSel(new Set()); setConfirmAll(false); load(); onChanged?.();
        } catch { /* toasted */ } finally { setBusy(false); }
    };

    return (
        <div className="space-y-3">
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
                <div className="font-semibold text-foreground">@material tags used in tasks that aren&apos;t in the library</div>
                <p className="mt-0.5 text-muted-foreground">Create a material for each, map it to an existing one (it becomes an alias, so old tasks count too), or import them all as drafts to fill in later.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                    {sel.size > 0 && <button onClick={() => importTags(false)} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-white disabled:opacity-60" style={{ background: accent }}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Import {sel.size} as drafts</button>}
                    {list?.length > 0 && <button onClick={() => setConfirmAll(true)} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-muted">Import all {list.length} as drafts</button>}
                </div>
            </div>
            {!list ? <div className="h-40 animate-pulse rounded-2xl bg-muted/40" /> : !list.length ? (
                <div className="rounded-2xl border border-border bg-card py-12 text-center"><Check className="mx-auto mb-2 h-9 w-9 text-emerald-500" /><div className="text-sm font-semibold text-foreground">Every @material tag in tasks is in the library</div></div>
            ) : (
                <div className="overflow-hidden rounded-2xl border border-border bg-card">
                    <table className="w-full text-sm">
                        <thead className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                            <tr><th className="w-10"><input type="checkbox" checked={list.filter((t) => t.valid).every((t) => sel.has(t.key))} onChange={(e) => setSel(e.target.checked ? new Set(list.filter((t) => t.valid).map((t) => t.key)) : new Set())} aria-label="Select all" /></th><th>Tag</th><th className="text-right">Tasks</th><th>Clients</th><th className="text-right">Actions</th></tr>
                        </thead>
                        <tbody>
                            {list.map((t) => (
                                <tr key={t.key} className="border-b border-border/60 last:border-0">
                                    <td><input type="checkbox" disabled={!t.valid} checked={sel.has(t.key)} onChange={() => setSel((s) => { const n = new Set(s); n.has(t.key) ? n.delete(t.key) : n.add(t.key); return n; })} aria-label={`Select ${t.tag}`} /></td>
                                    <td><span className="font-mono text-xs font-semibold text-foreground">{t.tag}</span>{!t.valid && <span className="ml-2 text-[10px] text-amber-600">has characters codes can&apos;t use — map it instead</span>}</td>
                                    <td className="text-right font-semibold tabular-nums text-foreground">{t.tasks}</td>
                                    <td className="max-w-[260px] truncate text-xs text-muted-foreground">{t.clients.join(", ")}</td>
                                    <td className="text-right">
                                        <div className="inline-flex gap-1">
                                            {t.valid && <button onClick={() => onCreate(t.tag)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold hover:bg-muted" style={{ color: accent }}><Plus className="h-3.5 w-3.5" /> Create item</button>}
                                            <button onClick={() => setMapTag(t)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-foreground hover:bg-muted"><Link2 className="h-3.5 w-3.5" /> Map to existing</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <MapDialog tag={mapTag} accent={accent} onClose={() => setMapTag(null)} onDone={() => { setMapTag(null); load(); onChanged?.(); }} />
            <Dialog open={confirmAll} onOpenChange={setConfirmAll}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Import all tags as drafts?</DialogTitle>
                        <DialogDescription>{list?.filter((t) => t.valid).length || 0} draft materials will be created (name = tag). Drafts are hidden from employees until you publish them. Tags with characters codes can&apos;t use are skipped.</DialogDescription>
                    </DialogHeader>
                    <div className="flex justify-end gap-2">
                        <button onClick={() => setConfirmAll(false)} className="h-10 rounded-lg border border-border px-4 text-sm">Cancel</button>
                        <button onClick={() => importTags(true)} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white" style={{ background: accent }}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Import</button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function MapDialog({ tag, accent, onClose, onDone }) {
    const user = useSelector((s) => s.user?.user);
    const [q, setQ] = useState("");
    const [opts, setOpts] = useState([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => { setQ(""); setOpts([]); }, [tag]);
    useEffect(() => {
        if (!tag) return;
        const t = setTimeout(() => {
            GetCall("materials", { q, drafts: 1, limit: 12 }, user?.token, { suppressErrorToast: true }).then((r) => setOpts(r.data?.items || [])).catch(() => setOpts([]));
        }, 200);
        return () => clearTimeout(t);
    }, [q, tag, user?.token]);
    const map = async (it) => {
        setBusy(true);
        try {
            await PostCall(`materials/${encodeURIComponent(it.code)}/aliases`, { alias: tag.tag }, user?.token);
            addToast({ title: "Mapped", description: `${tag.tag} now counts as ${it.code}.`, color: "success", timeout: 2500 });
            onDone();
        } catch { /* toasted */ } finally { setBusy(false); }
    };
    return (
        <Dialog open={!!tag} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Map <span className="font-mono">{tag?.tag}</span> to a material</DialogTitle>
                    <DialogDescription>The tag becomes an alias: tasks tagged with it count towards that material, and searching either finds both.</DialogDescription>
                </DialogHeader>
                <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the library…" autoFocus className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none" /></div>
                <div className="max-h-72 space-y-1 overflow-y-auto">
                    {opts.map((it) => (
                        <button key={it._id} onClick={() => map(it)} disabled={busy} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted disabled:opacity-50">
                            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-border"><Cover item={it} iconClass="h-4 w-4" /></div>
                            <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-foreground">{it.name}</div><div className="font-mono text-[11px]" style={{ color: accent }}>{it.code}</div></div>
                        </button>
                    ))}
                    {!opts.length && <p className="py-6 text-center text-sm text-muted-foreground">No materials found.</p>}
                </div>
            </DialogContent>
        </Dialog>
    );
}
