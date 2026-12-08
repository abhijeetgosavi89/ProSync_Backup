"use client";

import React from "react";
import { BadgeCheck, CalendarPlus, UserRoundX, Ban, PartyPopper, FileText } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { fmtDate } from "../../components/hrUtils";

/**
 * HR's probation decision — shared by the review page and the board's "Decide" dialog.
 * Same rules as the backend (services/coreHr/probationRules.planDecision).
 */
export const DECISIONS = [
    { value: "confirm", label: "Confirm", icon: BadgeCheck, tone: "#10b981", hint: "Completed probation" },
    { value: "extend", label: "Extend probation", icon: CalendarPlus, tone: "#f59e0b", hint: "Needs more time" },
    { value: "terminate", label: "Do not confirm", icon: UserRoundX, tone: "#ef4444", hint: "End employment" },
    { value: "not_applicable", label: "No probation", icon: Ban, tone: "#64748b", hint: "Not applicable to this person" },
];

/** yyyy-mm-dd in India time. */
export const toYmd = (d) => (d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d)) : "");
const addMonths = (ymd, n) => {
    if (!ymd) return "";
    const [y, m, d] = ymd.split("-").map(Number);
    const last = new Date(Date.UTC(y, m - 1 + Number(n) + 1, 0)).getUTCDate();
    const dt = new Date(Date.UTC(y, m - 1 + Number(n), Math.min(d, last)));
    return dt.toISOString().slice(0, 10);
};
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

export function initialDecision(end, recommendation, recommendedExtendMonths) {
    const endYmd = toYmd(end);
    const today = toYmd(new Date());
    return {
        decision: recommendation || "",
        confirmationDate: endYmd && endYmd > today ? endYmd : endYmd || today,
        extendMode: "months",
        extendMonths: recommendedExtendMonths || 3,
        newEndDate: addMonths(endYmd, recommendedExtendMonths || 3),
        lastWorkingDay: "",
        hrComments: "",
        issueLetter: true,
        celebrate: true,
    };
}

/** Problems that block saving (null = OK). */
export function decisionError(v, { end, dateOfJoining }) {
    const endYmd = toYmd(end);
    const today = toYmd(new Date());
    if (!v.decision) return "Choose a decision.";
    if (v.decision === "confirm") {
        if (!v.confirmationDate) return "Pick the confirmation date.";
        if (dateOfJoining && v.confirmationDate < toYmd(dateOfJoining)) return "The confirmation date can't be before the joining date.";
        if (daysBetween(today, v.confirmationDate) > 366) return "The confirmation date is more than a year away.";
    }
    if (v.decision === "extend") {
        const newEnd = v.extendMode === "date" ? v.newEndDate : addMonths(endYmd, v.extendMonths);
        if (v.extendMode === "months" && !(Number(v.extendMonths) >= 1 && Number(v.extendMonths) <= 12)) return "Extend by 1–12 months.";
        if (!newEnd) return "Pick the new end date.";
        if (newEnd <= endYmd) return "The new end date must be after the current end date.";
        if (newEnd <= today) return "The new end date must be in the future.";
        if (newEnd > addMonths(endYmd, 12)) return "A probation can be extended by at most 12 months at a time.";
    }
    if (v.decision === "terminate" && !v.lastWorkingDay) return "Pick the last working day.";
    return null;
}

/** Body for POST hr/probation/:id/decide or hr/probation/quick/:employeeId. */
export function decisionBody(v, { end }) {
    const b = { decision: v.decision, hrComments: v.hrComments || undefined };
    if (v.decision === "confirm") Object.assign(b, { confirmationDate: v.confirmationDate, issueLetter: v.issueLetter, celebrate: v.celebrate });
    // Always the exact date shown in the preview.
    if (v.decision === "extend") Object.assign(b, { newEndDate: v.extendMode === "date" ? v.newEndDate : addMonths(toYmd(end), v.extendMonths), issueLetter: v.issueLetter });
    if (v.decision === "terminate") b.lastWorkingDay = v.lastWorkingDay;
    return b;
}

