"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MessageSquareShare, Send, CheckCircle2, XCircle, MinusCircle, Clock, RefreshCw, Loader2 } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { fmtDate, personName } from "../components/hrUtils";

const STATUS = {
    sent: { icon: CheckCircle2, cls: "text-emerald-600", label: "Sent" },
    failed: { icon: XCircle, cls: "text-red-600", label: "Failed — will retry" },
    skipped: { icon: MinusCircle, cls: "text-muted-foreground", label: "Not sent" },
    pending: { icon: Clock, cls: "text-amber-600", label: "Waiting" },
};
const timeAgo = (d) => {
    if (!d) return "";
    const m = Math.round((Date.now() - new Date(d)) / 60000);
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fmtDate(d);
};

/**
 * Settings → Microsoft Teams: which messages go to the Teams channel, connection test, and a delivery log.
 * The webhook URL itself is a server secret (TEAMS_WEBHOOK_URL) and is never shown here.
 */
export default function TeamsSection({ token, teams = {}, onChange }) {
    const [status, setStatus] = useState(null);
    const [alerts, setAlerts] = useState(null);
    const [testing, setTesting] = useState(false);
    const t = { enabled: teams.enabled !== false, celebrations: teams.celebrations !== false, hrAlerts: teams.hrAlerts !== false };

    const load = useCallback(async () => {
        if (!token) return;
        const [s, a] = await Promise.all([
            GetCall("hr/teams/status", null, token, { suppressErrorToast: true }).catch(() => null),
            GetCall("hr/alerts", { limit: 15 }, token, { suppressErrorToast: true }).catch(() => null),
        ]);
        setStatus(s?.data || {});
        setAlerts(a?.data?.alerts || []);
    }, [token]);
    useEffect(() => { load(); }, [load]);

    const test = async () => {
        setTesting(true);
        try {
            await PostCall("hr/teams/test", {}, token, { suppressErrorToast: true, timeout: 60000 });
            addToast({ title: "Test message sent", description: "Check the Teams channel — it should appear within a minute.", color: "success" });
            load();
        } catch (e) { toastApiError(e, "Teams test failed"); load(); }
        finally { setTesting(false); }
    };

    const connected = status?.configured && status?.validUrl && status?.serverSwitch;
    const set = (k, v) => onChange({ ...t, [k]: v });

    return (
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><MessageSquareShare className="h-4 w-4 text-muted-foreground" /> Microsoft Teams</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Celebrations go to the Teams channel at 7:00 AM; HR alerts as one summary at 9:00 AM; probation decisions straight away. Each message is sent once.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${!status ? "bg-muted text-muted-foreground" : connected ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${!status ? "bg-muted-foreground" : connected ? "bg-emerald-500" : "bg-red-500"}`} />
                        {!status ? "Checking…" : connected ? "Connected" : !status.configured ? "Webhook not set on the server" : !status.validUrl ? "Webhook URL invalid" : "Switched off on the server"}
                    </span>
                    <Button size="sm" variant="outline" onClick={test} disabled={testing || !connected}>
                        {testing ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1" />} Send test
                    </Button>
                </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
                <Toggle label="Send to Teams" hint="Master switch for this channel" checked={t.enabled} onChange={(v) => set("enabled", v)} />
                <Toggle label="Celebrations" hint="Birthdays, anniversaries, new joiners, confirmations" checked={t.celebrations} disabled={!t.enabled} onChange={(v) => set("celebrations", v)} />
                <Toggle label="HR alerts" hint="Probation, documents, exits, onboarding, policies" checked={t.hrAlerts} disabled={!t.enabled} onChange={(v) => set("hrAlerts", v)} />
            </div>
            <p className="text-[11px] text-muted-foreground">Switch changes apply after you press <b>Save</b> at the top.</p>

            <div className="rounded-xl border border-border">
                <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                    <p className="text-xs font-semibold text-foreground">Recent messages
                        {status?.last30Days && <span className="ml-2 font-normal text-muted-foreground">last 30 days: {status.last30Days.sent || 0} sent · {status.last30Days.failed || 0} failed · {status.last30Days.skipped || 0} not sent</span>}
                    </p>
                    <button type="button" onClick={load} className="rounded p-1 text-muted-foreground hover:bg-muted" title="Refresh"><RefreshCw className="h-3.5 w-3.5" /></button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-border">
                    {alerts === null && <p className="px-3 py-4 text-xs text-muted-foreground">Loading…</p>}
                    {alerts?.length === 0 && <p className="px-3 py-4 text-xs text-muted-foreground">Nothing sent yet. Alerts appear here after the morning runs.</p>}
                    {alerts?.map((a) => {
                        const S = STATUS[a.teams?.status] || STATUS.pending;
                        return (
                            <div key={a._id} className="flex items-start gap-2.5 px-3 py-2">
                                <S.icon className={`h-4 w-4 mt-0.5 shrink-0 ${S.cls}`} />
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs text-foreground truncate">
                                        <span className="mr-1">{a.icon}</span><b>{a.title}</b>{a.text ? ` — ${a.text}` : ""}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground">
                                        {a.channel === "celebration" ? "Celebration" : "HR alert"} · {timeAgo(a.createdAt)} · {S.label}
                                        {a.teams?.status === "skipped" && a.teams?.reason ? ` (${a.teams.reason})` : ""}
                                        {a.teams?.status === "failed" && a.teams?.lastError ? ` (${a.teams.lastError})` : ""}
                                        {a.employeeId ? ` · ${personName(a.employeeId)}` : ""}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

function Toggle({ label, hint, checked, onChange, disabled }) {
    return (
        <label className={`flex items-start justify-between gap-3 rounded-xl border border-border p-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
            <span>
                <span className="block text-sm font-medium text-foreground">{label}</span>
                <span className="block text-[11px] text-muted-foreground">{hint}</span>
            </span>
            <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
        </label>
    );
}
