"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
    Lock, Clock, ListChecks, CalendarRange, Briefcase, ChevronLeft, ChevronRight, CheckCircle2, Circle, CircleDot, Save, Send, Pencil, ArrowRight, Info, WifiOff, Loader2, PartyPopper, AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { GetCall, PutCall, PostCall } from "@/app/assets/apicall";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RatingScale, Avatar, useAccent, fmtDate, daysLeftLabel, surveyChanged, scaleColor, GradientHero, HeroEyebrow, HeroTitle, HeroPill } from "@/app/components/survey/surveyUi";
import { WorkTogetherCard, WorkTogetherSheet } from "@/app/components/survey/coWorkUi";

const localKey = (id) => `survey:draft:${id}`;
const isAnswered = (q, a) => {
    if (!a) return false;
    if (q.type === "rating") return Number.isInteger(a.value);
    if (q.type === "single_choice") return a.value === "__other" ? String(a.text || "").trim().length >= 2 : !!a.value;
    return String(a.text || "").trim().length > 0;
};

/** The 360° feedback form a rater fills in (confidential, autosaved, resumable). */
export default function SurveyFormPage() {
    const { assignmentId } = useParams();
    const router = useRouter();
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccent();
    const reduceMotion = useReducedMotion();

    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [answers, setAnswers] = useState({});
    const [step, setStep] = useState("welcome"); // welcome | <section index> | review | done
    const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | offline
    const [savedAt, setSavedAt] = useState(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});
    const [next, setNext] = useState(null);
    const [workOpen, setWorkOpen] = useState(false);
    const dirty = useRef(false);
    const saveTimer = useRef(null);
    const questionRefs = useRef({});

    // ── Load ──
    useEffect(() => {
        if (!user?.token) return;
        GetCall(`survey/my/${assignmentId}`, null, user.token, { suppressErrorToast: true })
            .then((r) => {
                const d = r?.data;
                setData(d);
                let local = null;
                try { local = JSON.parse(localStorage.getItem(localKey(assignmentId)) || "null"); } catch { /* ignore */ }
                // Prefer an unsynced local copy (e.g. saved while offline) if it's newer.
                const server = d?.answers || {};
                const useLocal = local && local.at && (!d?.assignment?.lastSavedAt || new Date(local.at) > new Date(d.assignment.lastSavedAt));
                setAnswers(useLocal ? local.answers : server);
                if (useLocal) dirty.current = true;
                if (d?.assignment?.status === "submitted") setStep("submitted");
            })
            .catch((err) => setError(err?.response?.data?.message || "This survey couldn't be loaded."));
    }, [user?.token, assignmentId]);

    const tpl = data?.template;
    const sections = tpl?.sections || [];
    const scale = tpl?.ratingScale || [];
    const allQs = useMemo(() => sections.flatMap((s, si) => s.questions.map((q) => ({ ...q, si }))), [sections]);
    const required = allQs.filter((q) => q.required);
    const answeredReq = required.filter((q) => isAnswered(q, answers[q.key])).length;
    const percent = required.length ? Math.round((answeredReq / required.length) * 100) : 0;
    const secStats = sections.map((s) => {
        const req = s.questions.filter((q) => q.required);
        const done = req.filter((q) => isAnswered(q, answers[q.key])).length;
        const any = s.questions.some((q) => isAnswered(q, answers[q.key]));
        return { done, total: req.length, complete: done === req.length && (req.length > 0 || any), started: any };
    });
    const firstMissing = required.find((q) => !isAnswered(q, answers[q.key]));
    const editable = !!data?.open;

    /**
     * The server says this pair is no longer open (submitted elsewhere, excused or closed):
     * reload it and show the right screen instead of an error.
     */
    const recheck = useCallback(async (fallbackMessage) => {
        clearTimeout(saveTimer.current);
        dirty.current = false;
        try {
            const r = await GetCall(`survey/my/${assignmentId}`, null, user.token, { suppressErrorToast: true, silent: true });
            const d = r?.data;
            if (d) setData(d);
            if (d?.assignment?.status === "submitted") {
                try { localStorage.removeItem(localKey(assignmentId)); } catch { /* ignore */ }
                setConfirmOpen(false);
                setStep("submitted");
                toast.info("This feedback was already submitted", { description: "Your answers are saved — nothing more to do here." });
                return true;
            }
        } catch { /* fall through */ }
        toast.error(fallbackMessage || "This survey is closed for answers.");
        return false;
    }, [assignmentId, user?.token]);

    // ── Autosave (debounced) with local backup ──
    const save = useCallback(async (payload) => {
        if (!editable) return false;
        setSaveState("saving");
        try { localStorage.setItem(localKey(assignmentId), JSON.stringify({ at: new Date().toISOString(), answers: payload })); } catch { /* quota */ }
        try {
            const r = await PutCall(`survey/my/${assignmentId}/draft`, { answers: payload }, user.token, { suppressErrorToast: true, silent: true });
            setSavedAt(r?.data?.lastSavedAt || new Date().toISOString());
            setSaveState("saved");
            dirty.current = false;
            try { localStorage.removeItem(localKey(assignmentId)); } catch { /* ignore */ }
            surveyChanged();
            return true;
        } catch (err) {
            if (err?.response?.status === 409) { setSaveState("idle"); await recheck(err.response.data?.message); return false; }
            setSaveState("offline");
            return false;
        }
    }, [assignmentId, editable, user?.token, recheck]);

    const change = (key, patch) => {
        if (!editable) return;
        dirty.current = true;
        setFieldErrors((e) => { const n = { ...e }; delete n[key]; return n; });
        setAnswers((prev) => {
            const nextA = { ...prev, [key]: { ...(prev[key] || {}), ...patch } };
            clearTimeout(saveTimer.current);
            saveTimer.current = setTimeout(() => save(nextA), 800);
            return nextA;
        });
    };

    // Retry when the connection returns; warn before leaving with unsaved work.
    useEffect(() => {
        const online = () => { if (dirty.current) save(answers); };
        const beforeUnload = (e) => { if (dirty.current) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("online", online);
        window.addEventListener("beforeunload", beforeUnload);
        return () => { window.removeEventListener("online", online); window.removeEventListener("beforeunload", beforeUnload); };
    }, [answers, save]);
    useEffect(() => () => clearTimeout(saveTimer.current), []);

    const goSection = (i) => { setStep(i); window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); };
    const focusQuestion = (key) => {
        const el = questionRefs.current[key];
        if (!el) return;
        el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
        el.querySelector('[role="radiogroup"], textarea, button')?.focus({ preventScroll: true });
    };
    const jumpToMissing = () => {
        if (!firstMissing) return;
        goSection(firstMissing.si);
        setTimeout(() => focusQuestion(firstMissing.key), 120);
    };

    const finishLater = async () => {
        clearTimeout(saveTimer.current);
        const ok = dirty.current ? await save(answers) : true;
        toast.success(ok ? "Saved — you can finish later" : "Saved on this device — it will sync when you're back online", { description: `${percent}% done · due ${fmtDate(data?.survey?.endAt)}` });
        router.push("/survey/my");
    };

    const submitting_ = useRef(false);
    const submit = async () => {
        if (submitting_.current) return; // ignore double clicks
        submitting_.current = true;
        setSubmitting(true);
        clearTimeout(saveTimer.current);
        try {
            const r = await PostCall(`survey/my/${assignmentId}/submit`, { answers }, user.token, { suppressErrorToast: true });
            dirty.current = false;
            try { localStorage.removeItem(localKey(assignmentId)); } catch { /* ignore */ }
            setNext(r?.data?.next || null);
            setConfirmOpen(false);
            setStep("done");
            surveyChanged();
        } catch (err) {
            const d = err?.response?.data;
            setConfirmOpen(false);
            if (err?.response?.status === 409) { await recheck(d?.message); return; }
            if (d?.fields) { setFieldErrors(d.fields); setStep("review"); }
            toast.error(d?.message || "Couldn't submit — please try again.");
        } finally { setSubmitting(false); submitting_.current = false; }
    };

    // ── Render ──
    if (error) {
        return <Centered icon={AlertTriangle} title="Survey unavailable" text={error} action={<Button asChild variant="outline"><Link href="/survey/my">Back to my surveys</Link></Button>} />;
    }
    if (!data) return <div className="max-w-5xl mx-auto p-4 space-y-4"><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>;

    const subject = data.assignment.subject || {};
    const period = data.survey.ratingPeriod;
    const ctx = data.context;
    const overdue = new Date(data.survey.endAt).getTime() < Date.now();

    if (step === "submitted") {
        return <Centered icon={CheckCircle2} tone="#10b981" title="Feedback submitted" text={`You submitted feedback for ${subject.name}${data.assignment.submittedAt ? ` on ${fmtDate(data.assignment.submittedAt)}` : ""}. Your answers are anonymous and aren't stored against your name, so they can't be shown here.`} action={<Button asChild variant="outline"><Link href="/survey/my">Back to my surveys</Link></Button>} />;
    }

    if (step === "done") {
        return (
            <motion.div initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="max-w-xl mx-auto p-6">
                <div className="rounded-3xl border bg-card p-10 text-center space-y-4">
                    <motion.div initial={reduceMotion ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}
                        className="mx-auto h-20 w-20 rounded-full flex items-center justify-center text-white" style={{ background: "#10b981" }}>
                        <CheckCircle2 className="h-11 w-11" />
                    </motion.div>
                    <h1 className="text-2xl font-bold text-foreground">Thank you!</h1>
                    <p className="text-muted-foreground">Your feedback for <b className="text-foreground">{subject.name}</b> was submitted. The person you rated never sees your name; survey managers can see who submitted it.</p>
                    {next ? (
                        <div className="rounded-2xl border p-4 flex items-center gap-3 text-left" style={{ background: soft, borderColor: accent }}>
                            <Avatar person={next.subject} size={40} />
                            <div className="flex-1 min-w-0"><p className="text-xs text-muted-foreground">Next</p><p className="font-semibold text-foreground truncate">{next.subject?.name}</p></div>
                            <Button onClick={() => router.push(`/survey/my/${next._id}`)} className="text-white" style={{ background: accent }}>Continue <ArrowRight className="h-4 w-4 ml-1" /></Button>
                        </div>
                    ) : <p className="text-sm text-muted-foreground flex items-center justify-center gap-1.5"><PartyPopper className="h-4 w-4" /> You're all done for this survey.</p>}
                    <Button asChild variant="ghost"><Link href="/survey/my">Back to my surveys</Link></Button>
                </div>
            </motion.div>
        );
    }

    // Welcome
    if (step === "welcome") {
        const minutes = Math.max(2, Math.round(allQs.length * 0.3));
        return (
            <div className="max-w-4xl mx-auto p-3 md:p-6">
                <div className="rounded-3xl border bg-card overflow-hidden">
                    <GradientHero className="px-6 py-8 md:px-8">
                        <HeroEyebrow>360° Feedback · {tpl.name}</HeroEyebrow>
                        <HeroTitle className="mt-2 md:text-3xl">{data.survey.title}</HeroTitle>
                        {period && <div className="mt-4"><HeroPill icon={CalendarRange}>Feedback on work during {period.label}</HeroPill></div>}
                    </GradientHero>
                    <div className="p-6 md:p-8 space-y-6">
                        <div className="flex items-center gap-4 rounded-2xl border p-4">
                            <Avatar person={subject} size={64} />
                            <div className="min-w-0">
                                <p className="text-xs text-muted-foreground">You are giving feedback on</p>
                                <p className="text-xl font-bold text-foreground truncate">{subject.name}</p>
                                <p className="text-sm text-muted-foreground">{[subject.designation, subject.department].filter(Boolean).join(" · ") || tpl.subjectLabel}</p>
                            </div>
                        </div>
                        {period && <WorkTogetherCard context={ctx || { sharedTasks: 0 }} period={period} subjectName={subject.name} accent={accent} soft={soft} />}
                        <div className="grid gap-3 sm:grid-cols-3 text-sm">
                            <Fact icon={ListChecks} label={`${allQs.length} questions`} sub={`${sections.length} short sections`} />
                            <Fact icon={Clock} label={`About ${minutes} minutes`} sub="Save and finish later any time" />
                            <Fact icon={Lock} label="Confidential" sub="The person you rate never sees your name; survey managers can" />
                        </div>
                        {data.survey.instructions && <p className="rounded-xl bg-muted/50 p-4 text-sm text-foreground whitespace-pre-wrap">{data.survey.instructions}</p>}
                        <div className="rounded-xl border p-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Rating guide</p>
                            <div className="grid gap-1.5 sm:grid-cols-5">
                                {scale.map((s) => { const c = scaleColor(s.value, scale.length); return (
                                    <div key={s.value} className="rounded-lg p-2" style={{ background: c.soft }}>
                                        <p className="text-xs font-bold" style={{ color: c.solid }}>{s.value} · {s.label}</p>
                                        <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">{s.guide}</p>
                                    </div>
                                ); })}
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className={`text-sm font-medium ${overdue ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>Due {fmtDate(data.survey.endAt)} · {daysLeftLabel(data.survey.endAt)}</p>
                            {editable ? (
                                <Button size="lg" onClick={() => goSection(Math.max(0, firstMissing ? firstMissing.si : 0))} className="text-white" style={{ background: accent }}>
                                    {percent > 0 ? `Continue where you left off (${percent}%)` : "Start"} <ArrowRight className="h-4 w-4 ml-1.5" />
                                </Button>
                            ) : <span className="text-sm text-muted-foreground">This survey is closed for answers.</span>}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const SaveIndicator = (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
            {saveState === "saving" && <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</>}
            {saveState === "saved" && <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Saved {savedAt ? new Date(savedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : ""}</>}
            {saveState === "offline" && <><WifiOff className="h-3.5 w-3.5 text-amber-500" /> Saved on this device — will sync</>}
        </span>
    );

    const header = (
        <>
        {period && <WorkTogetherSheet open={workOpen} onClose={() => setWorkOpen(false)} context={ctx} period={period} subjectName={subject.name} accent={accent} soft={soft} />}
        <div className="sticky top-0 z-30 -mx-3 md:mx-0 mb-4 border-b md:border md:rounded-2xl bg-background/95 backdrop-blur px-3 md:px-4 py-2.5">
            <div className="flex items-center gap-3">
                <Avatar person={subject} size={34} />
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground truncate">{subject.name} <span className="font-normal text-muted-foreground">· {tpl.name}</span></p>
                    <div className="flex items-center gap-2">
                        <div className="h-1.5 w-full max-w-[260px] rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, background: percent === 100 ? "#10b981" : accent }} /></div>
                        <span className="text-[11px] text-muted-foreground tabular-nums">{answeredReq}/{required.length}</span>
                    </div>
                </div>
                {period && (
                    <button type="button" onClick={() => setWorkOpen(true)} title="See the tasks you shared"
                        className="hidden md:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium hover:opacity-80" style={{ background: soft, color: accent }}>
                        <Briefcase className="h-3.5 w-3.5" /> {period.label} · {ctx?.sharedTasks || 0} shared task{ctx?.sharedTasks === 1 ? "" : "s"}
                    </button>
                )}
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-muted-foreground"><Lock className="h-3.5 w-3.5" /> Confidential</span>
                {SaveIndicator}
                {editable && <Button size="sm" variant="outline" onClick={finishLater}><Save className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">Save &amp; finish later</span><span className="sm:hidden">Later</span></Button>}
            </div>
        </div>
        </>
    );

    // Review
    if (step === "review") {
        return (
            <div className="max-w-5xl mx-auto p-3 md:p-6">
                {header}
                <div className="rounded-3xl border bg-card p-5 md:p-7 space-y-5">
                    <div>
                        <h2 className="text-xl font-bold text-foreground">Review your answers</h2>
                        <p className="text-sm text-muted-foreground">{firstMissing ? `${required.length - answeredReq} required question(s) still need an answer.` : "Everything required is answered. Check your answers, then submit."}</p>
                    </div>
                    {sections.map((s, si) => (
                        <div key={s.key} className="rounded-2xl border overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-2.5 bg-muted/40">
                                <p className="text-sm font-semibold text-foreground">{si + 1}. {s.title}</p>
                                {editable && <button type="button" onClick={() => goSection(si)} className="text-xs font-medium inline-flex items-center gap-1 hover:underline" style={{ color: accent }}><Pencil className="h-3 w-3" /> Edit</button>}
                            </div>
                            <div className="divide-y">
                                {s.questions.map((q) => {
                                    const a = answers[q.key];
                                    const missing = q.required && !isAnswered(q, a);
                                    const c = q.type === "rating" && a?.value ? scaleColor(a.value, scale.length) : null;
                                    return (
                                        <div key={q.key} className={`flex items-start gap-3 px-4 py-2 text-sm ${missing || fieldErrors[q.key] ? "bg-red-50/60 dark:bg-red-500/5" : ""}`}>
                                            <span className="flex-1 text-foreground">{q.title}{!q.required && <span className="text-muted-foreground"> (optional)</span>}</span>
                                            <span className="shrink-0 max-w-[55%] text-right">
                                                {missing ? <button type="button" onClick={() => { goSection(si); setTimeout(() => focusQuestion(q.key), 120); }} className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline">Answer</button>
                                                    : q.type === "rating" ? <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: c?.soft, color: c?.solid }}>{a.value} · {scale[a.value - 1]?.label}</span>
                                                    : q.type === "single_choice" ? <span className="text-xs text-foreground">{a?.value === "__other" ? `Other: ${a.text}` : a?.value || "—"}</span>
                                                    : <span className="text-xs text-muted-foreground line-clamp-2">{a?.text || "—"}</span>}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                    <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-background/95 backdrop-blur px-4 py-3">
                        <Button variant="ghost" onClick={() => goSection(sections.length - 1)}><ChevronLeft className="h-4 w-4 mr-1" /> Back</Button>
                        {firstMissing
                            ? <Button onClick={jumpToMissing} variant="outline">Answer missing ({required.length - answeredReq}) <ArrowRight className="h-4 w-4 ml-1" /></Button>
                            : <Button disabled={!editable} onClick={() => setConfirmOpen(true)} className="text-white" style={{ background: accent }}><Send className="h-4 w-4 mr-1.5" /> Submit feedback</Button>}
                    </div>
                </div>
                <Dialog open={confirmOpen} onOpenChange={(o) => !submitting && setConfirmOpen(o)}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2"><Lock className="h-5 w-5" style={{ color: accent }} /> Submit your feedback?</DialogTitle>
                            <DialogDescription>The person you rate sees your answers without your name; survey managers can see who submitted it. You won't be able to change them after submitting.</DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting}>Keep editing</Button>
                            <Button onClick={submit} disabled={submitting} className="text-white" style={{ background: accent }}>{submitting ? "Submitting…" : "Submit"}</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        );
    }

    // Section
    const si = step;
    const s = sections[si];
    return (
        <div className="max-w-6xl mx-auto p-3 md:p-6">
            {header}
            <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)_220px] items-start">
                {/* Section rail */}
                <nav className="hidden lg:block sticky top-24 rounded-2xl border bg-card p-2" aria-label="Sections">
                    {sections.map((sec, i) => {
                        const st = secStats[i];
                        const active = i === si;
                        return (
                            <button key={sec.key} type="button" onClick={() => goSection(i)}
                                className={`w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors ${active ? "font-semibold" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"}`}
                                style={active ? { background: soft, color: accent } : undefined}>
                                {st.complete ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" /> : st.started ? <CircleDot className="h-4 w-4 shrink-0" style={{ color: accent }} /> : <Circle className="h-4 w-4 shrink-0" />}
                                <span className="flex-1 truncate">{sec.title}</span>
                                {st.total > 0 && <span className="text-[10px] tabular-nums">{st.done}/{st.total}</span>}
                            </button>
                        );
                    })}
                    <button type="button" onClick={() => setStep("review")} className="mt-1 w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-muted-foreground hover:bg-muted/60 hover:text-foreground">
                        <Send className="h-4 w-4" /> Review &amp; submit
                    </button>
                </nav>

                {/* Questions */}
                <AnimatePresence mode="wait" initial={false}>
                    <motion.section key={s.key} initial={reduceMotion ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduceMotion ? { opacity: 1 } : { opacity: 0, x: -16 }} transition={{ duration: 0.18 }} className="space-y-4 min-w-0">
                        <div className="px-1">
                            <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>Section {si + 1} of {sections.length}</p>
                            <h2 className="text-xl md:text-2xl font-bold text-foreground">{s.title}</h2>
                            {s.description && <p className="text-sm text-muted-foreground mt-0.5">{s.description}</p>}
                        </div>
                        {s.questions.map((q, qi) => {
                            const a = answers[q.key];
                            const err = fieldErrors[q.key];
                            const answered = isAnswered(q, a);
                            const nextKey = s.questions[qi + 1]?.key;
                            return (
                                <div key={q.key} ref={(el) => { questionRefs.current[q.key] = el; }}
                                    className={`rounded-2xl border bg-card p-4 md:p-5 transition-shadow scroll-mt-28 ${err ? "border-red-400" : answered ? "" : "hover:shadow-sm"}`}>
                                    <div className="flex items-start gap-3 mb-3">
                                        <span className={`h-7 w-7 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${answered ? "text-white" : "bg-muted text-muted-foreground"}`} style={answered ? { background: "#10b981" } : undefined}>
                                            {answered ? "✓" : allQs.findIndex((x) => x.key === q.key) + 1}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="font-semibold text-foreground">{q.title}{!q.required && <span className="ml-1.5 text-xs font-normal text-muted-foreground">optional</span>}</p>
                                            {q.prompt && <p className="text-sm text-muted-foreground mt-0.5">{q.prompt}</p>}
                                        </div>
                                    </div>
                                    {q.type === "rating" && (
                                        <RatingScale scale={scale} value={a?.value} disabled={!editable} name={q.title}
                                            onChange={(v) => { change(q.key, { value: v }); if (nextKey && !isAnswered(s.questions[qi + 1], answers[nextKey])) setTimeout(() => focusQuestion(nextKey), 180); }} />
                                    )}
                                    {q.type === "single_choice" && (
                                        <div className="space-y-2">
                                            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={q.title}>
                                                {[...(q.options || []), ...(q.allowOther ? ["__other"] : [])].map((o) => {
                                                    const on = a?.value === o;
                                                    return (
                                                        <button key={o} type="button" role="radio" aria-checked={on} disabled={!editable} onClick={() => change(q.key, { value: o })}
                                                            className={`rounded-full border-2 px-3.5 py-1.5 text-sm transition-colors min-h-[40px] ${on ? "font-semibold" : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/20"}`}
                                                            style={on ? { background: soft, borderColor: accent, color: accent } : undefined}>
                                                            {on && <CheckCircle2 className="inline h-4 w-4 mr-1 -mt-0.5" />}{o === "__other" ? "Other…" : o}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            {a?.value === "__other" && (
                                                <input autoFocus value={a.text || ""} maxLength={200} disabled={!editable} onChange={(e) => change(q.key, { text: e.target.value })} placeholder="Please describe"
                                                    className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2" style={{ "--tw-ring-color": accent }} />
                                            )}
                                        </div>
                                    )}
                                    {q.type === "text" && (
                                        <div>
                                            <textarea rows={3} value={a?.text || ""} maxLength={q.maxLength || 1000} disabled={!editable} onChange={(e) => change(q.key, { text: e.target.value })}
                                                placeholder="Specific examples help most…"
                                                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 resize-y" style={{ "--tw-ring-color": accent }} />
                                            <p className="text-right text-[11px] text-muted-foreground tabular-nums">{(a?.text || "").length}/{q.maxLength || 1000}</p>
                                        </div>
                                    )}
                                    {err && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{err}</p>}
                                </div>
                            );
                        })}
                        <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-background/95 backdrop-blur px-4 py-3">
                            <Button variant="ghost" onClick={() => (si === 0 ? setStep("welcome") : goSection(si - 1))}><ChevronLeft className="h-4 w-4 mr-1" /> Back</Button>
                            {firstMissing && <button type="button" onClick={jumpToMissing} className="text-xs text-muted-foreground hover:text-foreground hover:underline">Jump to unanswered</button>}
                            {si < sections.length - 1
                                ? <Button onClick={() => goSection(si + 1)} className="text-white" style={{ background: accent }}>Next: {sections[si + 1].title} <ChevronRight className="h-4 w-4 ml-1" /></Button>
                                : <Button onClick={() => setStep("review")} className="text-white" style={{ background: accent }}>Review &amp; submit <ChevronRight className="h-4 w-4 ml-1" /></Button>}
                        </div>
                    </motion.section>
                </AnimatePresence>

                {/* Scale legend */}
                <aside className="hidden lg:block sticky top-24 rounded-2xl border bg-card p-4 space-y-2">
                    {period && (
                        <button type="button" onClick={() => setWorkOpen(true)} className="w-full text-left rounded-xl p-3 mb-2 hover:opacity-90" style={{ background: soft }}>
                            <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: accent }}>Your work together</p>
                            <p className="text-sm text-foreground mt-0.5"><b>{ctx?.sharedTasks || 0}</b> task{ctx?.sharedTasks === 1 ? "" : "s"} in {period.label}</p>
                            {ctx?.sharedTasks > 0 && <p className="text-[11px] text-muted-foreground">You {ctx.raterHours}h · them {ctx.subjectHours}h · see tasks →</p>}
                        </button>
                    )}
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5"><Info className="h-3.5 w-3.5" /> Rating guide</p>
                    {scale.map((x) => { const c = scaleColor(x.value, scale.length); return (
                        <div key={x.value} className="flex gap-2">
                            <span className="h-6 w-6 shrink-0 rounded-md text-xs font-bold flex items-center justify-center" style={{ background: c.soft, color: c.solid }}>{x.value}</span>
                            <div className="min-w-0"><p className="text-xs font-semibold text-foreground">{x.label}</p><p className="text-[11px] text-muted-foreground leading-snug">{x.guide}</p></div>
                        </div>
                    ); })}
                    <p className="pt-2 text-[11px] text-muted-foreground border-t">Tip: press <kbd className="rounded border px-1">1</kbd>–<kbd className="rounded border px-1">5</kbd> to answer the selected question.</p>
                </aside>
            </div>
        </div>
    );
}

function Fact({ icon: Icon, label, sub }) {
    return (
        <div className="rounded-xl border p-3 flex items-start gap-2.5">
            <Icon className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div><p className="font-semibold text-foreground">{label}</p><p className="text-xs text-muted-foreground">{sub}</p></div>
        </div>
    );
}

function Centered({ icon: Icon, title, text, action, tone }) {
    return (
        <div className="max-w-lg mx-auto p-6">
            <div className="rounded-3xl border bg-card p-10 text-center space-y-3">
                <Icon className="h-12 w-12 mx-auto" style={{ color: tone || "hsl(var(--muted-foreground))" }} />
                <h1 className="text-xl font-bold text-foreground">{title}</h1>
                <p className="text-sm text-muted-foreground">{text}</p>
                {action}
            </div>
        </div>
    );
}
