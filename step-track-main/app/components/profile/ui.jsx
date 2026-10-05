"use client";

import React, { useEffect, useRef, useState } from "react";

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

export function AvatarRing({ color, initials, percent, accent, size = "lg" }) {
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
            <div className={`absolute inset-2 rounded-full border-4 border-card flex items-center justify-center font-bold text-white shadow-lg ${size === "lg" ? "text-3xl" : "text-xl"}`} style={{ background: color || "#64748b" }}>
                {initials || "?"}
            </div>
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
    return (
        <span
            title={nameOf(person)}
            className={`rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0 ${ring ? "ring-2 ring-card" : ""}`}
            style={{ background: person?.color || "#64748b", height: size * 4, width: size * 4 }}
        >
            {initialsOf(person)}
        </span>
    );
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

/**
 * Keeps one broken card/tab from taking the whole profile down.
 * Shows a small inline notice with a retry instead.
 */
export class SectionBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }
    static getDerivedStateFromError(error) {
        return { error };
    }
    componentDidCatch(error, info) {
        console.error(`[profile] ${this.props.name || "section"} failed to render`, error, info?.componentStack);
    }
    componentDidUpdate(prev) {
        if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
    }
    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div role="alert" className="rounded-2xl border border-dashed border-border bg-card px-4 py-6 text-center">
                <p className="text-sm font-medium text-foreground">{this.props.name ? `${this.props.name} couldn't be shown` : "This section couldn't be shown"}</p>
                <p className="text-xs text-muted-foreground mt-1">The rest of the profile is fine. Try again, or tell IT if it keeps happening.</p>
                <button type="button" onClick={() => this.setState({ error: null })} className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
                    Try again
                </button>
            </div>
        );
    }
}
