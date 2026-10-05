"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { AlarmClock, FileWarning, FolderSearch, CheckCircle2, Circle, CircleDot, Search, Settings } from "lucide-react";
import { GetCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import DocumentVault from "@/app/components/hr/DocumentVault";
import HrShell, { useAccentColors } from "../components/HrShell";
import { categoryLabel, fmtDate, personName, expiryTone, Avatar, fetchPrivateFile } from "../components/hrUtils";

const VIEWS = [
    { key: "expiring", label: "Expiring soon", icon: AlarmClock },
    { key: "missing", label: "Missing documents", icon: FileWarning },
    { key: "browse", label: "Browse vault", icon: FolderSearch },
];

/** HR overview of the document vault: expiries, the required-documents matrix, and any one person's vault. */
export default function HrDocumentsPage() {
    const user = useSelector((s) => s.user?.user);
    const { accent, soft } = useAccentColors();
    const [view, setView] = useState("expiring");
    const [days, setDays] = useState(60);
    const [expiring, setExpiring] = useState(null);
    const [checklist, setChecklist] = useState(null);
    const [picked, setPicked] = useState("");
    const [q, setQ] = useState("");
    const [onlyMissing, setOnlyMissing] = useState(true);

    const loadExpiring = useCallback(async () => {
        if (!user?.token) return;
        setExpiring(null);
        try {
            const r = await GetCall("hr/documents/expiring", { days }, user.token, { suppressErrorToast: true });
            setExpiring((r?.data?.documents || []).filter((d) => d.employeeId && !d.employeeId.isDeleted));
        } catch (err) { toastApiError(err, "Couldn't load"); setExpiring([]); }
    }, [user?.token, days]);

    const loadChecklist = useCallback(async () => {
        if (!user?.token) return;
        try {
            const r = await GetCall("hr/documents/checklist", null, user.token, { suppressErrorToast: true });
            setChecklist(r?.data || { required: [], rows: [] });
        } catch (err) { toastApiError(err, "Couldn't load"); setChecklist({ required: [], rows: [] }); }
    }, [user?.token]);

    useEffect(() => { if (view === "expiring") loadExpiring(); }, [view, loadExpiring]);
    useEffect(() => { if (view === "missing" && !checklist) loadChecklist(); }, [view, checklist, loadChecklist]);

    const rows = useMemo(() => {
        const term = q.trim().toLowerCase();
        return (checklist?.rows || [])
            .filter((r) => !onlyMissing || r.missing > 0)
            .filter((r) => !term || `${personName(r.employee)} ${r.employee.department || ""}`.toLowerCase().includes(term))
            .sort((a, b) => b.missing - a.missing);
    }, [checklist, q, onlyMissing]);

    const summary = useMemo(() => {
        const all = checklist?.rows || [];
        return { people: all.length, complete: all.filter((r) => r.missing === 0).length, gaps: all.reduce((n, r) => n + r.missing, 0) };
    }, [checklist]);

    return (
        <HrShell title="Document vault" subtitle="Private employee documents — ID proofs, certificates and issued letters. Nothing here has a public link.">
            <div className="flex flex-wrap gap-2">
                {VIEWS.map((v) => {
                    const active = view === v.key;
                    return (
                        <button
                            key={v.key}
                            onClick={() => setView(v.key)}
                            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium border transition-colors ${active ? "" : "border-border text-muted-foreground hover:text-foreground"}`}
                            style={active ? { background: soft, borderColor: accent, color: accent } : undefined}
                        >
                            <v.icon className="h-4 w-4" /> {v.label}
                        </button>
                    );
                })}
            </div>

            {view === "expiring" && (
                <section className="rounded-2xl border border-border bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border">
                        <p className="text-sm font-semibold text-foreground">Expired or expiring within</p>
                        <div className="flex gap-1">
                            {[30, 60, 90, 180].map((d) => (
                                <button key={d} onClick={() => setDays(d)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${days === d ? "text-white" : "text-muted-foreground hover:bg-muted"}`} style={days === d ? { background: accent } : undefined}>{d} days</button>
                            ))}
                        </div>
                    </div>
                    {expiring === null ? (
                        <div className="p-4 space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
                    ) : !expiring.length ? (
                        <div className="py-14 text-center">
                            <CheckCircle2 className="h-9 w-9 mx-auto text-emerald-500 mb-2" />
                            <p className="text-sm text-muted-foreground">Nothing expires in the next {days} days.</p>
                        </div>
                    ) : (
                        <ul className="divide-y divide-border">
                            {expiring.map((d) => {
                                const exp = expiryTone(d.expiresOn);
                                return (
                                    <li key={d._id} className="flex items-center gap-3 px-4 py-3">
                                        <Avatar person={d.employeeId} />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium text-foreground truncate">
                                                <Link href={`/hr/employee/${d.employeeId._id}?tab=documents`} className="hover:underline">{personName(d.employeeId)}</Link>
                                                <span className="text-muted-foreground font-normal"> · {d.title}</span>
                                            </p>
                                            <p className="text-xs text-muted-foreground">{categoryLabel(d.category)} · expires {fmtDate(d.expiresOn)}</p>
                                        </div>
                                        {exp && <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${exp.cls}`}>{exp.label}</span>}
                                        <button onClick={() => fetchPrivateFile(`hr/documents/${d._id}/download`, user.token)} className="text-xs font-medium hover:underline" style={{ color: accent }}>Open</button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            )}

            {view === "missing" && (
                !checklist ? <Skeleton className="h-96 rounded-2xl" /> : !checklist.required.length ? (
                    <div className="rounded-2xl border border-border bg-card py-14 text-center">
                        <Settings className="h-9 w-9 mx-auto text-muted-foreground mb-2" />
                        <p className="text-sm font-medium text-foreground">No required documents configured</p>
                        <p className="text-sm text-muted-foreground mt-1">Choose which documents everyone must have in <Link href="/hr/settings" className="underline" style={{ color: accent }}>HR settings</Link>.</p>
                    </div>
                ) : (
                    <section className="rounded-2xl border border-border bg-card overflow-hidden">
                        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-border">
                            <p className="text-sm text-muted-foreground flex-1 min-w-[200px]">
                                <span className="font-semibold text-foreground">{summary.complete}</span> of {summary.people} employees complete · <span className="font-semibold text-foreground">{summary.gaps}</span> missing document(s)
                            </p>
                            <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> Only people with gaps
                            </label>
                            <div className="relative w-56">
                                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" className="pl-8 h-9" />
                            </div>
                        </div>
                        <div className="overflow-x-auto max-h-[65vh]">
                            <table className="w-full text-sm">
                                <thead className="sticky top-0 bg-card z-10">
                                    <tr className="border-b border-border">
                                        <th className="text-left font-medium text-muted-foreground px-4 py-2 min-w-[220px]">Employee</th>
                                        {checklist.required.map((c) => <th key={c} className="font-medium text-muted-foreground px-3 py-2 text-center whitespace-nowrap">{categoryLabel(c).split(" (")[0]}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((r) => (
                                        <tr key={r.employee._id} className="border-b border-border last:border-0 hover:bg-muted/40">
                                            <td className="px-4 py-2">
                                                <Link href={`/hr/employee/${r.employee._id}?tab=documents`} className="flex items-center gap-2.5 hover:underline">
                                                    <Avatar person={r.employee} size={7} />
                                                    <span className="min-w-0">
                                                        <span className="block text-foreground truncate">{personName(r.employee)}</span>
                                                        <span className="block text-[11px] text-muted-foreground truncate">{r.employee.department || r.employee.designation}</span>
                                                    </span>
                                                </Link>
                                            </td>
                                            {checklist.required.map((c) => <td key={c} className="px-3 py-2 text-center"><Cell state={r.cells[c]} /></td>)}
                                        </tr>
                                    ))}
                                    {!rows.length && <tr><td colSpan={checklist.required.length + 1} className="text-center text-muted-foreground py-10">Everyone has their required documents. 🎉</td></tr>}
                                </tbody>
                            </table>
                        </div>
                        <div className="flex gap-4 px-4 py-2 border-t border-border text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Verified</span>
                            <span className="flex items-center gap-1"><CircleDot className="h-3.5 w-3.5 text-amber-500" /> Uploaded, not verified</span>
                            <span className="flex items-center gap-1"><Circle className="h-3.5 w-3.5 text-red-400" /> Missing</span>
                        </div>
                    </section>
                )
            )}

            {view === "browse" && (
                <section className="rounded-2xl border border-border bg-card p-4 space-y-4">
                    <div className="max-w-sm"><EmployeeCombobox value={picked} onChange={setPicked} placeholder="Choose an employee…" /></div>
                    {picked ? <DocumentVault key={picked} employeeId={picked} isHr /> : <p className="text-sm text-muted-foreground py-8 text-center">Pick someone to see and manage their documents.</p>}
                </section>
            )}
        </HrShell>
    );
}

function Cell({ state }) {
    if (state === "verified") return <CheckCircle2 className="h-4 w-4 mx-auto text-emerald-500" aria-label="Verified" />;
    if (state === "uploaded") return <CircleDot className="h-4 w-4 mx-auto text-amber-500" aria-label="Uploaded" />;
    return <Circle className="h-4 w-4 mx-auto text-red-400" aria-label="Missing" />;
}
