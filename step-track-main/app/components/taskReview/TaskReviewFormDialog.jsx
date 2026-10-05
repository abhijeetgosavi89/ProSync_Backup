"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { ClipboardCheck, CheckCircle2, AlertTriangle, Lock, History, Pencil, X } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PutCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import ReviewFormBody from "./ReviewFormBody";
// HeroUI Modal (not Radix Dialog): this opens on top of the HeroUI task editor, and HeroUI
// modals nest with a shared focus scope — a Radix dialog there would lose keyboard focus.
import { Modal, ModalContent } from "@heroui/react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Task Review Form — "2nd QC – Rework Cause Verification".
 *
 * modes:
 *   fill      — collected while marking a task Completed; `onSubmit(form)` hands the
 *               payload to the caller, which sends it with PUT /task (server validates again).
 *   view      — read-only, with revision history; override accounts get "Edit".
 */

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const draftKey = (taskId) => `taskReview:draft:${taskId}`;

export const emptyForm = () => ({ answers: {}, causes: {}, noRework: false, remarks: "", firstQcIds: [] });

/** Client-side mirror of the server rules — the server re-validates everything. */
export function validateReviewForm(form, template) {
    const errors = {};
    for (const p of template?.points || []) {
        const a = form.answers[p.key] || {};
        if (!["yes", "no", "na"].includes(a.answer)) errors[`answers.${p.key}`] = "Choose Yes, No or N/A.";
    }
    const picked = Object.entries(form.causes).filter(([, c]) => c?.checked);
    let total = 0;
    if (!form.noRework) {
        if (!picked.length) errors.causes = "Select at least one rework cause, or tick “No rework”.";
        for (const [key, c] of picked) {
            const pct = Number(c.percent);
            if (!Number.isFinite(pct) || pct <= 0 || pct > 100) errors[`causes.${key}`] = "Enter 1–100%.";
            else total += pct;
            if (key === "other" && !String(c.otherText || "").trim()) errors[`causes.${key}`] = "Describe the other cause.";
        }
        total = Math.round(total * 100) / 100;
        if (picked.length && !errors.causes && Math.abs(total - 100) > 0.01) errors.causes = `Rework causes must total 100% (currently ${total}%).`;
    }
    const answered = (template?.points || []).filter((p) => form.answers[p.key]?.answer).length;
    return { errors, total: form.noRework ? 0 : total, answered };
}

