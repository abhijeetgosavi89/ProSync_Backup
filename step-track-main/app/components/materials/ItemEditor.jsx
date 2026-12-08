"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import { Check, Loader2, AlertCircle, UploadCloud, Star, Trash2, ArrowLeft, ArrowRight, FileText, X, ExternalLink } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { GetCall, PostCall, PutCall, PatchCall, DeleteCall } from "@/app/assets/apicall";
import { fileSrc, fmtBytes, imageMeta, pdfMeta, kindOf, LIMITS, STATUS_STYLE, MaterialImg } from "./materialUtils";
import MaterialCard from "./MaterialCard";

const CODE_RE = /^[A-Za-z0-9_\-.]{1,60}$/;
const EMPTY = { name: "", code: "", aliases: "", categoryId: "", status: "active", manufacturer: "", tags: [], description: "", fields: {} };

/** Categories in tree order with depth — for the category picker. */
export function orderedCategories(tree = []) {
    const out = [];
    const walk = (nodes, depth, trail) => (nodes || []).forEach((n) => { out.push({ ...n, depth, trail: [...trail, n.name] }); walk(n.children, depth + 1, [...trail, n.name]); });
    walk(tree, 0, []);
    return out;
}

/**
 * Create / edit a material (Super Admin, Super Developer).
 * `itemId` null = new; `prefill` seeds a new item (e.g. from an untracked tag).
 */
