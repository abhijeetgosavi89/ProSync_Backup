"use client";

import React, { useEffect, useRef, useState } from "react";
import PersonAvatar from "@/app/components/people/PersonAvatar";

/** Shared building blocks for the profile screens (theme tokens + accent only). */

export const fmt = (d, opts = { day: "numeric", month: "short", year: "numeric" }) => (d ? new Date(d).toLocaleDateString("en-IN", opts) : "—");
export const nameOf = (e) => `${e?.firstName || ""} ${e?.lastName || ""}`.trim() || e?.name || e?.email || "—";
export const initialsOf = (e) => e?.initials || `${e?.firstName?.[0] || ""}${e?.lastName?.[0] || ""}`.toUpperCase() || e?.name?.[0] || "?";

export function tenure(from) {
    if (!from) return null;
    const months = Math.max(0, Math.floor((Date.now() - new Date(from).getTime()) / (30.4375 * 864e5)));
    const y = Math.floor(months / 12), m = months % 12;
    if (!y && !m) return "Joined this month";
    return [y && `${y} yr${y > 1 ? "s" : ""}`, m && `${m} mo`].filter(Boolean).join(" ");
}

/** Days until the next yearly occurrence of a date (0 = today). */
export function daysToNext(date) {
    if (!date) return null;
    const d = new Date(date);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let next = new Date(today.getFullYear(), d.getMonth(), d.getDate());
    if (next < today) next = new Date(today.getFullYear() + 1, d.getMonth(), d.getDate());
    return Math.round((next - today) / 864e5);
}

export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function Card({ title, icon: Icon, action, children, className = "", interactive = false }) {
    return (
        <section className={`rounded-2xl border border-border bg-card p-5 ${interactive ? "transition-shadow hover:shadow-md" : ""} ${className}`}>
            {(title || action) && (
                <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">{Icon && <Icon className="h-4 w-4 text-muted-foreground" />} {title}</h3>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

export function Row({ icon: Icon, label, value, mono, action }) {
    return (
        <div className="flex items-start gap-3 py-2">
            {Icon && <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />}
            <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">{label}</p>
                <div className={`text-sm text-foreground break-words ${mono ? "font-mono" : ""}`}>{value || <span className="text-muted-foreground">—</span>}</div>
            </div>
            {action}
        </div>
    );
}

export function Chip({ icon: Icon, children, className = "bg-muted text-muted-foreground", style }) {
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${className}`} style={style}>
            {Icon && <Icon className="h-3.5 w-3.5" />} {children}
        </span>
    );
}

export function Empty({ children }) {
    return <p className="text-sm text-muted-foreground py-4 text-center">{children}</p>;
}

export function AvatarRing({ color, initials, percent, accent, size = "lg", photo, onEditPhoto }) {
    const r = 54, c = 2 * Math.PI * r;
    const has = typeof percent === "number";
    const box = size === "lg" ? "h-28 w-28" : "h-20 w-20";
    return (
        <div className={`relative ${box} shrink-0`}>
            {has && (
                <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
                    <circle cx="60" cy="60" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="6" />
                    <circle cx="60" cy="60" r={r} fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} style={{ transition: "stroke-dashoffset 0.8s ease" }} />
                </svg>
            )}
            <div className={`absolute inset-2 rounded-full border-4 border-card overflow-hidden flex items-center justify-center font-bold text-white shadow-lg ${size === "lg" ? "text-3xl" : "text-xl"}`} style={{ background: color || "#64748b" }}>
                {photo ? <img src={photo} alt="" decoding="async" className="absolute inset-0 w-full h-full object-cover" /> : (initials || "?")}
            </div>
            {onEditPhoto && (
                <button
                    type="button"
                    onClick={onEditPhoto}
                    className="absolute bottom-1 right-1 h-8 w-8 rounded-full bg-card border border-border shadow-md flex items-center justify-center text-foreground hover:bg-muted transition-colors"
                    title={photo ? "Change photo" : "Add a photo"}
                    aria-label={photo ? "Change photo" : "Add a photo"}
                >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" /></svg>
                </button>
            )}
            {has && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-card border border-border px-2 py-0.5 text-[11px] font-semibold text-foreground shadow" title="Profile completion">
                    {percent}%
                </span>
            )}
        </div>
    );
}

/** Small round avatar for people lists. */
export function PersonDot({ person, size = 8, ring = false }) {
    return <PersonAvatar person={person} size={size * 4} ring={ring} />;
}

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Animated number (count-up once when it first appears). */
export function CountUp({ value, duration = 700, format = (v) => v }) {
    const [shown, setShown] = useState(typeof value === "number" && !prefersReducedMotion() ? 0 : value);
    const started = useRef(false);
    useEffect(() => {
        if (typeof value !== "number" || prefersReducedMotion()) { setShown(value); return; }
        const from = started.current ? Number(shown) || 0 : 0;
        started.current = true;
        let raf;
        const t0 = performance.now();
        const tick = (t) => {
            const p = Math.min(1, (t - t0) / duration);
            const eased = 1 - Math.pow(1 - p, 3);
            setShown(from + (value - from) * eased);
            if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, duration]);
    return <>{typeof shown === "number" ? format(Math.round(shown)) : shown}</>;
}

// Shared with other screens — see app/components/SectionBoundary.jsx.
export { default as SectionBoundary } from "../SectionBoundary";
