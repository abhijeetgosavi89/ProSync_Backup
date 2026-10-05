"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useRouter, useSearchParams } from "next/navigation";
import { FileSignature, Plus, Save, Trash2, Eye, Inbox, History, LayoutTemplate, Lock, Check, X, FileText } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, PutCall, DeleteCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import { SelectInput } from "@/app/onboarding/components/ui";
import RichTextEditor from "@/app/components/hr/RichTextEditor";
import HrShell, { useAccentColors } from "../components/HrShell";
import IssueLetterDialog from "../components/IssueLetterDialog";
import { DOCUMENT_CATEGORIES, fmtDate, personName, Avatar, fetchPrivateFile } from "../components/hrUtils";

const VIEWS = [
    { key: "templates", label: "Templates", icon: LayoutTemplate },
    { key: "issued", label: "Issued letters", icon: History },
    { key: "requests", label: "Requests", icon: Inbox },
];

const STATUS = {
    issued: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    requested: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
    revoked: "bg-muted text-muted-foreground",
};

export default function LettersPageWrapper() {
    return <Suspense fallback={null}><LettersPage /></Suspense>;
}

/** Letter templates, issued-letter register and self-service requests. */
function LettersPage() {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const params = useSearchParams();
    const { accent, soft } = useAccentColors();
    const [view, setView] = useState(params?.get("tab") || "templates");
    const [issueOpen, setIssueOpen] = useState(false);
    const [pending, setPending] = useState(0);

    const switchView = (k) => { setView(k); router.replace(`?tab=${k}`, { scroll: false }); };

    const refreshPending = useCallback(() => {
        if (!user?.token) return;
        GetCall("hr/letters/issues", { status: "requested" }, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setPending((r?.data?.issues || []).length)).catch(() => { });
    }, [user?.token]);
    useEffect(() => { refreshPending(); }, [refreshPending]);

    return (
        <HrShell
            title="Letters"
            subtitle="Generate experience, relieving, address-proof and other letters as PDFs on your letterhead."
            actions={<Button onClick={() => setIssueOpen(true)} className="text-white" style={{ background: accent }}><FileSignature className="h-4 w-4 mr-1.5" /> Issue letter</Button>}
        >
            <div className="flex flex-wrap gap-2">
                {VIEWS.map((v) => {
                    const active = view === v.key;
                    return (
                        <button key={v.key} onClick={() => switchView(v.key)}
                            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium border transition-colors ${active ? "" : "border-border text-muted-foreground hover:text-foreground"}`}
                            style={active ? { background: soft, borderColor: accent, color: accent } : undefined}>
                            <v.icon className="h-4 w-4" /> {v.label}
                            {v.key === "requests" && pending > 0 && <span className="rounded-full px-1.5 text-[10px] font-bold text-white" style={{ background: accent }}>{pending}</span>}
                        </button>
                    );
                })}
            </div>

            {view === "templates" && <TemplatesView />}
            {view === "issued" && <IssuedView key={issueOpen ? "a" : "b"} />}
            {view === "requests" && <RequestsView onChanged={refreshPending} />}

            <IssueLetterDialog open={issueOpen} onOpenChange={setIssueOpen} onIssued={() => view === "issued" && switchView("issued")} />
        </HrShell>
    );
}

/* ─── Templates ─────────────────────────────────────────────────── */

function TemplatesView() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccentColors();
    const [templates, setTemplates] = useState(null);
    const [placeholders, setPlaceholders] = useState([]);
    const [selected, setSelected] = useState(null);
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [previewFor, setPreviewFor] = useState("");
    const [previewHtml, setPreviewHtml] = useState("");
    const [confirmDelete, setConfirmDelete] = useState(false);
    const editorRef = useRef(null);

    const load = useCallback(async (selectId) => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/letters/templates", null, user.token, { suppressErrorToast: true });
            const list = r?.data?.templates || [];
            setTemplates(list);
            setPlaceholders(r?.data?.placeholders || []);
            const pick = list.find((t) => t._id === selectId) || list[0];
            if (pick) select(pick);
        } catch (err) { toastApiError(err, "Couldn't load templates"); setTemplates([]); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const select = (t) => {
        setSelected(t?._id || "new");
        setDraft(t ? { name: t.name, subject: t.subject || "", bodyHtml: t.bodyHtml, documentCategory: t.documentCategory || "other", selfServiceRequestable: !!t.selfServiceRequestable, isSystem: t.isSystem } : { name: "", subject: "", bodyHtml: "<p>Dear {{employee.fullName}},</p><p></p>", documentCategory: "other", selfServiceRequestable: false });
        setPreviewHtml("");
    };

    const dirty = useMemo(() => {
        const t = templates?.find((x) => x._id === selected);
        if (!t) return selected === "new";
        return draft && (draft.name !== t.name || draft.bodyHtml !== t.bodyHtml || draft.documentCategory !== (t.documentCategory || "other") || draft.selfServiceRequestable !== !!t.selfServiceRequestable);
    }, [templates, selected, draft]);

    const save = async () => {
        setSaving(true);
        try {
            const r = selected === "new"
                ? await PostCall("hr/letters/templates", draft, user.token, { suppressErrorToast: true })
                : await PutCall(`hr/letters/templates/${selected}`, draft, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Saved", color: "success" });
            load(r?.data?.template?._id);
        } catch (err) { toastApiError(err, "Couldn't save"); }
        finally { setSaving(false); }
    };

    const remove = async () => {
        try {
            await DeleteCall(`hr/letters/templates/${selected}`, {}, user.token, { suppressErrorToast: true });
            addToast({ title: "Template deleted", color: "success" });
            setConfirmDelete(false);
            load();
        } catch (err) { toastApiError(err, "Couldn't delete"); }
    };

    const preview = async () => {
        try {
            const r = await PostCall("hr/letters/preview", { bodyHtml: draft.bodyHtml, employeeId: previewFor }, user.token, { suppressErrorToast: true });
            setPreviewHtml(r?.data?.html || "");
        } catch (err) { toastApiError(err, "Couldn't render the preview"); }
    };

    if (templates === null) return <Skeleton className="h-[60vh] rounded-2xl" />;

    return (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
            <aside className="rounded-2xl border border-border bg-card p-2 h-fit space-y-1">
                {templates.map((t) => {
                    const active = selected === t._id;
                    return (
                        <button key={t._id} onClick={() => select(t)} className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors ${active ? "" : "hover:bg-muted"}`} style={active ? { background: soft } : undefined}>
                            <FileText className="h-4 w-4 shrink-0" style={{ color: active ? accent : undefined }} />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-foreground truncate">{t.name}</span>
                                <span className="block text-[11px] text-muted-foreground">{t.isSystem ? "Built-in" : "Custom"}{t.selfServiceRequestable ? " · employees can request" : ""}</span>
                            </span>
                            {t.isSystem && <Lock className="h-3 w-3 text-muted-foreground" />}
                        </button>
                    );
                })}
                <button onClick={() => select(null)} className={`w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium border border-dashed border-border ${selected === "new" ? "" : "text-muted-foreground hover:text-foreground"}`} style={selected === "new" ? { color: accent, borderColor: accent } : undefined}>
                    <Plus className="h-4 w-4" /> New template
                </button>
            </aside>

            {draft && (
                <section className="rounded-2xl border border-border bg-card p-5 space-y-4 min-w-0">
                    <div className="grid gap-3 md:grid-cols-[1fr_220px]">
                        <label className="space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Template name</span>
                            <Input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="e.g. Salary certificate" />
                        </label>
                        <label className="space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Save issued PDFs as</span>
                            <SelectInput value={draft.documentCategory} onChange={(v) => setDraft((d) => ({ ...d, documentCategory: v || "other" }))} options={DOCUMENT_CATEGORIES} className="h-10" />
                        </label>
                    </div>
                    <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                        <span>
                            <span className="block text-sm text-foreground">Employees can request this letter</span>
                            <span className="block text-[11px] text-muted-foreground">Shows on their profile; HR approves before it&apos;s generated.</span>
                        </span>
                        <Switch checked={draft.selfServiceRequestable} onCheckedChange={(v) => setDraft((d) => ({ ...d, selfServiceRequestable: v }))} />
                    </label>

                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1.5">Insert a placeholder — it&apos;s filled with the employee&apos;s details when the letter is issued</p>
                        <div className="flex flex-wrap gap-1.5">
                            {placeholders.map((p) => (
                                <button key={p.key} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editorRef.current?.insert(`{{${p.key}}}`)}
                                    className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:border-foreground/30" title={`{{${p.key}}}`}>
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <RichTextEditor ref={editorRef} value={draft.bodyHtml} onChange={(v) => setDraft((d) => ({ ...d, bodyHtml: v }))} />
                    <p className="text-[11px] text-muted-foreground">The letterhead (logo, company address), reference number, date and signature block are added automatically from <a href="/hr/settings" className="underline">HR settings</a>.</p>

                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                        <div className="w-64"><EmployeeCombobox value={previewFor} onChange={setPreviewFor} placeholder="Preview with employee…" /></div>
                        <Button variant="outline" onClick={preview} disabled={!previewFor}><Eye className="h-4 w-4 mr-1.5" /> Preview</Button>
                        <div className="ml-auto flex gap-2">
                            {selected !== "new" && !draft.isSystem && <Button variant="ghost" onClick={() => setConfirmDelete(true)} className="text-red-600 dark:text-red-400"><Trash2 className="h-4 w-4 mr-1.5" /> Delete</Button>}
                            <Button onClick={save} disabled={saving || !dirty} className="text-white" style={{ background: accent }}><Save className="h-4 w-4 mr-1.5" /> {saving ? "Saving…" : selected === "new" ? "Create template" : "Save changes"}</Button>
                        </div>
                    </div>
                    {previewHtml && (
                        <div className="rounded-xl border border-border overflow-hidden">
                            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-muted/40">
                                <span className="text-xs font-medium text-muted-foreground">Preview (not saved or issued)</span>
                                <button onClick={() => setPreviewHtml("")} aria-label="Close preview"><X className="h-4 w-4 text-muted-foreground" /></button>
                            </div>
                            <iframe title="Preview" srcDoc={previewHtml} sandbox="" className="w-full h-[70vh] bg-white" />
                        </div>
                    )}
                </section>
            )}

            <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Delete template?</DialogTitle>
                        <DialogDescription>Letters already issued from it stay in employees&apos; vaults.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={remove}>Delete</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

/* ─── Issued register ───────────────────────────────────────────── */

function IssuedView() {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [issues, setIssues] = useState(null);
    const [employeeId, setEmployeeId] = useState("");

    useEffect(() => {
        if (!user?.token) return;
        setIssues(null);
        GetCall("hr/letters/issues", { status: "issued", employeeId: employeeId || undefined }, user.token, { suppressErrorToast: true })
            .then((r) => setIssues(r?.data?.issues || []))
            .catch((err) => { toastApiError(err, "Couldn't load"); setIssues([]); });
    }, [user?.token, employeeId]);

    return (
        <section className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
                <div className="w-72"><EmployeeCombobox value={employeeId} onChange={setEmployeeId} placeholder="All employees" /></div>
                <span className="text-sm text-muted-foreground">{issues ? `${issues.length} letter(s)` : ""}</span>
            </div>
            {issues === null ? <div className="p-4 space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : !issues.length ? (
                <p className="py-14 text-center text-sm text-muted-foreground">No letters issued yet.</p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead><tr className="border-b border-border text-muted-foreground"><th className="text-left font-medium px-4 py-2">Reference</th><th className="text-left font-medium px-4 py-2">Employee</th><th className="text-left font-medium px-4 py-2">Letter</th><th className="text-left font-medium px-4 py-2">Issued</th><th className="px-4 py-2" /></tr></thead>
                        <tbody>
                            {issues.map((i) => (
                                <tr key={i._id} className="border-b border-border last:border-0 hover:bg-muted/40">
                                    <td className="px-4 py-2.5 font-mono text-xs text-foreground">{i.refNo}</td>
                                    <td className="px-4 py-2.5"><span className="flex items-center gap-2"><Avatar person={i.employeeId} size={6} /> <span className="text-foreground">{personName(i.employeeId)}</span></span></td>
                                    <td className="px-4 py-2.5 text-foreground">{i.templateId?.name || "—"}</td>
                                    <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">{fmtDate(i.issuedAt)} · {personName(i.issuedBy)}{i.emailedAt ? " · emailed" : ""}</td>
                                    <td className="px-4 py-2.5 text-right">{i.documentId && <button onClick={() => fetchPrivateFile(`hr/documents/${i.documentId}/download`, user.token)} className="text-xs font-medium hover:underline" style={{ color: accent }}>Open PDF</button>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

/* ─── Requests ──────────────────────────────────────────────────── */

function RequestsView({ onChanged }) {
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [issues, setIssues] = useState(null);
    const [status, setStatus] = useState("requested");
    const [deciding, setDeciding] = useState(null); // { issue, approve }
    const [note, setNote] = useState("");
    const [email, setEmail] = useState(true);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        if (!user?.token) return;
        setIssues(null);
        GetCall("hr/letters/issues", { status }, user.token, { suppressErrorToast: true })
            .then((r) => setIssues((r?.data?.issues || []).filter((i) => status !== "all" || i.requestedBy)))
            .catch((err) => { toastApiError(err, "Couldn't load"); setIssues([]); });
    }, [user?.token, status]);
    useEffect(() => { load(); }, [load]);

    const decide = async () => {
        setBusy(true);
        try {
            const r = await PostCall(`hr/letters/requests/${deciding.issue._id}/decide`, { approve: deciding.approve, note, email }, user.token, { suppressErrorToast: true, timeout: 120000 });
            addToast({ title: r?.data?.message || "Done", color: "success" });
            setDeciding(null);
            setNote("");
            load();
            onChanged?.();
        } catch (err) { toastApiError(err, "Couldn't update the request"); }
        finally { setBusy(false); }
    };

    return (
        <section className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="flex gap-1 px-4 py-3 border-b border-border">
                {[["requested", "Pending"], ["all", "All requests"]].map(([k, l]) => (
                    <button key={k} onClick={() => setStatus(k)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${status === k ? "text-white" : "text-muted-foreground hover:bg-muted"}`} style={status === k ? { background: accent } : undefined}>{l}</button>
                ))}
            </div>
            {issues === null ? <div className="p-4 space-y-2">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14" />)}</div> : !issues.length ? (
                <div className="py-14 text-center"><Inbox className="h-9 w-9 mx-auto text-muted-foreground mb-2" /><p className="text-sm text-muted-foreground">No {status === "requested" ? "pending " : ""}requests.</p></div>
            ) : (
                <ul className="divide-y divide-border">
                    {issues.map((i) => (
                        <li key={i._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                            <Avatar person={i.employeeId} />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-foreground">{personName(i.employeeId)} <span className="font-normal text-muted-foreground">requested</span> {i.templateId?.name}</p>
                                <p className="text-xs text-muted-foreground">{fmtDate(i.createdAt)}{i.requestNote ? ` · “${i.requestNote}”` : ""}{i.decisionNote ? ` · HR: ${i.decisionNote}` : ""}</p>
                            </div>
                            {i.status === "requested" ? (
                                <div className="flex gap-2">
                                    <Button size="sm" variant="outline" onClick={() => { setDeciding({ issue: i, approve: false }); setNote(""); }}><X className="h-4 w-4 mr-1" /> Decline</Button>
                                    <Button size="sm" onClick={() => { setDeciding({ issue: i, approve: true }); setEmail(true); }} className="text-white" style={{ background: accent }}><Check className="h-4 w-4 mr-1" /> Approve & issue</Button>
                                </div>
                            ) : <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${STATUS[i.status]}`}>{i.status}</span>}
                        </li>
                    ))}
                </ul>
            )}

            <Dialog open={!!deciding} onOpenChange={(o) => { if (!o) setDeciding(null); }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{deciding?.approve ? "Issue this letter?" : "Decline request?"}</DialogTitle>
                        <DialogDescription>
                            {deciding?.approve
                                ? `A ${deciding?.issue.templateId?.name?.toLowerCase()} for ${personName(deciding?.issue.employeeId)} will be generated and saved to their documents.`
                                : "The employee will be notified with your note."}
                        </DialogDescription>
                    </DialogHeader>
                    {deciding?.approve ? (
                        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                            <span className="text-sm text-foreground">Email the PDF to the employee</span>
                            <Switch checked={email} onCheckedChange={setEmail} />
                        </label>
                    ) : (
                        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason (optional)" rows={3} />
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeciding(null)}>Cancel</Button>
                        <Button onClick={decide} disabled={busy} variant={deciding?.approve ? "default" : "destructive"} className={deciding?.approve ? "text-white" : ""} style={deciding?.approve ? { background: accent } : undefined}>
                            {busy ? "Working…" : deciding?.approve ? "Issue letter" : "Decline"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}
