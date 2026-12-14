"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    ChevronDown, Database, ExternalLink, Loader2, MessageSquareText, History, LayoutList, Link2, Unlink, Search,
    CircleDot, CalendarClock, PlusCircle, Trash2, RefreshCw, Paperclip, Download, Timer, CheckCircle2, AlertTriangle,
} from "lucide-react";
import { stripCoordinatorEmail } from "@/app/utilities/coordinatorDisplay";
import { toast } from "sonner";
import { useSelector } from "react-redux";
import { canSeeClientEnd } from "@/app/utilities/dueDates";
import { canManageRestricted } from "@/app/utilities/restrictedAdmins";
import { DeleteCall, GetCall, PostCall } from "@/app/assets/apicall";

/**
 * QuickBase mini view inside a task (Edit Task left rail, task drawer, full task page).
 *  - Collapsed by default: one line — QuickBase # ↗ · status · due · 💬 count · last comment.
 *  - Expanded: Summary · History · Comments tabs; each loads only when opened.
 *  - Not linked yet (Thermal task): on expand it finds the likely QuickBase task (same project, created around the
 *    same time, same order type). A confident match is previewed; Super users link it with one click.
 *
 * Show it with `showQuickBasePanel(task)`: linked tasks, or tasks of the Thermal client.
 */

export const showQuickBasePanel = (task) => !!(task?.qb?.rid || /therm/i.test(String(task?.project?.clientName || "")));

const SUPER = ["Super", "Super Developer"];
const seenKey = (rid) => `prosync_qb_comments_seen_${rid}`;
const ago = (d) => {
    if (!d) return "";
    const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};
