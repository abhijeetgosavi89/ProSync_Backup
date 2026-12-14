"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { addToast } from "@heroui/toast";
import {
    RefreshCw, Play, Save, Plus, Trash2, ArrowUp, ArrowDown, CheckCircle2, AlertTriangle, Loader2,
    PlugZap, FlaskConical, ListChecks, Workflow, ExternalLink, Info, Clock,
} from "lucide-react";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { Switch } from "@/components/ui/switch";
import { useTeams } from "@/hooks/useTeams";

/**
 * Settings → Integrations → QuickBase (Super / Super Developer).
 * Sync health, automation switches (all off by default, Dry run on), go-live date, Task Type → order type
 * mapping and the automation activity log. QuickBase itself is only ever read.
 */

const AUTOMATIONS = [
    { k: "autoAdd", title: "Add new QuickBase tasks", text: "New Thermal tasks appear in Task Schedule automatically, highlighted NEW · QB, and Super users are alerted. A task already typed in by hand is linked instead of duplicated." },
    { k: "revisions", title: "Corrections → revision task", text: "When Thermal sets a task to Corrections Required, a revision task is created exactly like Clone (same project, teams and order type; next revision number)." },
    { k: "dueDates", title: "Due date changes", text: "A due date changed in QuickBase is applied to the task's Client End Date (kept in its history; the Due Date is never changed). The people on the task are told only when it is also their due date." },
    { k: "comments", title: "Thermal comments", text: "New QuickBase comments notify the task's people (at most one alert per task every 15 minutes)." },
];

const ACTION_STYLE = {
    add: "bg-emerald-50 text-emerald-700 border-emerald-200",
    link: "bg-sky-50 text-sky-700 border-sky-200",
    project: "bg-violet-50 text-violet-700 border-violet-200",
    revision: "bg-amber-50 text-amber-700 border-amber-200",
    due: "bg-orange-50 text-orange-700 border-orange-200",
    comment: "bg-slate-50 text-slate-700 border-slate-200",
    skip: "bg-slate-50 text-slate-500 border-slate-200",
    error: "bg-red-50 text-red-700 border-red-200",
};

const ago = (d) => {
    if (!d) return "never";
    const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};
const ymd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

function Card({ title, icon: Icon, right, children }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">{Icon && <Icon className="h-4 w-4 text-slate-500" />}{title}</h2>
                {right}
            </header>
            <div className="p-5">{children}</div>
        </section>
    );
}

