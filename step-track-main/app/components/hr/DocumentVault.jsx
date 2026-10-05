"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { FileText, ImageIcon, UploadCloud, Eye, Download, BadgeCheck, Trash2, Plus, X, Sparkles, EyeOff } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, DeleteCall, toastApiError } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { SelectInput } from "@/app/onboarding/components/ui";
import {
    DOCUMENT_CATEGORIES, SELF_UPLOAD_CATEGORIES, fmtDate, fmtSize, expiryTone, fetchPrivateFile,
} from "@/app/hr/components/hrUtils";

/**
 * An employee's document vault: grouped cards, drag-and-drop upload,
 * expiry chips and HR verification. Files are fetched with the auth header —
 * nothing in the vault has a public URL.
 */
export default function DocumentVault({ employeeId, isHr, isSelf, compact = false }) {
    const user = useSelector((s) => s.user?.user);
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const [docs, setDocs] = useState(null);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(null);

    const load = useCallback(async () => {
        if (!user?.token || !employeeId) return;
        try {
            const r = await GetCall(`hr/employees/${employeeId}/documents`, null, user.token, { suppressErrorToast: true });
            setDocs(r?.data?.documents || []);
        } catch (err) {
            toastApiError(err, "Couldn't load documents");
            setDocs([]);
        }
    }, [user?.token, employeeId]);
    useEffect(() => { load(); }, [load]);

    const groups = useMemo(() => {
        const m = new Map();
        for (const d of docs || []) {
            if (!m.has(d.category)) m.set(d.category, []);
            m.get(d.category).push(d);
        }
        return DOCUMENT_CATEGORIES.filter((c) => m.has(c.value)).map((c) => ({ ...c, docs: m.get(c.value) }));
    }, [docs]);

    const verify = async (d, verified) => {
        try {
            const r = await PostCall(`hr/documents/${d._id}/verify`, { verified }, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Updated", color: "success" });
            load();
        } catch (err) { toastApiError(err, "Couldn't update"); }
    };
    const remove = async () => {
        try {
            await DeleteCall(`hr/documents/${confirmDelete._id}`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: "Document removed", color: "success" });
            setConfirmDelete(null);
            load();
        } catch (err) { toastApiError(err, "Couldn't remove"); }
    };

    const canUpload = isHr || isSelf;

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    {docs === null ? "Loading…" : `${docs.length} document${docs.length === 1 ? "" : "s"}`}
                    {isSelf && !isHr && " · Only you and HR can see these."}
                </p>
                {canUpload && (
                    <Button size="sm" onClick={() => setUploadOpen(true)} className="text-white" style={{ background: accent }}>
                        <Plus className="h-4 w-4 mr-1" /> Upload
                    </Button>
                )}
            </div>

            {docs === null ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
            ) : !docs.length ? (
                <button
                    type="button"
                    disabled={!canUpload}
                    onClick={() => setUploadOpen(true)}
                    className="w-full rounded-2xl border-2 border-dashed border-border py-12 text-center hover:bg-muted/40 transition-colors disabled:cursor-default"
                >
                    <UploadCloud className="h-9 w-9 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm font-medium text-foreground">No documents yet</p>
                    {canUpload && <p className="text-xs text-muted-foreground mt-1">Upload ID proofs, certificates and letters (PDF, JPG or PNG, up to 10 MB).</p>}
                </button>
            ) : (
                groups.map((g) => (
                    <section key={g.value} className="space-y-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.label} <span className="font-normal">· {g.docs.length}</span></h4>
                        <div className={`grid gap-3 sm:grid-cols-2 ${compact ? "" : "xl:grid-cols-3"}`}>
                            {g.docs.map((d) => (
                                <DocCard
                                    key={d._id}
                                    doc={d}
                                    accent={accent}
                                    isHr={isHr}
                                    canDelete={isHr || (isSelf && d.source === "upload" && !d.verified?.at && String(d.uploadedBy?._id || d.uploadedBy) === String(user?._id))}
                                    onOpen={() => fetchPrivateFile(`hr/documents/${d._id}/download`, user.token, { mode: "open" })}
                                    onDownload={() => fetchPrivateFile(`hr/documents/${d._id}/download`, user.token, { mode: "save", name: d.originalName })}
                                    onVerify={(v) => verify(d, v)}
                                    onDelete={() => setConfirmDelete(d)}
                                />
                            ))}
                        </div>
                    </section>
                ))
            )}

            <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} employeeId={employeeId} isHr={isHr} accent={accent} onDone={load} />

            <Dialog open={!!confirmDelete} onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Remove document?</DialogTitle>
                        <DialogDescription>&ldquo;{confirmDelete?.title}&rdquo; will be removed from the vault. HR keeps an audit copy.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirmDelete(null)}>Cancel</Button>
                        <Button variant="destructive" onClick={remove}>Remove</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function DocCard({ doc, accent, isHr, canDelete, onOpen, onDownload, onVerify, onDelete }) {
    const isPdf = doc.mimeType === "application/pdf";
    const Icon = isPdf ? FileText : ImageIcon;
    const exp = expiryTone(doc.expiresOn);
    const verified = !!doc.verified?.at;
    return (
        <div className="group rounded-xl border border-border bg-card p-3.5 flex gap-3 hover:shadow-sm transition-shadow">
            <button type="button" onClick={onOpen} className="h-11 w-11 rounded-lg flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent }} aria-label="Open">
                <Icon className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
                <button type="button" onClick={onOpen} className="text-sm font-medium text-foreground truncate block max-w-full text-left hover:underline">{doc.title}</button>
                <p className="text-[11px] text-muted-foreground truncate">
                    {fmtSize(doc.size)}{doc.issuedOn ? ` · issued ${fmtDate(doc.issuedOn)}` : ` · added ${fmtDate(doc.createdAt)}`}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    {verified && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"><BadgeCheck className="h-3 w-3" /> Verified</span>}
                    {!verified && doc.source === "upload" && <span className="rounded-full px-2 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground">Unverified</span>}
                    {doc.source === "generated" && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground"><Sparkles className="h-3 w-3" /> Issued by HR</span>}
                    {exp && <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${exp.cls}`}>{exp.label}</span>}
                    {isHr && doc.visibleToEmployee === false && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground"><EyeOff className="h-3 w-3" /> HR only</span>}
                </div>
            </div>
            <div className="flex flex-col gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                <IconBtn title="View" onClick={onOpen}><Eye className="h-3.5 w-3.5" /></IconBtn>
                <IconBtn title="Download" onClick={onDownload}><Download className="h-3.5 w-3.5" /></IconBtn>
                {isHr && doc.source === "upload" && (
                    <IconBtn title={verified ? "Mark unverified" : "Mark verified"} onClick={() => onVerify(!verified)}>
                        <BadgeCheck className={`h-3.5 w-3.5 ${verified ? "text-emerald-600 dark:text-emerald-400" : ""}`} />
                    </IconBtn>
                )}
                {canDelete && <IconBtn title="Remove" onClick={onDelete}><Trash2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" /></IconBtn>}
            </div>
        </div>
    );
}

const IconBtn = ({ title, onClick, children }) => (
    <button type="button" title={title} aria-label={title} onClick={onClick} className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground">
        {children}
    </button>
);

const ACCEPT = "application/pdf,image/png,image/jpeg";

function UploadDialog({ open, onOpenChange, employeeId, isHr, accent, onDone }) {
    const user = useSelector((s) => s.user?.user);
    const inputRef = useRef(null);
    const [files, setFiles] = useState([]);
    const [meta, setMeta] = useState({ category: "", title: "", issuedOn: "", expiresOn: "", visibleToEmployee: true });
    const [drag, setDrag] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) { setFiles([]); setMeta({ category: "", title: "", issuedOn: "", expiresOn: "", visibleToEmployee: true }); }
    }, [open]);

    const categories = DOCUMENT_CATEGORIES.filter((c) => isHr || SELF_UPLOAD_CATEGORIES.includes(c.value));

    const addFiles = (list) => {
        const picked = [...(list || [])].filter((f) => ACCEPT.split(",").includes(f.type));
        const tooBig = picked.filter((f) => f.size > 10 * 1024 * 1024);
        if (tooBig.length) addToast({ title: "Some files are over 10 MB", description: tooBig.map((f) => f.name).join(", "), color: "warning" });
        if (picked.length < (list?.length || 0)) addToast({ title: "Only PDF, JPG and PNG files are accepted", color: "warning" });
        setFiles((cur) => [...cur, ...picked.filter((f) => f.size <= 10 * 1024 * 1024)].slice(0, 5));
    };

    const submit = async () => {
        if (!files.length || !meta.category) return;
        const fd = new FormData();
        files.forEach((f) => fd.append("files", f));
        Object.entries(meta).forEach(([k, v]) => { if (v !== "" && v !== undefined) fd.append(k, String(v)); });
        if (files.length > 1) fd.delete("title"); // each file keeps its own name
        setBusy(true);
        try {
            const r = await PostCall(`hr/employees/${employeeId}/documents`, fd, user.token, { suppressErrorToast: true, timeout: 120000 });
            addToast({ title: r?.data?.message || "Uploaded", color: "success" });
            onOpenChange(false);
            onDone?.();
        } catch (err) {
            toastApiError(err, "Upload failed");
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Upload documents</DialogTitle>
                    <DialogDescription>PDF, JPG or PNG · up to 5 files · 10 MB each.</DialogDescription>
                </DialogHeader>

                <div
                    onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
                    onClick={() => inputRef.current?.click()}
                    className="rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors"
                    style={{ borderColor: drag ? accent : undefined, background: drag ? `color-mix(in srgb, ${accent} 8%, transparent)` : undefined }}
                >
                    <UploadCloud className="h-8 w-8 mx-auto mb-2" style={{ color: accent }} />
                    <p className="text-sm font-medium text-foreground">Drop files here or click to browse</p>
                    <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                </div>

                {files.length > 0 && (
                    <ul className="space-y-1.5">
                        {files.map((f, i) => (
                            <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm rounded-lg bg-muted/50 px-3 py-1.5">
                                <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                                <span className="truncate flex-1 text-foreground">{f.name}</span>
                                <span className="text-xs text-muted-foreground">{fmtSize(f.size)}</span>
                                <button type="button" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} aria-label="Remove"><X className="h-4 w-4 text-muted-foreground hover:text-foreground" /></button>
                            </li>
                        ))}
                    </ul>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-medium text-muted-foreground">Type *</span>
                        <SelectInput value={meta.category} onChange={(v) => setMeta((m) => ({ ...m, category: v }))} options={categories} placeholder="Choose a type…" className="h-10" />
                    </label>
                    {files.length <= 1 && (
                        <label className="space-y-1 sm:col-span-2">
                            <span className="text-xs font-medium text-muted-foreground">Title</span>
                            <Input value={meta.title} placeholder={files[0]?.name.replace(/\.[^.]+$/, "") || "e.g. PAN card"} onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))} />
                        </label>
                    )}
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Issued on</span>
                        <Input type="date" value={meta.issuedOn} onChange={(e) => setMeta((m) => ({ ...m, issuedOn: e.target.value }))} />
                    </label>
                    <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">Expires on</span>
                        <Input type="date" value={meta.expiresOn} onChange={(e) => setMeta((m) => ({ ...m, expiresOn: e.target.value }))} />
                    </label>
                    {isHr && (
                        <label className="flex items-center justify-between gap-3 sm:col-span-2 rounded-lg border border-border px-3 py-2">
                            <span className="text-sm text-foreground">Visible to the employee</span>
                            <Switch checked={meta.visibleToEmployee} onCheckedChange={(v) => setMeta((m) => ({ ...m, visibleToEmployee: v }))} />
                        </label>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={submit} disabled={busy || !files.length || !meta.category} className="text-white" style={{ background: accent }}>
                        {busy ? "Uploading…" : `Upload${files.length > 1 ? ` ${files.length} files` : ""}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