/** Scroll to the first missing field (ids set in ReviewFormBody). */
export function scrollToFirstError(errors) {
    const first = Object.keys(errors || {})[0];
    if (!first || typeof document === "undefined") return;
    const id = first === "causes" ? "review-causes" : first === "remarks" ? "review-remarks" : `review-${first}`;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** Form state → API payload. */
export function toPayload(form) {
    return {
        answers: form.answers,
        causes: form.noRework ? [] : Object.entries(form.causes).filter(([, c]) => c?.checked).map(([key, c]) => ({ key, percent: Number(c.percent), remarks: c.remarks || "", otherText: c.otherText || "" })),
        noRework: !!form.noRework,
        remarks: form.remarks,
        firstQcIds: form.firstQcIds,
    };
}

export const fromSaved = (saved) => ({
    answers: Object.fromEntries((saved?.answers || []).map((a) => [a.key, { answer: a.answer, comment: a.comment || "" }])),
    causes: Object.fromEntries((saved?.causes || []).map((c) => [c.key, { checked: true, percent: c.percent, remarks: c.remarks || "", otherText: c.otherText || "" }])),
    noRework: !!saved?.noRework,
    remarks: saved?.remarks || "",
    firstQcIds: (saved?.header?.firstQc || []).map((p) => String(p._id)),
});

export default function TaskReviewFormDialog({ open, onOpenChange, taskId, mode: initialMode = "fill", onSubmit, submitting = false, serverErrors = null, onSaved }) {
    const mode = initialMode;
    const user = useSelector((s) => s.user?.user);
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;

    const [info, setInfo] = useState(null);
    const [form, setForm] = useState(emptyForm());
    const [touched, setTouched] = useState(false);
    const [editing, setEditing] = useState(false); // override edit inside view mode
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!open || !taskId || !user?.token) return;
        setInfo(null);
        try {
            const r = await GetCall(`task/${taskId}/review-form`, null, user.token, { suppressErrorToast: true });
            const d = r?.data || {};
            setInfo(d);
            if (mode === "view" && d.active) setForm(fromSaved(d.active));
            else {
                let draft = null;
                try { draft = JSON.parse(localStorage.getItem(draftKey(taskId)) || "null"); } catch { /* ignore */ }
                setForm(draft || { ...emptyForm(), firstQcIds: (d.header?.firstQc || []).map((p) => String(p._id)) });
            }
        } catch (err) {
            addToast({ title: "Couldn't load the review form", description: err?.response?.data?.message, color: "danger" });
            onOpenChange(false);
        }
    }, [open, taskId, user?.token, mode, onOpenChange]);

    useEffect(() => { load(); setTouched(false); setEditing(false); setReason(""); }, [load]);

    const readOnly = mode === "view" && !editing;
    // Keep a local draft while filling, so an accidental close doesn't lose work.
    useEffect(() => {
        if (!open || readOnly || !taskId || !touched) return;
        const t = setTimeout(() => { try { localStorage.setItem(draftKey(taskId), JSON.stringify(form)); } catch { /* quota */ } }, 400);
        return () => clearTimeout(t);
    }, [form, open, readOnly, taskId, touched]);

    const template = info?.template;
    const v = useMemo(() => validateReviewForm(form, template), [form, template]);
    const errors = { ...(touched ? v.errors : {}), ...(serverErrors || {}) };
    const valid = Object.keys(v.errors).length === 0;

    const set = (fn) => { setTouched(true); setForm((f) => fn(f)); };

    const clearDraft = () => { try { localStorage.removeItem(draftKey(taskId)); } catch { /* ignore */ } };

    const submit = async () => {
        setTouched(true);
        if (!valid) { addToast({ title: "Please complete the review form", description: Object.values(v.errors)[0], color: "warning" }); scrollToFirstError(v.errors); return; }
        const payload = toPayload(form);
        if (mode === "fill") {
            const ok = await onSubmit?.(payload);
            if (ok !== false) clearDraft();
            return;
        }
        setBusy(true);
        try {
            if (!reason.trim()) { addToast({ title: "Give a reason for the change", color: "warning" }); setBusy(false); return; }
            await PutCall(`task/${taskId}/review-form/${info.active._id}`, { form: payload, reason }, user.token, { suppressErrorToast: true });
            addToast({ title: "Review form updated", description: "The change is recorded in its history.", color: "success" });
            clearDraft();
            onSaved?.();
            setEditing(false);
            load();
        } catch (err) {
            const d = err?.response?.data;
            addToast({ title: d?.message || "Couldn't save", description: d?.fields ? Object.values(d.fields)[0] : undefined, color: "danger" });
        } finally { setBusy(false); }
    };

    const active = info?.active;

    return (
        <Modal
            isOpen={open}
            onOpenChange={(o) => { if (!submitting && !busy) onOpenChange(o); }}
            size="5xl"
            scrollBehavior="inside"
            isDismissable={!submitting && !busy}
            isKeyboardDismissDisabled={submitting || busy}
            classNames={{ base: "max-h-[92vh] bg-card text-foreground", body: "p-0" }}
        >
            <ModalContent className="p-0 gap-0 overflow-y-auto">
                {/* Header */}
                <div className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur px-6 py-4">
                    <div className="space-y-1">
                        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-foreground">
                            <ClipboardCheck className="h-5 w-5" style={{ color: accent }} />
                            {template?.title || "2nd QC – Rework Cause Verification"}
                            {info && (
                                <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${info.required ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-muted text-muted-foreground"}`}>
                                    {info.required ? "Required for this client" : "Optional"}
                                </span>
                            )}
                            {readOnly && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"><Lock className="h-3 w-3" /> Submitted · read-only</span>}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            {mode === "fill" ? "Complete this review to mark the task Completed. It can't be changed afterwards." : readOnly ? "Submitted review for this task." : "Fill in the review for this task."}
                        </p>
                    </div>
                </div>

                {!info ? (
                    <div className="p-6 space-y-3"><Skeleton className="h-24" /><Skeleton className="h-64" /><Skeleton className="h-40" /></div>
                ) : mode === "view" && !active ? (
                    <div className="p-10 text-center space-y-3">
                        <p className="text-sm text-muted-foreground">No review form has been submitted for this task.</p>
                    </div>
                ) : (
                    <div className="px-6 py-5 space-y-6">
                        <ReviewFormBody info={info} form={form} onChange={set} errors={errors} readOnly={readOnly} mode={mode} v={v} />

                        {/* History */}
                        {mode === "view" && (active?.revisions?.length > 0 || info.history?.length > 0) && (
                            <section className="rounded-xl border border-border p-4">
                                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2"><History className="h-4 w-4 text-muted-foreground" /> History</h3>
                                <ul className="space-y-1.5 text-xs text-muted-foreground">
                                    {(active?.revisions || []).slice().reverse().map((r, i) => (
                                        <li key={i}>✏️ <b className="text-foreground">{r.byName}</b> edited {r.changes?.length || 0} field(s) on {new Date(r.at).toLocaleString("en-IN")} — “{r.reason}”</li>
                                    ))}
                                    {(info.history || []).map((h) => (
                                        <li key={h._id}>🗂️ Earlier review by {h.submittedByName} on {fmt(h.submittedAt)} (superseded when the task was reopened)</li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {editing && (
                            <label className="block">
                                <span className="text-xs font-medium text-muted-foreground">Reason for editing a submitted form (recorded in the audit log)</span>
                                <input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                            </label>
                        )}
                    </div>
                )}

                {info && (
                    <div className="sticky bottom-0 z-10 border-t border-border bg-card/95 backdrop-blur px-6 py-3 flex flex-row items-center gap-2 sm:justify-between">
                        <span className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
                            {!readOnly && (valid
                                ? <><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Ready to submit</>
                                : <><AlertTriangle className="h-4 w-4 text-amber-500" /> {v.answered}/{template?.points.length} answered · total {v.total}%</>)}
                        </span>
                        <div className="flex gap-2 ml-auto">
                            <Button variant="outline" onClick={() => (editing ? setEditing(false) : onOpenChange(false))} disabled={submitting || busy}>
                                <X className="h-4 w-4 mr-1" /> {editing ? "Cancel edit" : mode === "view" ? "Close" : "Cancel"}
                            </Button>
                            {mode === "view" && !editing && info.canOverrideEdit && (
                                <Button variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4 mr-1" /> Edit (override)</Button>
                            )}
                            {!readOnly && (
                                <Button onClick={submit} disabled={submitting || busy} className="text-white" style={{ background: accent }}>
                                    {submitting || busy ? "Saving…" : mode === "fill" ? "Submit & mark Completed" : editing ? "Save changes" : "Save review"}
                                </Button>
                            )}
                        </div>
                    </div>
                )}
            </ModalContent>
        </Modal>
    );
}

