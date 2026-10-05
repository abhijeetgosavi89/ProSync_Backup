"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { ScrollText, X } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { useTheme } from "@/app/components/ThemeProvider";

/** App-wide nudge while mandatory policies are unacknowledged. Dismissible for the session. */
export default function PolicyBanner() {
    const user = useSelector((s) => s.user?.user);
    const pathname = usePathname();
    const { currentColors } = useTheme();
    const accent = `hsl(${currentColors?.primary || "217 91% 60%"})`;
    const [count, setCount] = useState(0);
    const [hidden, setHidden] = useState(false);
    useEffect(() => { setHidden(sessionStorage.getItem("policyBannerHidden") === "1"); }, []);

    const refresh = useCallback(() => {
        if (!user?.token) return;
        GetCall("policies/my/pending-count", null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setCount(r?.data?.pending || 0))
            .catch(() => { });
    }, [user?.token]);

    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => {
        window.addEventListener("policies:changed", refresh);
        return () => window.removeEventListener("policies:changed", refresh);
    }, [refresh]);

    if (!count || hidden || pathname?.startsWith("/policies") || pathname?.startsWith("/onboarding")) return null;

    return (
        <div className="mb-3 rounded-2xl border px-4 py-2.5 flex items-center gap-3" style={{ borderColor: accent, background: `color-mix(in srgb, ${accent} 8%, transparent)` }}>
            <ScrollText className="h-4 w-4 shrink-0" style={{ color: accent }} />
            <p className="text-sm text-foreground flex-1">
                {count} company polic{count === 1 ? "y needs" : "ies need"} your acknowledgement.
            </p>
            <Link href="/policies" className="text-sm font-semibold hover:underline" style={{ color: accent }}>Read now</Link>
            <button onClick={() => { sessionStorage.setItem("policyBannerHidden", "1"); setHidden(true); }} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
    );
}