export default function ItemEditor({ open, itemId, prefill, tree, accent, onClose, onSaved }) {
    const user = useSelector((s) => s.user?.user);
    const [id, setId] = useState(itemId || null);
    const [form, setForm] = useState(EMPTY);
    const [item, setItem] = useState(null); // saved copy (files, links)
    const [defs, setDefs] = useState([]);
    const [errors, setErrors] = useState({});
    const [codeState, setCodeState] = useState(null); // null | checking | ok | {msg}
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(false);
    const [allTags, setAllTags] = useState([]);
    const [queue, setQueue] = useState([]); // files picked before the first save
    const [uploads, setUploads] = useState([]); // {key,name,progress,error}
    const [delFile, setDelFile] = useState(null);
    const dirty = useRef(false);
    const cats = useMemo(() => orderedCategories(tree), [tree]);

    // Load
    useEffect(() => {
        if (!open) return;
        setId(itemId || null); setErrors({}); setCodeState(null); setQueue([]); setUploads([]); dirty.current = false;
        GetCall("materials/tags", null, user?.token, { suppressErrorToast: true }).then((r) => setAllTags((r.data?.tags || []).map((t) => t.tag))).catch(() => undefined);
        if (!itemId) { setItem(null); setForm({ ...EMPTY, ...(prefill || {}) }); return; }
        setLoading(true);
        GetCall(`materials/${itemId}`, null, user?.token)
            .then((r) => {
                const it = r.data.item;
                setItem(it);
                setForm({ name: it.name, code: it.code, aliases: (it.aliases || []).join(", "), categoryId: it.categoryId ? String(it.categoryId) : "", status: it.status, manufacturer: it.manufacturer || "", tags: it.tags || [], description: it.description || "", fields: it.fields || {} });
                setDefs(r.data.fields || []);
            })
            .catch(() => onClose?.())
            .finally(() => setLoading(false));
    }, [open, itemId]); // eslint-disable-line react-hooks/exhaustive-deps

    // Category → its effective fields
    useEffect(() => {
        if (!open) return;
        if (!form.categoryId) { setDefs([]); return; }
        GetCall(`materials/categories/${form.categoryId}/fields`, null, user?.token, { suppressErrorToast: true }).then((r) => setDefs(r.data?.fields || [])).catch(() => setDefs([]));
    }, [form.categoryId, open, user?.token]);

    // Live "already used" check for the code
    useEffect(() => {
        if (!open) return;
        const c = form.code.trim().replace(/^@material\s*/i, "");
        if (!c) { setCodeState(null); return; }
        if (!CODE_RE.test(c)) { setCodeState({ msg: "Letters, numbers, - _ and . only — no spaces." }); return; }
        if (item && c.toLowerCase() === item.code.toLowerCase()) { setCodeState("ok"); return; }
        setCodeState("checking");
        const t = setTimeout(() => {
            GetCall("materials/admin/code-available", { code: c, except: id || "" }, user?.token, { suppressErrorToast: true })
                .then((r) => setCodeState(r.data?.ok ? "ok" : { msg: r.data?.message || "Already used." })).catch(() => setCodeState(null));
        }, 350);
        return () => clearTimeout(t);
    }, [form.code, open]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = (patch) => { dirty.current = true; setForm((f) => ({ ...f, ...patch })); };
    const setField = (k, v) => { dirty.current = true; setForm((f) => ({ ...f, fields: { ...f.fields, [k]: v } })); setErrors((e) => ({ ...e, [`fields.${k}`]: undefined })); };

    const upload = useCallback(async (targetId, files) => {
        for (const file of files) {
            const kind = kindOf(file);
            const key = `${file.name}-${file.size}-${Math.random()}`;
            if (!kind) { addToast({ title: "Not uploaded", description: `${file.name}: only images (JPG, PNG, WebP, GIF) and PDFs.`, color: "warning" }); continue; }
            if (file.size > LIMITS[kind]) { addToast({ title: "Too large", description: `${file.name}: ${kind === "pdf" ? "PDFs up to 50 MB" : "images up to 15 MB"}.`, color: "warning" }); continue; }
            setUploads((u) => [...u, { key, name: file.name, progress: 0 }]);
            try {
                const meta = kind === "image" ? await imageMeta(file) : await pdfMeta(file);
                const fd = new FormData();
                fd.append("name", file.name);
                if (meta.width) { fd.append("width", String(meta.width)); fd.append("height", String(meta.height)); }
                if (meta.pages) fd.append("pages", String(meta.pages));
                fd.append("file", file);
                if (meta.thumb) fd.append("thumb", meta.thumb, "thumb.webp");
                const r = await PostCall(`materials/items/${targetId}/files`, fd, user?.token, {
                    timeout: 10 * 60 * 1000,
                    onUploadProgress: (e) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, progress: e.total ? Math.round((e.loaded / e.total) * 100) : 50 } : x))),
                });
                setItem(r.data.item);
                setUploads((u) => u.filter((x) => x.key !== key));
            } catch {
                setUploads((u) => u.map((x) => (x.key === key ? { ...x, error: true } : x)));
            }
        }
        onSaved?.();
    }, [user?.token, onSaved]);

    const save = async (statusOverride) => {
        const errs = {};
        if (!form.name.trim()) errs.name = "Give the material a name.";
        if (!form.code.trim()) errs.code = "Enter the code people tag with @material.";
        if (codeState && typeof codeState === "object") errs.code = codeState.msg;
        const status = statusOverride || form.status;
        if (status !== "draft") for (const d of defs) { const v = form.fields?.[d.key]; if (d.required && (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length))) errs[`fields.${d.key}`] = `${d.label} is required.`; }
        setErrors(errs);
        if (Object.keys(errs).length) { addToast({ title: "Check the highlighted fields", description: Object.values(errs)[0], color: "warning" }); return; }
        setSaving(true);
        try {
            const body = { ...form, status, categoryId: form.categoryId || null, aliases: form.aliases.split(",").map((a) => a.trim()).filter(Boolean) };
            const r = id ? await PutCall(`materials/items/${id}`, body, user?.token, { suppressErrorToast: true }) : await PostCall("materials/items", body, user?.token, { suppressErrorToast: true });
            const saved = r.data.item;
            setItem(saved); setId(saved._id); set({ status }); dirty.current = false;
            addToast({ title: id ? "Saved" : "Material added", description: `${saved.code} · ${saved.name}`, color: "success", timeout: 2500 });
            onSaved?.(saved);
            if (queue.length) { const q = queue; setQueue([]); upload(saved._id, q); }
        } catch (e) {
            const d = e?.response?.data || {};
            const fe = { ...(d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [`fields.${k}`, v])) : {}), ...(d.field ? { [d.field]: d.message } : {}) };
            setErrors(fe);
            addToast({ title: "Couldn't save", description: d.message || "Please try again.", color: "danger" });
        } finally { setSaving(false); }
    };

    const patchFile = async (fileId, patch) => {
        try { const r = await PatchCall(`materials/items/${id}/files/${fileId}`, patch, user?.token); setItem(r.data.item); onSaved?.(); } catch { /* toasted */ }
    };
    const moveFile = (fileId, d) => {
        const ids = item.files.map((f) => f._id);
        const i = ids.indexOf(fileId);
        if (i + d < 0 || i + d >= ids.length) return;
        [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
        setItem({ ...item, files: ids.map((x) => item.files.find((f) => f._id === x)) });
        patchFile(fileId, { order: ids });
    };
    const removeFile = async () => {
        const f = delFile; setDelFile(null);
        try { const r = await DeleteCall(`materials/items/${id}/files/${f._id}`, {}, user?.token); setItem(r.data.item); onSaved?.(); } catch { /* toasted */ }
    };

    const onPick = (list) => {
        const files = [...(list || [])];
        if (!files.length) return;
        if (id) upload(id, files); else { setQueue((q) => [...q, ...files]); addToast({ title: "Files ready", description: "They'll upload when you save the material.", color: "primary", timeout: 2500 }); }
    };

    const close = () => { if (dirty.current && !window.confirm("Discard your unsaved changes?")) return; onClose?.(); };
    const preview = { ...(item || {}), ...form, _id: id || "new", code: form.code || "CODE", name: form.name || "Material name", fields: form.fields, files: item?.files || [], cover: item?.cover || null, usage: item?.usage };
    const catName = cats.find((c) => String(c._id) === String(form.categoryId))?.name;
    const tagSuggestions = allTags.filter((t) => !form.tags.some((x) => x.toLowerCase() === t.toLowerCase()));

    return (
        <Sheet open={open} onOpenChange={(o) => { if (!o) close(); }}>
            <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-5xl" onInteractOutside={(e) => { if (dirty.current) e.preventDefault(); }}>
                <div className="border-b border-border px-5 py-3.5 pr-12">
                    <SheetTitle className="text-lg">{id ? `Edit ${item?.code || "material"}` : "New material"}</SheetTitle>
                    <SheetDescription className="text-xs">The code is the <span className="font-mono">@material</span> tag people use in task comments.</SheetDescription>
                </div>
                {loading ? <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : (
                    <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1fr_300px] lg:overflow-hidden">
                        <div className="space-y-6 p-5 lg:overflow-y-auto">
                            {/* Basics */}
                            <section className="grid gap-3 sm:grid-cols-2">
                                <Field label="Name" error={errors.name} className="sm:col-span-2">
                                    <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Acoustic wall panel 300" className={inputCls(errors.name)} autoFocus={!id} />
                                </Field>
                                <Field label="Code (@material tag)" error={errors.code || (typeof codeState === "object" && codeState?.msg)}
                                    right={codeState === "checking" ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : codeState === "ok" ? <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600"><Check className="h-3.5 w-3.5" /> Available</span> : null}>
                                    <div className="relative">
                                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">@material</span>
                                        <input value={form.code} onChange={(e) => set({ code: e.target.value.replace(/\s+/g, "") })} placeholder="AP300" className={`${inputCls(errors.code || typeof codeState === "object")} pl-[78px] font-mono`} />
                                    </div>
                                </Field>
                                <Field label="Also tagged as (aliases)" hint="Old or alternate tags, comma separated — they point here.">
                                    <input value={form.aliases} onChange={(e) => set({ aliases: e.target.value })} placeholder="AP-300, AP300X" className={`${inputCls()} font-mono`} />
                                </Field>
                                <Field label="Category">
                                    <select value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })} className={inputCls()}>
                                        <option value="">Uncategorized</option>
                                        {cats.map((c) => <option key={c._id} value={c._id} disabled={c.archived}>{"   ".repeat(c.depth)}{c.depth ? "└ " : ""}{c.name}</option>)}
                                    </select>
                                </Field>
                                <Field label="Status">
                                    <div className="flex gap-1 rounded-lg border border-border p-0.5">
                                        {Object.entries(STATUS_STYLE).map(([k, s]) => (
                                            <button key={k} type="button" onClick={() => set({ status: k })} className={`h-8 flex-1 rounded-md text-xs font-medium transition ${form.status === k ? `border ${s.cls}` : "text-muted-foreground hover:bg-muted"}`}>{s.label}</button>
                                        ))}
                                    </div>
                                </Field>
                                <Field label="Manufacturer / brand">
                                    <input value={form.manufacturer} onChange={(e) => set({ manufacturer: e.target.value })} placeholder="e.g. Armstrong" className={inputCls()} />
                                </Field>
                                <Field label="Tags" className="sm:col-span-2">
                                    <TagInput value={form.tags} onChange={(tags) => set({ tags })} suggestions={tagSuggestions} />
                                </Field>
                                <Field label="Description" className="sm:col-span-2">
                                    <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} rows={4} placeholder="What it is, where it's used, notes for the team…" className={`${inputCls()} h-auto py-2`} />
                                </Field>
                            </section>

                            {/* Custom fields */}
                            <section>
                                <h3 className="mb-2 text-sm font-semibold text-foreground">Specifications {catName && <span className="font-normal text-muted-foreground">· {catName}</span>}</h3>
                                {!defs.length ? (
                                    <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">{form.categoryId ? "This category has no custom fields yet — add them under Categories & fields." : "Choose a category to fill in its specifications."}</p>
                                ) : (
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        {defs.map((d) => <SpecInput key={d.key} def={d} value={form.fields?.[d.key]} error={errors[`fields.${d.key}`]} onChange={(v) => setField(d.key, v)} accent={accent} />)}
                                    </div>
                                )}
                            </section>

                            {/* Files */}
                            <section>
                                <h3 className="mb-2 text-sm font-semibold text-foreground">Images & documents</h3>
                                <DropZone onFiles={onPick} accent={accent} />
                                {queue.length > 0 && <div className="mt-2 text-xs text-muted-foreground">{queue.length} file(s) will upload after you save: {queue.map((f) => f.name).join(", ")}</div>}
                                {uploads.map((u) => (
                                    <div key={u.key} className="mt-2 flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm">
                                        <span className="min-w-0 flex-1 truncate text-foreground">{u.name}</span>
                                        {u.error ? <span className="text-xs text-red-600">Failed</span> : <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted"><div className="h-full transition-all" style={{ width: `${u.progress}%`, background: accent }} /></div>}
                                        {u.error && <button onClick={() => setUploads((x) => x.filter((y) => y.key !== u.key))} className="text-muted-foreground" aria-label="Dismiss"><X className="h-4 w-4" /></button>}
                                    </div>
                                ))}
                                {item?.files?.length > 0 && (
                                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                                        {item.files.map((f, i) => (
                                            <li key={f._id} className="flex gap-2.5 rounded-xl border border-border bg-card p-2">
                                                <a href={fileSrc(f.url)} target="_blank" rel="noreferrer" className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-white" title="Open">
                                                    {f.thumb ? <MaterialImg rel={f.thumb} alt="" className={`h-full w-full ${f.kind === "pdf" ? "object-contain" : "object-cover"}`} /> : <FileText className="m-auto mt-4 h-7 w-7 text-red-500" />}
                                                    {f.kind === "pdf" && <span className="absolute bottom-0 left-0 right-0 bg-red-600 text-center text-[9px] font-bold leading-4 text-white">PDF</span>}
                                                </a>
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-xs font-medium text-foreground" title={f.name}>{f.name}</div>
                                                    <div className="text-[10px] text-muted-foreground">{[f.pages && `${f.pages} pages`, f.width && `${f.width}×${f.height}`, fmtBytes(f.size)].filter(Boolean).join(" · ")}</div>
                                                    <input defaultValue={f.caption} placeholder="Add a caption…" onBlur={(e) => { if (e.target.value !== (f.caption || "")) patchFile(f._id, { caption: e.target.value }); }}
                                                        className="mt-1 h-7 w-full rounded-md border border-transparent bg-muted/40 px-2 text-xs outline-none focus:border-border focus:bg-background" />
                                                    <div className="mt-1 flex items-center gap-0.5">
                                                        {f.kind === "image" && (
                                                            <button onClick={() => !f.isCover && patchFile(f._id, { isCover: true })} title={f.isCover ? "Cover image" : "Make cover image"} className={`rounded p-1 ${f.isCover ? "text-amber-500" : "text-muted-foreground hover:text-amber-500"}`}><Star className="h-3.5 w-3.5" fill={f.isCover ? "currentColor" : "none"} /></button>
                                                        )}
                                                        <button onClick={() => moveFile(f._id, -1)} disabled={i === 0} title="Move earlier" className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowLeft className="h-3.5 w-3.5" /></button>
                                                        <button onClick={() => moveFile(f._id, 1)} disabled={i === item.files.length - 1} title="Move later" className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowRight className="h-3.5 w-3.5" /></button>
                                                        <button onClick={() => setDelFile(f)} title="Delete file" className="ml-auto rounded p-1 text-muted-foreground hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                                                    </div>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>
                        </div>

                        {/* Preview */}
                        <aside className="border-t border-border bg-muted/20 p-5 lg:overflow-y-auto lg:border-l lg:border-t-0">
                            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Card preview</div>
                            <div className="pointer-events-none max-w-[260px]">
                                <MaterialCard item={preview} accent={accent} categoryName={catName} cardFields={defs.filter((d) => d.showOnCard)} />
                            </div>
                            <p className="mt-3 text-xs text-muted-foreground">This is how employees see it in the catalog. Mark up to 3 fields “Show on card” in the category to list them here.</p>
                            {id && item?.code && <a href={`/materials/${encodeURIComponent(item.code)}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: accent }}>Open the item page <ExternalLink className="h-3 w-3" /></a>}
                        </aside>
                    </div>
                )}
                <div className="flex items-center gap-2 border-t border-border bg-background px-5 py-3">
                    {Object.keys(errors).filter((k) => errors[k]).length > 0 && <span className="inline-flex items-center gap-1 text-xs text-red-600"><AlertCircle className="h-3.5 w-3.5" /> Fix the highlighted fields</span>}
                    <div className="ml-auto flex gap-2">
                        <button onClick={close} className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted">Close</button>
                        {form.status !== "draft" && <button onClick={() => save("draft")} disabled={saving} className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50">Save as draft</button>}
                        <button onClick={() => save(form.status === "draft" ? "active" : undefined)} disabled={saving || codeState === "checking"} className="inline-flex h-10 items-center gap-2 rounded-lg px-5 text-sm font-semibold text-white disabled:opacity-60" style={{ background: accent }}>
                            {saving && <Loader2 className="h-4 w-4 animate-spin" />}{form.status === "draft" ? "Publish" : id ? "Save changes" : "Add material"}
                        </button>
                    </div>
                </div>
                <ConfirmDialog isOpen={!!delFile} onClose={() => setDelFile(null)} onConfirm={removeFile} title="Delete this file?" description={`“${delFile?.name}” will be removed from ${item?.code}. This can't be undone.`} confirmText="Delete" />
            </SheetContent>
        </Sheet>
    );
}

const inputCls = (err) => `h-10 w-full rounded-lg border bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-primary/20 ${err ? "border-red-500" : "border-border focus:border-primary/50"}`;

function Field({ label, hint, error, right, className = "", children }) {
    return (
        <div className={className}>
            <div className="mb-1 flex items-center justify-between gap-2"><label className="text-xs font-medium text-foreground">{label}</label>{right}</div>
            {children}
            {error ? <div className="mt-1 text-[11px] text-red-600">{error}</div> : hint ? <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div> : null}
        </div>
    );
}

function SpecInput({ def, value, onChange, error, accent }) {
    const label = <>{def.label}{def.required && <span className="text-red-500"> *</span>}</>;
    if (def.type === "boolean") {
        return (
            <Field label={label} error={error}>
                <div className="flex gap-1 rounded-lg border border-border p-0.5">
                    {[["", "—"], [true, "Yes"], [false, "No"]].map(([v, l]) => (
                        <button key={l} type="button" onClick={() => onChange(v === "" ? undefined : v)} className={`h-8 flex-1 rounded-md text-xs font-medium ${value === v || (v === "" && (value === undefined || value === null)) ? "text-white" : "text-muted-foreground hover:bg-muted"}`}
                            style={value === v || (v === "" && (value === undefined || value === null)) ? { background: accent } : undefined}>{l}</button>
                    ))}
                </div>
            </Field>
        );
    }
    if (def.type === "select") {
        return (
            <Field label={label} error={error}>
                <select value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} className={inputCls(error)}>
                    <option value="">—</option>
                    {(def.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
            </Field>
        );
    }
    if (def.type === "multiselect") {
        const arr = Array.isArray(value) ? value : [];
        return (
            <Field label={label} error={error} className="sm:col-span-2">
                <div className="flex flex-wrap gap-1.5">
                    {(def.options || []).map((o) => {
                        const on = arr.includes(o);
                        return <button key={o} type="button" onClick={() => onChange(on ? arr.filter((x) => x !== o) : [...arr, o])} className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${on ? "border-transparent text-white" : "border-border text-foreground hover:bg-muted"}`} style={on ? { background: accent } : undefined}>{o}</button>;
                    })}
                </div>
            </Field>
        );
    }
    const type = def.type === "number" ? "number" : def.type === "date" ? "date" : def.type === "url" ? "url" : "text";
    return (
        <Field label={label} error={error}>
            <div className="relative">
                <input type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)} placeholder={def.type === "url" ? "https://…" : ""} step="any"
                    className={`${inputCls(error)} ${def.unit ? "pr-12" : ""}`} />
                {def.unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{def.unit}</span>}
            </div>
        </Field>
    );
}

function TagInput({ value, onChange, suggestions }) {
    const [t, setT] = useState("");
    const [focus, setFocus] = useState(false);
    const add = (raw) => {
        const vals = String(raw).split(",").map((x) => x.trim().replace(/^#/, "")).filter(Boolean);
        const next = [...value];
        for (const v of vals) if (!next.some((x) => x.toLowerCase() === v.toLowerCase())) next.push(v.slice(0, 40));
        onChange(next.slice(0, 30));
        setT("");
    };
    const sugg = suggestions.filter((s) => !t || s.toLowerCase().includes(t.toLowerCase())).slice(0, 8);
    return (
        <div className="relative">
            <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1.5 focus-within:border-primary/50">
                {value.map((x) => <span key={x} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs text-foreground">#{x}<button type="button" onClick={() => onChange(value.filter((y) => y !== x))} className="text-muted-foreground hover:text-red-600" aria-label={`Remove ${x}`}>×</button></span>)}
                <input value={t} onChange={(e) => setT(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
                    onKeyDown={(e) => { if ((e.key === "Enter" || e.key === ",") && t.trim()) { e.preventDefault(); add(t); } if (e.key === "Backspace" && !t && value.length) onChange(value.slice(0, -1)); }}
                    placeholder={value.length ? "" : "Acoustic, Fire rated… (Enter to add)"} className="h-7 min-w-[120px] flex-1 bg-transparent text-sm outline-none" />
            </div>
            {focus && sugg.length > 0 && (
                <div className="absolute z-20 mt-1 w-full rounded-lg border border-border bg-popover p-1 shadow-lg">
                    {sugg.map((s) => <button key={s} type="button" onMouseDown={(e) => { e.preventDefault(); add(s); }} className="block w-full rounded px-2 py-1.5 text-left text-sm text-foreground hover:bg-muted">#{s}</button>)}
                </div>
            )}
        </div>
    );
}

function DropZone({ onFiles, accent }) {
    const [over, setOver] = useState(false);
    const ref = useRef(null);
    return (
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
            onClick={() => ref.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") ref.current?.click(); }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${over ? "" : "border-border hover:bg-muted/40"}`}
            style={over ? { borderColor: accent, background: `color-mix(in srgb, ${accent} 6%, transparent)` } : undefined}>
            <UploadCloud className="mb-1.5 h-7 w-7" style={{ color: accent }} />
            <div className="text-sm font-medium text-foreground">Drop images or PDFs here, or click to choose</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">JPG, PNG, WebP, GIF up to 15 MB · PDF up to 50 MB · several at once</div>
            <input ref={ref} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        </div>
    );
}
