"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Flag, BadgeCheck, Hourglass, Trophy, Cake, Clock, ClipboardCheck, History, Milestone } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { Card, fmt, daysToNext } from "./ui";

/**
 * Joined → probation → confirmation → anniversaries, shift changes and (for HR)
 * recent profile changes — built from data the profile already has.
 */
export default function MilestoneTimeline({ emp, priv, shift, employeeId, viewer, showProbation, showActivity, isSelf, accent, className = "" }) {
    const [probation, setProbation] = useState(null);

    useEffect(() => {
        if (!showProbation || !viewer?.token || !employeeId) return;
        GetCall(`hr/employees/${employeeId}/probation`, null, viewer.token, { suppressErrorToast: true, silent: true })
            .then((r) => setProbation(r?.data || null))
            .catch(() => setProbation(null));
    }, [showProbation, viewer?.token, employeeId]);

    const { upcoming, past } = useMemo(() => {
        const now = Date.now();
        const ev = [];
        const add = (date, icon, title, note, kind = "milestone") => { if (date && !Number.isNaN(new Date(date).getTime())) ev.push({ date: new Date(date), icon, title, note, kind }); };

        const joined = emp?.dateOfJoining ? new Date(emp.dateOfJoining) : null;
        if (joined) {
            add(joined, Flag, "Joined the company", [emp.designation, emp.department].filter(Boolean).join(" · "));
            const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
            for (let y = 1; y <= 40; y++) {
                const d = new Date(joined); d.setFullYear(joined.getFullYear() + y);
                if (d >= todayStart) break; // today's anniversary is shown as "upcoming · Today"
                add(d, Trophy, `${y} year${y > 1 ? "s" : ""} at the company`, "Work anniversary");
            }
            const nd = daysToNext(joined);
            const next = new Date(); next.setHours(0, 0, 0, 0); next.setDate(next.getDate() + nd);
            const years = next.getFullYear() - joined.getFullYear();
            if (years >= 1) add(next, Trophy, `${years} year${years > 1 ? "s" : ""} work anniversary`, nd === 0 ? "Today 🎉" : `in ${nd} day${nd === 1 ? "" : "s"}`, "upcoming");
        }

        const confirmedOn = probation?.dateOfConfirmation || emp?.dateOfConfirmation;
        const confirmed = probation?.confirmationStatus === "confirmed" || (confirmedOn && new Date(confirmedOn).getTime() <= now);
        if (confirmed && confirmedOn) add(confirmedOn, BadgeCheck, "Confirmed", "Probation completed");
        else if (probation?.probationEndDate) {
            const end = new Date(probation.probationEndDate);
            add(end, Hourglass, probation.confirmationStatus === "extended" ? "Extended probation ends" : "Probation ends", end.getTime() > now ? `in ${Math.ceil((end.getTime() - now) / 864e5)} days` : "Review pending", end.getTime() > now ? "upcoming" : "milestone");
        }

        if (priv?.onboarding?.submittedAt) add(priv.onboarding.submittedAt, ClipboardCheck, "Completed onboarding", "Profile details submitted");

        for (const h of (shift?.history || []).slice(0, 6)) add(h.effectiveFrom, Clock, `Shift: ${h.shiftId?.name || "changed"}`, h.shiftId?.startTime ? `${h.shiftId.startTime}–${h.shiftId.endTime}` : "", h.effectiveFrom && new Date(h.effectiveFrom).getTime() > now ? "upcoming" : "milestone");

        const showBday = emp?.dateOfBirth && (isSelf || emp.celebrationPreferences?.showBirthday !== false);
        if (showBday) {
            const nd = daysToNext(emp.dateOfBirth);
            if (nd <= 60) {
                const next = new Date(); next.setHours(0, 0, 0, 0); next.setDate(next.getDate() + nd);
                add(next, Cake, "Birthday", nd === 0 ? "Today 🎂" : `in ${nd} day${nd === 1 ? "" : "s"}`, "upcoming");
            }
        }

        if (showActivity) {
            for (const l of (priv?.changeLog || []).slice(-3)) {
                add(l.at, History, l.note || (l.fields?.length ? `Updated ${l.fields.slice(0, 3).join(", ")}` : "Profile updated"), String(l.by) === String(employeeId) ? "by employee" : "by HR", "activity");
            }
        }

        const upcoming = ev.filter((e) => e.kind === "upcoming" || e.date.getTime() > now).sort((a, b) => a.date - b.date);
        const past = ev.filter((e) => !upcoming.includes(e)).sort((a, b) => b.date - a.date);
        return { upcoming, past };
    }, [emp, priv, shift, probation, showActivity, isSelf, employeeId]);

    if (!upcoming.length && !past.length) return null;
    const PAST_LIMIT = 8;

    return (
        <Card title="Timeline & milestones" icon={Milestone} className={className}>
            <ol className="relative ml-3 border-l-2 border-border space-y-4">
                {upcoming.map((e, i) => <Item key={`u${i}`} e={e} accent={accent} upcoming />)}
                {upcoming.length > 0 && past.length > 0 && (
                    <li className="ml-5 -my-1"><span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Earlier</span></li>
                )}
                {past.slice(0, PAST_LIMIT).map((e, i) => <Item key={`p${i}`} e={e} accent={accent} />)}
            </ol>
            {past.length > PAST_LIMIT && <p className="mt-3 ml-8 text-xs text-muted-foreground">+ {past.length - PAST_LIMIT} earlier</p>}
        </Card>
    );
}

function Item({ e, accent, upcoming = false }) {
    const Icon = e.icon;
    const muted = e.kind === "activity";
    return (
        <li className="ml-5 relative">
            <span
                className={`absolute -left-[33px] top-0 h-6 w-6 rounded-full flex items-center justify-center border-2 bg-card ${upcoming ? "border-dashed" : ""}`}
                style={{ borderColor: muted ? "hsl(var(--border))" : accent, color: muted ? "hsl(var(--muted-foreground))" : accent }}
            >
                <Icon className="h-3 w-3" />
            </span>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className={`text-sm ${muted ? "text-muted-foreground" : "font-medium text-foreground"}`}>{e.title}</p>
                <p className="text-[11px] text-muted-foreground tabular-nums">{fmt(e.date)}</p>
            </div>
            {e.note && <p className={`text-xs ${upcoming ? "font-medium" : "text-muted-foreground"}`} style={upcoming ? { color: accent } : undefined}>{e.note}</p>}
        </li>
    );
}