function Field({ label, hint, children }) {
    return (
        <label className="block">
            <span className="text-xs font-semibold text-slate-600">{label}</span>
            <div className="mt-1">{children}</div>
            {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
        </label>
    );
}

const inputCls = "h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100";

export default function QuickbaseSettingsPage() {
    const user = useSelector((s) => s.user?.user);
    const token = user?.token;
    const isSuper = ["Super", "Super Developer"].includes(user?.userRole);
    const { teams } = useTeams();

    const [status, setStatus] = useState(null);
    const [settings, setSettings] = useState(null);
    const [draft, setDraft] = useState(null);
    const [log, setLog] = useState([]);
    const [saving, setSaving] = useState(false);
    const [running, setRunning] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [lastRun, setLastRun] = useState(null);
    const [logFilter, setLogFilter] = useState("");

    const load = useCallback(async () => {
        if (!token) return;
        const opts = { suppressErrorToast: true };
        const [st, se, lg] = await Promise.allSettled([
            GetCall("quickbase/status", null, token, opts),
            GetCall("quickbase/automation/settings", null, token, opts),
            GetCall(`quickbase/automation/log?limit=150${logFilter ? `&action=${logFilter}` : ""}`, null, token, opts),
        ]);
        if (st.status === "fulfilled") setStatus(st.value?.data || null);
        if (se.status === "fulfilled" && se.value?.data) {
            setSettings(se.value.data);
            setDraft((d) => d || { ...se.value.data, goLiveDate: ymd(se.value.data.goLiveDate) });
        }
        if (lg.status === "fulfilled") setLog(Array.isArray(lg.value?.data) ? lg.value.data : []);
    }, [token, logFilter]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        const id = setInterval(load, 60000);
        return () => clearInterval(id);
    }, [load]);

    const dirty = useMemo(() => {
        if (!settings || !draft) return false;
        const a = { ...settings, goLiveDate: ymd(settings.goLiveDate) };
        return ["autoAdd", "revisions", "dueDates", "comments", "dryRun", "goLiveDate", "reminderHours"].some((k) => String(a[k] ?? "") !== String(draft[k] ?? ""))
            || JSON.stringify(a.mapping) !== JSON.stringify(draft.mapping)
            || JSON.stringify(a.syncWindow) !== JSON.stringify(draft.syncWindow);
    }, [settings, draft]);

    const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
    const setWin = (k, v) => setDraft((d) => ({ ...d, syncWindow: { ...(d.syncWindow || {}), [k]: v } }));
    const setRule = (i, k, v) => setDraft((d) => ({ ...d, mapping: d.mapping.map((r, j) => (j === i ? { ...r, [k]: v } : r)) }));
    const moveRule = (i, dir) => setDraft((d) => {
        const m = [...d.mapping];
        const j = i + dir;
        if (j < 0 || j >= m.length) return d;
        [m[i], m[j]] = [m[j], m[i]];
        return { ...d, mapping: m };
    });

    const save = async () => {
        if (draft.autoAdd && !draft.goLiveDate) {
            addToast({ title: "Set a go-live date first", description: "Only QuickBase tasks created on or after this date are added.", color: "warning" });
            return;
        }
        setSaving(true);
        try {
            const body = { ...draft, goLiveDate: draft.goLiveDate || null, reminderHours: Number(draft.reminderHours) || 0, syncWindow: draft.syncWindow };
            const r = await PutCall("quickbase/automation/settings", body, token);
            if (r?.data) {
                setSettings(r.data);
                setDraft({ ...r.data, goLiveDate: ymd(r.data.goLiveDate) });
                addToast({ title: "QuickBase settings saved", color: "success" });
            }
        } catch {
            /* toast shown by apicall */
        } finally {
            setSaving(false);
        }
    };

    const runNow = async () => {
        setRunning(true);
        try {
            const r = await PostCall("quickbase/automation/run", {}, token);
            const a = r?.data || {};
            setLastRun({ ...a, at: new Date().toISOString() });
            const parts = a.dryRun
                ? [`would add ${a.wouldAdd}`, `would link ${a.wouldLink}`]
                : [`added ${a.added}`, `linked ${a.linked}`, `reminders ${a.reminders}`];
            if (a.skipped) parts.push(`skipped ${a.skipped}`);
            if (a.errors) parts.push(`errors ${a.errors}`);
            addToast({
                title: a.ran ? `Automation ran${a.dryRun ? " (dry run)" : ""}` : "All automations are off",
                description: a.ran ? parts.join(" · ") + (a.message ? ` — ${a.message}` : "") : (a.notes?.[0] || "Switch one on and save first."),
                color: a.errors || !a.ran ? "warning" : "success",
            });
            load();
        } catch {
            /* toast shown by apicall */
        } finally {
            setRunning(false);
        }
    };

    const syncNow = async () => {
        setSyncing(true);
        try {
            await PostCall("quickbase/sync", {}, token);
            addToast({ title: "Sync started", description: "The first copy takes about 15–20 minutes. This page refreshes every minute.", color: "success" });
            setTimeout(load, 4000);
        } catch {
            /* toast shown by apicall */
        } finally {
            setSyncing(false);
        }
    };

    if (!isSuper) {
        return <div className="p-8 text-sm text-slate-500">QuickBase settings are available to Super users only.</div>;
    }
    if (!draft) {
        return <div className="flex items-center gap-2 p-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading QuickBase settings…</div>;
    }

    const anyOn = AUTOMATIONS.some((a) => draft[a.k]);
    const healthy = status?.configured && status?.minutesSinceSuccess !== null && status?.minutesSinceSuccess <= 20;
    const tasksTable = status?.tables?.find((t) => t.table === "tasks");

    return (
        <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="flex items-center gap-2 text-xl font-black text-slate-900"><PlugZap className="h-5 w-5 text-blue-600" /> QuickBase · Thermal Systems</h1>
                    <p className="mt-0.5 text-sm text-slate-500">Reads the Thermal "BIM Manager" app every 5 minutes. Nothing is ever written back to QuickBase.</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={load} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /> Refresh</button>
                    <button onClick={syncNow} disabled={syncing || status?.running || !status?.configured} title="Copy the latest QuickBase data now (read-only)" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                        {syncing || status?.running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Sync now
                    </button>
                    <button onClick={runNow} disabled={running || dirty} title={dirty ? "Save your changes first" : "Run the switched-on automations once now"} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                        {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run now
                    </button>
                    <button onClick={save} disabled={!dirty || saving} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-40">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
                    </button>
                </div>
            </div>

            {/* Sync health */}
            <div className={`flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border px-5 py-3 text-sm ${healthy ? "border-emerald-200 bg-emerald-50/60" : "border-amber-200 bg-amber-50/60"}`}>
                <span className={`flex items-center gap-1.5 font-semibold ${healthy ? "text-emerald-700" : "text-amber-700"}`}>
                    {healthy ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                    {!status ? "Sync status unavailable" : !status.configured ? "Not connected — QuickBase login missing in the backend .env" : healthy ? "Sync healthy" : status.lastSuccessAt ? "Sync is behind" : "Sync has not completed yet"}
                </span>
                {status && <span className="text-slate-600">Last success: <b>{ago(status.lastSuccessAt)}</b></span>}
                {tasksTable && <span className="text-slate-600">Tasks copied: <b>{(tasksTable.localCount ?? 0).toLocaleString()}</b>{tasksTable.remoteCount ? ` of ${tasksTable.remoteCount.toLocaleString()}` : ""}{tasksTable.copyInProgress ? " (first copy in progress)" : ""}</span>}
                {status?.running && <span className="flex items-center gap-1 text-slate-600"><Loader2 className="h-3.5 w-3.5 animate-spin" /> syncing now</span>}
                {status?.lastError && <span className="text-red-600">Last error: {String(status.lastError).slice(0, 140)}</span>}
                {status && status.recordCounts && <span className="text-slate-600">Copied: <b>{(status.recordCounts.records || 0).toLocaleString()}</b> records · <b>{(status.recordCounts.comments || 0).toLocaleString()}</b> comments</span>}
            </div>
            {status && status.syncEnabled === false && (
                <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-5 py-3 text-sm text-red-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                        <b>The automatic 5-minute sync is switched off on this server.</b> Without it no QuickBase tasks, comments or history reach
                        ProSync, so the automations find nothing. Add <code className="rounded bg-white px-1">CRON_ENABLED=true</code> and{" "}
                        <code className="rounded bg-white px-1">CRON_QUICKBASE_SYNC=true</code> to the server&apos;s backend <code>.env</code> and restart it — or press{" "}
                        <b>Sync now</b> for a one-off copy.
                    </div>
                </div>
            )}
            {lastRun?.notes?.length > 0 && (
                <div className="flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-3 text-sm text-sky-900">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                        <b>Last run ({new Date(lastRun.at).toLocaleTimeString()}):</b>
                        <ul className="list-disc pl-5">{lastRun.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
                    </div>
                </div>
            )}

            <div className="grid gap-5 lg:grid-cols-5">
                {/* Automations */}
                <div className="lg:col-span-3">
                    <Card title="Automations" icon={Workflow} right={<span className="text-[11px] text-slate-400">all off by default</span>}>
                        <div className="divide-y divide-slate-100">
                            {AUTOMATIONS.map((a) => (
                                <div key={a.k} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                                    <div>
                                        <div className="text-sm font-semibold text-slate-800">{a.title}</div>
                                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{a.text}</p>
                                    </div>
                                    <Switch checked={!!draft[a.k]} onCheckedChange={(v) => set(a.k, v)} aria-label={a.title} />
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>

                {/* Safety */}
                <div className="space-y-5 lg:col-span-2">
                    <Card title="Working hours" icon={Clock}>
                        <div className="space-y-3">
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <div className="text-sm font-semibold text-slate-800">Only sync during working hours</div>
                                    <p className="mt-0.5 text-xs text-slate-500">Outside these hours nothing is picked from QuickBase or added to ProSync. It starts again when the window opens and catches up on everything it missed.</p>
                                </div>
                                <Switch checked={draft.syncWindow?.enabled !== false} onCheckedChange={(v) => setWin("enabled", v)} aria-label="Only sync during working hours" />
                            </div>
                            <div className={`grid grid-cols-2 gap-3 ${draft.syncWindow?.enabled === false ? "pointer-events-none opacity-50" : ""}`}>
                                <Field label="Start"><input type="time" className={inputCls} value={draft.syncWindow?.start || "06:00"} onChange={(e) => setWin("start", e.target.value)} /></Field>
                                <Field label="End"><input type="time" className={inputCls} value={draft.syncWindow?.end || "18:00"} onChange={(e) => setWin("end", e.target.value)} /></Field>
                            </div>
                            <p className="text-[11px] text-slate-500">
                                Time zone: <b>{draft.syncWindow?.timezone || "Asia/Kolkata"}</b>.
                                {status?.syncWindow?.summary && <> Now: <b className={status.syncWindow.openNow ? "text-emerald-700" : "text-amber-700"}>{status.syncWindow.openNow ? "running" : "paused"}</b> — {status.syncWindow.summary}.</>}
                                {" "}“Sync now” ignores working hours.
                            </p>
                        </div>
                    </Card>

                    <Card title="Safety" icon={FlaskConical}>
                        <div className="space-y-4">
                            <div className={`flex items-start justify-between gap-4 rounded-xl border p-3 ${draft.dryRun ? "border-amber-200 bg-amber-50" : "border-slate-200"}`}>
                                <div>
                                    <div className="text-sm font-semibold text-slate-800">Dry run</div>
                                    <p className="mt-0.5 text-xs text-slate-500">Only records what <i>would</i> happen in the activity log below. No tasks, projects or notifications are created.</p>
                                </div>
                                <Switch checked={!!draft.dryRun} onCheckedChange={(v) => set("dryRun", v)} aria-label="Dry run" />
                            </div>
                            <Field label="Go-live date" hint="Only QuickBase tasks created on or after this date are added. Older work stays as it is.">
                                <input type="date" className={inputCls} value={draft.goLiveDate || ""} onChange={(e) => set("goLiveDate", e.target.value)} />
                            </Field>
                            <Field label="Remind Super users if still unassigned after (hours)" hint="One reminder per automatically added task. 0 = no reminder.">
                                <input type="number" min={0} max={72} className={inputCls} value={draft.reminderHours ?? 2} onChange={(e) => set("reminderHours", e.target.value)} />
                            </Field>
                            {anyOn && !draft.dryRun && (
                                <p className="flex items-start gap-1.5 rounded-lg bg-blue-50 p-2.5 text-xs text-blue-800"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Live: switched-on automations will create and update ProSync tasks every 5 minutes.</p>
                            )}
                        </div>
                    </Card>
                </div>
            </div>

            {/* Mapping */}
            <Card
                title="QuickBase Task Type → ProSync department & order type"
                icon={ListChecks}
                right={<button onClick={() => set("mapping", [...draft.mapping, { taskType: "", scope: "", department: "", orderType: "", projectType: "", teamId: "" }])} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Plus className="h-3.5 w-3.5" /> Add rule</button>}
            >
                <p className="mb-3 text-xs text-slate-500">Checked from top to bottom; the first rule whose Task Type (and Scope keyword, if given) matches wins. Patterns are case-insensitive; use <code className="rounded bg-slate-100 px-1">|</code> for "or", e.g. <code className="rounded bg-slate-100 px-1">drywall|gwb</code>.</p>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-sm">
                        <thead>
                            <tr className="bg-slate-800 text-left text-xs font-bold text-white">
                                <th className="rounded-tl-lg px-2 py-2 w-8">#</th>
                                <th className="px-2 py-2">QB Task Type</th>
                                <th className="px-2 py-2">Scope / job keyword</th>
                                <th className="px-2 py-2">Department</th>
                                <th className="px-2 py-2">Order type</th>
                                <th className="px-2 py-2">Project type (new projects)</th>
                                <th className="px-2 py-2">Team</th>
                                <th className="rounded-tr-lg px-2 py-2 w-24" />
                            </tr>
                        </thead>
                        <tbody>
                            {draft.mapping.map((r, i) => (
                                <tr key={i} className="border-b border-slate-100 hover:bg-slate-50/60">
                                    <td className="px-2 py-1.5 text-xs text-slate-400">{i + 1}</td>
                                    <td className="px-1 py-1.5"><input className={inputCls} value={r.taskType} onChange={(e) => setRule(i, "taskType", e.target.value)} placeholder="take ?off" /></td>
                                    <td className="px-1 py-1.5"><input className={inputCls} value={r.scope} onChange={(e) => setRule(i, "scope", e.target.value)} placeholder="(any)" /></td>
                                    <td className="px-1 py-1.5"><input className={inputCls} value={r.department} onChange={(e) => setRule(i, "department", e.target.value)} /></td>
                                    <td className="px-1 py-1.5"><input className={`${inputCls} font-semibold`} value={r.orderType} onChange={(e) => setRule(i, "orderType", e.target.value)} /></td>
                                    <td className="px-1 py-1.5"><input className={inputCls} value={r.projectType} onChange={(e) => setRule(i, "projectType", e.target.value)} /></td>
                                    <td className="px-1 py-1.5">
                                        <select className={inputCls} value={r.teamId || ""} onChange={(e) => setRule(i, "teamId", e.target.value)}>
                                            <option value="">Most used for this order type</option>
                                            {teams.map((t) => <option key={t._id} value={t._id}>{t.name || t.teamName || t._id}</option>)}
                                        </select>
                                    </td>
                                    <td className="px-1 py-1.5">
                                        <div className="flex items-center justify-end gap-0.5">
                                            <button onClick={() => moveRule(i, -1)} disabled={i === 0} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                                            <button onClick={() => moveRule(i, 1)} disabled={i === draft.mapping.length - 1} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                                            <button onClick={() => set("mapping", draft.mapping.filter((_, j) => j !== i))} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove rule"><Trash2 className="h-3.5 w-3.5" /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Activity */}
            <Card
                title="Activity"
                icon={ListChecks}
                right={
                    <select className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs" value={logFilter} onChange={(e) => setLogFilter(e.target.value)}>
                        <option value="">All actions</option>
                        {Object.keys(ACTION_STYLE).map((k) => <option key={k} value={k}>{k}</option>)}
                    </select>
                }
            >
                {!log.length ? (
                    <p className="py-6 text-center text-sm text-slate-400">Nothing yet. Switch an automation on (keep Dry run on to start), save, then press Run now.</p>
                ) : (
                    <div className="max-h-[460px] overflow-y-auto">
                        <table className="w-full text-sm">
                            <tbody>
                                {log.map((e) => (
                                    <tr key={e._id} className="border-b border-slate-100 align-top">
                                        <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-400" title={new Date(e.at).toLocaleString()}>{ago(e.at)}</td>
                                        <td className="py-2 pr-3">
                                            <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ACTION_STYLE[e.action] || ACTION_STYLE.skip}`}>{e.action}</span>
                                            {e.dryRun && <span className="ml-1 inline-block rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">dry run</span>}
                                        </td>
                                        <td className="py-2 text-slate-700">{e.message}</td>
                                        <td className="whitespace-nowrap py-2 pl-3 text-right">
                                            {e.taskId && <Link href={`/super-admin/taskScheduleV2?taskId=${e.taskId}`} className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">Task <ExternalLink className="h-3 w-3" /></Link>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </div>
    );
}
