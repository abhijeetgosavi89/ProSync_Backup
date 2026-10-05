"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";

/** Shared bits for the 360° Survey screens. */

/** Red → green ramp for a 1–5 scale (works in light and dark). */
export const SCALE_COLORS = [
    { solid: "#ef4444", soft: "rgba(239,68,68,0.12)", text: "text-red-600 dark:text-red-400" },
    { solid: "#f97316", soft: "rgba(249,115,22,0.12)", text: "text-orange-600 dark:text-orange-400" },
    { solid: "#eab308", soft: "rgba(234,179,8,0.14)", text: "text-yellow-600 dark:text-yellow-400" },
    { solid: "#22c55e", soft: "rgba(34,197,94,0.12)", text: "text-green-600 dark:text-green-400" },
    { solid: "#10b981", soft: "rgba(16,185,129,0.14)", text: "text-emerald-600 dark:text-emerald-400" },
];
export const scaleColor = (value, max = 5) => {
    if (!value) return null;
    const idx = max === 5 ? value - 1 : Math.round(((value - 1) / Math.max(1, max - 1)) * 4);
    return SCALE_COLORS[Math.min(4, Math.max(0, idx))];
};
export const scoreColor = (avg) => (avg === null || avg === undefined ? null : scaleColor(Math.round(avg)));

export const fmtDate = (d, opts = { day: "numeric", month: "short", year: "numeric" }) => (d ? new Date(d).toLocaleDateString("en-IN", opts) : "—");
export const daysLeftLabel = (endAt) => {
    if (!endAt) return "";
    const d = Math.ceil((new Date(endAt).getTime() - Date.now()) / 864e5);
    if (d < 0) return `${-d} day${d === -1 ? "" : "s"} overdue`;
    if (d === 0) return "due today";
    return `${d} day${d === 1 ? "" : "s"} left`;
};

export function useAccent() {
    const { currentColors } = useTheme();
    const p = currentColors?.primary || "217 91% 60%";
    return {
        accent: `hsl(${p})`,
        soft: `hsl(${p} / 0.12)`,
        gradient: currentColors?.gradient || "from-blue-500 to-cyan-500",
        // Built from the live accent (not a Tailwind class) so custom themes always get a background,
        // and deepened towards the end so white text keeps its contrast on light accents.
        heroBg: `linear-gradient(120deg, hsl(${p}) 0%, color-mix(in srgb, hsl(${p}) 78%, #0f172a) 100%)`,
    };
}

const HERO_TONES = {
    overdue: "linear-gradient(120deg, #dc2626 0%, #be123c 100%)",
    soon: "linear-gradient(120deg, #d97706 0%, #c2410c 100%)",
};

/**
 * Accent-gradient banner used across the survey screens.
 * globals.css colours every h1–h6 and p, so text inside must set its colour
 * explicitly — use the HeroEyebrow / HeroTitle / HeroMeta helpers below.
 */
export function GradientHero({ tone, className = "", children, as: Tag = "div", ...rest }) {
    const { heroBg } = useAccent();
    return (
        <Tag className={`relative overflow-hidden text-white ${className}`} style={{ background: HERO_TONES[tone] || heroBg }} {...rest}>
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" />
            <div aria-hidden className="pointer-events-none absolute right-24 -bottom-24 h-44 w-44 rounded-full bg-white/[0.07]" />
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/15 to-transparent" />
            <div className="relative">{children}</div>
        </Tag>
    );
}
export const HeroEyebrow = ({ className = "", children }) => (
    <p className={`!text-white/85 text-[11px] font-semibold uppercase tracking-[0.18em] leading-none ${className}`}>{children}</p>
);
export const HeroTitle = ({ className = "", children }) => (
    <h1 className={`!text-white text-2xl md:text-[1.75rem] font-bold leading-tight tracking-tight [text-shadow:0_1px_2px_rgb(0_0_0/0.15)] ${className}`}>{children}</h1>
);
export const HeroMeta = ({ className = "", children }) => (
    <p className={`!text-white/90 text-sm leading-snug ${className}`}>{children}</p>
);
/** Frosted pill for facts on a hero (dates, counts). */
export const HeroPill = ({ icon: Icon, children }) => (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium !text-white ring-1 ring-inset ring-white/20 backdrop-blur-sm">
        {Icon && <Icon className="h-3.5 w-3.5" />}{children}
    </span>
);

