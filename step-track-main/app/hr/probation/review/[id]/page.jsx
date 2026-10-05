"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { ChevronLeft, BadgeCheck, CalendarPlus, UserRoundX, Send, Lock } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { StarRating } from "@/app/onboarding/components/ui";
import { useAccentColors } from "../../../components/HrShell";
import { isHrViewer } from "../../../components/HrGuard";
import { fmtDate, personName, daysUntil, Avatar } from "../../../components/hrUtils";

const AREAS = [
    { key: "quality", label: "Quality of work" },
    { key: "delivery", label: "Delivery & ownership" },
    { key: "attitude", label: "Attitude & teamwork" },
    { key: "learning", label: "Learning & growth" },
];
const RATING_LABELS = ["Poor", "Needs improvement", "Meets expectations", "Exceeds", "Outstanding"];
const OPTIONS = [
    { value: "confirm", label: "Confirm", icon: BadgeCheck, tone: "#10b981", hint: "Ready to be confirmed" },
    { value: "extend", label: "Extend probation", icon: CalendarPlus, tone: "#f59e0b", hint: "Needs more time" },
    { value: "terminate", label: "Do not confirm", icon: UserRoundX, tone: "#ef4444", hint: "End employment" },
];

/**
 * Probation review — the reviewing manager fills the form (they don't need HR
 * access); HR records the decision. The backend checks reviewer-or-HR.
 */
