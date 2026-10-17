"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { motion, useReducedMotion } from "framer-motion";
import { ClipboardList, ArrowRight, Lock, AlarmClock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, Ring, useAccent, useSurveyMe, fmtDate, daysLeftLabel, GradientHero, HeroEyebrow } from "./surveyUi";

/**
 * Pending 360° surveys in the rater's line of sight:
 *  - SurveyFocusCard: highlighted banner at the top of the dashboard
 *  - SurveyFocusDialog: once-a-day popup (not on survey pages)
 */

const urgency = (soonestDue) => {
    if (!soonestDue) return "normal";
    const d = (new Date(soonestDue).getTime() - Date.now()) / 864e5;
    return d < 0 ? "overdue" : d <= 2 ? "soon" : "normal";
};

export function SurveyFocusCard() {
    const { data } = useSurveyMe();
    const reduceMotion = useReducedMotion();
    if (!data?.pending) return null;
    const u = urgency(data.soonestDue);
    const first = data.items.find((a) => a.status === "in_progress") || data.items[0];
    const people = data.items.map((a) => a.subject).filter(Boolean);
    return (
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
        <GradientHero as="section" tone={u === "normal" ? undefined : u} className="rounded-2xl shadow-md" aria-label="Pending feedback surveys">
            <div className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0"><ClipboardList className="h-6 w-6" /></span>
                <div className="flex-1 min-w-[220px]">
                    <HeroEyebrow>360° Feedback {u === "overdue" ? "· overdue" : u === "soon" ? "· due soon" : ""}</HeroEyebrow>
                    <p className="!text-white text-lg font-bold leading-tight mt-1.5">
                        {data.pending} feedback survey{data.pending === 1 ? "" : "s"} waiting
                        <span className="font-normal !text-white/85"> · due {fmtDate(data.soonestDue, { day: "numeric", month: "short" })} ({daysLeftLabel(data.soonestDue)})</span>
                    </p>
                    <p className="!text-white/85 text-xs flex items-center gap-1 mt-1"><Lock className="h-3 w-3" /> Confidential · about 5 minutes each · save and finish later</p>
                </div>
                <div className="flex -space-x-2">
                    {people.slice(0, 5).map((p, i) => <Avatar key={i} person={p} size={34} ring />)}
                    {people.length > 5 && <span className="h-[34px] w-[34px] rounded-full ring-2 ring-white/40 bg-white/20 text-xs font-semibold flex items-center justify-center">+{people.length - 5}</span>}
                </div>
                <Button asChild className="bg-white text-gray-900 hover:bg-white/90 shadow-sm">
                    <Link href={first ? `/survey/my/${first._id}` : "/survey/my"}>{data.inProgress ? "Continue" : "Start now"} <ArrowRight className="h-4 w-4 ml-1" /></Link>
                </Button>
            </div>
        </GradientHero>
        </motion.div>
    );
}

export function SurveyFocusDialog() {
    const user = useSelector((s) => s.user?.user);
    const pathname = usePathname();
    const router = useRouter();
    const { data } = useSurveyMe();
    const { accent, soft } = useAccent();
    const [open, setOpen] = useState(false);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const key = user?._id ? `survey:focus:${user._id}:${today}` : null;

    useEffect(() => {
        if (!data?.pending || !key) return;
        if (pathname?.startsWith("/survey") || pathname?.startsWith("/onboarding")) return;
        if (localStorage.getItem(key)) return;
        const t = setTimeout(() => setOpen(true), 1200); // let the page settle first
        return () => clearTimeout(t);
    }, [data?.pending, key, pathname]);

    const dismiss = () => { try { localStorage.setItem(key, "1"); } catch { /* ignore */ } setOpen(false); };
    if (!data?.pending) return null;
    const u = urgency(data.soonestDue);
    const first = data.items.find((a) => a.status === "in_progress") || data.items[0];

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) dismiss(); }}>
            <DialogContent className="max-w-md p-0 overflow-hidden">
                <div className="px-6 pt-6 pb-4 text-center" style={{ background: `linear-gradient(180deg, ${soft}, transparent)` }}>
                    <div className="mx-auto h-16 w-16 rounded-2xl flex items-center justify-center text-white shadow-md" style={{ background: u === "overdue" ? "#ef4444" : u === "soon" ? "#f59e0b" : accent }}>
                        {u === "normal" ? <ClipboardList className="h-8 w-8" /> : <AlarmClock className="h-8 w-8" />}
                    </div>
                    <DialogHeader className="mt-3 text-center sm:text-center">
                        <DialogTitle className="text-xl">Your feedback is needed</DialogTitle>
                        <DialogDescription>
                            {data.pending} confidential 360° survey{data.pending === 1 ? "" : "s"} {u === "overdue" ? "are overdue" : `due ${fmtDate(data.soonestDue, { day: "numeric", month: "short" })}`}. It takes about 5 minutes each, and you can save and finish later.
                        </DialogDescription>
                    </DialogHeader>
                </div>
                <ul className="px-6 space-y-2 max-h-56 overflow-y-auto">
                    {data.items.slice(0, 6).map((a) => (
                        <li key={a._id} className="flex items-center gap-3 rounded-xl border px-3 py-2">
                            <Avatar person={a.subject} size={32} />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{a.subject?.name}</p>
                                <p className="text-[11px] text-muted-foreground truncate">{a.survey.title} · {daysLeftLabel(a.survey.endAt)}</p>
                            </div>
                            {a.progress > 0 ? <Ring percent={a.progress} size={30} stroke={4} color={accent} /> : null}
                        </li>
                    ))}
                </ul>
                <div className="flex gap-2 p-6 pt-4">
                    <Button variant="outline" className="flex-1" onClick={dismiss}>Remind me later</Button>
                    <Button className="flex-1 text-white" style={{ background: accent }} onClick={() => { dismiss(); router.push(first ? `/survey/my/${first._id}` : "/survey/my"); }}>
                        Start now <ArrowRight className="h-4 w-4 ml-1" />
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
