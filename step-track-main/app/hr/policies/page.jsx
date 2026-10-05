"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    ScrollText, Plus, ChevronLeft, Save, Megaphone, Archive, GitBranch, Users, BellRing, Download, CheckCircle2, Clock, Search,
} from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import { SelectInput, ChipGroup } from "@/app/onboarding/components/ui";
import RichTextEditor from "@/app/components/hr/RichTextEditor";
import HrShell, { useAccentColors } from "../components/HrShell";
import { fmtDate, personName, Avatar } from "../components/hrUtils";

const STATUS = {
    draft: "bg-muted text-muted-foreground",
    published: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    archived: "bg-muted text-muted-foreground",
};
const AUDIENCE = [
    { value: "all", label: "Everyone" },
    { value: "departments", label: "Departments" },
    { value: "roles", label: "Roles" },
    { value: "employees", label: "Specific people" },
];
const ROLES = ["Employee", "Admin", "Super", "Super Developer"];
const CATEGORIES = ["General", "Code of conduct", "Leave & attendance", "IT & security", "Travel & expenses", "Health & safety", "POSH", "Other"];
const EMPTY = { title: "", category: "General", summary: "", contentHtml: "", audience: { type: "all", values: [] }, requireAck: true, ackDueDays: 7, effectiveFrom: "" };