const ist = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "time unknown");
const day = (d) => {
    if (!d) return "—";
    const x = new Date(d);
    return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleDateString("en-US", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" });
};
const looksLikeDate = (s) => /^\d{4}-\d{2}-\d{2}(T|$)/.test(String(s || ""));
const val = (s) => (looksLikeDate(s) ? day(s) : s || "—");

const STATUS_TONE = (s) => {
    const v = String(s || "").toLowerCase();
    if (/correction|reject|declin|cancel/.test(v)) return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800";
    if (/complete|closed|deliver/.test(v)) return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
    if (/hold|clarif|wait/.test(v)) return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";
    if (/progress|review|check/.test(v)) return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800";
    return "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700";
};
const FIELD_TONE = (field) =>
    /clarif/i.test(field || "")
        ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
        : /internal/i.test(field || "")
          ? "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800"
          : "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700";
const CONF_TONE = {
    high: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300",
    medium: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300",
    low: "bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400",
};
const HISTORY_ICON = { created: PlusCircle, deleted: Trash2, status: CircleDot, due: CalendarClock, comments: MessageSquareText, update: History };

function Pill({ className = "", children, title }) {
    return <span title={title} className={`inline-flex items-center rounded-full border px-1.5 py-px text-[10px] font-semibold whitespace-nowrap ${className}`}>{children}</span>;
}

/* ── Comments tab (paged, newest first, unread dots) ─────────────────────────────────────────────── */
function CommentsTab({ rid, token, taskId, seenAt }) {
    const [items, setItems] = useState([]);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(false);
    const [filter, setFilter] = useState("all");
    const tq = taskId ? `&taskId=${taskId}` : "";

    const loadPage = useCallback(async (before) => {
        setLoading(true);
        try {
            const q = before ? `&before=${encodeURIComponent(before)}` : "";
            const r = await GetCall(`quickbase/tasks/${rid}/comments?limit=20${q}${tq}`, null, token, { suppressErrorToast: true });
            const list = r?.data?.items || [];
            setItems((prev) => (before ? [...prev, ...list] : list));
            setHasMore(!!r?.data?.hasMore);
        } finally {
            setLoading(false);
        }
    }, [rid, token, tq]);

    useEffect(() => { setItems([]); loadPage(); }, [loadPage]);

    const fields = useMemo(() => [...new Set(items.map((c) => c.field).filter(Boolean))], [items]);
    const shown = filter === "all" ? items : items.filter((c) => c.field === filter);

    if (loading && !items.length) return <Loading text="Loading comments…" />;
    return (
        <div>
            {fields.length > 1 && (
                <div className="mb-2 flex flex-wrap gap-1">
                    {["all", ...fields].map((f) => (
                        <button key={f} type="button" onClick={() => setFilter(f)}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${filter === f ? "bg-blue-600 border-blue-600 text-white" : "border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"}`}>
                            {f === "all" ? "All" : f}
                        </button>
                    ))}
                </div>
            )}
            {!shown.length ? (
                <p className="py-3 text-xs text-gray-400">No Thermal communication in QuickBase yet.</p>
            ) : (
                <ol className="relative space-y-3 border-l border-gray-200 dark:border-gray-700 pl-3.5 ml-1">
                    {shown.map((c) => {
                        const isNew = c.at && new Date(c.at).getTime() > seenAt;
                        return (
                            <li key={c.hash} className="relative">
                                <span className={`absolute -left-[19px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-gray-900 ${isNew ? "bg-blue-600" : "bg-gray-300 dark:bg-gray-600"}`} />
                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px]">
                                    <span className="font-semibold text-gray-800 dark:text-gray-100 text-[11px]">{c.author || "Unknown"}</span>
                                    <span className="text-gray-400" title="India time">{ist(c.at)}</span>
                                    {c.field && <Pill className={FIELD_TONE(c.field)}>{c.field}</Pill>}
                                    {isNew && <span className="font-bold text-blue-600">new</span>}
                                </div>
                                <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-gray-700 dark:text-gray-300">{c.text}</p>
                            </li>
                        );
                    })}
                </ol>
            )}
            {hasMore && (
                <button type="button" disabled={loading} onClick={() => loadPage(items[items.length - 1]?.at)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline disabled:opacity-50">
                    {loading && <Loader2 className="h-3 w-3 animate-spin" />} Load older
                </button>
            )}
        </div>
    );
}

/* ── History tab (qb_changes timeline) ───────────────────────────────────────────────────────────── */
function HistoryTab({ rid, token, taskId, isSuper = false }) {
    const [items, setItems] = useState([]);
    const [next, setNext] = useState(null);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(false);
    const tq = taskId ? `&taskId=${taskId}` : "";

    const load = useCallback(async (before) => {
        setLoading(true);
        try {
            const q = before ? `before=${encodeURIComponent(before)}` : "";
            const r = await GetCall(`quickbase/tasks/${rid}/history?${q}${tq}`, null, token, { suppressErrorToast: true });
            setItems((prev) => (before ? [...prev, ...(r?.data?.items || [])] : r?.data?.items || []));
            setHasMore(!!r?.data?.hasMore);
            setNext(r?.data?.nextBefore || null);
        } finally {
            setLoading(false);
        }
    }, [rid, token, tq]);

    useEffect(() => { load(); }, [load]);

    if (loading && !items.length) return <Loading text="Loading history…" />;
    if (!items.length) return <p className="py-3 text-xs text-gray-400">No changes recorded yet. Changes appear here from the first sync onwards.</p>;
    return (
        <div>
            <ol className="relative space-y-3 border-l border-gray-200 dark:border-gray-700 pl-3.5 ml-1">
                {items.filter((h) => isSuper || h.kind !== "due").map((h, i) => {
                    const Icon = HISTORY_ICON[h.kind] || History;
                    const tone = h.kind === "status" ? "text-blue-600" : h.kind === "due" ? "text-amber-600" : h.kind === "created" ? "text-emerald-600" : h.kind === "deleted" ? "text-red-600" : "text-gray-500";
                    return (
                        <li key={`${h.at}-${i}`} className="relative">
                            <span className="absolute -left-[22px] top-0 rounded-full bg-white dark:bg-gray-900 p-px"><Icon className={`h-3.5 w-3.5 ${tone}`} /></span>
                            <div className="flex flex-wrap items-baseline gap-x-1.5">
                                <span className="text-xs font-semibold text-gray-800 dark:text-gray-100">{h.title}</span>
                                <span className="text-[10px] text-gray-400" title="India time">{ist(h.at)}</span>
                            </div>
                            {h.items?.length > 0 && (
                                <ul className="mt-0.5 space-y-0.5">
                                    {h.items.map((x, j) => (
                                        <li key={j} className="text-[11px] text-gray-600 dark:text-gray-300 break-words">
                                            <span className="text-gray-400">{x.label}: </span>
                                            {x.from ? <span className="line-through text-gray-400">{val(x.from)}</span> : null}
                                            {x.from ? " → " : ""}
                                            <span className="font-medium">{val(x.to)}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {h.newComments > 0 && h.kind !== "comments" && <p className="text-[10px] text-gray-400">+{h.newComments} comment{h.newComments > 1 ? "s" : ""}</p>}
                        </li>
                    );
                })}
            </ol>
            {hasMore && (
                <button type="button" disabled={loading} onClick={() => load(next)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline disabled:opacity-50">
                    {loading && <Loader2 className="h-3 w-3 animate-spin" />} Older changes
                </button>
            )}
        </div>
    );
}

/* ── Files tab: task documents with every uploaded version, upload date and download link ─────────── */
const fmtSize = (n) => (!n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

function FilesTab({ taskId, token }) {
    const [scope, setScope] = useState("task");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let live = true;
        setLoading(true);
        GetCall(`quickbase/for-task/${taskId}/files`, { scope }, token, { suppressErrorToast: true })
            .then((r) => { if (live) setData(r?.data || { documents: [] }); })
            .catch(() => { if (live) setData({ documents: [], error: true }); })
            .finally(() => { if (live) setLoading(false); });
        return () => { live = false; };
    }, [taskId, token, scope]);
    if (loading && !data) return <Loading text="Loading files…" />;
    const docs = data?.documents || [];
    const st = data?.state;
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <div className="inline-flex rounded-md border border-gray-200 dark:border-gray-700 p-0.5 text-[10px]">
                    {[["task", "This task"], ["project", "Whole project"]].map(([k, l]) => (
                        <button key={k} type="button" onClick={() => setScope(k)} className={`rounded px-2 py-0.5 font-semibold ${scope === k ? "bg-blue-600 text-white" : "text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"}`}>{l}</button>
                    ))}
                </div>
                <span className="text-[10px] text-gray-400">{docs.reduce((n, d) => n + d.files.length, 0)} file(s)</span>
            </div>
            {!docs.length && (
                <p className="py-2 text-xs text-gray-400">
                    {data?.error ? "Files could not be loaded."
                        : !st?.enabled ? "Task documents are not being synced yet — add task_documents and document_revisions to QB_SYNC_TABLES on the server."
                            : st?.copyInProgress && !st?.initialized ? "The first copy of QuickBase documents is still running."
                                : "No documents uploaded to this QuickBase task."}
                </p>
            )}
            {docs.map((d) => (
                <div key={d.id} className="rounded-lg border border-gray-100 dark:border-gray-800 p-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 dark:text-gray-100"><Paperclip className="h-3 w-3 text-gray-400" /> <span className="truncate">{d.title}</span>
                        {scope === "project" && d.taskNo ? <Pill className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">#{d.taskNo}</Pill> : null}
                    </div>
                    {d.files.map((f, i) => (
                        <div key={f.id} className="mt-1 flex items-center gap-2 text-[11px]">
                            <span className={`shrink-0 rounded px-1 font-semibold ${i === 0 ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>{f.revision ? `v${f.revision}` : i === 0 ? "latest" : "old"}</span>
                            <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-gray-300" title={f.name}>{f.name}</span>
                            <span className="shrink-0 tabular-nums text-gray-400" title="Uploaded in QuickBase">{f.uploadedAt ? ist(f.uploadedAt) : ""}{f.size ? ` · ${fmtSize(f.size)}` : ""}{f.by ? ` · ${f.by}` : ""}</span>
                            {f.url ? (
                                <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-0.5 rounded border border-blue-200 px-1.5 py-0.5 font-semibold text-blue-600 hover:bg-blue-50 dark:border-blue-900 dark:hover:bg-blue-950" title="Opens the file from QuickBase storage">
                                    <Download className="h-3 w-3" /> Download
                                </a>
                            ) : <span className="shrink-0 text-gray-300">no link</span>}
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}

/* ── Time cards tab: hours people filled in QuickBase against this task ──────────────────────────── */
function TimeCardsTab({ taskId, token }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let live = true;
        setLoading(true);
        GetCall(`quickbase/for-task/${taskId}/timecards`, null, token, { suppressErrorToast: true })
            .then((r) => { if (live) setData(r?.data || { rows: [] }); })
            .catch(() => { if (live) setData({ rows: [], error: true }); })
            .finally(() => { if (live) setLoading(false); });
        return () => { live = false; };
    }, [taskId, token]);
    if (loading && !data) return <Loading text="Loading time cards…" />;
    const rows = data?.rows || [];
    const st = data?.state;
    if (!rows.length) {
        return (
            <p className="py-3 text-xs text-gray-400">
                {data?.error ? "Time cards could not be loaded."
                    : !st?.enabled ? "Time cards are not being synced yet — add time_cards to QB_SYNC_TABLES on the server."
                        : st?.copyInProgress && !st?.initialized ? "The first copy of QuickBase time cards is still running."
                            : "No time cards filled in QuickBase for this task."}
            </p>
        );
    }
    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300"><Timer className="h-3 w-3" /> {data.total} h total</span>
                <span className="text-gray-500">{rows.length} card{rows.length === 1 ? "" : "s"} · {data.approvedHours} h approved</span>
            </div>
            <div className="flex flex-wrap gap-1">
                {data.byPerson.map((p) => <Pill key={p.person} className="bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200">{p.person} · {p.hours} h</Pill>)}
            </div>
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {rows.map((r) => (
                    <div key={r.id} className="flex items-start gap-2 py-1.5 text-[11px]">
                        <span className="w-14 shrink-0 tabular-nums text-gray-400">{r.start ? day(r.start) : r.addedAt ? day(r.addedAt) : ""}</span>
                        <span className="min-w-0 flex-1">
                            <span className="font-medium text-gray-800 dark:text-gray-100">{r.person}</span>
                            {r.comments && <span className="block truncate text-gray-500" title={r.comments}>{r.comments}</span>}
                        </span>
                        {(r.approvedByLead || r.approvedByHr) && <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" title={r.approvedByHr ? "Approved by HR" : "Approved by team lead"} />}
                        {r.flagged && <Pill className="bg-red-50 text-red-700" title="Flagged as a mistake">flag</Pill>}
                        <span className="w-12 shrink-0 text-right font-bold tabular-nums text-gray-800 dark:text-gray-100">{r.hours} h</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ── Summary tab ─────────────────────────────────────────────────────────────────────────────────── */
function SummaryTab({ s, isSuper = false }) {
    const est = Number(s.estHours);
    const booked = Number(s.bookedHours);
    const pct = est > 0 && Number.isFinite(booked) ? Math.round((booked / est) * 100) : null;
    const coordNames = [s.coordinator, s.coordinator2].map((v) => stripCoordinatorEmail(v)).filter(Boolean);
    const missingCoords = Array.isArray(s.missingCoordinators)
        ? s.missingCoordinators.map((v) => stripCoordinatorEmail(v)).filter(Boolean)
        : [];
    const rows = [
        ["Task type", [s.taskType, s.newRevised].filter(Boolean).join(" · ")],
        ["Priority", s.priority],
        ["Scope", s.scope],
        ["Coordinator", coordNames.join(", ")],
        ["Branch", s.branch],
        ["BIM resource", s.resource],
        ["Team lead", s.teamLead],
        ["Start", day(s.startDate)],
        // The client's date is for Super users only; everyone else sees the Due Date (ProSync Due Date, else the client date).
        ...(isSuper ? [["Client End Date (QuickBase)", day(s.dueDate)], ["Client End Date (ProSync)", day(s.originalDue)]] : []),
        ["Due Date", day(s.revisedDue || s.originalDue)],
        ["Created in QB", day(s.dateCreated)],
    ];
    return (
        <div className="space-y-3">
            {missingCoords.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 flex-1">
                        <span className="font-semibold">{missingCoords.join(", ")}</span>{" "}
                        {missingCoords.length > 1 ? "are" : "is"} not added as a Coordinator in ProSync yet.{" "}
                        <a
                            href="/super-admin/coordinator"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold underline hover:text-amber-700 dark:hover:text-amber-100"
                        >
                            Add Coordinator
                        </a>
                    </div>
                </div>
            )}
            {est > 0 && (
                <div className="rounded-lg border border-gray-100 dark:border-gray-800 p-2">
                    <div className="flex items-baseline justify-between text-[11px]">
                        <span className="text-gray-500">Booked vs QuickBase estimate</span>
                        <span className={`font-bold tabular-nums ${pct > 125 ? "text-red-600" : pct > 100 ? "text-amber-600" : "text-emerald-600"}`}>
                            {Number.isFinite(booked) ? booked : 0} / {est} h{pct !== null ? ` · ${pct}%` : ""}
                        </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                        <div className={`h-full rounded-full ${pct > 125 ? "bg-red-500" : pct > 100 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, pct || 0)}%` }} />
                    </div>
                </div>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
                {rows.filter(([, v]) => v && v !== "—").map(([k, v]) => (
                    <React.Fragment key={k}>
                        <dt className="text-gray-400 whitespace-nowrap">{k}</dt>
                        <dd className="text-gray-700 dark:text-gray-200 break-words">{v}</dd>
                    </React.Fragment>
                ))}
            </dl>
            {s.syncedAt && <p className="text-[10px] text-gray-400">Copied from QuickBase {ago(s.syncedAt)}{s.cycle ? ` · corrections round ${s.cycle}` : ""}</p>}
        </div>
    );
}

function Loading({ text }) {
    return <div className="flex items-center gap-2 py-3 text-xs text-gray-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {text}</div>;
}

/* ── Not linked: candidates + manual link ────────────────────────────────────────────────────────── */
function Candidates({ data, isSuper, onLink, linking }) {
    const [manual, setManual] = useState("");
    if (data?.noData) {
        return (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                No QuickBase data has been copied to ProSync yet. The sync must be switched on for the server (Settings → QuickBase).
            </p>
        );
    }
    const list = data?.candidates || [];
    return (
        <div className="space-y-2">
            {!list.length ? (
                <p className="text-[11px] text-gray-500">No QuickBase task found for this project around the task&apos;s created date.</p>
            ) : (
                <>
                    <p className="text-[11px] text-gray-500">Possible QuickBase tasks for this project:</p>
                    <ul className="space-y-1.5">
                        {list.map((c) => (
                            <li key={c.rid} className="rounded-lg border border-gray-100 dark:border-gray-800 p-2">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-gray-800 dark:text-gray-100">#{c.rid}</span>
                                    <Pill className={CONF_TONE[c.confidence]}>{c.confidence === "high" ? "Best match" : c.confidence === "medium" ? "Possible" : "Unlikely"}</Pill>
                                    {c.status && <Pill className={STATUS_TONE(c.status)}>{c.status}</Pill>}
                                    {isSuper && (
                                        <button type="button" disabled={linking} onClick={() => onLink(c.rid)}
                                            className="ml-auto inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                                            <Link2 className="h-3 w-3" /> Link
                                        </button>
                                    )}
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-gray-600 dark:text-gray-300" title={c.jobName}>{c.jobName || "—"} · {c.taskType || "—"}</p>
                                <p className="text-[10px] text-gray-400">
                                    Created {day(c.dateCreated)}{c.days !== null ? ` (${Math.abs(c.days)} d ${c.days >= 0 ? "before" : "after"} this task)` : ""} · due {day(c.due)}
                                </p>
                                <p className="text-[10px] text-gray-400">{c.reason}</p>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {isSuper && (
                <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); if (Number(manual) > 0) onLink(Number(manual)); }}>
                    <div className="relative flex-1">
                        <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                        <input value={manual} onChange={(e) => setManual(e.target.value.replace(/\D/g, ""))} placeholder="QuickBase Record ID#" inputMode="numeric"
                            className="h-7 w-full rounded-md border border-gray-200 bg-white pl-6 pr-2 text-xs dark:border-gray-700 dark:bg-gray-900" />
                    </div>
                    <button type="submit" disabled={linking || !manual} className="h-7 rounded-md border border-gray-200 px-2 text-[11px] font-semibold hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-800">Link #</button>
                </form>
            )}
        </div>
    );
}

/* ── Change the QuickBase task: search every QuickBase task, then relink (replaces the current link) ── */
function ChangeLink({ token, currentRid, linking, onLink, onClose }) {
    const [q, setQ] = useState("");
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const text = q.trim();
        if (text.length < 2) { setRows([]); return; }
        let live = true;
        setBusy(true);
        const t = setTimeout(() => {
            GetCall("quickbase/suggest", { q: text, limit: 8 }, token, { suppressErrorToast: true })
                .then((r) => { if (live) setRows(Array.isArray(r?.data) ? r.data : []); })
                .catch(() => { if (live) setRows([]); })
                .finally(() => { if (live) setBusy(false); });
        }, 350);
        return () => { live = false; clearTimeout(t); };
    }, [q, token]);
    const asNumber = /^\d{1,9}$/.test(q.trim()) ? Number(q.trim()) : 0;
    return (
        <div className="mt-2 space-y-1.5 rounded-lg border border-blue-100 bg-blue-50/40 p-2 dark:border-blue-900 dark:bg-blue-950/20">
            <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                    <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                    <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any QuickBase task: job name, billing number, or Record ID#"
                        className="h-7 w-full rounded-md border border-gray-200 bg-white pl-6 pr-2 text-xs dark:border-gray-700 dark:bg-gray-900" />
                </div>
                <button type="button" onClick={onClose} className="h-7 rounded-md border border-gray-200 px-2 text-[11px] font-semibold hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800">Cancel</button>
            </div>
            {asNumber > 0 && asNumber !== Number(currentRid) && (
                <button type="button" disabled={linking} onClick={() => onLink(asNumber)} className="text-[11px] font-semibold text-blue-600 hover:underline disabled:opacity-50">Link to Record ID# {asNumber}</button>
            )}
            {busy && <p className="text-[11px] text-gray-400">Searching…</p>}
            {!busy && q.trim().length >= 2 && !rows.length && <p className="text-[11px] text-gray-400">No QuickBase task found.</p>}
            <ul className="space-y-1">
                {rows.filter((r) => r.rid !== Number(currentRid)).map((r) => (
                    <li key={r.rid} className="flex items-center gap-2 rounded-md border border-gray-100 bg-white p-1.5 text-[11px] dark:border-gray-800 dark:bg-gray-900">
                        <span className="font-bold text-gray-800 dark:text-gray-100">#{r.rid}</span>
                        <span className="min-w-0 flex-1 truncate text-gray-600 dark:text-gray-300" title={r.jobName}>{r.jobName || "—"} · {r.taskType || "—"}{r.status ? ` · ${r.status}` : ""}{r.prosyncMatches?.length ? ` · already on ${r.prosyncMatches.length} ProSync task(s)` : ""}</span>
                        <button type="button" disabled={linking} onClick={() => onLink(r.rid)} className="shrink-0 rounded-md bg-blue-600 px-2 py-0.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Link</button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/* ── Panel ───────────────────────────────────────────────────────────────────────────────────────── */
export default function QuickBasePanel({ task, token, userRole, defaultOpen = false, className = "", onLinked }) {
    const taskId = task?._id;
    const linkedRid = task?.qb?.rid || null;
    const isSuper = SUPER.includes(userRole);
    const showClientEnd = canSeeClientEnd({ userRole });
    const me = useSelector((st) => st?.user?.user);
    const canChangeLink = canManageRestricted(me);
    const [open, setOpen] = useState(defaultOpen);
    const [tab, setTab] = useState("comments");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [linking, setLinking] = useState(false);
    const [seenAt, setSeenAt] = useState(0);
    const [changing, setChanging] = useState(false);

    const load = useCallback(async () => {
        if (!taskId || !token) return;
        setLoading(true);
        try {
            const r = await GetCall(`quickbase/for-task/${taskId}`, null, token, { suppressErrorToast: true });
            setData(r?.status === 200 ? r.data : { error: r?.data?.message || "Could not load QuickBase data" });
        } finally {
            setLoading(false);
        }
    }, [taskId, token]);

    // Linked: the header needs the summary (cheap). Not linked: wait until the panel is opened.
    useEffect(() => {
        setData(null);
        if (linkedRid || open) load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [taskId, linkedRid, token]);

    const summary = data?.summary || null;
    const rid = summary?.rid || null;
    const guessed = !!data?.guessed && !data?.linked;

    useEffect(() => {
        if (!rid) return;
        try { setSeenAt(Number(localStorage.getItem(seenKey(rid))) || 0); } catch { /* storage blocked */ }
    }, [rid]);

    const toggle = () => {
        const next = !open;
        setOpen(next);
        if (next && !data && !loading) load();
        if (!next && rid) {
            const now = Date.now();
            try { localStorage.setItem(seenKey(rid), String(now)); } catch { /* storage blocked */ }
            setSeenAt(now);
        }
    };

    const link = async (newRid, replace = false) => {
        setLinking(true);
        try {
            const r = await PostCall(`quickbase/for-task/${taskId}/link`, { rid: newRid, replace }, token);
            if (r?.status === 200) {
                toast.success(`Linked to QuickBase #${newRid}`);
                setChanging(false);
                onLinked?.(r.data?.task);
                await load();
            } else {
                toast.error(r?.data?.message || "Could not link");
            }
        } finally {
            setLinking(false);
        }
    };
    const unlink = async () => {
        if (!window.confirm(`Remove QuickBase #${rid} from this task?

This clears the link, the Task No and everything shown from QuickBase here. QuickBase itself is not changed, and the QuickBase task will not be added to ProSync again automatically. You can link a different task afterwards.`)) return;
        setLinking(true);
        try {
            const r = await DeleteCall(`quickbase/for-task/${taskId}/link`, {}, token);
            if (r?.status === 200) {
                toast.success("Link removed");
                onLinked?.(null);
                setData(null);
                await load();
            }
        } finally {
            setLinking(false);
        }
    };

    if (!taskId || (data && data.applicable === false)) return null;

    const unread = summary?.comments?.lastAt && new Date(summary.comments.lastAt).getTime() > seenAt;
    const tq = !data?.linked && rid ? taskId : null; // lets assigned people read a not-yet-linked guess

    return (
        <div className={`rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden ${className}`}>
            <button type="button" onClick={toggle} aria-expanded={open} className="w-full px-3 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800/60">
                <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-50 dark:bg-blue-950/50"><Database className="h-3.5 w-3.5 text-blue-600" /></span>
                    <span className="text-xs font-bold text-gray-800 dark:text-gray-100 truncate">
                        {rid ? `QuickBase #${rid}` : "QuickBase"}
                    </span>
                    {guessed && <Pill className={CONF_TONE.high} title="Best match — not linked yet">match</Pill>}
                    {summary?.comments?.count > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-gray-500" title={`${summary.comments.count} Thermal comments`}>
                            <MessageSquareText className="h-3 w-3" />{summary.comments.count}
                            {unread && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-blue-600" />}
                        </span>
                    )}
                    {loading && <Loader2 className="h-3 w-3 animate-spin text-gray-400" />}
                    <ChevronDown className={`ml-auto h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 pl-8 text-[10px] text-gray-500">
                    {summary ? (
                        <>
                            {summary.status && <Pill className={STATUS_TONE(summary.status)}>{summary.status}</Pill>}
                            {showClientEnd && summary.dueDate && <span>due {day(summary.dueDate)}</span>}
                            {summary.comments?.lastAt && <span>· last comment {ago(summary.comments.lastAt)}</span>}
                        </>
                    ) : (
                        <span>{data?.error ? data.error : data ? (data.noData ? "No QuickBase data yet" : "Not linked yet — open to find the QuickBase task") : linkedRid ? "Loading…" : "Thermal task — open to see QuickBase"}</span>
                    )}
                </div>
            </button>

            {open && (
                <div className="border-t border-gray-100 dark:border-gray-800 px-3 py-2.5">
                    {loading && !data ? (
                        <Loading text="Looking up QuickBase…" />
                    ) : data?.error ? (
                        <div className="flex items-center gap-2 text-xs text-red-600">{data.error}
                            <button type="button" onClick={load} className="inline-flex items-center gap-1 text-blue-600 hover:underline"><RefreshCw className="h-3 w-3" /> Retry</button>
                        </div>
                    ) : (
                        <>
                            {!data?.linked && (
                                <div className="mb-2.5">
                                    {guessed && (
                                        <p className="mb-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-[11px] text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                                            Showing the best match. {isSuper ? "Link it to keep it with this task." : "A Super user can confirm the link."}
                                        </p>
                                    )}
                                    <Candidates data={data} isSuper={isSuper} onLink={link} linking={linking} />
                                </div>
                            )}
                            {rid && (
                                <>
                                    <div className="mb-2 flex items-center gap-1 border-b border-gray-100 dark:border-gray-800">
                                        {[["summary", "Summary", LayoutList], ["history", "History", History], ["comments", "Comments", MessageSquareText], ["files", "Files", Paperclip], ["time", "Time cards", Timer]].map(([k, label, Icon]) => (
                                            <button key={k} type="button" onClick={() => setTab(k)}
                                                className={`-mb-px inline-flex items-center gap-1 border-b-2 px-2 py-1.5 text-[11px] font-semibold ${tab === k ? "border-blue-600 text-blue-700 dark:text-blue-400" : "border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"}`}>
                                                <Icon className="h-3 w-3" /> {label}
                                                {k === "comments" && summary?.comments?.count > 0 && <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-1 tabular-nums">{summary.comments.count}</span>}
                                            </button>
                                        ))}
                                        <a href={summary?.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:underline">
                                            Open <ExternalLink className="h-3 w-3" />
                                        </a>
                                    </div>
                                    <div className="max-h-[420px] overflow-y-auto pr-1">
                                        {tab === "summary" && <SummaryTab s={summary} isSuper={showClientEnd} />}
                                        {tab === "history" && <HistoryTab rid={rid} token={token} taskId={tq} isSuper={showClientEnd} />}
                                        {tab === "files" && <FilesTab taskId={taskId} token={token} />}
                                        {tab === "time" && <TimeCardsTab taskId={taskId} token={token} />}
                                        {tab === "comments" && <CommentsTab rid={rid} token={token} taskId={tq} seenAt={seenAt} />}
                                    </div>
                                    {data?.linked && isSuper && canChangeLink && (
                                        <div className="mt-2">
                                            <div className="flex flex-wrap items-center gap-3 text-[11px]">
                                                <button type="button" disabled={linking} onClick={() => setChanging((v) => !v)} className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline disabled:opacity-50">
                                                    <Link2 className="h-3 w-3" /> Change QuickBase task
                                                </button>
                                                <button type="button" disabled={linking} onClick={unlink} className="inline-flex items-center gap-1 text-gray-500 hover:text-red-600 disabled:opacity-50">
                                                    <Unlink className="h-3 w-3" /> Remove link
                                                </button>
                                            </div>
                                            {changing && <ChangeLink token={token} currentRid={rid} linking={linking} onLink={(n) => link(n, true)} onClose={() => setChanging(false)} />}
                                        </div>
                                    )}
                                </>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
