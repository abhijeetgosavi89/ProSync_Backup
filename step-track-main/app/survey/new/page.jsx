"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { Check, ChevronLeft, ChevronRight, FileText, CalendarDays, Users, Rocket, Search, X, AlertTriangle, Bell, Mail, Save, ClipboardPaste, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { GetCall, PostCall, PutCall, PatchCall } from "@/app/assets/apicall";
import { useEmployees } from "@/app/hooks/useEmployees";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SurveyShell from "@/app/components/survey/SurveyShell";
import { Avatar, useAccent, fmtDate } from "@/app/components/survey/surveyUi";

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
const nameOf = (e) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || e?.email || "—";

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
                setPairs((r.data.assignments || []).map((a) => ({ raterId: String(a.raterId), subjectId: String(a.subjectId) })));
                setStep(2);
            })
            .catch(() => toast.error("Couldn't load the draft"))
            .finally(() => setLoading(false));
    }, [user?.token, draftId, router]);

    const tpl = templates?.find((t) => String(t._id) === String(form.templateId));
    useEffect(() => { if (tpl && !form.title) setForm((f) => ({ ...f, title: `${tpl.name} — ${new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" })}` })); }, [tpl]); // eslint-disable-line react-hooks/exhaustive-deps

    const raters = [...new Set(pairs.map((p) => p.raterId))];
    const subjects = [...new Set(pairs.map((p) => p.subjectId))];

    const canNext = [
        !!form.templateId,
        form.title.trim() && form.endAt && form.endAt >= form.startAt && form.endAt >= todayKey(),
        pairs.length > 0,
        true,
    ][step];

    /** Save the draft (create or update + pairs). Returns the id. */
    const saveDraft = async (silent = false) => {
        setBusy(true);
        try {
            let id = surveyId;
            if (!id) {
                const r = await PostCall("survey/surveys", { ...form, pairs }, user.token, { suppressErrorToast: true });
                id = r.data.survey._id;
                setSurveyId(id);
                router.replace(`/survey/new?id=${id}`, { scroll: false });
            } else {
                await PatchCall(`survey/surveys/${id}`, form, user.token, { suppressErrorToast: true });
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
            toast.success(r?.data?.message || "Survey launched", { description: "Raters have been notified in-app and by email." });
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
                <section className="max-w-3xl rounded-2xl border bg-card p-5 space-y-4">
                    <label className="block space-y-1"><span className="text-xs font-medium text-muted-foreground">Survey title *</span>
                        <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} /></label>
                    <label className="block space-y-1"><span className="text-xs font-medium text-muted-foreground">Instructions for raters (optional)</span>
                        <textarea rows={3} value={form.instructions} onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))} placeholder="e.g. Please rate based on the last 3 months of work."
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none" /></label>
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
            )}

            {step === 2 && <PairsPicker employees={employees} empById={empById} pairs={pairs} setPairs={setPairs} tpl={tpl} accent={accent} soft={soft} />}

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
                        <p className="text-sm text-muted-foreground">Open {fmtDate(form.startAt)} → closes end of <b className="text-foreground">{fmtDate(form.endAt)}</b>{form.allowLate ? " (late answers accepted)" : ""}.</p>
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
                            <p className="text-muted-foreground">Your feedback has been requested. Please complete it by {fmtDate(form.endAt, { day: "numeric", month: "short" })}. Your answers are <b>anonymous</b> and you can save and finish later.</p>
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

