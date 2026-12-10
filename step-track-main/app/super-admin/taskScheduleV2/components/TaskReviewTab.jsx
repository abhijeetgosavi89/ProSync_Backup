"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCheck, CheckCircle2, Circle, Lock, Loader2, ArrowRight, ShieldCheck, FileText, ChevronLeft, History, PenLine } from "lucide-react";
import { toast } from "sonner";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ReviewFormBody from "@/app/components/taskReview/ReviewFormBody";
import { validateReviewForm, toPayload, emptyForm, fromSaved, draftKey, scrollToFirstError } from "@/app/components/taskReview/TaskReviewFormDialog";

/**
 * Task Review Form inside the task editor.
 *
 * fill mode (task becoming Completed) — by the client's mode:
 *   mandatory: a "Review form" tab appears; every question needs Yes/No/N/A and the task
 *              saves as Completed only when the form is complete AND errors are verified.
 *   optional:  the same tab, but saving without it is allowed (the user is asked once;
 *              a form that IS submitted must still be complete).
 *   off:       no tab (status "not-required").
 *   Only QC / Task Leader / Admin / Super Admin can fill the form. For an optional client,
 *   anyone else completes without it ("not-required"); for a mandatory one they can't complete ("forbidden").
 * view mode (task already Completed): the submitted form, read-only.
 * The server enforces the same rules (PUT /task).
 *
 * status: na | loading | error | forbidden | pending | optional | skipped | done | not-required | view | none
 */
export function useCompletionReview({ enabled, viewOnly = false, taskId, token }) {
    const [info, setInfo] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [form, setForm] = useState(emptyForm());
    const [touched, setTouched] = useState(false);
    const [serverErrors, setServerErrors] = useState(null);
    const [tab, setTab] = useState("details");
    const [skipped, setSkipped] = useState(false);
    const [attention, setAttention] = useState(false);
    const announced = useRef(false);

    useEffect(() => {
        if (!enabled || !taskId || !token || info) return;
        let live = true;
        setLoadError(null);
        GetCall(`task/${taskId}/review-form`, null, token, { suppressErrorToast: true })
            .then((r) => {
                if (!live) return;
                const d = r?.data || {};
                setInfo(d);
                if (viewOnly) {
                    if (d.active) setForm(fromSaved(d.active));
                    return;
                }
                let draft = null;
                try { draft = JSON.parse(localStorage.getItem(draftKey(taskId)) || "null"); } catch { /* ignore */ }
                setForm(draft || { ...emptyForm(), firstQcIds: (d.header?.firstQc || []).map((p) => String(p._id)) });
                if (!announced.current && d.canFill && d.mode !== "off") {
                    announced.current = true;
                    setAttention(true);
                    toast.info(d.mode === "mandatory" ? "Task Review Form required" : "Task Review Form (optional)", {
                        description: d.mode === "mandatory"
                            ? "Open the “Review form” tab and answer every question before saving this task as Completed."
                            : "You can fill the review on the “Review form” tab, or skip it when you save.",
                        action: { label: "Open form", onClick: () => { setTab("review"); setAttention(false); } },
                        duration: 7000,
                    });
                }
            })
            .catch((err) => { if (live) setLoadError(err?.response?.data?.message || "Couldn't load the review form."); });
        return () => { live = false; };
    }, [enabled, viewOnly, taskId, token, info]);

    useEffect(() => { if (!enabled) { setTab("details"); setAttention(false); } }, [enabled]);
    useEffect(() => {
        setInfo(null); setForm(emptyForm()); setTouched(false); setServerErrors(null); setSkipped(false); setTab("details"); announced.current = false;
    }, [taskId, viewOnly]);

    // Keep a local draft so an accidental close doesn't lose answers.
    useEffect(() => {
        if (!enabled || viewOnly || !taskId || !touched) return;
        const t = setTimeout(() => { try { localStorage.setItem(draftKey(taskId), JSON.stringify(form)); } catch { /* quota */ } }, 400);
        return () => clearTimeout(t);
    }, [form, enabled, viewOnly, taskId, touched]);

    const v = useMemo(() => validateReviewForm(form, info?.template), [form, info?.template]);
    const valid = !!info?.template && Object.keys(v.errors).length === 0;

    let status;
    if (!enabled) status = "na";
    else if (loadError) status = "error";
    else if (!info) status = "loading";
    else if (viewOnly) status = info.active ? "view" : "none";
    else if (info.mode === "off") status = "not-required";
    // Optional client: people who can't fill the form simply complete without it.
    else if (!info.canFill && info.mode !== "mandatory") status = "not-required";
    else if (!info.canFill) status = "forbidden";
    else if (valid) status = "done";
    else if (info.mode === "mandatory") status = "pending";
    else status = skipped ? "skipped" : "optional";

    const change = useCallback((fn) => { setTouched(true); setServerErrors(null); setSkipped(false); setForm((f) => fn(f)); }, []);
    const clearDraft = useCallback(() => { try { localStorage.removeItem(draftKey(taskId)); } catch { /* ignore */ } }, [taskId]);
    const openTab = useCallback(() => { setTab("review"); setAttention(false); }, []);
    const errors = { ...(touched ? v.errors : {}), ...(serverErrors || {}) };
    /** Show every missing field and jump to the first one. */
    const revealErrors = useCallback(() => {
        setTouched(true);
        setTab("review");
        setTimeout(() => scrollToFirstError({ ...v.errors, ...(serverErrors || {}) }), 80);
    }, [v.errors, serverErrors]);

    return {
        info, loadError, form, change, touched, setTouched, serverErrors, setServerErrors,
        tab, setTab, openTab, attention, v, valid, status, clearDraft, errors, revealErrors, skipped, setSkipped,
        mode: info?.mode || null,
        mandatory: info?.mode === "mandatory",
        payload: () => toPayload(form),
        /** Tab bar is shown while completing a required form, or to view a submitted one. */
        showTabs: ["loading", "error", "forbidden", "pending", "optional", "skipped", "done", "view"].includes(status),
        /** Nothing blocks saving (optional forms never block; the editor asks before skipping). */
        ready: ["done", "not-required", "optional", "skipped"].includes(status),
    };
}

