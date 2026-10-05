"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Rocket, Mail, CalendarClock, CheckCircle2, AlertTriangle, RotateCcw, Users } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useAccentColors } from "./HrShell";

/** Today / today+N as "YYYY-MM-DD" in IST. */
const istDate = (addDays = 0) => {
    const d = new Date(Date.now() + addDays * 864e5);
    return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};
const fmt = (ymd) => (ymd ? new Date(`${ymd}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "");

/**
 * Start (or re-send) onboarding for one or many people.
 *
 * `people`: directory rows ({ employee, onboardingStatus }) — the dialog
 * previews who will be invited, re-invited or skipped before anything is sent;
 * the server re-checks every person, so the result is always authoritative.
 */
export default function InitiateOnboardingDialog({ open, people = [], onClose, onDone }) {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccentColors();
    const [grace, setGrace] = useState(7);
    const [deadline, setDeadline] = useState(istDate(7));
    const [note, setNote] = useState("");
    const [sendEmail, setSendEmail] = useState(true);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);

    // Default the deadline from HR settings (grace days).
    useEffect(() => {
        if (!open || !user?.token) return;
        setResult(null);
        GetCall("hr/settings", null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => {
                const g = Number(r?.data?.settings?.onboardingGraceDays);
                if (Number.isFinite(g) && g > 0) { setGrace(g); setDeadline(istDate(g)); }
            })
            .catch(() => {});
    }, [open, user?.token]);

    const plan = useMemo(() => {
        const fresh = [], again = [], skip = [];
        for (const r of people) {
            const s = r.onboardingStatus;
            if (s === "submitted" || s === "exempt") skip.push(r);
            else if (s === "not_initiated") fresh.push(r);
            else again.push(r);
        }
        return { fresh, again, skip };
    }, [people]);
    const actionable = plan.fresh.length + plan.again.length;
    const onlyResend = !plan.fresh.length && plan.again.length > 0;

    const submit = async () => {
        setBusy(true);
        try {
            const ids = [...plan.fresh, ...plan.again].map((r) => r.employee._id);
            const res = await PostCall("hr/onboarding/initiate", { employeeIds: ids, deadline, note, sendEmail }, user.token, { suppressErrorToast: true });
            const d = res?.data || {};
            setResult(d);
            addToast({ title: d.message || "Onboarding initiated", color: "success" });
            onDone?.(d);
        } catch (err) {
            toastApiError(err, "Couldn't initiate onboarding");
        } finally {
            setBusy(false);
        }
    };

    const names = (list, n = 6) => list.slice(0, n).map((r) => `${r.employee.firstName} ${r.employee.lastName || ""}`.trim()).join(", ") + (list.length > n ? ` +${list.length - n} more` : "");

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
            <DialogContent className="max-w-lg">
                {result ? (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-emerald-500" /> Done</DialogTitle>
                            <DialogDescription>Due {fmt(result.deadline ? new Date(result.deadline).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : deadline)}. You can track progress in the Onboarding tracker.</DialogDescription>
                        </DialogHeader>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <Stat label="Initiated" value={result.initiated || 0} accent={accent} soft={soft} />
                            <Stat label="Re-invited" value={result.reinvited || 0} accent={accent} soft={soft} />
                            <Stat label="Emailed" value={result.emailed || 0} accent={accent} soft={soft} />
                        </div>
                        {sendEmail && (result.initiated || result.reinvited) > (result.emailed || 0) && (
                            <p className="text-xs text-amber-700 dark:text-amber-300">
                                {(result.initiated + result.reinvited) - (result.emailed || 0)} email(s) couldn&apos;t be sent (missing address or mail not configured). They still got the in-app notification.
                            </p>
                        )}
                        {result.skipped?.length > 0 && (
                            <div className="rounded-xl border border-border p-3 max-h-40 overflow-y-auto">
                                <p className="text-xs font-semibold text-muted-foreground mb-1.5">Skipped ({result.skipped.length})</p>
                                <ul className="space-y-1 text-sm">
                                    {result.skipped.map((s) => <li key={s.employeeId} className="flex justify-between gap-2"><span className="text-foreground truncate">{s.name || s.employeeId}</span><span className="text-xs text-muted-foreground shrink-0">{s.label}</span></li>)}
                                </ul>
                            </div>
                        )}
                        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
                    </>
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                {onlyResend ? <RotateCcw className="h-5 w-5" style={{ color: accent }} /> : <Rocket className="h-5 w-5" style={{ color: accent }} />}
                                {onlyResend ? "Re-send onboarding invite" : "Initiate onboarding"}
                            </DialogTitle>
                            <DialogDescription>
                                Each person is asked to complete their onboarding profile by the deadline. They&apos;re prompted in the app and reminded 3 days before, 1 day before and on the due date.
                            </DialogDescription>
                        </DialogHeader>

                        {/* Who */}
                        <div className="rounded-xl border border-border divide-y divide-border text-sm">
                            {plan.fresh.length > 0 && <Line icon={Rocket} tone={accent} title={`${plan.fresh.length} will be invited`} sub={names(plan.fresh)} />}
                            {plan.again.length > 0 && <Line icon={RotateCcw} tone="#f59e0b" title={`${plan.again.length} already invited — invite re-sent, deadline replaced`} sub={names(plan.again)} />}
                            {plan.skip.length > 0 && <Line icon={AlertTriangle} tone="#94a3b8" title={`${plan.skip.length} skipped — completed or exempt`} sub={names(plan.skip)} />}
                            {!people.length && <Line icon={Users} tone="#94a3b8" title="Nobody selected" sub="Select people first." />}
                        </div>

                        {/* Deadline */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-muted-foreground" /> Complete by</label>
                            <div className="flex flex-wrap items-center gap-2">
                                <Input type="date" value={deadline} min={istDate(0)} max={istDate(180)} onChange={(e) => setDeadline(e.target.value)} className="w-44" />
                                {[3, 7, 14, 30].map((n) => (
                                    <button key={n} type="button" onClick={() => setDeadline(istDate(n))}
                                        className="rounded-full border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                                        style={deadline === istDate(n) ? { background: soft, color: accent, borderColor: "transparent" } : undefined}>
                                        {n} days{n === grace ? " (default)" : ""}
                                    </button>
                                ))}
                            </div>
                            {deadline && <p className="text-xs text-muted-foreground">Due {fmt(deadline)}, end of day (IST).</p>}
                        </div>

                        {/* Note */}
                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-foreground">Message to employees <span className="text-muted-foreground font-normal">(optional)</span></label>
                            <Textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Please keep your Aadhaar, PAN and bank details handy." />
                        </div>

                        <label className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 cursor-pointer">
                            <span className="text-sm text-foreground flex items-center gap-2"><Mail className="h-4 w-4 text-muted-foreground" /> Also send an email</span>
                            <Switch checked={sendEmail} onCheckedChange={setSendEmail} />
                        </label>

                        <DialogFooter>
                            <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
                            <Button onClick={submit} disabled={busy || !actionable || !deadline} className="text-white" style={{ background: accent }}>
                                {busy ? "Sending…" : onlyResend ? `Re-send to ${actionable}` : `Initiate for ${actionable}`}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

function Line({ icon: Icon, tone, title, sub }) {
    return (
        <div className="flex items-start gap-2.5 px-3 py-2.5">
            <Icon className="h-4 w-4 mt-0.5 shrink-0" style={{ color: tone }} />
            <div className="min-w-0">
                <p className="font-medium text-foreground">{title}</p>
                <p className="text-xs text-muted-foreground line-clamp-2">{sub}</p>
            </div>
        </div>
    );
}

function Stat({ label, value, accent, soft }) {
    return (
        <div className="rounded-xl p-3" style={{ background: soft }}>
            <p className="text-2xl font-bold tabular-nums" style={{ color: accent }}>{value}</p>
            <p className="text-[11px] text-muted-foreground">{label}</p>
        </div>
    );
}
