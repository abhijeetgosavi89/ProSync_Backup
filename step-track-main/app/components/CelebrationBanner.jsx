"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useSelector } from "react-redux";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { GetCall } from "@/app/assets/apicall";
import BirthdayGreetingModal from "./celebrations/BirthdayGreetingModal";
import SendWishDialog from "./celebrations/SendWishDialog";

const TYPE_META = {
    birthday: { icon: "🎂", label: "Birthday", accent: "from-pink-500 to-rose-500" },
    work_anniversary: { icon: "🎉", label: "Work Anniversary", accent: "from-violet-500 to-purple-500" },
    appraisal: { icon: "📈", label: "Appraisal", accent: "from-emerald-500 to-teal-500" },
    probation_confirmed: { icon: "🎊", label: "Probation completed", accent: "from-emerald-500 to-green-500" },
    custom: { icon: "⭐", label: "Celebration", accent: "from-amber-500 to-orange-500" },
};

/**
 * Home-page celebration banner.
 *
 * Only shows non-private celebrations happening today — the backend already
 * filters those out, so nothing here can leak an opted-out birthday.
 * Renders nothing at all when there's nothing to celebrate, rather than an
 * empty card taking up space.
 */
export default function CelebrationBanner() {
    const user = useSelector((state) => state.user?.user);
    const prefersReducedMotion = useReducedMotion();

    const [celebrations, setCelebrations] = useState([]);
    const [dismissed, setDismissed] = useState(false);
    const [index, setIndex] = useState(0);

    // Modals
    const [greetingModalOpen, setGreetingModalOpen] = useState(false);
    const [wishDialogOpen, setWishDialogOpen] = useState(false);
    const [wishTargetCelebration, setWishTargetCelebration] = useState(null);

    // Dismissal is per-day, so it reappears tomorrow for the next occasion.
    const todayKey = useMemo(() => new Date().toISOString().slice(0, 10), []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        setDismissed(localStorage.getItem("prosync-celebration-dismissed") === todayKey);
    }, [todayKey]);

    const fetchCelebrations = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("celebrations/today", {}, user.token, {
                silent: true,
            });
            const list = res?.data?.celebrations || [];
            setCelebrations(list);

            // Check if today is the logged in user's celebration
            const currentUserId = (user?._id || user?.userId || user?.id)?.toString()?.trim();
            if (currentUserId) {
                const myCelebration = list.find((c) => {
                    const empId = (c.employeeId?._id || c.employeeId)?.toString()?.trim();
                    return empId === currentUserId;
                });

                if (myCelebration) {
                    const storageKey = `prosync-celebration-greeted-${currentUserId}-${todayKey}`;
                    const alreadyGreeted = localStorage.getItem(storageKey);
                    if (!alreadyGreeted) {
                        setGreetingModalOpen(true);
                        localStorage.setItem(storageKey, "true");
                    }
                }
            }
        } catch {
            // Background fetch
        }
    }, [user?.token, user?._id, user?.userId, user?.id, todayKey]);

    useEffect(() => {
        fetchCelebrations();
    }, [fetchCelebrations]);

    // Rotate through multiple celebrations rather than stacking cards.
    useEffect(() => {
        if (celebrations.length <= 1 || prefersReducedMotion) return;
        const t = setInterval(
            () => setIndex((i) => (i + 1) % celebrations.length),
            7000
        );
        return () => clearInterval(t);
    }, [celebrations.length, prefersReducedMotion]);

    if (dismissed || celebrations.length === 0) return null;

    const current = celebrations[index] || celebrations[0];
    const meta = TYPE_META[current.type] || TYPE_META.custom;
    const emp = current.employeeId;
    const name = emp
        ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
        : current.customLabel || "Someone";

    const currentUserId = (user?._id || user?.userId || user?.id)?.toString()?.trim();
    const isMe = currentUserId && (emp?._id || emp)?.toString()?.trim() === currentUserId;

    const years =
        current.type === "work_anniversary" && current.date
            ? new Date().getFullYear() - new Date(current.date).getFullYear()
            : null;

    const wishesCount = (current.wishes || []).length;
    const hasSentWish = currentUserId && (current.wishes || []).some(
        (w) => (w.senderId?._id || w.senderId)?.toString()?.trim() === currentUserId
    );

    const handleDismiss = () => {
        setDismissed(true);
        try {
            localStorage.setItem("prosync-celebration-dismissed", todayKey);
        } catch {
            // Private browsing
        }
    };

    const handleOpenWishDialog = (celebrationItem) => {
        setWishTargetCelebration(celebrationItem);
        setWishDialogOpen(true);
    };

    const handleWishSent = () => {
        fetchCelebrations();
    };

    // My celebration item if available
    const myCelebration = celebrations.find((c) => {
        const empId = (c.employeeId?._id || c.employeeId)?.toString()?.trim();
        return empId === currentUserId;
    });

    return (
        <div className="relative mb-4">
            {/* Confetti only when motion is welcome */}
            {!prefersReducedMotion && <Confetti />}

            <AnimatePresence mode="wait">
                <motion.div
                    key={current._id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8 }}
                    transition={{ duration: 0.25 }}
                    className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md shadow-md hover:shadow-lg transition-all"
                >
                    {/* Accent strip */}
                    <div className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${meta.accent}`} />

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 sm:p-4 pl-4 sm:pl-5">
                        <div className="flex items-center gap-3.5 min-w-0">
                            <motion.span
                                className="text-3xl shrink-0 p-2 rounded-2xl bg-muted/40 border border-border/40 shadow-inner flex items-center justify-center"
                                animate={prefersReducedMotion ? undefined : { rotate: [0, -10, 10, 0] }}
                                transition={{ duration: 2, repeat: Infinity, repeatDelay: 3 }}
                                aria-hidden="true"
                            >
                                {current.icon || meta.icon}
                            </motion.span>

                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-sm font-semibold text-foreground tracking-tight">
                                        {current.type === "birthday" && (isMe ? "🎉 Happy Birthday to You! 🎈" : `Happy Birthday, ${name}! 🎈`)}
                                        {current.type === "work_anniversary" &&
                                            (years > 0
                                                ? `${name} — ${years} year${years === 1 ? "" : "s"} with us today!`
                                                : `Happy work anniversary, ${name}!`)}
                                        {current.type === "appraisal" && `${name}'s appraisal is today`}
                                        {current.type === "probation_confirmed" && (isMe ? "🎊 Congratulations — you're confirmed!" : `${name} completed probation — congratulations! 🎊`)}
                                        {current.type === "custom" && `${current.customLabel || name} — today`}
                                    </p>

                                    {wishesCount > 0 && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-500 border border-pink-500/20">
                                            💌 {wishesCount} {wishesCount === 1 ? "wish" : "wishes"}
                                        </span>
                                    )}
                                </div>

                                <p className="text-xs text-muted-foreground mt-0.5">
                                    {emp?.designation ? `${emp.designation} · ` : ""}
                                    {meta.label}
                                    {celebrations.length > 1 && ` · ${index + 1} of ${celebrations.length}`}
                                </p>
                            </div>
                        </div>

                        {/* Interactive Buttons */}
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                            {isMe && current.type === "birthday" ? (
                                <button
                                    type="button"
                                    onClick={() => setGreetingModalOpen(true)}
                                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-md hover:opacity-90 transition-all flex items-center gap-1.5"
                                >
                                    🎂 View My Birthday Card
                                </button>
                            ) : (
                                !isMe && ["birthday", "work_anniversary", "probation_confirmed"].includes(current.type) && (
                                    <button
                                        type="button"
                                        onClick={() => handleOpenWishDialog(current)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm ${
                                            hasSentWish
                                                ? "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border"
                                                : "bg-primary text-primary-foreground hover:bg-primary/90"
                                        }`}
                                    >
                                        {hasSentWish ? "❤️ Wish Sent (Add Another)" : "💌 Send Wish"}
                                    </button>
                                )
                            )}

                            {celebrations.length > 1 && (
                                <div className="hidden md:flex items-center gap-1 shrink-0 ml-1">
                                    {celebrations.map((c, i) => (
                                        <button
                                            key={c._id}
                                            type="button"
                                            onClick={() => setIndex(i)}
                                            aria-label={`Show celebration ${i + 1}`}
                                            className={`h-1.5 rounded-full transition-all ${
                                                i === index ? "w-4 bg-primary" : "w-1.5 bg-muted-foreground/40"
                                            }`}
                                        />
                                    ))}
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={handleDismiss}
                                aria-label="Dismiss celebration banner"
                                className="shrink-0 text-muted-foreground hover:text-foreground transition-colors text-lg leading-none p-1 rounded-lg hover:bg-muted"
                            >
                                ×
                            </button>
                        </div>
                    </div>
                </motion.div>
            </AnimatePresence>

            {/* Modals */}
            {greetingModalOpen && myCelebration && (
                <BirthdayGreetingModal
                    isOpen={greetingModalOpen}
                    onClose={() => setGreetingModalOpen(false)}
                    celebration={myCelebration}
                />
            )}

            {wishDialogOpen && wishTargetCelebration && (
                <SendWishDialog
                    isOpen={wishDialogOpen}
                    onClose={() => {
                        setWishDialogOpen(false);
                        setWishTargetCelebration(null);
                    }}
                    celebration={wishTargetCelebration}
                    onWishSent={handleWishSent}
                />
            )}
        </div>
    );
}

/** Lightweight CSS confetti — avoids pulling in a canvas library. */
function Confetti() {
    const pieces = useMemo(
        () =>
            Array.from({ length: 16 }, (_, i) => ({
                id: i,
                left: `${(i * 6 + 3) % 96}%`,
                delay: (i % 5) * 0.2,
                duration: 2.4 + (i % 4) * 0.35,
                color: [
                    "bg-pink-500",
                    "bg-violet-500",
                    "bg-amber-400",
                    "bg-emerald-500",
                    "bg-sky-500",
                    "bg-rose-500",
                ][i % 6],
            })),
        []
    );

    return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10" aria-hidden="true">
            {pieces.map((p) => (
                <motion.span
                    key={p.id}
                    className={`absolute top-0 h-1.5 w-1.5 rounded-sm ${p.color} shadow-sm`}
                    style={{ left: p.left }}
                    initial={{ y: -10, opacity: 0, rotate: 0 }}
                    animate={{ y: 90, opacity: [0, 1, 1, 0], rotate: 360 }}
                    transition={{
                        duration: p.duration,
                        delay: p.delay,
                        repeat: Infinity,
                        repeatDelay: 3.5,
                        ease: "easeIn",
                    }}
                />
            ))}
        </div>
    );
}
