"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { Search, Download, Send, ShieldCheck, Rocket } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, PostCall, toastApiError } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import HrShell, { useAccentColors } from "../components/HrShell";
import { ONBOARDING_BADGE } from "../components/hrUtils";
import InitiateOnboardingDialog from "../components/InitiateOnboardingDialog";

export default function HrRecordsPage() {
    const user = useSelector((s) => s.user?.user);
    const router = useRouter();
    const { accent } = useAccentColors();
    const [rows, setRows] = useState(null);
    const [q, setQ] = useState("");
    const [dept, setDept] = useState("all");
    const [status, setStatus] = useState("all");
    const [shift, setShift] = useState("all");
    const [selected, setSelected] = useState(new Set());
    const [initiateFor, setInitiateFor] = useState(null);

    const load = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("hr/employees", null, user.token, { suppressErrorToast: true });
            setRows(res?.data?.employees || []);
        } catch (err) {
            toastApiError(err, "Couldn't load records");
            setRows([]);
        }
    }, [user?.token]);
    useEffect(() => { load(); }, [load]);

    const depts = useMemo(() => [...new Set((rows || []).map((r) => r.employee.department).filter(Boolean))].sort(), [rows]);
    const shifts = useMemo(() => [...new Map((rows || []).filter((r) => r.shift).map((r) => [String(r.shift._id), r.shift])).values()], [rows]);

    const filtered = useMemo(() => (rows || []).filter((r) => {
        const e = r.employee;
        if (dept !== "all" && e.department !== dept) return false;
        if (status !== "all" && r.onboardingStatus !== status) return false;
        if (shift !== "all" && String(r.shift?._id) !== shift) return false;
        if (!q) return true;
        return `${e.firstName} ${e.lastName} ${e.email} ${e.designation || ""} ${r.phone || ""}`.toLowerCase().includes(q.toLowerCase());
    }), [rows, q, dept, status, shift]);

    const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const allOn = filtered.length > 0 && filtered.every((r) => selected.has(r.employee._id));

    const nudge = async () => {
        try {
            const res = await PostCall("hr/nudge", { employeeIds: [...selected] }, user.token, { suppressErrorToast: true });
            addToast({ title: res?.data?.message || "Reminder sent", color: "success" });
            setSelected(new Set());
        } catch (err) { toastApiError(err, "Couldn't send"); }
    };

    const exportXlsx = async () => {
        const XLSX = await import("xlsx");
        const data = filtered.map((r) => ({
            Name: `${r.employee.firstName} ${r.employee.lastName}`,
            Email: r.employee.email,
            Mobile: r.phone || "",
            Department: r.employee.department || "",
            Designation: r.employee.designation || "",
            "Date of joining": r.employee.dateOfJoining ? new Date(r.employee.dateOfJoining).toLocaleDateString("en-IN") : "",
            Shift: r.shift?.name || "",
            Onboarding: ONBOARDING_BADGE[r.onboardingStatus]?.label || r.onboardingStatus,
            "Completion %": r.completion.percent,
            Missing: r.completion.missing.map((m) => m.label).join(", "),
        }));
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Employees");
        XLSX.writeFile(wb, `ProSync_Employee_Records_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    return (
        <HrShell
            title="Employee records"
            subtitle="Everyone's profile status. Open a person to see and edit their private record."
            actions={<Button variant="outline" size="sm" onClick={exportXlsx} disabled={!filtered.length}><Download className="h-4 w-4 mr-1.5" /> Export</Button>}
        >
            <div className="flex flex-col lg:flex-row gap-2">
                <div className="relative flex-1">
                    <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, designation, phone…" className="w-full h-10 rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring" />
                </div>
                <Filter value={dept} onChange={setDept} options={[["all", "All departments"], ...depts.map((d) => [d, d])]} />
                <Filter value={status} onChange={setStatus} options={[["all", "Any onboarding"], ...Object.entries(ONBOARDING_BADGE).map(([k, v]) => [k, v.label])]} />
                <Filter value={shift} onChange={setShift} options={[["all", "Any shift"], ...shifts.map((s) => [String(s._id), s.name])]} />
            </div>

            {selected.size > 0 && (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-2">
                    <span className="text-sm font-medium text-foreground">{selected.size} selected</span>
                    <Button size="sm" className="text-white" style={{ background: accent }} onClick={() => setInitiateFor((rows || []).filter((r) => selected.has(r.employee._id)))}>
                        <Rocket className="h-4 w-4 mr-1.5" /> Initiate onboarding
                    </Button>
                    <Button size="sm" variant="outline" onClick={nudge}><Send className="h-4 w-4 mr-1.5" /> Remind to complete onboarding</Button>
                    <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
                </div>
            )}

            <div className="rounded-2xl border border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-muted/50 text-xs text-muted-foreground">
                            <tr>
                                <th className="w-10 px-4 py-3"><Checkbox checked={allOn} onCheckedChange={() => setSelected(allOn ? new Set() : new Set(filtered.map((r) => r.employee._id)))} aria-label="Select all" /></th>
                                <th className="text-left font-medium px-3 py-3">Employee</th>
                                <th className="text-left font-medium px-3 py-3 hidden md:table-cell">Department</th>
                                <th className="text-left font-medium px-3 py-3 hidden lg:table-cell">Shift</th>
                                <th className="text-left font-medium px-3 py-3">Onboarding</th>
                                <th className="text-left font-medium px-3 py-3 w-48">Profile</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {rows === null ? (
                                [...Array(6)].map((_, i) => <tr key={i}><td colSpan={6} className="px-4 py-2"><Skeleton className="h-9 w-full" /></td></tr>)
                            ) : !filtered.length ? (
                                <tr><td colSpan={6} className="py-12 text-center text-muted-foreground">No employees match.</td></tr>
                            ) : filtered.map((r) => {
                                const e = r.employee;
                                const b = ONBOARDING_BADGE[r.onboardingStatus] || ONBOARDING_BADGE.not_started;
                                return (
                                    <tr key={e._id} className="hover:bg-muted/40 cursor-pointer" onClick={() => router.push(`/hr/employee/${e._id}`)}>
                                        <td className="px-4 py-2.5" onClick={(ev) => ev.stopPropagation()}><Checkbox checked={selected.has(e._id)} onCheckedChange={() => toggle(e._id)} aria-label="Select" /></td>
                                        <td className="px-3 py-2.5">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0" style={{ background: e.color || "#64748b" }}>{e.initials || e.firstName?.[0]}</span>
                                                <div className="min-w-0">
                                                    <p className="font-medium text-foreground truncate flex items-center gap-1.5">
                                                        {e.firstName} {e.lastName}
                                                        {r.isHrAccess && <ShieldCheck className="h-3.5 w-3.5" style={{ color: accent }} title="HR access" />}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground truncate">{e.designation || e.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 hidden md:table-cell text-foreground">{e.department || "—"}</td>
                                        <td className="px-3 py-2.5 hidden lg:table-cell">
                                            {r.shift ? <span className="inline-flex items-center gap-1.5 text-xs"><span className="h-2.5 w-2.5 rounded" style={{ background: r.shift.color }} />{r.shift.name}</span> : "—"}
                                        </td>
                                        <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.cls}`}>{b.label}</span></td>
                                        <td className="px-3 py-2.5">
                                            <div className="flex items-center gap-2" title={r.completion.missing.map((m) => m.label).join(", ") || "Complete"}>
                                                <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                                                    <div className="h-full rounded-full" style={{ width: `${r.completion.percent}%`, background: r.completion.percent === 100 ? "#10b981" : accent }} />
                                                </div>
                                                <span className="text-xs text-muted-foreground w-9 text-right">{r.completion.percent}%</span>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <div className="px-4 py-2.5 border-t border-border text-xs text-muted-foreground">{filtered.length} of {rows?.length || 0} employees</div>
            </div>
            <InitiateOnboardingDialog open={!!initiateFor} people={initiateFor || []} onClose={() => setInitiateFor(null)} onDone={() => { setSelected(new Set()); load(); }} />
        </HrShell>
    );
}

function Filter({ value, onChange, options }) {
    return (
        <select value={value} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none lg:w-48">
            {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
    );
}
