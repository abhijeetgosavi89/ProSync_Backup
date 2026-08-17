"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { GetCall } from "@/app/assets/apicall";

const TYPE_META = {
    birthday: { icon: "🎂", label: "Birthday", accent: "from-pink-500 to-rose-500" },
    work_anniversary: { icon: "🎉", label: "Work Anniversary", accent: "from-violet-500 to-purple-500" },
    appraisal: { icon: "📈", label: "Appraisal", accent: "from-emerald-500 to-teal-500" },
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

    // Dismissal is per-day, so it reappears tomorrow for the next occasion.
    const todayKey = useMemo(() => new Date().toISOString().slice(0, 10), []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        setDismissed(localStorage.getItem("prosync-celebration-dismissed") === todayKey);
    }, [todayKey]);

    useEffect(() => {
        if (!user?.token) return;
        let cancelled = false;

        (async () => {
            try {
                const res = await GetCall("celebrations/today", {}, user.token, {
                    silent: true, // background fetch — never interrupt the dashboard
                });
                if (!cancelled) setCelebrations(res?.data?.celebrations || []);
            } catch {
                // A missing banner is not worth surfacing to the user.
            }
        })();

        return () => { cancelled = true; };
    }, [user?.token]);

    // Rotate through multiple celebrations rather than stacking cards.
    useEffect(() => {
        if (celebrations.length <= 1 || prefersReducedMotion) return;
        const t = setInterval(
            () => setIndex((i) => (i + 1) % celebrations.length),
            6000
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

    const years =
        current.type === "work_anniversary" && current.date
            ? new Date().getFullYear() - new Date(current.date).getFullYear()
            : null;

    const handleDismiss = () => {
        setDismissed(true);
        try {
            localStorage.setItem("prosync-celebration-dismissed", todayKey);
        } catch {
            // Private browsing — dismissal just won't persist.
        }
    };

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
                    className="relative overflow-hidden rounded-xl border border-border bg-card"
                >
                    {/* Accent strip uses theme-independent gradients per event type */}
                    <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${meta.accent}`} />

                    <div className="flex items-center gap-4 p-4 pl-5">
                        <motion.span
                            className="text-3xl shrink-0"
                            animate={prefersReducedMotion ? undefined : { rotate: [0, -12, 12, 0] }}
                            transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 3 }}
                            aria-hidden="true"
                        >
                            {current.icon || meta.icon}
                        </motion.span>

                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground">
                                {current.type === "birthday" && `Happy Birthday, ${name}! 🎈`}
                                {current.type === "work_anniversary" &&
                                    (years > 0
                                        ? `${name} — ${years} year${years === 1 ? "" : "s"} with us today!`
                                        : `Happy work anniversary, ${name}!`)}
                                {current.type === "appraisal" && `${name}'s appraisal is today`}
                                {current.type === "custom" && `${current.customLabel || name} — today`}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {emp?.designation ? `${emp.designation} · ` : ""}
                                {meta.label}
                                {celebrations.length > 1 && ` · ${index + 1} of ${celebrations.length}`}
                            </p>
                        </div>

                        {celebrations.length > 1 && (
                            <div className="hidden sm:flex items-center gap-1 shrink-0">
                                {celebrations.map((c, i) => (
                                    <button
                                        key={c._id}
                                        type="button"
                                        onClick={() => setIndex(i)}
                                        aria-label={`Show celebration ${i + 1}`}
                                        className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-primary" : "w-1.5 bg-muted-foreground/40"
                                            }`}
                                    />
                                ))}
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={handleDismiss}
                            aria-label="Dismiss celebration banner"
                            className="shrink-0 text-muted-foreground hover:text-foreground transition-colors text-lg leading-none px-1"
                        >
                            ×
                        </button>
                    </div>
                </motion.div>
            </AnimatePresence>
        </div>
    );
}

/** Lightweight CSS confetti — avoids pulling in a canvas library. */
function Confetti() {
    const pieces = useMemo(
        () =>
            Array.from({ length: 14 }, (_, i) => ({
                id: i,
                left: `${(i * 7 + 4) % 96}%`,
                delay: (i % 5) * 0.25,
                duration: 2.6 + (i % 4) * 0.4,
                color: [
                    "bg-pink-500", "bg-violet-500", "bg-amber-400",
                    "bg-emerald-500", "bg-sky-500",
                ][i % 5],
            })),
        []
    );

    return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {pieces.map((p) => (
                <motion.span
                    key={p.id}
                    className={`absolute top-0 h-1.5 w-1.5 rounded-sm ${p.color}`}
                    style={{ left: p.left }}
                    initial={{ y: -12, opacity: 0, rotate: 0 }}
                    animate={{ y: 90, opacity: [0, 1, 1, 0], rotate: 360 }}
                    transition={{
                        duration: p.duration,
                        delay: p.delay,
                        repeat: Infinity,
                        repeatDelay: 4,
                        ease: "easeIn",
                    }}
                />
            ))}
        </div>
    );
}
