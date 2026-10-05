"use client";

import React, { useState } from "react";
import { Check, Plus, Star, X, Lock, AlertCircle } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/lib/utils";

/**
 * Wizard building blocks. Surfaces use theme tokens (bg-card, border-border,
 * text-foreground…) so dark mode works; the accent follows the active colour
 * scheme through currentColors / --color-scheme-primary.
 */

export function useAccent() {
    const { currentColors } = useTheme();
    const p = currentColors?.primary || "217 91% 60%";
    return {
        solid: `hsl(${p})`,
        soft: `hsl(${p} / 0.12)`,
        ring: `hsl(${p} / 0.35)`,
        gradient: currentColors?.gradient || "from-blue-500 to-cyan-500",
    };
}

export function AccentButton({ children, className, disabled, variant = "solid", ...props }) {
    const a = useAccent();
    const solid = variant === "solid";
    return (
        <button
            type="button"
            disabled={disabled}
            className={cn(
                "inline-flex items-center justify-center gap-2 rounded-xl px-5 h-11 text-sm font-semibold transition-all",
                "focus-visible:outline-none focus-visible:ring-4 disabled:opacity-50 disabled:cursor-not-allowed",
                solid ? "text-white shadow-lg hover:brightness-110 active:scale-[0.98]" : "border border-border bg-card text-foreground hover:bg-muted",
                className
            )}
            style={solid ? { background: a.solid, boxShadow: `0 10px 25px -10px ${a.solid}` } : undefined}
            {...props}
        >
            {children}
        </button>
    );
}

export function Field({ label, hint, error, required, children, className }) {
    return (
        <div className={cn("space-y-1.5", className)}>
            {label && (
                <label className="text-sm font-medium text-foreground">
                    {label} {required && <span className="text-red-500">*</span>}
                </label>
            )}
            {children}
            {error ? (
                <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1"><AlertCircle className="h-3 w-3" />{error}</p>
            ) : hint ? (
                <p className="text-xs text-muted-foreground">{hint}</p>
            ) : null}
        </div>
    );
}