/** Two-column pair builder: pick a rater on the left, tick who they rate on the right. */
function PairsPicker({ employees, empById, pairs, setPairs, tpl, accent, soft }) {
    const [rater, setRater] = useState(null);
    const [qL, setQL] = useState("");
    const [qR, setQR] = useState("");
    const [paste, setPaste] = useState(false);
    const [pasteText, setPasteText] = useState("");
    const active = employees.filter((e) => !e.isDeleted).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    const match = (e, q) => !q || `${nameOf(e)} ${e.designation || ""} ${e.department || ""} ${e.email || ""}`.toLowerCase().includes(q.toLowerCase());
    const countFor = (id) => pairs.filter((p) => p.raterId === id).length;
    const raterSubjects = new Set(pairs.filter((p) => p.raterId === rater).map((p) => p.subjectId));

    const toggle = (subjectId) => {
        if (!rater || subjectId === rater) return;
        setPairs((ps) => (ps.some((p) => p.raterId === rater && p.subjectId === subjectId) ? ps.filter((p) => !(p.raterId === rater && p.subjectId === subjectId)) : [...ps, { raterId: rater, subjectId }]));
    };
    const byEmail = useMemo(() => new Map(active.map((e) => [String(e.email || "").toLowerCase(), e])), [active]);
    const applyPaste = () => {
        let added = 0, bad = 0;
        const next = [...pairs];
        for (const line of pasteText.split(/\r?\n/)) {
            const [a, b] = line.split(/[,\t;]/).map((x) => x.trim().toLowerCase());
            if (!a || !b) continue;
            const r = byEmail.get(a), s = byEmail.get(b);
            if (!r || !s || r._id === s._id) { bad++; continue; }
            if (next.some((p) => p.raterId === String(r._id) && p.subjectId === String(s._id))) continue;
            next.push({ raterId: String(r._id), subjectId: String(s._id) });
            added++;
        }
        setPairs(next);
        setPaste(false);
        setPasteText("");
        toast.success(`${added} pair(s) added${bad ? ` · ${bad} line(s) not recognised` : ""}`);
    };

    return (
        <div className="space-y-4">
            <div className="rounded-xl border px-4 py-2.5 text-sm flex flex-wrap items-center gap-2" style={{ background: soft }}>
                <b className="text-foreground">{tpl?.raterLabel || "Rater"}</b><span className="text-muted-foreground">rates</span><b className="text-foreground">{tpl?.subjectLabel || "person"}</b>
                <span className="text-muted-foreground">— pick a rater, then tick the people they will give feedback on.</span>
                <Button size="sm" variant="ghost" className="ml-auto h-8 text-xs" onClick={() => setPaste(true)}><ClipboardPaste className="h-3.5 w-3.5 mr-1" /> Paste list</Button>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border bg-card overflow-hidden">
                    <div className="px-4 py-3 border-b space-y-2">
                        <p className="text-sm font-semibold text-foreground">1. Rater ({tpl?.raterLabel || "who gives feedback"})</p>
                        <div className="relative"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={qL} onChange={(e) => setQL(e.target.value)} placeholder="Search name, designation…" className="pl-8 h-9" /></div>
                    </div>
                    <ul className="max-h-[52vh] overflow-y-auto divide-y">
                        {active.filter((e) => match(e, qL)).map((e) => {
                            const id = String(e._id), on = rater === id, n = countFor(id);
                            return (
                                <li key={id}>
                                    <button type="button" onClick={() => setRater(id)} className={`w-full flex items-center gap-3 px-4 py-2 text-left ${on ? "" : "hover:bg-muted/50"}`} style={on ? { background: soft } : undefined}>
                                        <Avatar person={{ name: nameOf(e), color: e.color, initials: e.initials }} size={32} />
                                        <span className="flex-1 min-w-0"><span className="block text-sm font-medium text-foreground truncate">{nameOf(e)}</span><span className="block text-[11px] text-muted-foreground truncate">{e.designation || "—"}</span></span>
                                        {n > 0 && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white" style={{ background: accent }}>{n}</span>}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </section>
                <section className="rounded-2xl border bg-card overflow-hidden">
                    <div className="px-4 py-3 border-b space-y-2">
                        <p className="text-sm font-semibold text-foreground">2. {rater ? <>People <span style={{ color: accent }}>{nameOf(empById.get(rater))}</span> will rate</> : `${tpl?.subjectLabel || "People"} to rate`}</p>
                        <div className="relative"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={qR} onChange={(e) => setQR(e.target.value)} placeholder="Search…" className="pl-8 h-9" disabled={!rater} /></div>
                    </div>
                    {!rater ? (
                        <div className="py-16 text-center text-sm text-muted-foreground"><UserPlus className="h-8 w-8 mx-auto mb-2" />Choose a rater on the left first.</div>
                    ) : (
                        <ul className="max-h-[52vh] overflow-y-auto divide-y">
                            {active.filter((e) => String(e._id) !== rater && match(e, qR)).map((e) => {
                                const id = String(e._id), on = raterSubjects.has(id);
                                return (
                                    <li key={id}>
                                        <label className={`flex items-center gap-3 px-4 py-2 cursor-pointer ${on ? "" : "hover:bg-muted/50"}`} style={on ? { background: soft } : undefined}>
                                            <input type="checkbox" checked={on} onChange={() => toggle(id)} className="h-4 w-4" />
                                            <Avatar person={{ name: nameOf(e), color: e.color, initials: e.initials }} size={30} />
                                            <span className="flex-1 min-w-0"><span className="block text-sm text-foreground truncate">{nameOf(e)}</span><span className="block text-[11px] text-muted-foreground truncate">{e.designation || "—"}</span></span>
                                        </label>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>

            {pairs.length > 0 && (
                <section className="rounded-2xl border bg-card overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b">
                        <p className="text-sm font-semibold text-foreground">Pairs ({pairs.length})</p>
                        <Button size="sm" variant="ghost" className="h-8 text-xs text-red-600" onClick={() => setPairs([])}>Clear all</Button>
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-card"><tr className="text-[11px] uppercase tracking-wide text-muted-foreground"><th className="text-left font-medium px-4 py-2">Rater</th><th /><th className="text-left font-medium px-4 py-2">Rates</th><th /></tr></thead>
                            <tbody>
                                {pairs.map((p, i) => {
                                    const r = empById.get(p.raterId), s = empById.get(p.subjectId);
                                    return (
                                        <tr key={`${p.raterId}|${p.subjectId}`} className="border-t">
                                            <td className="px-4 py-1.5"><span className="text-foreground">{r ? nameOf(r) : <span className="text-red-600 inline-flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> inactive</span>}</span> <span className="text-[11px] text-muted-foreground">{r?.designation}</span></td>
                                            <td className="text-muted-foreground">→</td>
                                            <td className="px-4 py-1.5"><span className="text-foreground">{s ? nameOf(s) : <span className="text-red-600">inactive</span>}</span> <span className="text-[11px] text-muted-foreground">{s?.designation}</span></td>
                                            <td className="px-2"><button type="button" aria-label="Remove pair" onClick={() => setPairs((ps) => ps.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-red-600"><X className="h-4 w-4" /></button></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <Dialog open={paste} onOpenChange={setPaste}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Paste pairs</DialogTitle>
                        <DialogDescription>One pair per line: <code>rater email, person-rated email</code> (comma, tab or semicolon). Copy two columns straight from Excel.</DialogDescription>
                    </DialogHeader>
                    <textarea rows={8} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={"ravi@stepron.com, asha@stepron.com\nmina@stepron.com, asha@stepron.com"}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none" />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPaste(false)}>Cancel</Button>
                        <Button onClick={applyPaste} disabled={!pasteText.trim()} className="text-white" style={{ background: accent }}>Add pairs</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
