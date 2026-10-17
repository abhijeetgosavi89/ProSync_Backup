"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { Check, ChevronLeft, ChevronRight, FileText, CalendarDays, Users, Rocket, AlertTriangle, Bell, Mail, Save, CalendarRange, Clock, Wand2, Route, ArrowRight, CheckCircle2, XCircle, Loader2, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall, PutCall, PatchCall } from "@/app/assets/apicall";
import { useEmployees } from "@/app/hooks/useEmployees";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { useAccent, fmtDate } from "@/app/components/survey/surveyUi";
import PairsPicker from "@/app/components/survey/PairsPicker";
import { useFormResolver, formForPair, SOURCE_STYLE } from "@/app/components/survey/formRouting";
import { RatingPeriodPicker, presetRange, periodLabel, periodError, periodFromServer, useCoWorkMatrix } from "@/app/components/survey/coWorkUi";

const STEPS = [
    { key: "form", label: "Form", icon: FileText },
    { key: "details", label: "Details", icon: CalendarDays },
    { key: "pairs", label: "Who rates whom", icon: Users },
    { key: "review", label: "Review & launch", icon: Rocket },
];
const REMINDERS = [
    { v: 3, label: "3 days before" },
    { v: 1, label: "1 day before" },
    { v: 0, label: "On the due date" },
    { v: -1, label: "Daily while overdue" },
];
const todayKey = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const plus = (key, days) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

export default function NewSurveyPageWrapper() {
    return <Suspense fallback={null}><NewSurveyPage /></Suspense>;
}