/** Policies: drafts → publish (versioned) → acknowledgement tracking. */
export default function HrPoliciesPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [list, setList] = useState(null);
    const [mode, setMode] = useState(null); // { kind: "edit"|"compliance", id? }

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/policies", null, user.token, { suppressErrorToast: true });
            setList(r?.data?.policies || []);
        } catch (err) { toastApiError(err, "Couldn't load policies"); setList([]); }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const back = useCallback(() => { setMode(null); load(); }, [load]);

    if (mode?.kind === "edit") return <PolicyEditor id={mode.id} onBack={back} onOpen={(id) => setMode({ kind: "edit", id })} />;
    if (mode?.kind === "compliance") return <Compliance id={mode.id} onBack={back} />;

    return (
        <HrShell
            title="Policies"
            subtitle="Publish company policies and track who has read and acknowledged them."
            actions={<Button onClick={() => setMode({ kind: "edit" })} className="text-white" style={{ background: accent }}><Plus className="h-4 w-4 mr-1.5" /> New policy</Button>}
        >
            {list === null ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
            ) : !list.length ? (
                <div className="rounded-2xl border border-border bg-card py-16 text-center">
                    <ScrollText className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm font-medium text-foreground">No policies yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Create your first policy — e.g. leave policy, code of conduct, IT usage.</p>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {list.map((p) => (
                        <div key={p._id} className="rounded-2xl border border-border bg-card p-4 flex flex-col gap-3">
                            <div className="flex items-start gap-3">
                                <span className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent }}><ScrollText className="h-5 w-5" /></span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-foreground truncate">{p.title}</p>
                                    <p className="text-[11px] text-muted-foreground">{p.category} · v{p.version}{p.publishedAt ? ` · ${fmtDate(p.publishedAt)}` : ""}</p>
                                </div>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${STATUS[p.status]}`}>{p.status}</span>
                            </div>
                            {p.summary && <p className="text-xs text-muted-foreground line-clamp-2">{p.summary}</p>}
                            {p.status === "published" && (
                                p.requireAck ? (
                                    <div>
                                        <div className="flex justify-between text-[11px] text-muted-foreground mb-1"><span>{p.acknowledged} of {p.recipients} acknowledged</span><span className="font-semibold text-foreground">{p.compliance ?? 0}%</span></div>
                                        <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full" style={{ width: `${p.compliance ?? 0}%`, background: p.compliance === 100 ? "#10b981" : accent }} /></div>
                                    </div>
                                ) : <p className="text-[11px] text-muted-foreground">Shared with {p.recipients} people · no acknowledgement needed</p>
                            )}
                            <div className="flex gap-2 mt-auto">
                                <Button size="sm" variant="outline" className="flex-1" onClick={() => setMode({ kind: "edit", id: p._id })}>{p.status === "draft" ? "Edit draft" : "View"}</Button>
                                {p.status === "published" && <Button size="sm" variant="outline" className="flex-1" onClick={() => setMode({ kind: "compliance", id: p._id })}><Users className="h-3.5 w-3.5 mr-1" /> Compliance</Button>}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </HrShell>
    );
}

/* ─── Editor / viewer ────────────────────────────────────────────── */

function PolicyEditor({ id, onBack, onOpen }) {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [p, setP] = useState(id ? null : EMPTY);
    const [meta, setMeta] = useState({ status: "draft", version: 1, history: [] });
    const [departments, setDepartments] = useState([]);
    const [busy, setBusy] = useState(null);
    const [confirmPublish, setConfirmPublish] = useState(false);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("hr/org-chart", null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setDepartments([...new Set((r?.data?.people || []).map((x) => x.department).filter(Boolean))].sort()))
            .catch(() => { });
        if (!id) return;
        GetCall(`hr/policies/${id}`, null, user.token, { suppressErrorToast: true })
            .then((r) => {
                const x = r?.data?.policy || {};
                setP({ ...EMPTY, ...x, effectiveFrom: x.effectiveFrom ? String(x.effectiveFrom).slice(0, 10) : "", audience: x.audience || EMPTY.audience });
                setMeta({ status: x.status, version: x.version, publishedAt: x.publishedAt, publishedBy: x.publishedBy, recipients: (x.recipientIds || []).length, history: r?.data?.history || [] });
            })
            .catch((err) => { toastApiError(err, "Couldn't load the policy"); onBack(); });
    }, [user?.token, id, onBack]);

    const readOnly = meta.status !== "draft";
    const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
    const setAud = (patch) => setP((x) => ({ ...x, audience: { ...x.audience, ...patch } }));

    const save = async () => {
        setBusy("save");
        try {
            const r = id ? await PutCall(`hr/policies/${id}`, p, user.token, { suppressErrorToast: true }) : await PostCall("hr/policies", p, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Saved", color: "success" });
            if (!id) onOpen(r?.data?.policy?._id);
            return r?.data?.policy?._id || id;
        } catch (err) { toastApiError(err, "Couldn't save"); return null; }
        finally { setBusy(null); }
    };

    const publish = async () => {
        setConfirmPublish(false);
        const savedId = await save();
        if (!savedId) return;
        setBusy("publish");
        try {
            const r = await PostCall(`hr/policies/${savedId}/publish`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Published", color: "success" });
            onBack();
        } catch (err) { toastApiError(err, "Couldn't publish"); }
        finally { setBusy(null); }
    };

    const newVersion = async () => {
        setBusy("version");
        try {
            const r = await PostCall(`hr/policies/${id}/new-version`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "New draft created", color: "success" });
            onOpen(r?.data?.policy?._id);
        } catch (err) { toastApiError(err, "Couldn't create a new version"); }
        finally { setBusy(null); }
    };

    const archive = async () => {
        setBusy("archive");
        try {
            await PostCall(`hr/policies/${id}/archive`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: "Policy archived", color: "success" });
            onBack();
        } catch (err) { toastApiError(err, "Couldn't archive"); }
        finally { setBusy(null); }
    };

    return (
        <HrShell
            title={id ? p?.title || "Policy" : "New policy"}
            subtitle={<button onClick={onBack} className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="h-4 w-4" /> All policies</button>}
            actions={p && (readOnly ? (
                <>
                    {meta.status === "published" && <Button variant="outline" onClick={archive} disabled={!!busy}><Archive className="h-4 w-4 mr-1.5" /> Archive</Button>}
                    <Button onClick={newVersion} disabled={!!busy} className="text-white" style={{ background: accent }}><GitBranch className="h-4 w-4 mr-1.5" /> New version</Button>
                </>
            ) : (
                <>
                    <Button variant="outline" onClick={save} disabled={!!busy || !p.title.trim()}><Save className="h-4 w-4 mr-1.5" /> {busy === "save" ? "Saving…" : "Save draft"}</Button>
                    <Button onClick={() => setConfirmPublish(true)} disabled={!!busy || !p.title.trim() || !p.contentHtml.replace(/<[^>]+>/g, "").trim()} className="text-white" style={{ background: accent }}><Megaphone className="h-4 w-4 mr-1.5" /> Publish</Button>
                </>
            ))}
        >
            {!p ? <Skeleton className="h-[70vh] rounded-2xl" /> : (
                <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
                    <section className="rounded-2xl border border-border bg-card p-5 space-y-4 min-w-0">
                        {readOnly && (
                            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                                Version {meta.version} was {meta.status} {fmtDate(meta.publishedAt)}{meta.publishedBy ? ` by ${personName(meta.publishedBy)}` : ""}. Published policies can&apos;t be edited — create a new version; everyone will be asked to acknowledge it again.
                            </p>
                        )}
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Title</span>
                            <Input value={p.title} disabled={readOnly} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Leave policy 2026" />
                        </label>
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Summary (shown in notifications)</span>
                            <Textarea rows={2} value={p.summary || ""} disabled={readOnly} onChange={(e) => set("summary", e.target.value)} placeholder="What changed and why it matters, in a sentence or two." />
                        </label>
                        {readOnly
                            ? <article className="policy-body rounded-xl border border-border p-5 text-sm text-foreground [&_h2]:text-lg [&_h2]:font-bold [&_h2]:my-2 [&_h3]:font-semibold [&_h3]:my-2 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6" dangerouslySetInnerHTML={{ __html: p.contentHtml }} />
                            : <RichTextEditor value={p.contentHtml} onChange={(v) => set("contentHtml", v)} minHeight={420} placeholder="Write the policy…" />}
                    </section>

                    <aside className="space-y-4">
                        <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
                            <label className="block space-y-1">
                                <span className="text-xs font-medium text-muted-foreground">Category</span>
                                <SelectInput value={p.category} onChange={(v) => set("category", v || "General")} options={CATEGORIES} className="h-10" />
                            </label>
                            <label className="block space-y-1">
                                <span className="text-xs font-medium text-muted-foreground">Effective from</span>
                                <Input type="date" value={p.effectiveFrom} disabled={readOnly} onChange={(e) => set("effectiveFrom", e.target.value)} />
                            </label>
                            <label className="flex items-center justify-between gap-3">
                                <span className="text-sm text-foreground">Require acknowledgement</span>
                                <Switch checked={!!p.requireAck} disabled={readOnly} onCheckedChange={(v) => set("requireAck", v)} />
                            </label>
                            {p.requireAck && (
                                <label className="flex items-center gap-2 text-sm text-foreground">Due within
                                    <Input type="number" min={1} max={90} className="w-20 h-9" value={p.ackDueDays} disabled={readOnly} onChange={(e) => set("ackDueDays", e.target.value)} /> days
                                </label>
                            )}
                        </section>

                        <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
                            <p className="text-sm font-semibold text-foreground">Who should read it</p>
                            <ChipGroup value={p.audience.type} onChange={(v) => !readOnly && setAud({ type: v || "all", values: [] })} options={AUDIENCE} />
                            {p.audience.type === "departments" && (
                                departments.length ? <ChipGroup multiple value={p.audience.values} onChange={(v) => !readOnly && setAud({ values: v })} options={departments} /> : <p className="text-xs text-muted-foreground">No departments found.</p>
                            )}
                            {p.audience.type === "roles" && <ChipGroup multiple value={p.audience.values} onChange={(v) => !readOnly && setAud({ values: v })} options={ROLES} />}
                            {p.audience.type === "employees" && <EmployeeCombobox multiple value={p.audience.values} onChange={(v) => setAud({ values: v })} disabled={readOnly} placeholder="Choose people…" />}
                            {readOnly && <p className="text-xs text-muted-foreground">Sent to {meta.recipients} people.</p>}
                        </section>

                        {meta.history.length > 1 && (
                            <section className="rounded-2xl border border-border bg-card p-4 space-y-2">
                                <p className="text-sm font-semibold text-foreground">Versions</p>
                                {meta.history.map((h) => (
                                    <button key={h._id} onClick={() => h._id !== id && onOpen(h._id)} className={`w-full flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${h._id === id ? "bg-muted" : "hover:bg-muted/50"}`}>
                                        <span className="text-foreground">v{h.version}</span>
                                        <span className="text-[11px] text-muted-foreground capitalize">{h.status}{h.publishedAt ? ` · ${fmtDate(h.publishedAt)}` : ""}</span>
                                    </button>
                                ))}
                            </section>
                        )}
                    </aside>
                </div>
            )}

            <Dialog open={confirmPublish} onOpenChange={setConfirmPublish}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Publish “{p?.title}”?</DialogTitle>
                        <DialogDescription>
                            Everyone in the audience gets an in-app notification and an email{p?.requireAck ? `, and must acknowledge it within ${p?.ackDueDays} days` : ""}. {meta.version > 1 ? "The previous version will be archived." : ""} Published policies can&apos;t be edited.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirmPublish(false)}>Cancel</Button>
                        <Button onClick={publish} className="text-white" style={{ background: accent }}>Publish & notify</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </HrShell>
    );
}

/* ─── Compliance ─────────────────────────────────────────────────── */

function Compliance({ id, onBack }) {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [data, setData] = useState(null);
    const [filter, setFilter] = useState("pending");
    const [q, setQ] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall(`hr/policies/${id}/compliance`, null, user.token, { suppressErrorToast: true })
            .then((r) => setData(r?.data))
            .catch((err) => { toastApiError(err, "Couldn't load"); onBack(); });
    }, [user?.token, id, onBack]);
    useEffect(() => { load(); }, [load]);

    const rows = useMemo(() => {
        const t = q.trim().toLowerCase();
        return (data?.rows || [])
            .filter((r) => filter === "all" || (filter === "pending" ? !r.acknowledgedAt : !!r.acknowledgedAt))
            .filter((r) => !t || `${personName(r.employee)} ${r.employee.department || ""}`.toLowerCase().includes(t));
    }, [data, filter, q]);

    const total = data?.rows?.length || 0;
    const done = (data?.rows || []).filter((r) => r.acknowledgedAt).length;
    const due = data?.policy?.publishedAt ? new Date(new Date(data.policy.publishedAt).getTime() + (data.policy.ackDueDays || 7) * 864e5) : null;

    const remind = async () => {
        setBusy(true);
        try {
            const r = await PostCall(`hr/policies/${id}/remind`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Reminders sent", color: "success" });
        } catch (err) { toastApiError(err, "Couldn't send reminders"); }
        finally { setBusy(false); }
    };

    const exportCsv = () => {
        const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        const lines = [["Employee", "Email", "Department", "Designation", "Acknowledged at"].map(esc).join(",")]
            .concat((data?.rows || []).map((r) => [personName(r.employee), r.employee.email, r.employee.department, r.employee.designation, r.acknowledgedAt ? new Date(r.acknowledgedAt).toLocaleString("en-IN") : "Pending"].map(esc).join(",")));
        const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${data?.policy?.title || "policy"} v${data?.policy?.version} - acknowledgements.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };

    return (
        <HrShell
            title={data ? `${data.policy.title} · v${data.policy.version}` : "Compliance"}
            subtitle={<button onClick={onBack} className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="h-4 w-4" /> All policies</button>}
            actions={data && (
                <>
                    <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4 mr-1.5" /> Export</Button>
                    <Button onClick={remind} disabled={busy || done === total} className="text-white" style={{ background: accent }}><BellRing className="h-4 w-4 mr-1.5" /> Remind pending ({total - done})</Button>
                </>
            )}
        >
            {!data ? <Skeleton className="h-96 rounded-2xl" /> : (
                <>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Stat label="Acknowledged" value={`${done} / ${total}`} sub={`${total ? Math.round((done / total) * 100) : 0}%`} />
                        <Stat label="Pending" value={total - done} sub={due ? `${due < new Date() ? "Was due" : "Due"} ${fmtDate(due)}` : ""} warn={due && due < new Date() && total - done > 0} />
                        <Stat label="Published" value={fmtDate(data.policy.publishedAt)} />
                    </div>
                    <section className="rounded-2xl border border-border bg-card overflow-hidden">
                        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-border">
                            {[["pending", "Pending"], ["done", "Acknowledged"], ["all", "Everyone"]].map(([k, l]) => (
                                <button key={k} onClick={() => setFilter(k)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${filter === k ? "text-white" : "text-muted-foreground hover:bg-muted"}`} style={filter === k ? { background: accent } : undefined}>{l}</button>
                            ))}
                            <div className="relative w-56 ml-auto">
                                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="pl-8 h-9" />
                            </div>
                        </div>
                        <ul className="divide-y divide-border max-h-[60vh] overflow-y-auto">
                            {rows.map((r) => (
                                <li key={r.employee._id} className="flex items-center gap-3 px-4 py-2.5">
                                    <Avatar person={r.employee} size={7} />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm text-foreground truncate">{personName(r.employee)}{r.employee.isDeleted && <span className="text-xs text-muted-foreground"> (left)</span>}</p>
                                        <p className="text-[11px] text-muted-foreground truncate">{r.employee.department || r.employee.designation || r.employee.email}</p>
                                    </div>
                                    {r.acknowledgedAt
                                        ? <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" /> {new Date(r.acknowledgedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                                        : <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5" /> Pending</span>}
                                </li>
                            ))}
                            {!rows.length && <li className="py-10 text-center text-sm text-muted-foreground">Nobody here.</li>}
                        </ul>
                    </section>
                </>
            )}
        </HrShell>
    );
}

const Stat = ({ label, value, sub, warn }) => (
    <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-bold text-foreground">{value}</p>
        {sub && <p className={`text-xs ${warn ? "text-red-600 dark:text-red-400 font-medium" : "text-muted-foreground"}`}>{sub}</p>}
    </div>
);
