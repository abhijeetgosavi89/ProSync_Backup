"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { Check, ChevronLeft, ChevronRight, FileText, CalendarDays, Users, Rocket, AlertTriangle, Bell, Mail, Save, CalendarRange, Clock } from "lucide-react";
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
    const [form, setForm] = useState({ templateId: params?.get("templateId") || "", title: "", instructions: "", startAt: todayKey(), endAt: plus(todayKey(), 7), reminderPlan: [3, 1, 0, -1], allowLate: false });
    // What the feedback is about. Defaults to last calendar month.
    const [period, setPeriod] = useState(() => ({ preset: "last_month", ...presetRange("last_month") }));
    const [titleAuto, setTitleAuto] = useState(true); // keep the suggested title in sync with the period until edited
    const [pairs, setPairs] = useState([]); // [{raterId, subjectId}]
    const [loading, setLoading] = useState(!!draftId);
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(false);

    const empById = useMemo(() => new Map(employees.filter((e) => !e.isDeleted).map((e) => [String(e._id), e])), [employees]);

    useEffect(() => {
        if (!user?.token) return;
        GetCall("survey/templates", null, user.token, { suppressErrorToast: true }).then((r) => setTemplates(r?.data?.templates || [])).catch(() => setTemplates([]));
        if (!draftId) return;
        GetCall(`survey/surveys/${draftId}`, null, user.token, { suppressErrorToast: true })
            .then((r) => {
                const s = r.data.survey;
                if (s.status !== "draft") { router.replace(`/survey/${s._id}`); return; }
                setForm({ templateId: String(s.templateId), title: s.title, instructions: s.instructions || "", startAt: s.startAt.slice(0, 10), endAt: new Date(s.endAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), reminderPlan: s.reminderPlan || [], allowLate: !!s.allowLate });
                const rp = periodFromServer(s.ratingPeriod);
                if (rp) setPeriod(rp);
                setTitleAuto(false);
                setPairs((r.data.assignments || []).map((a) => ({ raterId: String(a.raterId), subjectId: String(a.subjectId) })));
                setStep(2);
            })
            .catch(() => toast.error("Couldn't load the draft"))
            .finally(() => setLoading(false));
    }, [user?.token, draftId, router]);

    const tpl = templates?.find((t) => String(t._id) === String(form.templateId));
    const label = periodLabel(period.from, period.to);
    // Suggested title follows the form + period until the manager types their own.
    useEffect(() => { if (tpl && (titleAuto || !form.title) && !periodError(period)) setForm((f) => ({ ...f, title: `${tpl.name} — ${label}` })); }, [tpl, label]); // eslint-disable-line react-hooks/exhaustive-deps
    const coWork = useCoWorkMatrix(step >= 2 ? period : null);
    const ratingPeriod = { from: period.from, to: period.to, preset: period.preset, label };

    const raters = [...new Set(pairs.map((p) => p.raterId))];
    const subjects = [...new Set(pairs.map((p) => p.subjectId))];

    const canNext = [
        !!form.templateId,
        form.title.trim() && form.endAt && form.endAt >= form.startAt && form.endAt >= todayKey() && !periodError(period),
        pairs.length > 0,
        true,
    ][step];

    /** Save the draft (create or update + pairs). Returns the id. */
    const saveDraft = async (silent = false) => {
        setBusy(true);
        try {
            let id = surveyId;
            if (!id) {
                const r = await PostCall("survey/surveys", { ...form, ratingPeriod, pairs }, user.token, { suppressErrorToast: true });
                id = r.data.survey._id;
                setSurveyId(id);
                router.replace(`/survey/new?id=${id}`, { scroll: false });
            } else {
                await PatchCall(`survey/surveys/${id}`, { ...form, ratingPeriod }, user.token, { suppressErrorToast: true });
                const r = await PutCall(`survey/surveys/${id}/pairs`, { pairs }, user.token, { suppressErrorToast: true });
                const rej = (r.data.rejected || []).filter((x) => x.reason !== "missing");
                if (rej.length) toast.warning(`${rej.length} pair(s) skipped`, { description: [...new Set(rej.map((x) => x.reason))].join(", ") });
            }
            if (!silent) toast.success("Draft saved");
            return id;
        } catch (err) {
            toast.error(err?.response?.data?.message || "Couldn't save the draft");
            return null;
        } finally { setBusy(false); }
    };

    const launch = async () => {
        const id = await saveDraft(true);
        if (!id) return;
        setBusy(true);
        try {
            const r = await PostCall(`survey/surveys/${id}/launch`, {}, user.token, { suppressErrorToast: true });
            const none = r?.data?.noSharedWork || 0;
            toast.success(r?.data?.message || "Survey launched", { description: `Raters have been notified in-app and by email.${none ? ` ${none} pair(s) had no shared tasks in ${label}.` : ""}` });
            router.push(`/survey/${id}`);
        } catch (err) { toast.error(err?.response?.data?.message || "Couldn't launch"); }
        finally { setBusy(false); setConfirm(false); }
    };

    if (loading || templates === null) return <SurveyShell title="New survey"><Skeleton className="h-[60vh] rounded-2xl" /></SurveyShell>;

    return (
        <SurveyShell
            title={draftId ? "Continue survey setup" : "New survey"}
            subtitle={<Link href="/survey" className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="h-4 w-4" /> All surveys</Link>}
            actions={<Button variant="outline" onClick={() => saveDraft()} disabled={busy || !form.templateId || !form.title.trim()}><Save className="h-4 w-4 mr-1.5" /> Save draft</Button>}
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

            {step === 0 && (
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

            {step === 2 && <PairsPicker employees={employees} empById={empById} pairs={pairs} setPairs={setPairs} tpl={tpl} accent={accent} soft={soft} period={period} coWork={coWork} />}

            {step === 3 && (
                <div className="grid gap-4 lg:grid-cols-3">
                    <section className="rounded-2xl border bg-card p-5 space-y-3 lg:col-span-2">
                        <p className="font-semibold text-foreground">{form.title}</p>
                        <div className="grid gap-2 sm:grid-cols-4 text-sm">
                            <Stat label="Form" value={tpl?.name} />
                            <Stat label="Pairs" value={pairs.length} />
                            <Stat label="Raters" value={raters.length} />
                            <Stat label="People rated" value={subjects.length} />
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 text-sm">
                            <div className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground flex items-center gap-1"><CalendarRange className="h-3.5 w-3.5" /> Feedback is about</p><p className="font-semibold text-foreground">{label}</p><p className="text-[11px] text-muted-foreground">{fmtDate(period.from)} – {fmtDate(period.to)}</p></div>
                            <div className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Survey open</p><p className="font-semibold text-foreground">{fmtDate(form.startAt, { day: "numeric", month: "short" })} → {fmtDate(form.endAt)}</p><p className="text-[11px] text-muted-foreground">{form.allowLate ? "Late answers accepted" : "Closes end of day"}</p></div>
                        </div>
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
            )}

            {/* Footer */}
            <div className="sticky bottom-3 flex items-center justify-between gap-2 rounded-2xl border bg-background/95 backdrop-blur px-4 py-3">
                <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}><ChevronLeft className="h-4 w-4 mr-1" /> Back</Button>
                <span className="text-xs text-muted-foreground hidden sm:inline">{pairs.length} pair(s) · {raters.length} rater(s) · {subjects.length} person(s) rated</span>
                {step < 3
                    ? <Button disabled={!canNext || busy} onClick={async () => { if (step === 2) await saveDraft(true); setStep((s) => s + 1); }} className="text-white" style={{ background: accent }}>Next <ChevronRight className="h-4 w-4 ml-1" /></Button>
                    : <Button disabled={busy || !pairs.length} onClick={() => setConfirm(true)} className="text-white" style={{ background: accent }}><Rocket className="h-4 w-4 mr-1.5" /> Launch survey</Button>}
            </div>

            <Dialog open={confirm} onOpenChange={(o) => !busy && setConfirm(o)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Launch “{form.title}”?</DialogTitle>
                        <DialogDescription>{raters.length} rater(s) will be notified in-app and by email. The form&apos;s questions are frozen for this survey.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirm(false)} disabled={busy}>Not yet</Button>
                        <Button onClick={launch} disabled={busy} className="text-white" style={{ background: accent }}>{busy ? "Launching…" : "Launch"}</Button>
                    </DialogFooter>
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