/** Launch wizard: Form → Details → Pairs → Review. Drafts are saved on the server. */
function NewSurveyPage() {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const params = useSearchParams();
    const draftId = params?.get("id");
    const { accent, soft } = useAccent();
    const { data: employees = [] } = useEmployees({ includeArchived: false });

    const [templates, setTemplates] = useState(null);
    const [step, setStep] = useState(0);
    const [surveyId, setSurveyId] = useState(draftId || null);
    // Automatic forms by designation unless we came from a specific form ("Launch" on the Forms page).
    const [form, setForm] = useState({ formMode: params?.get("templateId") ? "single" : "auto", templateId: params?.get("templateId") || "", title: "", instructions: "", startAt: todayKey(), endAt: plus(todayKey(), 7), reminderPlan: [3, 1, 0, -1], allowLate: false });
    // What the feedback is about. Defaults to last calendar month.
    const [period, setPeriod] = useState(() => ({ preset: "last_month", ...presetRange("last_month") }));
    const [titleAuto, setTitleAuto] = useState(true); // keep the suggested title in sync with the period until edited
    const [pairs, setPairs] = useState([]); // [{raterId, subjectId, templateId?, manual?}]
    const [routing, setRouting] = useState(null);
    const [loading, setLoading] = useState(!!draftId);
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [launching, setLaunching] = useState(false);
    const [launched, setLaunched] = useState(null); // success summary
    const [launchIssue, setLaunchIssue] = useState(null); // { message, rejected? }
    const [stepError, setStepError] = useState(null); // { step, message } — shown on the step that fixes it
    const ownSaved = useRef(null); // id we just created — don't "reload" our own draft and jump steps

    const empById = useMemo(() => new Map(employees.filter((e) => !e.isDeleted).map((e) => [String(e._id), e])), [employees]);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("survey/templates", null, user.token, { suppressErrorToast: true }).then((r) => setTemplates(r?.data?.templates || [])).catch(() => setTemplates([]));
        GetCall("survey/routing", null, user.token, { suppressErrorToast: true, silent: true }).then((r) => setRouting(r?.data || null)).catch(() => setRouting(null));
        if (!draftId || draftId === ownSaved.current) return;
        GetCall(`survey/surveys/${draftId}`, null, user.token, { suppressErrorToast: true })
            .then((r) => {
                const s = r.data.survey;
                if (s.status !== "draft") { router.replace(`/survey/${s._id}`); return; }
                setForm({ formMode: s.formMode || "single", templateId: s.templateId ? String(s.templateId) : "", title: s.title, instructions: s.instructions || "", startAt: s.startAt.slice(0, 10), endAt: new Date(s.endAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), reminderPlan: s.reminderPlan || [], allowLate: !!s.allowLate });
                const rp = periodFromServer(s.ratingPeriod);
                if (rp) setPeriod(rp);
                setTitleAuto(false);
                setPairs((r.data.assignments || []).map((a) => ({ raterId: String(a.raterId), subjectId: String(a.subjectId), ...(a.formSource === "manual" && a.templateId ? { templateId: String(a.templateId), manual: true } : {}) })));
                setStep(2);
            })
            .catch(() => toast.error("Couldn't load the draft"))
            .finally(() => setLoading(false));
    }, [user?.token, draftId, router]);

    const auto = form.formMode === "auto";
    const tpl = auto ? null : templates?.find((t) => String(t._id) === String(form.templateId));
    const label = periodLabel(period.from, period.to);
    // Suggested title follows the form + period until the manager types their own.
    // …and when the survey has a single rater, their name is added so you can tell whose survey it is.
    const soloRater = useMemo(() => {
        const ids = [...new Set(pairs.map((p) => p.raterId))];
        if (ids.length !== 1) return "";
        const e = empById.get(ids[0]);
        return e ? `${e.firstName || ""} ${e.lastName || ""}`.trim() : "";
    }, [pairs, empById]);
    useEffect(() => {
        if ((auto || tpl) && (titleAuto || !form.title) && !periodError(period)) setForm((f) => ({ ...f, title: `${auto ? "360° Feedback" : tpl.name} — ${label}${soloRater ? ` · ${soloRater}` : ""}` }));
    }, [tpl, label, auto, soloRater]); // eslint-disable-line react-hooks/exhaustive-deps
    // Which form each pair gets (auto mode) — resolved by the server from designations.
    const resolver = useFormResolver(user?.token, auto);
    useEffect(() => { if (auto) resolver.request(pairs); }, [auto, pairs]); // eslint-disable-line react-hooks/exhaustive-deps
    const pairForm = (p) => (auto ? formForPair(p, resolver.cache, templates) : tpl ? { templateId: String(tpl._id), name: tpl.name, source: "single" } : null);
    const setPairForm = (raterId, subjectId, templateId) => setPairs((ps) => ps.map((p) => (p.raterId === raterId && p.subjectId === subjectId
        ? (templateId ? { raterId, subjectId, templateId, manual: true } : { raterId, subjectId }) : p)));
    const coWork = useCoWorkMatrix(step >= 2 ? period : null);
    const ratingPeriod = { from: period.from, to: period.to, preset: period.preset, label };

    const raters = [...new Set(pairs.map((p) => p.raterId))];
    const subjects = [...new Set(pairs.map((p) => p.subjectId))];

    const canNext = [
        auto || !!form.templateId,
        form.title.trim() && form.endAt && form.endAt >= form.startAt && form.endAt >= todayKey() && !periodError(period),
        pairs.length > 0,
        true,
    ][step];

    /** Save the draft (create or update + pairs). Returns { id, rejected } — id null on failure. */
    const saveDraft = async (silent = false) => {
        setBusy(true);
        try {
            let id = surveyId;
            let rejected = [];
            if (!id) {
                const r = await PostCall("survey/surveys", { ...form, ratingPeriod, pairs }, user.token, { suppressErrorToast: true });
                id = r.data.survey._id;
                ownSaved.current = String(id);
                setSurveyId(id);
                router.replace(`/survey/new?id=${id}`, { scroll: false });
            } else {
                await PatchCall(`survey/surveys/${id}`, { ...form, ratingPeriod }, user.token, { suppressErrorToast: true });
                const r = await PutCall(`survey/surveys/${id}/pairs`, { pairs }, user.token, { suppressErrorToast: true });
                rejected = (r.data.rejected || []).filter((x) => !["missing", "duplicate"].includes(x.reason));
                // Pairs already rated for an overlapping period elsewhere: drop them here too so the screen matches the server.
                const periodDup = rejected.filter((x) => String(x.reason).startsWith("already rates"));
                if (periodDup.length) {
                    const drop = new Set(periodDup.map((x) => `${x.raterId}|${x.subjectId}`));
                    setPairs((ps) => ps.filter((p) => !drop.has(`${p.raterId}|${p.subjectId}`)));
                    const nm = (id) => { const e = empById.get(String(id)); return e ? `${e.firstName || ""} ${e.lastName || ""}`.trim() : "Someone"; };
                    toast.warning(`${periodDup.length} pair(s) removed — one rating per person per period`, {
                        description: periodDup.slice(0, 4).map((x) => `${nm(x.raterId)} → ${nm(x.subjectId)}: ${x.reason}`).join(" · ") + (periodDup.length > 4 ? ` · +${periodDup.length - 4} more` : ""),
                        duration: 9000,
                    });
                }
                const other = rejected.filter((x) => !String(x.reason).startsWith("already rates"));
                if (other.length && !silent) toast.warning(`${other.length} pair(s) skipped`, { description: [...new Set(other.map((x) => x.reason))].join(", ") });
                rejected = other;
            }
            if (!silent) toast.success("Draft saved");
            return { id, rejected };
        } catch (err) {
            toast.error(err?.response?.data?.message || "Couldn't save the draft");
            focusFieldError(err);
            return { id: null, rejected: [] };
        } finally { setBusy(false); }
    };

    /** Server field errors open the step that fixes them. */
    const FIELD_STEP = { templateId: 0, form: 0, title: 1, endAt: 1, startAt: 1, ratingPeriod: 1, pairs: 2 };
    const focusFieldError = (err) => {
        const fields = err?.response?.data?.fields || {};
        const key = Object.keys(fields).find((k) => k in FIELD_STEP);
        if (key === undefined) return false;
        setConfirm(false);
        setStep(FIELD_STEP[key]);
        setStepError({ step: FIELD_STEP[key], message: err?.response?.data?.message || "Please fix this before launching." });
        return true;
    };

    // ── Ready to launch? Blockers stop the launch; warnings don't. ──
    const formsOf = pairs.map((p) => pairForm(p));
    const noForm = auto ? formsOf.filter((f) => !f || f.source === "none").length : 0;
    const guesses = auto ? formsOf.filter((f) => f?.source === "closest").length : 0;
    const noShared = coWork.matrix ? pairs.filter((p) => !(coWork.matrix[p.raterId]?.[p.subjectId]?.t > 0)).length : 0;
    const checklist = [
        { key: "form", ok: auto || !!form.templateId, label: auto ? "Forms picked automatically by designation" : tpl ? `Form: ${tpl.name}` : "Choose a form", step: 0 },
        { key: "title", ok: !!form.title.trim(), label: form.title.trim() ? "Title set" : "Give the survey a title", step: 1 },
        { key: "period", ok: !periodError(period), label: periodError(period) || `Feedback period: ${label}`, step: 1 },
        { key: "end", ok: form.endAt >= todayKey() && form.endAt >= form.startAt, label: form.endAt < todayKey() ? "The end date is in the past" : `Open until ${fmtDate(form.endAt)}`, step: 1 },
        { key: "pairs", ok: pairs.length > 0, label: pairs.length ? `${pairs.length} pair(s) · ${raters.length} rater(s)` : "Add at least one rater → person pair", step: 2 },
        ...(auto ? [{ key: "forms", ok: noForm === 0, label: noForm ? `${noForm} pair(s) have no form — pick one` : "Every pair has a form", step: 2, pending: formsOf.some((f) => !f) }] : []),
    ];
    const warnings = [
        guesses ? { key: "guess", label: `${guesses} pair(s) use the closest form (no exact rule)`, step: 2 } : null,
        noShared ? { key: "shared", label: `${noShared} pair(s) didn't work together in ${label}`, step: 2 } : null,
    ].filter(Boolean);
    const ready = checklist.every((c) => c.ok);

    const launch = async (opts = {}) => {
        if (launching) return; // no double launches
        setLaunching(true);
        setLaunchIssue(null);
        setStepError(null);
        let id = surveyId;
        try {
            const saved = await saveDraft(true);
            id = saved.id;
            if (!id) return;
            // Some pairs couldn't be saved (self-pairs, inactive people) — say so before launching.
            if (saved.rejected.length && !opts.ignoreRejected) {
                setLaunchIssue({ message: `${saved.rejected.length} pair(s) couldn't be added`, rejected: saved.rejected });
                return;
            }
            const r = await PostCall(`survey/surveys/${id}/launch`, {}, user.token, { suppressErrorToast: true });
            done(id, r?.data);
        } catch (err) {
            if (focusFieldError(err)) return;
            // Timed out or the connection dropped? The launch may still have gone through — check before saying it failed.
            if (id && (!err?.response || err.response.status >= 500)) {
                try {
                    const g = await GetCall(`survey/surveys/${id}`, null, user.token, { suppressErrorToast: true, silent: true });
                    if (g?.data?.survey?.status === "live") { done(id, { raters: raters.length, pairs: pairs.length, alreadyLive: true }); return; }
                } catch { /* fall through */ }
            }
            setLaunchIssue({ message: err?.response?.data?.message || "Couldn't launch — please try again." });
        } finally { setLaunching(false); }
    };
    /** Launch succeeded: show a summary, then open the survey (replace, so Back doesn't return to the old draft). */
    const done = (id, d = {}) => {
        setLaunched({ id, raters: d.raters ?? raters.length, pairs: d.pairs ?? pairs.length, forms: d.forms, noSharedWork: d.noSharedWork || 0, alreadyLive: !!d.alreadyLive });
        try { window.dispatchEvent(new Event("survey:changed")); } catch { /* ignore */ }
        setTimeout(() => router.replace(`/survey/${id}`), 2200);
    };

    if (loading || templates === null) return <SurveyShell title="New survey"><Skeleton className="h-[60vh] rounded-2xl" /></SurveyShell>;

    return (
        <SurveyShell
            title={draftId ? "Continue survey setup" : "New survey"}
            subtitle={<Link href="/survey" className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="h-4 w-4" /> All surveys</Link>}
            actions={<Button variant="outline" onClick={() => saveDraft()} disabled={busy || (!auto && !form.templateId) || !form.title.trim()}><Save className="h-4 w-4 mr-1.5" /> Save draft</Button>}
        >
            {/* Stepper */}
            <ol className="flex flex-wrap items-center gap-2">
                {STEPS.map((s, i) => {
                    const done = i < step, active = i === step;
                    return (
                        <li key={s.key} className="flex items-center gap-2">
                            <button type="button" disabled={i > step && !canNext} onClick={() => i <= step && setStep(i)}
                                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${active ? "text-white border-transparent" : done ? "" : "text-muted-foreground"}`}
                                style={active ? { background: accent } : done ? { borderColor: accent, color: accent } : undefined}>
                                <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[11px] ${active ? "bg-white/25" : ""}`}>{done ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                                {s.label}
                            </button>
                            {i < STEPS.length - 1 && <span className="h-px w-6 bg-border" />}
                        </li>
                    );
                })}
            </ol>

            {stepError && stepError.step === step && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span className="flex-1">{stepError.message}</span>
                    <button type="button" onClick={() => setStepError(null)} className="text-xs underline">Dismiss</button>
                </div>
            )}

            {step === 0 && (
                <div className="space-y-4">
                <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="How forms are chosen">
                    {[
                        { k: "auto", icon: Wand2, title: "Automatic by designation", sub: "Each rater gets the right form for each person — e.g. a Team Leader rating a Junior Design Engineer gets the JR / Senior Performance Review.", badge: "Recommended" },
                        { k: "single", icon: FileText, title: "One form for everyone", sub: "Every pair uses the same form. Good for a custom or one-off questionnaire." },
                    ].map((m) => {
                        const on = form.formMode === m.k;
                        return (
                            <button key={m.k} type="button" role="radio" aria-checked={on} onClick={() => setForm((f) => ({ ...f, formMode: m.k }))}
                                className={`text-left rounded-2xl border-2 bg-card p-4 transition-all ${on ? "shadow-md" : "border-border hover:border-foreground/20"}`}
                                style={on ? { borderColor: accent, background: soft } : undefined}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-2 font-semibold text-foreground"><m.icon className="h-5 w-5" style={{ color: accent }} /> {m.title}</span>
                                    {m.badge && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white" style={{ background: accent }}>{m.badge}</span>}
                                </div>
                                <p className="mt-1.5 text-xs text-muted-foreground">{m.sub}</p>
                            </button>
                        );
                    })}
                </div>
                {auto ? (
                    <RoutingSummary routing={routing} accent={accent} soft={soft} />
                ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {templates.map((t) => {
                        const on = String(t._id) === String(form.templateId);
                        return (
                            <button key={t._id} type="button" onClick={() => setForm((f) => ({ ...f, templateId: String(t._id), title: on ? f.title : "" }))}
                                className={`text-left rounded-2xl border-2 bg-card p-4 space-y-2 transition-all ${on ? "shadow-md" : "border-border hover:border-foreground/20"}`}
                                style={on ? { borderColor: accent, background: soft } : undefined}>
                                <div className="flex items-center justify-between"><FileText className="h-5 w-5" style={{ color: accent }} />{on && <Check className="h-5 w-5" style={{ color: accent }} />}</div>
                                <p className="font-semibold text-foreground">{t.name}</p>
                                <p className="text-xs text-muted-foreground line-clamp-2">{t.description}</p>
                                <p className="text-xs"><b className="text-foreground">{t.raterLabel}</b> <span className="text-muted-foreground">rates</span> <b className="text-foreground">{t.subjectLabel}</b></p>
                                <p className="text-[11px] text-muted-foreground">{t.questionCount} questions · ≈{Math.max(2, Math.round(t.questionCount * 0.3))} min</p>
                            </button>
                        );
                    })}
                </div>
                )}
                </div>
            )}

            {step === 1 && (
                <div className="grid gap-4 xl:grid-cols-2 items-start">
                <section className="rounded-2xl border bg-card p-5 space-y-4">
                    <div>
                        <p className="text-sm font-semibold text-foreground flex items-center gap-2"><CalendarRange className="h-4 w-4" style={{ color: accent }} /> Feedback is about</p>
                        <p className="text-xs text-muted-foreground mt-0.5">The month or dates being rated. Raters see the tasks they shared with each person in this period.</p>
                    </div>
                    <RatingPeriodPicker value={period} onChange={setPeriod} accent={accent} soft={soft} />
                    <label className="block space-y-1"><span className="text-xs font-medium text-muted-foreground">Survey title *</span>
                        <Input value={form.title} onChange={(e) => { setTitleAuto(false); setForm((f) => ({ ...f, title: e.target.value })); }} /></label>
                    {titleAuto && tpl && <p className="text-[11px] text-muted-foreground -mt-2">Suggested from the form and period — type to change it.</p>}
                    <label className="block space-y-1"><span className="text-xs font-medium text-muted-foreground">Instructions for raters (optional)</span>
                        <textarea rows={3} value={form.instructions} onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))} placeholder="e.g. Please rate based on the last 3 months of work."
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none" /></label>
                </section>
                <section className="rounded-2xl border bg-card p-5 space-y-4">
                    <div>
                        <p className="text-sm font-semibold text-foreground flex items-center gap-2"><Clock className="h-4 w-4" style={{ color: accent }} /> Survey open</p>
                        <p className="text-xs text-muted-foreground mt-0.5">When raters can answer.</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">Start</span>
                            <Input type="date" value={form.startAt} onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))} /></label>
                        <label className="space-y-1"><span className="text-xs font-medium text-muted-foreground">End date (submissions close end of day) *</span>
                            <Input type="date" value={form.endAt} min={form.startAt} onChange={(e) => setForm((f) => ({ ...f, endAt: e.target.value }))} /></label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {[7, 14, 21].map((d) => <button key={d} type="button" onClick={() => setForm((f) => ({ ...f, endAt: plus(f.startAt, d) }))} className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground">{d} days</button>)}
                    </div>
                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5"><Bell className="h-3.5 w-3.5" /> Automatic reminders (to people who haven't submitted)</p>
                        <div className="flex flex-wrap gap-1.5">
                            {REMINDERS.map((r) => {
                                const on = form.reminderPlan.includes(r.v);
                                return <button key={r.v} type="button" onClick={() => setForm((f) => ({ ...f, reminderPlan: on ? f.reminderPlan.filter((x) => x !== r.v) : [...f.reminderPlan, r.v] }))}
                                    className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? "" : "text-muted-foreground"}`} style={on ? { background: soft, borderColor: accent, color: accent } : undefined}>{on && <Check className="inline h-3 w-3 mr-1" />}{r.label}</button>;
                            })}
                        </div>
                    </div>
                    <label className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2">
                        <span><span className="block text-sm text-foreground">Accept late submissions</span><span className="block text-[11px] text-muted-foreground">Keep the survey open after the end date until you close it.</span></span>
                        <Switch checked={form.allowLate} onCheckedChange={(v) => setForm((f) => ({ ...f, allowLate: v }))} />
                    </label>
                    {form.endAt < todayKey() && <p className="text-xs text-red-600 dark:text-red-400">The end date is in the past.</p>}
                </section>
                </div>
            )}

            {step === 2 && <PairsPicker employees={employees} empById={empById} pairs={pairs} setPairs={setPairs} tpl={tpl} accent={accent} soft={soft} period={period} coWork={coWork} auto={auto} pairForm={pairForm} setPairForm={setPairForm} templates={templates} resolver={resolver} />}

            {step === 3 && (
                <div className="grid gap-4 lg:grid-cols-3">
                    <section className="rounded-2xl border bg-card p-5 space-y-3 lg:col-span-2">
                        <p className="font-semibold text-foreground">{form.title}</p>
                        <div className="grid gap-2 sm:grid-cols-4 text-sm">
                            <Stat label="Form" value={auto ? "Automatic" : tpl?.name} />
                            <Stat label="Pairs" value={pairs.length} />
                            <Stat label="Raters" value={raters.length} />
                            <Stat label="People rated" value={subjects.length} />
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 text-sm">
                            <div className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground flex items-center gap-1"><CalendarRange className="h-3.5 w-3.5" /> Feedback is about</p><p className="font-semibold text-foreground">{label}</p><p className="text-[11px] text-muted-foreground">{fmtDate(period.from)} – {fmtDate(period.to)}</p></div>
                            <div className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Survey open</p><p className="font-semibold text-foreground">{fmtDate(form.startAt, { day: "numeric", month: "short" })} → {fmtDate(form.endAt)}</p><p className="text-[11px] text-muted-foreground">{form.allowLate ? "Late answers accepted" : "Closes end of day"}</p></div>
                        </div>
                        {auto && <FormsSummary pairs={pairs} pairForm={pairForm} empById={empById} accent={accent} />}
                        <SharedWorkSummary pairs={pairs} matrix={coWork.matrix} empById={empById} label={label} accent={accent} />
                        <div className="rounded-xl border p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Reminder timeline</p>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="rounded-full px-2 py-0.5 text-white" style={{ background: accent }}>Launch · notify all</span>
                                {[...form.reminderPlan].sort((a, b) => b - a).map((v) => <span key={v} className="rounded-full border px-2 py-0.5 text-muted-foreground">{REMINDERS.find((r) => r.v === v)?.label}</span>)}
                                <span className="rounded-full border px-2 py-0.5 text-muted-foreground">{form.allowLate ? "Stays open" : "Auto-close"}</span>
                            </div>
                        </div>
                    </section>
                    <div className="space-y-4">
                    <section className="rounded-2xl border bg-card p-5 space-y-2" aria-label="Ready to launch">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ready to launch</p>
                        <ul className="space-y-1.5">
                            {checklist.map((c) => (
                                <li key={c.key}>
                                    <button type="button" onClick={() => !c.ok && setStep(c.step)} disabled={c.ok}
                                        className={`w-full flex items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${c.ok ? "" : "hover:bg-red-50 dark:hover:bg-red-500/10"}`}>
                                        {c.pending ? <Loader2 className="h-4 w-4 mt-0.5 shrink-0 animate-spin text-muted-foreground" />
                                            : c.ok ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-500" />
                                                : <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-500" />}
                                        <span className={c.ok ? "text-foreground" : "text-red-700 dark:text-red-300 font-medium"}>{c.label}{!c.ok && <span className="ml-1 text-xs underline">Fix</span>}</span>
                                    </button>
                                </li>
                            ))}
                            {warnings.map((w) => (
                                <li key={w.key}>
                                    <button type="button" onClick={() => setStep(w.step)} className="w-full flex items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-amber-50 dark:hover:bg-amber-500/10">
                                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                                        <span className="text-amber-800 dark:text-amber-300">{w.label} <span className="text-xs underline">Review</span></span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                    <section className="rounded-2xl border bg-card p-5 space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" /> What raters receive</p>
                        <div className="rounded-xl border bg-background p-3 text-sm space-y-1.5">
                            <p className="font-semibold text-foreground">📝 360° feedback: {form.title}</p>
                            <p className="text-muted-foreground">Your feedback on work during <b>{label}</b> has been requested. Please complete it by {fmtDate(form.endAt, { day: "numeric", month: "short" })}. Your answers are <b>anonymous</b> and you can save and finish later.</p>
                            <p className="text-[11px] text-muted-foreground">Each rater also sees how many tasks they shared with each person in {label}, with the full task list.</p>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Also shown as a highlighted card on their dashboard and a daily reminder popup until done.</p>
                    </section>
                    </div>
                </div>
            )}

            {/* Footer */}
            <div className="sticky bottom-3 flex items-center justify-between gap-2 rounded-2xl border bg-background/95 backdrop-blur px-4 py-3">
                <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}><ChevronLeft className="h-4 w-4 mr-1" /> Back</Button>
                <span className="text-xs text-muted-foreground hidden sm:inline">{pairs.length} pair(s) · {raters.length} rater(s) · {subjects.length} person(s) rated</span>
                {step < 3
                    ? <Button disabled={!canNext || busy} onClick={async () => { if (step === 2) { const r = await saveDraft(true); if (!r.id) return; } setStepError(null); setStep((s) => s + 1); }} className="text-white" style={{ background: accent }}>Next <ChevronRight className="h-4 w-4 ml-1" /></Button>
                    : <Button disabled={busy || launching || !ready} title={ready ? undefined : "Fix the items in “Ready to launch” first"} onClick={() => { setLaunchIssue(null); setConfirm(true); }} className="text-white" style={{ background: accent }}><Rocket className="h-4 w-4 mr-1.5" /> Launch survey</Button>}
            </div>

            <Dialog open={confirm || !!launched} onOpenChange={(o) => { if (!o && !launching && !launched) setConfirm(false); }}>
                <DialogContent className="max-w-md">
                    {launched ? (
                        <div className="py-2 text-center space-y-3">
                            <PartyPopper className="h-10 w-10 mx-auto" style={{ color: accent }} />
                            <DialogTitle>{launched.alreadyLive ? "Already live" : "Survey launched"}</DialogTitle>
                            <DialogDescription>
                                {launched.raters} rater(s) · {launched.pairs} pair(s){launched.forms ? ` · ${launched.forms} form(s)` : ""}. Raters are being notified in-app and by email.
                                {launched.noSharedWork ? ` ${launched.noSharedWork} pair(s) had no shared tasks in ${label}.` : ""}
                            </DialogDescription>
                            <Button onClick={() => router.replace(`/survey/${launched.id}`)} className="text-white" style={{ background: accent }}>Open survey <ArrowRight className="h-4 w-4 ml-1" /></Button>
                            <p className="text-[11px] text-muted-foreground">Opening automatically…</p>
                        </div>
                    ) : (
                    <>
                    <DialogHeader>
                        <DialogTitle>Launch “{form.title}”?</DialogTitle>
                        <DialogDescription>{raters.length} rater(s) will be notified in-app and by email. {auto ? "Each pair gets its form from the rater's and person's designations; the forms' questions are frozen for this survey." : "The form's questions are frozen for this survey."}</DialogDescription>
                    </DialogHeader>
                    {launchIssue && (
                        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm dark:border-red-500/30 dark:bg-red-500/10">
                            <p className="font-medium text-red-800 dark:text-red-300 flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" /> {launchIssue.message}</p>
                            {launchIssue.rejected?.length > 0 && (
                                <ul className="mt-1.5 max-h-32 overflow-y-auto text-xs text-red-800/90 dark:text-red-300/90 list-disc pl-5">
                                    {launchIssue.rejected.slice(0, 20).map((x, i) => {
                                        const n = (pid) => { const e = empById.get(pid); return e ? `${e.firstName || ""} ${e.lastName || ""}`.trim() : "Unknown"; };
                                        return <li key={i}>{x.raterId ? `${n(x.raterId)} → ${n(x.subjectId)}: ` : ""}{x.reason === "self" ? "can't rate themselves" : x.reason}</li>;
                                    })}
                                </ul>
                            )}
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirm(false)} disabled={launching}>Not yet</Button>
                        {launchIssue?.rejected?.length > 0 ? (
                            <Button onClick={() => launch({ ignoreRejected: true })} disabled={launching} className="text-white" style={{ background: accent }}>{launching ? "Launching…" : "Launch without them"}</Button>
                        ) : (
                            <Button onClick={() => launch()} disabled={launching} className="text-white" style={{ background: accent }}>
                                {launching ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Launching…</> : launchIssue ? "Try again" : "Launch"}
                            </Button>
                        )}
                    </DialogFooter>
                    </>
                    )}
                </DialogContent>
            </Dialog>
        </SurveyShell>
    );
}

function Stat({ label, value }) {
    return <div className="rounded-xl bg-muted/50 p-3"><p className="text-[11px] text-muted-foreground">{label}</p><p className="font-semibold text-foreground truncate">{value ?? "—"}</p></div>;
}

/** Review: shared-work coverage, and which pairs had no shared tasks in the period. */
function SharedWorkSummary({ pairs, matrix, empById, label, accent }) {
    if (!matrix) return <p className="text-xs text-muted-foreground">Checking shared work…</p>;
    const withWork = pairs.filter((p) => matrix[p.raterId]?.[p.subjectId]?.t > 0);
    const none = pairs.filter((p) => !(matrix[p.raterId]?.[p.subjectId]?.t > 0));
    const total = withWork.reduce((n, p) => n + matrix[p.raterId][p.subjectId].t, 0);
    const avg = withWork.length ? Math.round((total / withWork.length) * 10) / 10 : 0;
    const name = (id) => { const e = empById.get(id); return `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || "—"; };
    return (
        <div className="rounded-xl border p-3 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Shared work in {label}</p>
            <p className="text-sm text-foreground"><b style={{ color: accent }}>{withWork.length}</b> of {pairs.length} pairs worked together · average <b>{avg}</b> shared tasks per pair</p>
            {none.length > 0 && (
                <div className="rounded-lg bg-amber-50 dark:bg-amber-500/10 p-2.5">
                    <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> {none.length} pair(s) have no shared tasks in this period — they can still answer, but may have little to go on.</p>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-1 line-clamp-3">{none.slice(0, 12).map((p) => `${name(p.raterId)} → ${name(p.subjectId)}`).join(" · ")}{none.length > 12 ? ` · +${none.length - 12} more` : ""}</p>
                </div>
            )}
        </div>
    );
}

/** Step 1 (auto): the rules in use, with a link to change them. */
function RoutingSummary({ routing, accent, soft }) {
    if (!routing) return <Skeleton className="h-40 rounded-2xl" />;
    const groups = [...(routing.groups || [])].sort((a, b) => a.rank - b.rank);
    const label = (k) => groups.find((g) => g.key === k)?.label || k;
    const formName = (sid) => (routing.forms || []).find((f) => f.seriesId === String(sid))?.name || "Missing form";
    return (
        <section className="rounded-2xl border bg-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground flex items-center gap-2"><Route className="h-4 w-4" style={{ color: accent }} /> How forms are picked</p>
                <Link href="/survey/routing" className="text-xs font-medium hover:underline" style={{ color: accent }}>Edit groups &amp; rules →</Link>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
                {(routing.rules || []).map((r) => (
                    <div key={`${r.raterGroup}|${r.subjectGroup}`} className="rounded-xl border px-3 py-2 text-sm">
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><b className="text-foreground">{label(r.raterGroup)}</b> <ArrowRight className="h-3 w-3" /> <b className="text-foreground">{label(r.subjectGroup)}</b></p>
                        <p className="font-medium text-foreground">{formName(r.seriesId)}</p>
                    </div>
                ))}
            </div>
            <p className="text-xs text-muted-foreground rounded-lg px-3 py-2" style={{ background: soft }}>
                Other combinations (peers, managers, designations not in a group) get the <b>closest</b> form and are flagged so you can check them. You can change any pair&apos;s form on the next steps.
            </p>
        </section>
    );
}

/** Review (auto): how many pairs use each form; pairs that got a closest-form guess. */
function FormsSummary({ pairs, pairForm, empById, accent }) {
    const rows = pairs.map((p) => ({ p, f: pairForm(p) }));
    const byForm = new Map();
    for (const { f } of rows) { const k = f?.name || "…"; byForm.set(k, (byForm.get(k) || 0) + 1); }
    const guesses = rows.filter((r) => r.f?.source === "closest");
    const none = rows.filter((r) => r.f && r.f.source === "none");
    const name = (id) => { const e = empById.get(id); return `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || "—"; };
    return (
        <div className="rounded-xl border p-3 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Forms</p>
            <div className="flex flex-wrap gap-1.5">
                {[...byForm.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => (
                    <span key={n} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs text-foreground"><FileText className="h-3.5 w-3.5" style={{ color: accent }} /> {n} <b>{c}</b></span>
                ))}
            </div>
            {none.length > 0 && <p className="text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> {none.length} pair(s) have no form — pick one on the previous step.</p>}
            {guesses.length > 0 && (
                <div className="rounded-lg bg-amber-50 dark:bg-amber-500/10 p-2.5">
                    <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> {guesses.length} pair(s) use the closest form (no exact rule). Check them on the previous step.</p>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-1 line-clamp-3">{guesses.slice(0, 10).map(({ p, f }) => `${name(p.raterId)} → ${name(p.subjectId)}: ${f.name}`).join(" · ")}{guesses.length > 10 ? ` · +${guesses.length - 10} more` : ""}</p>
                </div>
            )}
            <p className="text-[11px] text-muted-foreground">Legend: <span className={`rounded px-1 ${SOURCE_STYLE.auto.cls}`}>Auto</span> by designation · <span className={`rounded px-1 ${SOURCE_STYLE.closest.cls}`}>Closest</span> best guess · <span className={`rounded px-1 ${SOURCE_STYLE.manual.cls}`}>Picked</span> by you</p>
        </div>
    );
}
