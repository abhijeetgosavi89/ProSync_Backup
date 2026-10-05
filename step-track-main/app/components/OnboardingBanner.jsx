"use client";

import React, { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { ClipboardList, X, ArrowRight } from "lucide-react";
import { useTheme } from "./ThemeProvider";

const DISMISS_KEY = "prosync-onboarding-banner-dismissed";

/**
 * Shown app-wide while onboarding is pending but snoozed ("Save & finish later").
 * Dismissible for the browser session; comes back next session and on the deadline.
 */
export default function OnboardingBanner() {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const pathname = usePathname();
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const [dismissed, setDismissed] = useState(true);

    useEffect(() => {
        setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    }, []);

    if (!user?.onboardingPending || user?.onboardingRequired || pathname?.startsWith("/onboarding")) return null;

    const deadline = user.onboardingDeadline ? new Date(user.onboardingDeadline) : null;
    const daysLeft = deadline ? Math.ceil((deadline.getTime() - Date.now()) / 86400000) : null;
    const urgent = daysLeft != null && daysLeft <= 2;
    if (dismissed && !urgent) return null;

    const progress = Math.max(0, Math.min(100, user.onboardingProgress || 0));
    return (
        <div className={`mb-3 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border px-4 py-3 ${urgent ? "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10" : "border-border bg-card"}`}>
            <span className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `hsl(${currentColors?.primary || "217 91% 60%"} / 0.12)`, color: accent }}>
                <ClipboardList className="h-4 w-4" />
            </span>
            <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">
                    Finish your onboarding profile
                    {daysLeft != null && (
                        <span className={`ml-2 text-xs font-medium ${urgent ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>
                            {daysLeft <= 0 ? "due today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
                        </span>
                    )}
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                    <div className="h-1.5 flex-1 max-w-xs rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${progress}%`, background: accent }} />
                    </div>
                    <span className="text-xs text-muted-foreground">{progress}% done</span>
                </div>
            </div>
            <div className="flex items-center gap-2">
                <button onClick={() => router.push("/onboarding")} className="inline-flex items-center gap-1.5 rounded-xl px-4 h-9 text-sm font-semibold text-white hover:brightness-110" style={{ background: accent }}>
                    Resume <ArrowRight className="h-4 w-4" />
                </button>
                {!urgent && (
                    <button onClick={() => { sessionStorage.setItem(DISMISS_KEY, "1"); setDismissed(true); }} className="p-2 rounded-lg text-muted-foreground hover:bg-muted" aria-label="Hide for now">
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
        </div>
    );
}