const useAccent = () => {
    const { currentColors } = useTheme();
    const p = currentColors?.primary || "217 91% 60%";
    return { accent: `hsl(${p})`, soft: `hsl(${p} / 0.12)` };
};

/** "Task details | Review form" switcher. */
export function ReviewTabBar({ review, errorsVerified }) {
    const { accent, soft } = useAccent();
    const total = review.info?.template?.points?.length || 10;
    const viewing = review.status === "view";
    const tabs = [
        { key: "details", label: "Task details", icon: FileText },
        { key: "review", label: "Review form", icon: ClipboardCheck },
    ];
    return (
        <div className="sticky top-0 z-20 -mx-4 -mt-4 mb-4 px-4 pt-3 pb-2 bg-background/95 backdrop-blur border-b">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-2">
                <div className="flex gap-1 rounded-xl border bg-muted/40 p-1" role="tablist">
                    {tabs.map((t) => {
                        const active = review.tab === t.key;
                        const isReview = t.key === "review";
                        return (
                            <button
                                key={t.key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => (isReview ? review.openTab() : review.setTab("details"))}
                                className={`relative flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${active ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                                style={active ? { color: accent } : undefined}
                            >
                                <t.icon className="h-4 w-4" />
                                {t.label}
                                {isReview && <ReviewBadge review={review} total={total} />}
                                {isReview && review.attention && review.tab !== "review" && (
                                    <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: accent }} />
                                        <span className="relative inline-flex h-3 w-3 rounded-full" style={{ background: accent }} />
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
                {viewing ? (
                    <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        <Lock className="h-3.5 w-3.5" /> Completed · read-only
                    </span>
                ) : (
                    <div className="ml-auto flex items-center gap-2 text-xs">
                        <span className="text-muted-foreground hidden sm:inline">To complete:</span>
                        {review.mandatory
                            ? <Step done={review.status === "done"} label={`Review form ${review.v.answered}/${total}`} onClick={review.revealErrors} accent={accent} soft={soft} />
                            : <Step done={review.status === "done"} muted label={review.status === "skipped" ? "Review form skipped" : `Review form (optional) ${review.v.answered}/${total}`} onClick={review.openTab} accent={accent} soft={soft} />}
                        <Step done={errorsVerified} label="Errors verified" accent={accent} soft={soft} />
                    </div>
                )}
            </div>
        </div>
    );
}

function ReviewBadge({ review, total }) {
    if (review.status === "loading") return <Loader2 className="h-3.5 w-3.5 animate-spin" />;
    if (review.status === "view") return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCircle2 className="h-3 w-3" /> Submitted</span>;
    if (review.status === "done") return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
    if (review.status === "forbidden") return <Lock className="h-3.5 w-3.5 text-muted-foreground" />;
    if (review.status === "skipped") return <span className="rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground">Skipped</span>;
    if (review.status === "optional") return <span className="rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground">Optional · {review.v.answered}/{total}</span>;
    return <span className="rounded-full bg-red-100 px-1.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">{review.v.answered}/{total}</span>;
}

function Step({ done, label, onClick, accent, soft, muted = false }) {
    const Tag = onClick ? "button" : "span";
    return (
        <Tag type={onClick ? "button" : undefined} onClick={onClick}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 font-medium ${done ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300" : muted ? "border-dashed text-muted-foreground" : ""}`}
            style={done || muted ? undefined : { borderColor: accent, background: soft, color: accent }}>
            {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />} {label}
        </Tag>
    );
}

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

/** The review tab content (fill or read-only view). */
export function ReviewPanel({ review, onBack }) {
    const { accent } = useAccent();
    const info = review.info;

    if (review.status === "error") return <Notice icon={Lock} title="The review form couldn't be loaded" text={review.loadError} />;
    if (review.status === "loading") {
        return <div className="space-y-3 max-w-5xl mx-auto"><Skeleton className="h-20" /><Skeleton className="h-72" /><Skeleton className="h-40" /></div>;
    }
    if (review.status === "forbidden") {
        return (
            <Notice
                icon={ShieldCheck}
                title="Only QC / Task Leader, an Admin, or a Super Admin can complete this task"
                text="Your role on this task doesn't allow marking it Completed. Ask the task's QC member or Task Leader (including QC + Record Owner / Record Owner + Task Leader profiles) to complete it."
            />
        );
    }

    // ── Read-only: submitted form on a completed task ──
    if (review.status === "view") {
        const a = info.active;
        return (
            <div className="max-w-5xl mx-auto space-y-5">
                <div className="rounded-2xl border p-4 flex flex-wrap items-center gap-4 bg-emerald-50/60 border-emerald-200 dark:bg-emerald-900/10 dark:border-emerald-800">
                    <span className="h-11 w-11 rounded-xl flex items-center justify-center bg-emerald-600 text-white shrink-0"><CheckCircle2 className="h-6 w-6" /></span>
                    <div className="flex-1 min-w-[220px]">
                        <p className="font-semibold text-foreground">{info.template.title} — submitted</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                            <PenLine className="h-3.5 w-3.5" /> Signed by <b className="text-foreground">{a.submittedByName}</b> ({a.submittedByRole}) · {fmtDateTime(a.submittedAt)}
                        </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground"><Lock className="h-3.5 w-3.5" /> Read-only</span>
                </div>
                <div className="rounded-2xl border bg-card p-5 space-y-6">
                    <ReviewFormBody info={info} form={review.form} onChange={() => {}} readOnly mode="view" v={review.v} />
                </div>
                {(a.revisions?.length > 0 || info.history?.length > 0) && (
                    <div className="rounded-2xl border bg-card p-4">
                        <p className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2"><History className="h-4 w-4 text-muted-foreground" /> History</p>
                        <ul className="space-y-1.5 text-xs text-muted-foreground">
                            {(a.revisions || []).slice().reverse().map((r, i) => (
                                <li key={i}>✏️ <b className="text-foreground">{r.byName}</b> edited {r.changes?.length || 0} field(s) on {fmtDateTime(r.at)} — “{r.reason}”</li>
                            ))}
                            {(info.history || []).map((h) => (
                                <li key={h._id}>🗂️ Earlier review by {h.submittedByName} on {fmtDateTime(h.submittedAt)} (superseded when the task was reopened)</li>
                            ))}
                        </ul>
                    </div>
                )}
                <Button variant="ghost" onClick={onBack}><ChevronLeft className="h-4 w-4 mr-1" /> Back to task details</Button>
            </div>
        );
    }

    // ── Fill ──
    const total = info.template.points.length || 10;
    const progress = Math.round((review.v.answered / total) * 100);
    return (
        <div className="max-w-5xl mx-auto space-y-5">
            <div className="rounded-2xl border p-4 flex flex-wrap items-center gap-4" style={{ backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${accent} 10%, transparent), transparent 70%)` }}>
                <span className="h-11 w-11 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: accent }}>
                    <ClipboardCheck className="h-6 w-6" />
                </span>
                <div className="flex-1 min-w-[220px]">
                    <p className="font-semibold text-foreground">{info.template.title}</p>
                    <p className="text-xs text-muted-foreground">
                        {review.mandatory
                            ? <>Mandatory for {info.clientName || "this client"} — answer every question (comments and remarks are optional). The task can&apos;t be saved as Completed until then.</>
                            : <>Optional for {info.clientName || "this client"} — you can skip it. If you fill it, answer every question (comments and remarks are optional).</>}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 w-48 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full transition-all" style={{ width: `${progress}%`, background: review.valid ? "#10b981" : accent }} />
                        </div>
                        <span className="text-[11px] text-muted-foreground">{review.v.answered}/{total} questions complete · causes total {review.v.total}%</span>
                    </div>
                </div>
                {review.valid && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" /> Ready
                    </span>
                )}
            </div>

            <div className="rounded-2xl border bg-card p-5 space-y-6">
                <ReviewFormBody info={info} form={review.form} onChange={review.change} errors={review.errors} mode="fill" v={review.v} />
            </div>

            <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-background/95 backdrop-blur px-3 py-2">
                <Button variant="ghost" onClick={onBack}><ChevronLeft className="h-4 w-4 mr-1" /> Back to task details</Button>
                {!review.valid && review.touched && (
                    <button type="button" onClick={review.revealErrors} className="text-xs text-red-600 dark:text-red-400 hover:underline">
                        {Object.keys(review.v.errors).length} field(s) missing — show first
                    </button>
                )}
                {!review.mandatory && !review.valid && (
                    <Button variant="outline" onClick={() => { review.setSkipped(true); toast.info("Review form skipped", { description: "You can still fill it before saving." }); onBack(); }}>
                        Skip for now
                    </Button>
                )}
                <Button
                    onClick={() => {
                        if (!review.valid) {
                            review.revealErrors();
                            toast.warning("A few fields are still missing", { description: Object.values(review.v.errors)[0] });
                            return;
                        }
                        toast.success("Review form complete", { description: "Now verify errors (if not done) and save the task." });
                        onBack();
                    }}
                    className="text-white"
                    style={{ background: accent }}
                >
                    Done <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
            </div>
        </div>
    );
}

function Notice({ icon: Icon, title, text }) {
    return (
        <div className="max-w-2xl mx-auto rounded-2xl border bg-card p-8 text-center">
            <Icon className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
            <p className="font-semibold text-foreground">{title}</p>
            {text && <p className="text-sm text-muted-foreground mt-1">{text}</p>}
        </div>
    );
}

/** Inline banner under the Status field while completing. */
export function ReviewStatusBanner({ review }) {
    const { accent, soft } = useAccent();
    if (!["loading", "forbidden", "pending", "optional", "skipped", "done"].includes(review.status)) return null;
    const done = review.status === "done";
    const optional = ["optional", "skipped"].includes(review.status);
    return (
        <div className="mt-2 rounded-lg border p-3" style={done ? undefined : { borderColor: accent, background: soft }}>
            <div className="flex items-start gap-2">
                {done ? <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5" /> : <ClipboardCheck className="h-4 w-4 mt-0.5" style={{ color: accent }} />}
                <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-foreground">
                        {review.status === "forbidden" ? "You can't complete this task"
                            : done ? "Review form complete"
                            : review.status === "skipped" ? "Review form skipped (optional)"
                            : optional ? "Task Review Form (optional)"
                            : "Task Review Form required"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        {review.status === "forbidden" ? "Only QC / Task Leader, an Admin, or a Super Admin can mark it Completed."
                            : review.status === "loading" ? "Loading…"
                            : done ? "Next: make sure errors are verified, then save."
                            : optional ? "Fill it in if you can, or skip it when you save."
                            : `${review.v.answered}/${review.info?.template?.points?.length || 10} questions answered — comments and remarks are optional.`}
                    </p>
                    {!done && ["pending", "optional", "skipped"].includes(review.status) && (
                        <Button size="sm" variant="outline" className="h-7 text-xs mt-2" onClick={review.openTab}>
                            Fill review form <ArrowRight className="h-3 w-3 ml-1" />
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