export default function ProbationReviewPage() {
    const { id } = useParams();
    const router = useRouter();
    const user = useSelector((s) => s.user?.user);
    const { accent } = useAccentColors();
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [form, setForm] = useState({ ratings: {}, managerComments: "", recommendation: "", recommendedExtendMonths: 3 });
    const [decision, setDecision] = useState({ decision: "", extendMonths: 3, hrComments: "", issueLetter: true, lastWorkingDay: "" });
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall(`hr/probation/${id}`, null, user.token, { suppressErrorToast: true });
            setData(r?.data);
            const rv = r?.data?.review;
            if (rv?.recommendation) setDecision((d) => ({ ...d, decision: rv.recommendation, extendMonths: rv.recommendedExtendMonths || 3 }));
        } catch (err) { setError(err?.response?.data?.message || "This review couldn't be loaded."); }
    }, [user?.token, id]);
    useEffect(() => { load(); }, [load]);

    const submitManager = async () => {
        setBusy(true);
        try {
            await PutCall(`hr/probation/${id}/manager`, form, user.token, { suppressErrorToast: true });
            addToast({ title: "Review submitted", description: "HR has been notified.", color: "success" });
            load();
        } catch (err) { toastApiError(err, "Couldn't submit"); }
        finally { setBusy(false); }
    };

    const submitDecision = async () => {
        setBusy(true);
        try {
            const r = await PostCall(`hr/probation/${id}/decide`, decision, user.token, { suppressErrorToast: true, timeout: 120000 });
            const d = r?.data || {};
            addToast({
                title: "Decision recorded",
                description: d.letter?.refNo ? `Letter ${d.letter.refNo} issued.` : d.letter?.error ? `Letter not generated: ${d.letter.error}` : d.exitCaseId ? "An exit case has been opened." : undefined,
                color: d.letter?.error ? "warning" : "success",
            });
            if (d.exitCaseId) router.push(`/hr/exits/${d.exitCaseId}`);
            else load();
        } catch (err) { toastApiError(err, "Couldn't record the decision"); }
        finally { setBusy(false); }
    };

    if (error) {
        return (
            <div className="p-6">
                <div className="rounded-2xl border border-border bg-card py-14 text-center">
                    <Lock className="h-9 w-9 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">{error}</p>
                </div>
            </div>
        );
    }
    if (!data) return <div className="p-6"><Skeleton className="h-[70vh] rounded-2xl" /></div>;

    const { review: r, canEditManager, canDecide } = data;
    const emp = r.employeeId || {};
    const d = daysUntil(r.probationEndDate);
    const managerDone = !!r.managerSubmittedAt;
    const allRated = AREAS.every((a) => form.ratings[a.key]);

    return (
        <div className="p-3 md:p-6 space-y-5 max-w-4xl mx-auto">
            {isHrViewer(user) && <Link href="/hr/probation" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" /> Probation board</Link>}

            <section className="rounded-2xl border border-border bg-card p-5 flex flex-wrap items-center gap-4">
                <Avatar person={emp} size={14} />
                <div className="flex-1 min-w-[200px]">
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: accent }}>Probation review</p>
                    <h1 className="text-xl font-bold text-foreground">{personName(emp)}</h1>
                    <p className="text-sm text-muted-foreground">{emp.designation || "—"}{emp.department ? ` · ${emp.department}` : ""} · joined {fmtDate(emp.dateOfJoining)}</p>
                </div>
                <div className="text-right">
                    <p className="text-xs text-muted-foreground">Probation ends</p>
                    <p className="text-lg font-semibold text-foreground">{fmtDate(r.probationEndDate)}</p>
                    {r.status !== "decided" && d !== null && <p className={`text-xs font-medium ${d < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>{d < 0 ? `${-d} days overdue` : `${d} days left`}</p>}
                </div>
            </section>

            {/* Manager section */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-5">
                <div>
                    <h2 className="text-base font-semibold text-foreground">Manager&apos;s assessment</h2>
                    <p className="text-xs text-muted-foreground">{r.reviewerId ? `Reviewer: ${personName(r.reviewerId)}` : "No manager set — HR reviews directly."}{managerDone ? ` · submitted ${fmtDate(r.managerSubmittedAt)}` : ""}</p>
                </div>

                {canEditManager ? (
                    <>
                        <div className="space-y-3">
                            {AREAS.map((a) => (
                                <div key={a.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-4 py-2.5">
                                    <span className="text-sm font-medium text-foreground">{a.label}</span>
                                    <StarRating value={form.ratings[a.key] || 0} labels={RATING_LABELS} onChange={(v) => setForm((f) => ({ ...f, ratings: { ...f.ratings, [a.key]: v } }))} />
                                </div>
                            ))}
                        </div>
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Comments — strengths, gaps, examples</span>
                            <Textarea rows={5} value={form.managerComments} onChange={(e) => setForm((f) => ({ ...f, managerComments: e.target.value }))} />
                        </label>
                        <Choice value={form.recommendation} onChange={(v) => setForm((f) => ({ ...f, recommendation: v }))} label="Your recommendation" />
                        {form.recommendation === "extend" && (
                            <label className="flex items-center gap-3 text-sm text-foreground">Extend by
                                <Input type="number" min={1} max={6} className="w-20" value={form.recommendedExtendMonths} onChange={(e) => setForm((f) => ({ ...f, recommendedExtendMonths: e.target.value }))} /> months
                            </label>
                        )}
                        <div className="flex justify-end">
                            <Button onClick={submitManager} disabled={busy || !form.recommendation || !allRated} className="text-white" style={{ background: accent }}>
                                <Send className="h-4 w-4 mr-1.5" /> {busy ? "Submitting…" : "Submit to HR"}
                            </Button>
                        </div>
                        {!allRated && <p className="text-[11px] text-muted-foreground text-right -mt-3">Rate all four areas to submit.</p>}
                    </>
                ) : managerDone ? (
                    <div className="space-y-3">
                        <div className="grid gap-2 sm:grid-cols-2">
                            {AREAS.map((a) => (
                                <div key={a.key} className="flex items-center justify-between rounded-xl border border-border px-3 py-2">
                                    <span className="text-sm text-foreground">{a.label}</span>
                                    <span className="text-sm font-semibold" style={{ color: accent }}>{r.ratings?.[a.key] ? `${r.ratings[a.key]}/5` : "—"}</span>
                                </div>
                            ))}
                        </div>
                        {r.managerComments && <p className="text-sm text-foreground whitespace-pre-wrap rounded-xl bg-muted/40 p-3">{r.managerComments}</p>}
                        <p className="text-sm text-muted-foreground">Recommendation: <span className="font-semibold text-foreground">{OPTIONS.find((o) => o.value === r.recommendation)?.label}{r.recommendation === "extend" ? ` by ${r.recommendedExtendMonths} months` : ""}</span></p>
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground">Waiting for the manager&apos;s review.</p>
                )}
            </section>

            {/* HR decision */}
            {r.status === "decided" ? (
                <section className="rounded-2xl border border-border bg-card p-5 space-y-1.5">
                    <h2 className="text-base font-semibold text-foreground">HR decision</h2>
                    <p className="text-sm text-foreground">
                        <span className="font-semibold">{OPTIONS.find((o) => o.value === r.hrDecision)?.label}</span>
                        {r.hrDecision === "extend" ? ` by ${r.extendMonths} months` : ""} · {fmtDate(r.decidedAt)}{r.decidedBy ? ` by ${personName(r.decidedBy)}` : ""}
                    </p>
                    {r.hrComments && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{r.hrComments}</p>}
                </section>
            ) : canDecide && (
                <section className="rounded-2xl border-2 p-5 space-y-4 bg-card" style={{ borderColor: accent }}>
                    <div>
                        <h2 className="text-base font-semibold text-foreground">HR decision</h2>
                        {!managerDone && r.reviewerId && <p className="text-xs text-amber-600 dark:text-amber-400">The manager hasn&apos;t submitted yet — you can still decide.</p>}
                    </div>
                    <Choice value={decision.decision} onChange={(v) => setDecision((x) => ({ ...x, decision: v }))} label="Decision" />
                    {decision.decision === "extend" && (
                        <label className="flex items-center gap-3 text-sm text-foreground">Extend by
                            <Input type="number" min={1} max={12} className="w-20" value={decision.extendMonths} onChange={(e) => setDecision((x) => ({ ...x, extendMonths: e.target.value }))} /> months
                            <span className="text-muted-foreground">(new end: {fmtDate(new Date(new Date(r.probationEndDate).setMonth(new Date(r.probationEndDate).getMonth() + Number(decision.extendMonths || 0))))})</span>
                        </label>
                    )}
                    {decision.decision === "terminate" && (
                        <label className="flex items-center gap-3 text-sm text-foreground">Last working day
                            <Input type="date" className="w-44" value={decision.lastWorkingDay} onChange={(e) => setDecision((x) => ({ ...x, lastWorkingDay: e.target.value }))} />
                            <span className="text-xs text-muted-foreground">An exit case with the offboarding checklist will open.</span>
                        </label>
                    )}
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">HR notes</span>
                        <Textarea rows={3} value={decision.hrComments} onChange={(e) => setDecision((x) => ({ ...x, hrComments: e.target.value }))} />
                    </label>
                    {["confirm", "extend"].includes(decision.decision) && (
                        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                            <span className="text-sm text-foreground">Generate the {decision.decision === "confirm" ? "confirmation" : "extension"} letter</span>
                            <Switch checked={decision.issueLetter} onCheckedChange={(v) => setDecision((x) => ({ ...x, issueLetter: v }))} />
                        </label>
                    )}
                    <div className="flex justify-end">
                        <Button onClick={submitDecision} disabled={busy || !decision.decision || (decision.decision === "terminate" && !decision.lastWorkingDay)}
                            variant={decision.decision === "terminate" ? "destructive" : "default"}
                            className={decision.decision === "terminate" ? "" : "text-white"} style={decision.decision === "terminate" ? undefined : { background: accent }}>
                            {busy ? "Saving…" : "Record decision"}
                        </Button>
                    </div>
                </section>
            )}
        </div>
    );
}

function Choice({ value, onChange, label }) {
    return (
        <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{label}</span>
            <div className="grid gap-2 sm:grid-cols-3">
                {OPTIONS.map((o) => {
                    const active = value === o.value;
                    return (
                        <button key={o.value} type="button" onClick={() => onChange(o.value)}
                            className={`rounded-xl border-2 p-3 text-left transition-colors ${active ? "" : "border-border hover:bg-muted/50"}`}
                            style={active ? { borderColor: o.tone, background: `${o.tone}14` } : undefined}>
                            <o.icon className="h-5 w-5 mb-1" style={{ color: o.tone }} />
                            <p className="text-sm font-semibold text-foreground">{o.label}</p>
                            <p className="text-[11px] text-muted-foreground">{o.hint}</p>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
