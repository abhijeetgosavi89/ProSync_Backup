"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { RefreshCw, ChevronDown, Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { istDateKey, fmtIstTime } from "./istTime";

const PRESETS = [
    { days: 1, label: "Today" },
    { days: 3, label: "Last 3 days" },
    { days: 7, label: "Last 7 days" },
    { days: 30, label: "Last 30 days" },
];
const daysAgo = (n) => istDateKey(new Date(Date.now() - n * 864e5));

/**
 * Sync punches from the device / eSSL Cloud for a date RANGE (the old button
 * only ever fetched today, so a missed day could never be repaired).
 */
export function SyncButton({ onDone }) {
    const user = useSelector((s) => s.user?.user);
    const [open, setOpen] = useState(false);
    const [from, setFrom] = useState(daysAgo(2));
    const [to, setTo] = useState(daysAgo(0));
    const [recalc, setRecalc] = useState(true);
    const [busy, setBusy] = useState(false);

    const run = async (f = from, t = to) => {
        setBusy(true);
        setOpen(false);
        try {
            const res = await PostCall("biometric/sync-all", { fromDate: f, toDate: t, forceRecalculate: recalc }, user.token, { suppressErrorToast: true, timeout: 600000 });
            const d = res?.data || {};
            const perDay = d.cloudResult?.perDay || [];
            const failed = perDay.filter((x) => x.error);
            addToast({
                title: d.message || "Sync finished",
                description: [
                    perDay.length ? perDay.map((x) => `${x.date.slice(5)}: ${x.fetched}${x.saved ? ` (+${x.saved})` : ""}`).join(" · ") : null,
                    d.cloudResult?.skippedUnparsed ? `${d.cloudResult.skippedUnparsed} row(s) had an unreadable time.` : null,
                    failed.length ? `Failed: ${failed.map((x) => x.date).join(", ")}` : null,
                ].filter(Boolean).join("\n") || undefined,
                color: failed.length || d.cloudResult?.success === false ? "warning" : "success",
            });
            onDone?.();
        } catch (err) { toastApiError(err, "Sync failed"); }
        finally { setBusy(false); }
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button size="sm" variant="outline" disabled={busy} className="gap-1.5">
                    <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> {busy ? "Syncing…" : "Sync"} <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-3">
                <div>
                    <p className="text-sm font-semibold text-foreground">Sync punches</p>
                    <p className="text-xs text-muted-foreground">Re-fetches every punch in the range from the device / eSSL Cloud. Safe to repeat — nothing is duplicated.</p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                    {PRESETS.map((p) => (
                        <Button key={p.days} size="sm" variant="secondary" disabled={busy} onClick={() => run(daysAgo(p.days - 1), daysAgo(0))}>{p.label}</Button>
                    ))}
                </div>
                <div className="border-t border-border pt-3 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Custom range (max 62 days)</p>
                    <div className="flex items-center gap-1.5">
                        <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground" />
                        <span className="text-xs text-muted-foreground">to</span>
                        <input type="date" value={to} min={from} max={daysAgo(0)} onChange={(e) => setTo(e.target.value)} className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground" />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-foreground">
                        <Checkbox checked={recalc} onCheckedChange={(v) => setRecalc(!!v)} /> Recalculate everyone&apos;s attendance for the range
                    </label>
                    <Button size="sm" className="w-full" disabled={busy || !from || !to} onClick={() => run()}>Sync range</Button>
                </div>
            </PopoverContent>
        </Popover>
    );
}

const TONE = {
    ok: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
    warn: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
    error: "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300",
};

const ago = (min) => (min === null || min === undefined ? "—" : min < 1 ? "just now" : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.round(min / 60)} h ago` : `${Math.round(min / 1440)} d ago`);

/** Is punch data flowing? Last punch, cloud status, and days that look like they weren't uploaded. */
export function SyncHealthStrip({ refreshKey, onResync }) {
    const user = useSelector((s) => s.user?.user);
    const [h, setH] = useState(null);
    const [expanded, setExpanded] = useState(false);

    const load = useCallback(() => {
        if (!user?.token) return;
        GetCall("biometric/health", null, user.token, { suppressErrorToast: true, silent: true })
            .then((r) => setH(r?.data?.success ? r.data : null))
            .catch(() => setH(null));
    }, [user?.token]);
    useEffect(() => { load(); }, [load, refreshKey]);
    useEffect(() => { const t = setInterval(load, 5 * 60_000); return () => clearInterval(t); }, [load]);

    if (!h) return null;
    const Icon = h.level === "ok" ? CheckCircle2 : h.level === "warn" ? Activity : AlertTriangle;
    const lastSyncMin = h.cloud.lastSyncTime ? Math.round((Date.now() - new Date(h.cloud.lastSyncTime).getTime()) / 60000) : null;
    const suspect = h.days.filter((d) => d.suspect);

    return (
        <div className={`rounded-xl border px-4 py-2.5 text-sm ${TONE[h.level]}`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="flex items-center gap-1.5 font-semibold"><Icon className="h-4 w-4" /> Biometric sync {h.level === "ok" ? "healthy" : h.level === "warn" ? "needs a look" : "problem"}</span>
                <span>Last punch received: <b>{h.lastPunch ? `${fmtIstTime(h.lastPunch.at)} · ${ago(h.lastPunch.lagMinutes)}` : "none"}</b></span>
                {h.cloud.enabled && <span>eSSL Cloud: <b>{h.cloud.lastSyncStatus === "failed" ? "failing" : "OK"}</b> · synced {ago(lastSyncMin)}</span>}
                {suspect.length > 0 && <span>Low-punch days: <b>{suspect.map((d) => d.date.slice(5)).join(", ")}</b></span>}
                <button onClick={() => setExpanded((x) => !x)} className="ml-auto text-xs underline opacity-80 hover:opacity-100">{expanded ? "Hide" : "Details"}</button>
            </div>
            {expanded && (
                <div className="mt-2 space-y-2 border-t border-current/20 pt-2 text-xs">
                    {h.issues.map((i, k) => <p key={k}>• {i}</p>)}
                    <div className="flex flex-wrap gap-1">
                        {h.days.map((d) => (
                            <button
                                key={d.date}
                                title={`${d.date}: ${d.people} people, ${d.punches} punches${d.suspect ? " — looks incomplete" : ""}`}
                                onClick={() => d.suspect && onResync?.(d.date)}
                                className={`rounded-md px-2 py-1 font-mono ${d.suspect ? "bg-red-600 text-white" : d.working ? "bg-background/70 text-foreground" : "bg-background/30 text-muted-foreground"}`}
                            >
                                {d.date.slice(5)} · {d.people}
                            </button>
                        ))}
                    </div>
                    <p className="opacity-80">People who punched per day (last 14 days). Red days have far fewer than usual — click one to resync it.
                        {h.cloud.syncedThrough ? ` Fully synced through ${fmtIstTime(h.cloud.syncedThrough, true)}.` : ""}</p>
                </div>
            )}
        </div>
    );
}

