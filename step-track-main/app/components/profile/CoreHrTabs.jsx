"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { BadgeCheck, FileSignature, Send, Clock, CheckCircle2, XCircle, Pencil, Star, DoorOpen, Hourglass } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, PutCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import DocumentVault from "@/app/components/hr/DocumentVault";
import { fmtDate, daysUntil } from "@/app/hr/components/hrUtils";

/* ─── Documents tab ──────────────────────────────────────────────── */

export function DocumentsTab({ employeeId, isHr, isSelf, accent }) {
    return (
        <div className="grid gap-5 lg:grid-cols-3">
            <section className="lg:col-span-2 rounded-2xl border border-border bg-card p-5">
                <DocumentVault employeeId={employeeId} isHr={isHr} isSelf={isSelf} compact />
            </section>
            {isSelf && <LetterRequests accent={accent} />}
        </div>
    );
}

const REQ_STATUS = {
    requested: { icon: Clock, label: "Pending with HR", cls: "text-amber-600 dark:text-amber-400" },
    issued: { icon: CheckCircle2, label: "Issued — see Documents", cls: "text-emerald-600 dark:text-emerald-400" },
    rejected: { icon: XCircle, label: "Declined", cls: "text-red-600 dark:text-red-400" },
};

function LetterRequests({ accent }) {
    const user = useSelector((s) => s.user?.user);
    const [templates, setTemplates] = useState([]);
    const [requests, setRequests] = useState([]);
    const [asking, setAsking] = useState(null);
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        if (!user?.token) return;
        const opt = { suppressErrorToast: true, silent: true };
        GetCall("hr/me/letters/requestable", null, user.token, opt).then((r) => setTemplates(r?.data?.templates || [])).catch(() => { });
        GetCall("hr/me/letters/requests", null, user.token, opt).then((r) => setRequests(r?.data?.requests || [])).catch(() => { });
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const send = async () => {
        setBusy(true);
        try {
            await PostCall("hr/me/letters/requests", { templateId: asking._id, note }, user.token, { suppressErrorToast: true });
            addToast({ title: "Request sent to HR", color: "success" });
            setAsking(null);
            setNote("");
            load();
        } catch (err) { toastApiError(err, "Couldn't send the request"); }
        finally { setBusy(false); }
    };

    if (!templates.length && !requests.length) return null;
    return (
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4 h-fit">
            <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><FileSignature className="h-4 w-4 text-muted-foreground" /> Request a letter</h3>
                <p className="text-xs text-muted-foreground mt-0.5">HR reviews your request; the signed PDF appears in your documents.</p>
            </div>
            <div className="flex flex-col gap-2">
                {templates.map((t) => {
                    const pending = requests.some((r) => r.status === "requested" && String(r.templateId?._id || r.templateId) === String(t._id));
                    return (
                        <Button key={t._id} variant="outline" className="justify-start" disabled={pending} onClick={() => setAsking(t)}>
                            <Send className="h-4 w-4 mr-2" style={{ color: accent }} /> {t.name}{pending ? " · requested" : ""}
                        </Button>
                    );
                })}
            </div>
            {requests.length > 0 && (
                <ul className="space-y-2 border-t border-border pt-3">
                    {requests.slice(0, 6).map((r) => {
                        const s = REQ_STATUS[r.status] || REQ_STATUS.requested;
                        return (
                            <li key={r._id} className="text-xs">
                                <p className="text-foreground font-medium">{r.templateId?.name || "Letter"} <span className="text-muted-foreground font-normal">· {fmtDate(r.createdAt)}</span></p>
                                <p className={`flex items-center gap-1 ${s.cls}`}><s.icon className="h-3.5 w-3.5" /> {s.label}{r.decisionNote ? ` — ${r.decisionNote}` : ""}</p>
                            </li>
                        );
                    })}
                </ul>
            )}
            <Dialog open={!!asking} onOpenChange={(o) => { if (!o) setAsking(null); }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Request {asking?.name?.toLowerCase()}</DialogTitle>
                        <DialogDescription>{asking?.type === "address_proof" ? "Your current address from your profile will be printed — make sure it's up to date in the Personal tab." : "HR will be notified."}</DialogDescription>
                    </DialogHeader>
                    <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Purpose (optional) — e.g. bank account opening" />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setAsking(null)}>Cancel</Button>
                        <Button onClick={send} disabled={busy} className="text-white" style={{ background: accent }}>{busy ? "Sending…" : "Send request"}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}

/* ─── Probation timeline (Job tab) ───────────────────────────────── */

const CONF_LABEL = { on_probation: "On probation", extended: "Probation extended", confirmed: "Confirmed", not_applicable: "Not applicable" };

export function ProbationCard({ employeeId, emp, accent }) {
    const user = useSelector((s) => s.user?.user);
    const [p, setP] = useState(null);

    useEffect(() => {
        if (!user?.token || !employeeId) return;
        GetCall(`hr/employees/${employeeId}/probation`, null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setP(r?.data || null))
            .catch(() => setP(null));
    }, [user?.token, employeeId]);

    if (!p) return null;
    const confirmed = p.confirmationStatus === "confirmed" || (!p.probationEndDate && p.dateOfConfirmation);
    const end = p.probationEndDate;
    const left = daysUntil(end);
    const joined = emp?.dateOfJoining ? new Date(emp.dateOfJoining).getTime() : null;
    const pct = confirmed ? 100 : joined && end ? Math.min(100, Math.max(0, Math.round(((Date.now() - joined) / (new Date(end).getTime() - joined)) * 100))) : 0;
    const status = confirmed ? "Confirmed" : CONF_LABEL[p.confirmationStatus] || (end ? "On probation" : "—");

    return (
        <section className="rounded-2xl border border-border bg-card p-5 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-muted-foreground" /> Probation & confirmation</h3>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${confirmed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"}`}>{status}</span>
            </div>
            <div className="relative h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: confirmed ? "#10b981" : accent }} />
            </div>
            <div className="flex justify-between mt-2 text-xs">
                <span className="text-muted-foreground">Joined<br /><span className="text-foreground font-medium">{fmtDate(emp?.dateOfJoining)}</span></span>
                {!confirmed && end && <span className="text-center text-muted-foreground">{left >= 0 ? `${left} days left` : `${-left} days past end`}</span>}
                <span className="text-right text-muted-foreground">{confirmed ? "Confirmed" : "Probation ends"}<br /><span className="text-foreground font-medium">{fmtDate(confirmed ? p.dateOfConfirmation : end)}</span></span>
            </div>
            {p.reviews?.length > 0 && (
                <ul className="mt-4 space-y-1 border-t border-border pt-3">
                    {p.reviews.slice(0, 4).map((r) => (
                        <li key={r._id} className="text-xs text-muted-foreground flex items-center gap-2">
                            <Hourglass className="h-3 w-3" />
                            Review for {fmtDate(r.probationEndDate)} · {r.status === "decided" ? `${r.hrDecision === "confirm" ? "confirmed" : r.hrDecision === "extend" ? `extended ${r.extendMonths || ""} mo` : "not confirmed"} ${fmtDate(r.decidedAt)}` : r.status === "awaiting_manager" ? "awaiting manager" : "awaiting HR"}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

/* ─── Reports-to editor (HR) ─────────────────────────────────────── */

export function ReportsToButton({ employeeId, currentId, name, accent, onChanged }) {
    const user = useSelector((s) => s.user?.user);
    const [open, setOpen] = useState(false);
    const [value, setValue] = useState(currentId || "");
    const [busy, setBusy] = useState(false);

    const save = async () => {
        setBusy(true);
        try {
            const r = await PutCall(`hr/employees/${employeeId}/manager`, { managerId: value || null }, user.token, { suppressErrorToast: true });
            addToast({ title: r?.data?.message || "Reporting line updated", color: "success" });
            setOpen(false);
            onChanged?.();
        } catch (err) { toastApiError(err, "Couldn't update"); }
        finally { setBusy(false); }
    };

    return (
        <>
            <button type="button" onClick={() => { setValue(currentId || ""); setOpen(true); }} className="inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: accent }}>
                <Pencil className="h-3 w-3" /> Change
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Reports to</DialogTitle>
                        <DialogDescription>Who does {name} report to? Used for the org chart, probation reviews and exit handovers.</DialogDescription>
                    </DialogHeader>
                    <EmployeeCombobox value={value} onChange={setValue} exclude={[employeeId]} placeholder="No manager (top level)" />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                        <Button onClick={save} disabled={busy} className="text-white" style={{ background: accent }}>{busy ? "Saving…" : "Save"}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

/* ─── Exit interview (self) ──────────────────────────────────────── */

export function useMyExit(enabled) {
    const user = useSelector((s) => s.user?.user);
    const [exit, setExit] = useState(null);
    const load = useCallback(() => {
        if (!enabled || !user?.token) return;
        GetCall("hr/me/exit", null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setExit(r?.data?.exit || null))
            .catch(() => setExit(null));
    }, [enabled, user?.token]);
    useEffect(() => { load(); }, [load]);
    return [exit, load];
}

export function ExitTab({ exit, accent, onSubmitted }) {
    const user = useSelector((s) => s.user?.user);
    const [answers, setAnswers] = useState({});
    const [rating, setRating] = useState(0);
    const [busy, setBusy] = useState(false);
    const submitted = !!exit?.exitInterview?.submittedAt;
    const d = daysUntil(exit?.lastWorkingDay);

    const submit = async () => {
        setBusy(true);
        try {
            await PostCall("hr/me/exit/interview", { rating, answers: exit.questions.map((q, i) => ({ question: q, answer: answers[i] || "" })) }, user.token, { suppressErrorToast: true });
            addToast({ title: "Thank you — your feedback was sent to HR", color: "success" });
            onSubmitted?.();
        } catch (err) { toastApiError(err, "Couldn't submit"); }
        finally { setBusy(false); }
    };

    return (
        <div className="grid gap-5 lg:grid-cols-3">
            <section className="rounded-2xl border border-border bg-card p-5 h-fit space-y-2">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><DoorOpen className="h-4 w-4 text-muted-foreground" /> Your last working day</h3>
                <p className="text-2xl font-bold text-foreground">{fmtDate(exit.lastWorkingDay)}</p>
                {d !== null && <p className="text-sm text-muted-foreground">{d > 0 ? `${d} days to go` : d === 0 ? "Today" : "Passed"}</p>}
                <p className="text-xs text-muted-foreground pt-2 border-t border-border">HR will contact you about returning assets, handover and your full &amp; final settlement. Experience and relieving letters will appear in your Documents.</p>
            </section>
            <section className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 space-y-4">
                <div>
                    <h3 className="text-sm font-semibold text-foreground">Exit interview</h3>
                    <p className="text-xs text-muted-foreground">Your answers go to HR only and help us improve. Be as candid as you like.</p>
                </div>
                {submitted ? (
                    <p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" /> Submitted {fmtDate(exit.exitInterview.submittedAt)}. Thank you!</p>
                ) : (
                    <>
                        <div className="flex items-center gap-3">
                            <span className="text-sm text-foreground">Overall experience</span>
                            <div className="flex">
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <button key={n} type="button" onClick={() => setRating(n)} className="p-0.5" aria-label={`${n} stars`}>
                                        <Star className="h-5 w-5" style={n <= rating ? { color: accent, fill: accent } : undefined} />
                                    </button>
                                ))}
                            </div>
                        </div>
                        {exit.questions.map((q, i) => (
                            <label key={i} className="block space-y-1">
                                <span className="text-sm font-medium text-foreground">{q}</span>
                                <Textarea rows={3} value={answers[i] || ""} onChange={(e) => setAnswers((a) => ({ ...a, [i]: e.target.value }))} />
                            </label>
                        ))}
                        <div className="flex justify-end">
                            <Button onClick={submit} disabled={busy || !Object.values(answers).some((v) => v?.trim())} className="text-white" style={{ background: accent }}>
                                <Send className="h-4 w-4 mr-1.5" /> {busy ? "Submitting…" : "Submit to HR"}
                            </Button>
                        </div>
                    </>
                )}
            </section>
        </div>
    );
}