/** Survey manager flag + my pending summary; refreshes on "survey:changed". */
export function useSurveyMe() {
    const user = useSelector((s) => s.user?.user);
    const [data, setData] = useState(null);
    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall("survey/me/access", null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setData(r?.data?.success ? r.data : null))
            .catch(() => setData(null));
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        window.addEventListener("survey:changed", load);
        return () => window.removeEventListener("survey:changed", load);
    }, [load]);
    return { data, reload: load };
}
export const surveyChanged = () => window.dispatchEvent(new Event("survey:changed"));

export function Avatar({ person, size = 40, ring = false }) {
    const initials = person?.initials || (person?.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
    return (
        <span
            className={`rounded-full flex items-center justify-center font-semibold text-white shrink-0 ${ring ? "ring-2 ring-card" : ""}`}
            style={{ background: person?.color || "#64748b", width: size, height: size, fontSize: Math.max(10, size * 0.36) }}
            title={person?.name}
        >
            {initials}
        </span>
    );
}

/**
 * Five large labelled buttons (radio group). Keys 1–5 choose while the group
 * has focus; ←/→ move. Colour is never the only signal — labels always show.
 */
export function RatingScale({ scale, value, onChange, disabled = false, compact = false, name }) {
    const ref = useRef(null);
    const [hover, setHover] = useState(null);
    const max = scale?.length || 5;
    const onKey = (e) => {
        if (disabled) return;
        const n = Number(e.key);
        if (n >= 1 && n <= max) { onChange(n); e.preventDefault(); return; }
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            const next = Math.min(max, Math.max(1, (value || 0) + (e.key === "ArrowRight" ? 1 : -1)));
            onChange(next);
            e.preventDefault();
        }
    };
    const shown = hover ?? value;
    return (
        <div>
            <div ref={ref} role="radiogroup" aria-label={name} tabIndex={disabled ? -1 : 0} onKeyDown={onKey}
                className={`grid gap-1.5 outline-none rounded-xl focus-visible:ring-2 focus-visible:ring-offset-2 ring-offset-background ${compact ? "grid-cols-5" : "grid-cols-5"}`}
                style={{ "--tw-ring-color": "hsl(var(--ring))" }}>
                {(scale || []).map((s) => {
                    const active = value === s.value;
                    const c = scaleColor(s.value, max);
                    return (
                        <button
                            key={s.value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={disabled}
                            tabIndex={-1}
                            onMouseEnter={() => setHover(s.value)}
                            onMouseLeave={() => setHover(null)}
                            onClick={() => onChange(s.value)}
                            title={s.guide ? `${s.label} — ${s.guide}` : s.label}
                            className={`group relative flex flex-col items-center justify-center rounded-xl border-2 px-1 text-center transition-all duration-150 disabled:cursor-default motion-safe:active:scale-95 ${compact ? "min-h-[40px] py-1.5" : "min-h-[64px] py-2.5"} ${active ? "shadow-sm motion-safe:scale-[1.03]" : "border-border hover:border-foreground/20 bg-background"}`}
                            style={active ? { borderColor: c.solid, background: c.soft } : undefined}
                        >
                            <span className={`font-bold tabular-nums ${compact ? "text-sm" : "text-lg"}`} style={{ color: active ? c.solid : undefined }}>{s.value}</span>
                            {!compact && <span className={`text-[10px] sm:text-[11px] leading-tight font-medium ${active ? "" : "text-muted-foreground"}`} style={active ? { color: c.solid } : undefined}>{s.label}</span>}
                        </button>
                    );
                })}
            </div>
            {!compact && (
                <p className="mt-1.5 h-4 text-[11px] text-muted-foreground">
                    {shown ? <><b className="text-foreground">{scale[shown - 1]?.label}</b>{scale[shown - 1]?.guide ? ` — ${scale[shown - 1].guide}` : ""}</> : "Choose 1–5 (or press a number key)"}
                </p>
            )}
        </div>
    );
}

/** Small circular progress ring. */
export function Ring({ percent = 0, size = 44, stroke = 5, color, children }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    return (
        <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} stroke={color} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, percent) / 100)} strokeLinecap="round" style={{ transition: "stroke-dashoffset .6s ease" }} />
            </svg>
            <span className="absolute text-[10px] font-semibold text-foreground">{children ?? `${Math.round(percent)}%`}</span>
        </span>
    );
}