export const TextInput = React.forwardRef(function TextInput({ className, invalid, valid, ...props }, ref) {
    const a = useAccent();
    const [focus, setFocus] = useState(false);
    return (
        <div className="relative">
            <input
                ref={ref}
                {...props}
                onFocus={(e) => { setFocus(true); props.onFocus?.(e); }}
                onBlur={(e) => { setFocus(false); props.onBlur?.(e); }}
                className={cn(
                    "w-full h-11 rounded-xl border bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none transition-shadow",
                    invalid ? "border-red-400 dark:border-red-500/60" : "border-border",
                    valid && "pr-10",
                    className
                )}
                style={focus && !invalid ? { borderColor: a.solid, boxShadow: `0 0 0 4px ${a.ring}` } : undefined}
            />
            {valid && <Check className="h-4 w-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />}
        </div>
    );
});

export function TextArea({ className, ...props }) {
    const a = useAccent();
    const [focus, setFocus] = useState(false);
    return (
        <textarea
            rows={3}
            {...props}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            className={cn("w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none resize-y", className)}
            style={focus ? { borderColor: a.solid, boxShadow: `0 0 0 4px ${a.ring}` } : undefined}
        />
    );
}

export function SelectInput({ value, onChange, options, placeholder = "Select…", className }) {
    return (
        <select
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            className={cn("w-full h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none", !value && "text-muted-foreground", className)}
        >
            <option value="">{placeholder}</option>
            {options.map((o) => {
                const v = typeof o === "string" ? o : o.value;
                const l = typeof o === "string" ? o : o.label;
                return <option key={v} value={v}>{l}</option>;
            })}
        </select>
    );
}

/** Single or multi choice pills. */
export function ChipGroup({ options, value, onChange, multiple = false, className }) {
    const a = useAccent();
    const selected = multiple ? new Set(value || []) : new Set(value ? [value] : []);
    const toggle = (v) => {
        if (multiple) {
            const n = new Set(selected);
            n.has(v) ? n.delete(v) : n.add(v);
            onChange([...n]);
        } else onChange(selected.has(v) ? "" : v);
    };
    return (
        <div className={cn("flex flex-wrap gap-2", className)}>
            {options.map((o) => {
                const v = typeof o === "string" ? o : o.value;
                const l = typeof o === "string" ? o : o.label;
                const on = selected.has(v);
                return (
                    <button
                        key={v}
                        type="button"
                        onClick={() => toggle(v)}
                        className={cn("rounded-full border px-3.5 py-1.5 text-sm transition-all", on ? "font-medium" : "border-border text-muted-foreground hover:text-foreground hover:bg-muted")}
                        style={on ? { background: a.soft, borderColor: a.solid, color: a.solid } : undefined}
                    >
                        {on && <Check className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />}
                        {l}
                    </button>
                );
            })}
        </div>
    );
}

/** Free-text tags with suggestions (hobbies, tools, languages…). */
export function TagInput({ value = [], onChange, suggestions = [], placeholder = "Type and press Enter" }) {
    const a = useAccent();
    const [text, setText] = useState("");
    const add = (t) => {
        const v = String(t || "").trim();
        if (!v || value.some((x) => x.toLowerCase() === v.toLowerCase())) return setText("");
        onChange([...value, v]);
        setText("");
    };
    const remaining = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
    const filtered = text ? remaining.filter((s) => s.toLowerCase().includes(text.toLowerCase())).slice(0, 8) : remaining.slice(0, 10);
    return (
        <div className="space-y-2">
            <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-background p-2 min-h-11">
                {value.map((v) => (
                    <span key={v} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm" style={{ background: a.soft, color: a.solid }}>
                        {v}
                        <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remove ${v}`}><X className="h-3.5 w-3.5" /></button>
                    </span>
                ))}
                <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(text); }
                        if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
                    }}
                    onBlur={() => text && add(text)}
                    placeholder={value.length ? "" : placeholder}
                    className="flex-1 min-w-[140px] bg-transparent text-sm text-foreground outline-none px-1"
                />
            </div>
            {filtered.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {filtered.map((s) => (
                        <button key={s} type="button" onClick={() => add(s)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted">
                            <Plus className="h-3 w-3" /> {s}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export function StarRating({ value = 0, onChange, labels = ["Beginner", "Basic", "Intermediate", "Advanced", "Expert"] }) {
    const a = useAccent();
    const [hover, setHover] = useState(0);
    const shown = hover || value;
    return (
        <div className="flex items-center gap-2">
            <div className="flex" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onMouseEnter={() => setHover(n)} onClick={() => onChange(n)} aria-label={labels[n - 1]} className="p-0.5">
                        <Star className="h-5 w-5 transition-transform hover:scale-110" style={n <= shown ? { color: a.solid, fill: a.solid } : undefined} />
                    </button>
                ))}
            </div>
            <span className="text-xs text-muted-foreground w-24">{labels[shown - 1] || ""}</span>
        </div>
    );
}

/** A removable card in a repeatable list (companies, contacts, education). */
export function RepeaterCard({ title, onRemove, children }) {
    return (
        <div className="relative rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">{title}</p>
                {onRemove && (
                    <button type="button" onClick={onRemove} className="text-muted-foreground hover:text-red-600 rounded-lg p-1" aria-label="Remove">
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
            {children}
        </div>
    );
}

export function AddButton({ children, onClick, disabled }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="w-full rounded-2xl border-2 border-dashed border-border py-3 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 disabled:opacity-40 inline-flex items-center justify-center gap-2"
        >
            <Plus className="h-4 w-4" /> {children}
        </button>
    );
}

export function PrivacyNote({ children }) {
    return (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <Lock className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{children}</span>
        </div>
    );
}

export function Grid({ children, cols = 2 }) {
    return <div className={cn("grid grid-cols-1 gap-4", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-3")}>{children}</div>;
}