export default function DecisionForm({ value: v, onChange, end, dateOfJoining, allowNotApplicable = false, recommendation }) {
    const set = (patch) => onChange({ ...v, ...patch });
    const endYmd = toYmd(end);
    const today = toYmd(new Date());
    const options = DECISIONS.filter((o) => allowNotApplicable || o.value !== "not_applicable");
    const newEnd = v.extendMode === "date" ? v.newEndDate : addMonths(endYmd, v.extendMonths);
    const oldConfirmation = v.decision === "confirm" && v.confirmationDate && daysBetween(v.confirmationDate, today) > 7;
    const err = decisionError(v, { end, dateOfJoining });

    return (
        <div className="space-y-4">
            <div className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Status</span>
                <div className={`grid gap-2 ${options.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "sm:grid-cols-3"}`}>
                    {options.map((o) => {
                        const active = v.decision === o.value;
                        return (
                            <button key={o.value} type="button" onClick={() => set({ decision: o.value, celebrate: o.value === "confirm" ? !oldConfirmation : v.celebrate })}
                                className={`relative rounded-xl border-2 p-3 text-left transition-all ${active ? "shadow-sm" : "border-border hover:bg-muted/50"}`}
                                style={active ? { borderColor: o.tone, background: `${o.tone}14` } : undefined}>
                                <o.icon className="h-5 w-5 mb-1" style={{ color: o.tone }} />
                                <p className="text-sm font-semibold text-foreground">{o.label}</p>
                                <p className="text-[11px] text-muted-foreground">{o.hint}</p>
                                {recommendation === o.value && <span className="absolute top-2 right-2 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground">Manager</span>}
                            </button>
                        );
                    })}
                </div>
            </div>

            {v.decision === "confirm" && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="space-y-1">
                            <span className="block text-xs font-medium text-muted-foreground">Date of confirmation</span>
                            <Input type="date" className="w-44 bg-background" value={v.confirmationDate} min={toYmd(dateOfJoining) || undefined}
                                onChange={(e) => { const d = e.target.value; set({ confirmationDate: d, celebrate: !(d && daysBetween(d, today) > 7) }); }} />
                        </label>
                        <div className="flex flex-wrap gap-1.5 pb-1">
                            {endYmd && <Chip active={v.confirmationDate === endYmd} onClick={() => set({ confirmationDate: endYmd, celebrate: daysBetween(endYmd, today) <= 7 })}>Probation end · {fmtDate(end)}</Chip>}
                            <Chip active={v.confirmationDate === today} onClick={() => set({ confirmationDate: today, celebrate: true })}>Today</Chip>
                        </div>
                    </div>
                    <Toggle icon={FileText} checked={v.issueLetter} onChange={(x) => set({ issueLetter: x })} label="Generate the confirmation letter" />
                    <Toggle icon={PartyPopper} checked={v.celebrate} onChange={(x) => set({ celebrate: x })}
                        label="Celebrate it"
                        hint={v.confirmationDate > today
                            ? `On ${fmtDate(v.confirmationDate)} it appears in Celebrations, the employee is congratulated and Teams is told.`
                            : oldConfirmation ? "This confirmation is more than a week old — usually not announced." : "Appears in Celebrations today, the employee is congratulated and Teams is told."} />
                </div>
            )}

            {v.decision === "extend" && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-3">
                    <div className="inline-flex rounded-lg border bg-background p-0.5 text-xs">
                        {[["months", "By months"], ["date", "To a date"]].map(([k, l]) => (
                            <button key={k} type="button" onClick={() => set({ extendMode: k, newEndDate: k === "date" ? (v.newEndDate || addMonths(endYmd, v.extendMonths)) : v.newEndDate })}
                                className={`rounded-md px-3 py-1 ${v.extendMode === k ? "bg-amber-500 text-white" : "text-muted-foreground hover:bg-muted"}`}>{l}</button>
                        ))}
                    </div>
                    {v.extendMode === "months" ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[1, 2, 3, 6].map((n) => <Chip key={n} active={Number(v.extendMonths) === n} onClick={() => set({ extendMonths: n })}>{n} month{n > 1 ? "s" : ""}</Chip>)}
                            <Input type="number" min={1} max={12} className="w-20 h-8 bg-background" value={v.extendMonths} onChange={(e) => set({ extendMonths: e.target.value })} aria-label="Months" />
                        </div>
                    ) : (
                        <label className="space-y-1 block">
                            <span className="block text-xs font-medium text-muted-foreground">New probation end date</span>
                            <Input type="date" className="w-44 bg-background" min={endYmd} value={v.newEndDate} onChange={(e) => set({ newEndDate: e.target.value })} />
                        </label>
                    )}
                    <p className="text-sm text-foreground">
                        Current end <b>{fmtDate(end)}</b> → new end <b>{newEnd ? fmtDate(newEnd) : "—"}</b>
                        <span className="text-xs text-muted-foreground"> · a review opens again 30 days before</span>
                    </p>
                    <Toggle icon={FileText} checked={v.issueLetter} onChange={(x) => set({ issueLetter: x })} label="Generate the extension letter" />
                </div>
            )}

            {v.decision === "terminate" && (
                <label className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 p-3 text-sm text-foreground">Last working day
                    <Input type="date" className="w-44 bg-background" value={v.lastWorkingDay} onChange={(e) => set({ lastWorkingDay: e.target.value })} />
                    <span className="text-xs text-muted-foreground">An exit case with the offboarding checklist will open.</span>
                </label>
            )}

            {v.decision === "not_applicable" && (
                <p className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">This person will be taken off the probation board and won&apos;t get probation alerts.</p>
            )}

            {v.decision && v.decision !== "not_applicable" && (
                <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted-foreground">HR notes (optional)</span>
                    <Textarea rows={2} value={v.hrComments} onChange={(e) => set({ hrComments: e.target.value })} />
                </label>
            )}
            {v.decision && err && <p className="text-xs font-medium text-red-600 dark:text-red-400">{err}</p>}
        </div>
    );
}

function Chip({ active, onClick, children }) {
    return (
        <button type="button" onClick={onClick}
            className={`h-8 rounded-full border px-3 text-xs transition-colors ${active ? "border-primary bg-primary/10 text-primary font-semibold" : "bg-background hover:bg-muted"}`}>
            {children}
        </button>
    );
}

function Toggle({ icon: Icon, checked, onChange, label, hint }) {
    return (
        <label className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 cursor-pointer">
            <span className="flex items-start gap-2">
                <Icon className="h-4 w-4 mt-0.5 text-muted-foreground" />
                <span>
                    <span className="block text-sm text-foreground">{label}</span>
                    {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
                </span>
            </span>
            <Switch checked={checked} onCheckedChange={onChange} />
        </label>
    );
}
