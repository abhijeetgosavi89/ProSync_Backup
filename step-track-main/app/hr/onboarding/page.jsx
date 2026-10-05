"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import {
    Send, CheckCircle2, Hourglass, CircleDashed, MinusCircle, Rocket, Search, MoreHorizontal, CalendarPlus, Undo2, RotateCcw, Download, AlarmClock, Mailbox,
} from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, PatchCall, toastApiError } from "@/app/assets/apicall";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import HrShell, { useAccentColors } from "../components/HrShell";
import InitiateOnboardingDialog from "../components/InitiateOnboardingDialog";

const STAGES = [
    { key: "not_initiated", label: "Not initiated", icon: Mailbox, color: "#94a3b8", hint: "HR hasn't started it yet" },
    { key: "not_started", label: "Invited", icon: CircleDashed, color: "#ef4444", hint: "Invited, not opened yet" },
    { key: "draft", label: "In progress", icon: Hourglass, color: "#f59e0b", hint: "Filling it in" },
    { key: "submitted", label: "Completed", icon: CheckCircle2, color: "#10b981", hint: "Submitted" },
    { key: "exempt", label: "Exempt", icon: MinusCircle, color: "#64748b", hint: "Not required" },
];
const STAGE = Object.fromEntries(STAGES.map((s) => [s.key, s]));
const OPEN = ["not_started", "draft"];

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—");
const ago = (d) => {
    if (!d) return null;
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 864e5);
    return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days}d ago`;
};
const daysLeft = (d) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 864e5) : null);

/** Onboarding tracker — initiate (single or bulk), follow up and see where everyone is. */
export default function OnboardingTrackerPage() {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const { accent } = useAccentColors();
    const [rows, setRows] = useState(null);
    const [stage, setStage] = useState("all");
    const [q, setQ] = useState("");
    const [dept, setDept] = useState("all");
    const [overdueOnly, setOverdueOnly] = useState(false);
    const [selected, setSelected] = useState(new Set());
    const [initiateFor, setInitiateFor] = useState(null); // rows[]
    const [extendFor, setExtendFor] = useState(null);
    const [extendDate, setExtendDate] = useState("");
    const [withdrawFor, setWithdrawFor] = useState(null); // rows[]
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/employees", null, user.token, { suppressErrorToast: true });
            setRows(r?.data?.employees || []);
        } catch (err) { toastApiError(err, "Couldn't load"); setRows([]); }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const counts = useMemo(() => Object.fromEntries(STAGES.map((s) => [s.key, (rows || []).filter((r) => r.onboardingStatus === s.key).length])), [rows]);
    const required = (rows || []).filter((r) => r.onboardingStatus !== "exempt").length;
    const initiated = required - (counts.not_initiated || 0);
    const overdueCount = (rows || []).filter((r) => r.overdue).length;
    const depts = useMemo(() => [...new Set((rows || []).map((r) => r.employee.department).filter(Boolean))].sort(), [rows]);

    const filtered = useMemo(() => (rows || []).filter((r) => {
        const e = r.employee;
        if (stage !== "all" && r.onboardingStatus !== stage) return false;
        if (dept !== "all" && e.department !== dept) return false;
        if (overdueOnly && !r.overdue) return false;
        if (!q) return true;
        return `${e.firstName} ${e.lastName} ${e.email} ${e.designation || ""} ${e.department || ""}`.toLowerCase().includes(q.toLowerCase());
    }).sort((a, b) => {
        // Overdue first, then nearest deadline, then name.
        if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
        const da = a.deadlineAt ? new Date(a.deadlineAt).getTime() : Infinity, db = b.deadlineAt ? new Date(b.deadlineAt).getTime() : Infinity;
        if (da !== db) return da - db;
        return `${a.employee.firstName}`.localeCompare(`${b.employee.firstName}`);
    }), [rows, stage, dept, overdueOnly, q]);

    // Keep the selection to what's visible and still exists.
    useEffect(() => {
        setSelected((s) => {
            const visible = new Set(filtered.map((r) => r.employee._id));
            const n = new Set([...s].filter((id) => visible.has(id)));
            return n.size === s.size ? s : n;
        });
    }, [filtered]);

    const sel = filtered.filter((r) => selected.has(r.employee._id));
    const selCount = (k) => sel.filter((r) => (Array.isArray(k) ? k : [k]).includes(r.onboardingStatus)).length;
    const allOn = filtered.length > 0 && filtered.every((r) => selected.has(r.employee._id));
    const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

    const nudge = async (list) => {
        setBusy(true);
        try {
            const res = await PostCall("hr/nudge", { employeeIds: list.map((r) => r.employee._id) }, user.token, { suppressErrorToast: true });
            addToast({ title: res?.data?.message || "Reminder sent", color: "success" });
            load();
        } catch (err) { toastApiError(err, "Couldn't send"); } finally { setBusy(false); }
    };
    const extend = async () => {
        setBusy(true);
        try {
            const res = await PatchCall(`hr/employees/${extendFor.employee._id}/onboarding-deadline`, { deadline: extendDate }, user.token, { suppressErrorToast: true });
            addToast({ title: res?.data?.message || "Deadline updated", color: "success" });
            setExtendFor(null);
            load();
        } catch (err) { toastApiError(err, "Couldn't update the deadline"); } finally { setBusy(false); }
    };
    const withdraw = async () => {
        setBusy(true);
        try {
            const res = await PostCall("hr/onboarding/withdraw", { employeeIds: withdrawFor.map((r) => r.employee._id) }, user.token, { suppressErrorToast: true });
            addToast({ title: res?.data?.message || "Withdrawn", color: "success" });
            setWithdrawFor(null);
            setSelected(new Set());
            load();
        } catch (err) { toastApiError(err, "Couldn't withdraw"); } finally { setBusy(false); }
    };

    const exportXlsx = async () => {
        const XLSX = await import("xlsx");
        const data = filtered.map((r) => ({
            Name: `${r.employee.firstName} ${r.employee.lastName || ""}`.trim(),
            Email: r.employee.email,
            Department: r.employee.department || "",
            Designation: r.employee.designation || "",
            Stage: STAGE[r.onboardingStatus]?.label || r.onboardingStatus,
            "Completion %": r.completion?.percent ?? 0,
            Missing: (r.completion?.missing || []).map((m) => m.label).join(", "),
            Initiated: r.initiatedAt ? new Date(r.initiatedAt).toLocaleDateString("en-IN") : "",
            Deadline: r.deadlineAt ? new Date(r.deadlineAt).toLocaleDateString("en-IN") : "",
            Overdue: r.overdue ? "Yes" : "",
            Submitted: r.submittedAt ? new Date(r.submittedAt).toLocaleDateString("en-IN") : "",
            "Reminders sent": r.nudgeCount || 0,
            "Snoozed (times)": r.deferCount || 0,
        }));
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Onboarding");
        XLSX.writeFile(wb, `ProSync_Onboarding_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    const pct = required ? Math.round(((counts.submitted || 0) / required) * 100) : 0;

    return (
        <HrShell
            title="Onboarding tracker"
            subtitle="Initiate onboarding, follow up, and see where everyone is. People are only prompted once you initiate them."
            actions={
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={exportXlsx} disabled={!filtered.length}><Download className="h-4 w-4 mr-1.5" /> Export</Button>
                    <Button size="sm" className="text-white" style={{ background: accent }} disabled={!counts.not_initiated}
                        onClick={() => setInitiateFor((rows || []).filter((r) => r.onboardingStatus === "not_initiated"))}>
                        <Rocket className="h-4 w-4 mr-1.5" /> Initiate for all not initiated{counts.not_initiated ? ` (${counts.not_initiated})` : ""}
                    </Button>
                </div>
            }
        >
            {rows === null ? (
                <div className="space-y-4"><Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>
            ) : (
                <>
                    {/* Funnel — click a stage to filter */}
                    <div className="rounded-2xl border border-border bg-card p-4">
                        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
                            <div>
                                <p className="text-sm font-semibold text-foreground">{counts.submitted || 0} of {required} completed · {pct}%</p>
                                <p className="text-xs text-muted-foreground">{initiated} initiated · {counts.not_initiated || 0} not initiated{overdueCount ? ` · ` : ""}{overdueCount ? <button type="button" onClick={() => { setOverdueOnly(true); setStage("all"); }} className="font-medium text-red-600 dark:text-red-400 hover:underline">{overdueCount} overdue</button> : null}</p>
                            </div>
                        </div>
                        <div className="flex h-2.5 rounded-full overflow-hidden bg-muted mb-4" aria-hidden>
                            {STAGES.filter((s) => counts[s.key]).map((s) => <div key={s.key} style={{ width: `${(counts[s.key] / Math.max(1, rows.length)) * 100}%`, background: s.color }} title={`${s.label}: ${counts[s.key]}`} />)}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                            <StageTile active={stage === "all" && !overdueOnly} label="Everyone" value={rows.length} color={accent} onClick={() => { setStage("all"); setOverdueOnly(false); }} />
                            {STAGES.map((s) => (
                                <StageTile key={s.key} active={stage === s.key} icon={s.icon} label={s.label} hint={s.hint} value={counts[s.key] || 0} color={s.color} onClick={() => { setStage(s.key); setOverdueOnly(false); }} />
                            ))}
                        </div>
                    </div>

                    {/* Filters */}
                    <div className="flex flex-col lg:flex-row gap-2">
                        <div className="relative flex-1">
                            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, designation…" className="w-full h-10 rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring" />
                        </div>
                        <select value={dept} onChange={(e) => setDept(e.target.value)} className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none lg:w-52">
                            <option value="all">All departments</option>
                            {depts.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                        <label className="h-10 flex items-center gap-2 rounded-xl border border-border px-3 text-sm text-foreground cursor-pointer">
                            <Checkbox checked={overdueOnly} onCheckedChange={(v) => setOverdueOnly(!!v)} /> Overdue only
                        </label>
                    </div>

                    {/* Bulk bar */}
                    {sel.length > 0 && (
                        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/95 backdrop-blur px-4 py-2 shadow-sm">
                            <span className="text-sm font-medium text-foreground mr-1">{sel.length} selected</span>
                            {selCount("not_initiated") > 0 && (
                                <Button size="sm" className="text-white" style={{ background: accent }} onClick={() => setInitiateFor(sel)}>
                                    <Rocket className="h-4 w-4 mr-1.5" /> Initiate ({selCount("not_initiated")})
                                </Button>
                            )}
                            {selCount(OPEN) > 0 && (
                                <>
                                    <Button size="sm" variant="outline" disabled={busy} onClick={() => nudge(sel.filter((r) => OPEN.includes(r.onboardingStatus)))}><Send className="h-4 w-4 mr-1.5" /> Remind ({selCount(OPEN)})</Button>
                                    <Button size="sm" variant="outline" onClick={() => setInitiateFor(sel.filter((r) => OPEN.includes(r.onboardingStatus)))}><RotateCcw className="h-4 w-4 mr-1.5" /> Re-send / new deadline</Button>
                                </>
                            )}
                            {selCount("not_started") > 0 && (
                                <Button size="sm" variant="ghost" onClick={() => setWithdrawFor(sel.filter((r) => r.onboardingStatus === "not_started"))}><Undo2 className="h-4 w-4 mr-1.5" /> Withdraw ({selCount("not_started")})</Button>
                            )}
                            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>Clear</Button>
                        </div>
                    )}

                    {/* Table */}
                    <div className="rounded-2xl border border-border bg-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-muted/50 text-xs text-muted-foreground">
                                    <tr>
                                        <th className="w-10 px-4 py-3"><Checkbox checked={allOn} onCheckedChange={() => setSelected(allOn ? new Set() : new Set(filtered.map((r) => r.employee._id)))} aria-label="Select all" /></th>
                                        <th className="text-left font-medium px-3 py-3">Employee</th>
                                        <th className="text-left font-medium px-3 py-3">Stage</th>
                                        <th className="text-left font-medium px-3 py-3 w-44">Progress</th>
                                        <th className="text-left font-medium px-3 py-3 hidden md:table-cell">Deadline</th>
                                        <th className="text-left font-medium px-3 py-3 hidden xl:table-cell">Follow-up</th>
                                        <th className="w-12 px-3 py-3" />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {!filtered.length ? (
                                        <tr><td colSpan={7} className="py-14 text-center text-muted-foreground">
                                            {stage === "not_initiated" ? "Everyone has been initiated. 🎉" : "No employees match."}
                                        </td></tr>
                                    ) : filtered.map((r) => {
                                        const e = r.employee;
                                        const st = STAGE[r.onboardingStatus] || STAGE.not_initiated;
                                        const dl = daysLeft(r.deadlineAt);
                                        const isOpen = OPEN.includes(r.onboardingStatus);
                                        return (
                                            <tr key={e._id} className="hover:bg-muted/40 cursor-pointer" onClick={() => router.push(`/hr/employee/${e._id}`)}>
                                                <td className="px-4 py-2.5" onClick={(ev) => ev.stopPropagation()}><Checkbox checked={selected.has(e._id)} onCheckedChange={() => toggle(e._id)} aria-label={`Select ${e.firstName}`} /></td>
                                                <td className="px-3 py-2.5">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <span className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0" style={{ background: /^#/.test(e.color || "") ? e.color : "#64748b" }}>{e.initials || e.firstName?.[0]}</span>
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-foreground truncate">{e.firstName} {e.lastName}</p>
                                                            <p className="text-xs text-muted-foreground truncate">{[e.designation, e.department].filter(Boolean).join(" · ") || e.email}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: `${st.color}1f`, color: st.color }}>
                                                        <st.icon className="h-3.5 w-3.5" /> {st.label}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    {r.onboardingStatus === "exempt" ? <span className="text-xs text-muted-foreground">—</span> : (
                                                        <div title={(r.completion?.missing || []).map((m) => m.label).join(", ") || "Complete"}>
                                                            <div className="flex items-center gap-2">
                                                                <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full" style={{ width: `${r.completion?.percent || 0}%`, background: r.onboardingStatus === "submitted" ? "#10b981" : accent }} /></div>
                                                                <span className="text-xs text-muted-foreground w-9 text-right tabular-nums">{r.completion?.percent || 0}%</span>
                                                            </div>
                                                            {r.onboardingStatus === "draft" && r.lastActivityAt && <p className="text-[11px] text-muted-foreground mt-0.5">Last saved {ago(r.lastActivityAt)}</p>}
                                                            {r.onboardingStatus === "submitted" && r.submittedAt && <p className="text-[11px] text-muted-foreground mt-0.5">Submitted {fmt(r.submittedAt)}</p>}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 hidden md:table-cell">
                                                    {isOpen && r.deadlineAt ? (
                                                        <span className={`inline-flex items-center gap-1 text-xs font-medium ${r.overdue ? "text-red-600 dark:text-red-400" : dl <= 2 ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>
                                                            {r.overdue && <AlarmClock className="h-3.5 w-3.5" />}
                                                            {fmt(r.deadlineAt)} · {r.overdue ? `${Math.abs(dl)}d overdue` : dl === 0 ? "today" : `${dl}d left`}
                                                        </span>
                                                    ) : <span className="text-xs text-muted-foreground">—</span>}
                                                </td>
                                                <td className="px-3 py-2.5 hidden xl:table-cell text-xs text-muted-foreground">
                                                    {r.initiatedAt ? <>Invited {fmt(r.initiatedAt)}</> : r.onboardingStatus === "not_initiated" ? "—" : "Self-started"}
                                                    {r.nudgeCount ? <> · reminded {r.nudgeCount}×{r.lastNudgedAt ? ` (${ago(r.lastNudgedAt)})` : ""}</> : null}
                                                    {r.deferCount ? <> · snoozed {r.deferCount}×</> : null}
                                                </td>
                                                <td className="px-3 py-2.5" onClick={(ev) => ev.stopPropagation()}>
                                                    <RowMenu
                                                        row={r}
                                                        onInitiate={() => setInitiateFor([r])}
                                                        onRemind={() => nudge([r])}
                                                        onExtend={() => { setExtendDate(r.deadlineAt ? new Date(r.deadlineAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : ""); setExtendFor(r); }}
                                                        onWithdraw={() => setWithdrawFor([r])}
                                                        onOpen={() => router.push(`/hr/employee/${e._id}`)}
                                                    />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <div className="px-4 py-2.5 border-t border-border text-xs text-muted-foreground">{filtered.length} of {rows.length} employees</div>
                    </div>
                </>
            )}

            <InitiateOnboardingDialog open={!!initiateFor} people={initiateFor || []} onClose={() => setInitiateFor(null)} onDone={() => { setSelected(new Set()); load(); }} />

            <Dialog open={!!extendFor} onOpenChange={(o) => { if (!o) setExtendFor(null); }}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2"><CalendarPlus className="h-5 w-5" style={{ color: accent }} /> Change deadline</DialogTitle>
                        <DialogDescription>{extendFor ? `${extendFor.employee.firstName} ${extendFor.employee.lastName || ""}`.trim() : ""} will be notified of the new date. Reminders restart for it.</DialogDescription>
                    </DialogHeader>
                    <Input type="date" value={extendDate} min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} onChange={(e) => setExtendDate(e.target.value)} />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setExtendFor(null)}>Cancel</Button>
                        <Button onClick={extend} disabled={!extendDate || busy} className="text-white" style={{ background: accent }}>Save deadline</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={!!withdrawFor} onOpenChange={(o) => { if (!o) setWithdrawFor(null); }}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Withdraw onboarding?</DialogTitle>
                        <DialogDescription>
                            {withdrawFor?.length === 1 ? `${withdrawFor[0].employee.firstName} won't be prompted or reminded any more.` : `${withdrawFor?.length || 0} people won't be prompted or reminded any more.`} You can initiate again later. People who have already started are skipped.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setWithdrawFor(null)}>Cancel</Button>
                        <Button variant="destructive" onClick={withdraw} disabled={busy}>Withdraw</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </HrShell>
    );
}

function StageTile({ active, icon: Icon, label, hint, value, color, onClick }) {
    return (
        <button type="button" onClick={onClick} title={hint}
            className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${active ? "border-transparent" : "border-border hover:bg-muted/50"}`}
            style={active ? { background: `color-mix(in srgb, ${color} 14%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${color}` } : undefined}>
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">{Icon && <Icon className="h-3.5 w-3.5" style={{ color }} />}{label}</span>
            <span className="block text-xl font-bold tabular-nums text-foreground">{value}</span>
        </button>
    );
}

function RowMenu({ row, onInitiate, onRemind, onExtend, onWithdraw, onOpen }) {
    const s = row.onboardingStatus;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Actions"><MoreHorizontal className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
                {s === "not_initiated" && <DropdownMenuItem onClick={onInitiate}><Rocket className="h-4 w-4 mr-2" /> Initiate onboarding</DropdownMenuItem>}
                {OPEN.includes(s) && (
                    <>
                        <DropdownMenuItem onClick={onRemind}><Send className="h-4 w-4 mr-2" /> Send reminder</DropdownMenuItem>
                        <DropdownMenuItem onClick={onExtend}><CalendarPlus className="h-4 w-4 mr-2" /> Change deadline</DropdownMenuItem>
                        <DropdownMenuItem onClick={onInitiate}><RotateCcw className="h-4 w-4 mr-2" /> Re-send invite</DropdownMenuItem>
                    </>
                )}
                {s === "not_started" && <DropdownMenuItem onClick={onWithdraw} className="text-red-600 focus:text-red-600"><Undo2 className="h-4 w-4 mr-2" /> Withdraw</DropdownMenuItem>}
                {s !== "exempt" && <DropdownMenuSeparator />}
                <DropdownMenuItem onClick={onOpen}>Open profile</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
