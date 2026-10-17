"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import {
    Users, Search, CheckSquare, X, Download, FileText, FileSpreadsheet, GitCompare, ArrowDownWideNarrow, Loader2, Info, Check,
} from "lucide-react";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { useReportDownload } from "@/app/hooks/useReportDownload";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EmployeePerformanceCard from "../../taskScheduleV2/components/EmployeePerformanceCard";
import { buildEmployeeQualityPdf } from "./employeeQualityPdf";

const SORTS = [
    ["score", "Score"], ["totalHours", "Hours"], ["tasksCompleted", "Completed"], ["errors", "Errors"], ["errorsPer10Tasks", "Error rate"], ["name", "Name"],
];
const fmt = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * Quality Hub → Employees. Cards show the server's numbers (work logged in the range),
 * so they always match the PDF and Excel exports.
 */
export default function EmployeeQualityTab({ from, to }) {
    const user = useSelector((s) => s.user?.user);
    const report = useReportDownload();
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [q, setQ] = useState("");
    const [sort, setSort] = useState("score");
    const [role, setRole] = useState("all");
    const [selectMode, setSelectMode] = useState(false);
    const [selected, setSelected] = useState(() => new Set());
    const [exporting, setExporting] = useState(null); // { kind: "report" | "compare", format: "pdf" | "excel" }

    const load = useCallback(() => {
        if (!user?.token || !from || !to) return;
        setData(null); setError(null);
        GetCall("quality/employees", { from, to }, user.token, { suppressErrorToast: true })
            .then((r) => setData(r?.data || { employees: [] }))
            .catch((e) => setError(e?.response?.data?.message || "Couldn't load employee stats."));
    }, [user?.token, from, to]);
    useEffect(() => { load(); }, [load]);

    const employees = data?.employees || [];
    const roles = useMemo(() => [...new Set(employees.map((e) => e.roles?.[0]?.role).filter(Boolean))].sort(), [employees]);
    const shown = useMemo(() => {
        const s = q.trim().toLowerCase();
        return employees
            .filter((e) => (!s || `${e.name} ${e.designation || ""}`.toLowerCase().includes(s)) && (role === "all" || e.roles?.[0]?.role === role))
            .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name)
                : ["errors", "errorsPer10Tasks"].includes(sort) ? (b[sort] ?? -1) - (a[sort] ?? -1)
                    : (b[sort] ?? -1) - (a[sort] ?? -1)));
    }, [employees, q, role, sort]);

    const toggle = (id) => setSelected((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const chosen = employees.filter((e) => selected.has(e.employeeId));
    const team = data?.team;

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-lg flex items-center gap-2"><Users className="w-5 h-5 text-blue-500" /> Employee Performance</CardTitle>
                        <CardDescription>Work logged {from && to ? `${fmt(from)} - ${fmt(to)}` : "in the period"} · {employees.length} people · same numbers as the PDF and Excel exports</CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant={selectMode ? "default" : "outline"} onClick={() => { setSelectMode((v) => !v); if (selectMode) setSelected(new Set()); }}>
                            <CheckSquare className="h-4 w-4 mr-1.5" /> {selectMode ? "Done" : "Select employees"}
                        </Button>
                        <ExportMenu disabled={!employees.length} count={selected.size} onPick={(kind, format) => {
                            if (!selected.size) { setSelectMode(true); toast.info("Select one or more employees first", { description: "Click the cards to select them, then export." }); return; }
                            if (kind === "compare" && selected.size < 2) toast.info("Comparing 1 person: you'll get them vs the team and vs the previous period.");
                            setExporting({ kind, format });
                        }} />
                    </div>
                </div>

                {/* Team averages strip */}
                {team && (
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="text-muted-foreground self-center">Team average ({team.count}):</span>
                        {[["score", "Score"], ["totalHours", "Hours", "h"], ["tasksCompleted", "Completed"], ["errorsPer10Tasks", "Errors / 10 tasks"], ["onTimeRate", "On time", "%"]].map(([k, l, u]) => (
                            <span key={k} className="rounded-full border bg-muted/40 px-2.5 py-1 text-foreground">{l} <b>{team[k] ?? "-"}{team[k] != null && u ? u : ""}</b></span>
                        ))}
                    </div>
                )}

                {/* Toolbar */}
                <div className="mt-3 flex flex-col lg:flex-row gap-2">
                    <div className="relative flex-1"><Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employee or designation…" className="pl-8 h-9" /></div>
                    <select value={role} onChange={(e) => setRole(e.target.value)} className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground lg:w-48" aria-label="Main role">
                        <option value="all">All roles</option>
                        {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <label className="flex items-center gap-1.5 h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
                        <ArrowDownWideNarrow className="h-4 w-4 text-muted-foreground" />
                        <select value={sort} onChange={(e) => setSort(e.target.value)} className="bg-transparent outline-none" aria-label="Sort by">
                            {SORTS.map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}
                        </select>
                    </label>
                </div>
            </CardHeader>

            <CardContent>
                {selectMode && (
                    <div className="sticky top-2 z-20 mb-4 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 backdrop-blur px-4 py-2 shadow-sm">
                        <span className="text-sm font-medium text-foreground">{selected.size} selected</span>
                        <Button size="sm" variant="ghost" onClick={() => setSelected(new Set([...selected, ...shown.map((e) => e.employeeId)]))}>Select all shown ({shown.length})</Button>
                        {selected.size > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}><X className="h-3.5 w-3.5 mr-1" /> Clear</Button>}
                        <div className="ml-auto flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" disabled={!selected.size} onClick={() => setExporting({ kind: "report", format: "pdf" })}><FileText className="h-4 w-4 mr-1.5" /> Report PDF</Button>
                            <Button size="sm" variant="outline" disabled={!selected.size} onClick={() => setExporting({ kind: "report", format: "excel" })}><FileSpreadsheet className="h-4 w-4 mr-1.5" /> Excel</Button>
                            <Button size="sm" disabled={!selected.size} onClick={() => setExporting({ kind: "compare", format: "pdf" })}><GitCompare className="h-4 w-4 mr-1.5" /> Compare{selected.size > 1 ? ` ${selected.size}` : ""}</Button>
                        </div>
                    </div>
                )}

                {error ? (
                    <div className="py-12 text-center text-sm text-red-600">{error} <Button size="sm" variant="outline" className="ml-2" onClick={load}>Try again</Button></div>
                ) : !data ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-72 rounded-xl" />)}</div>
                ) : !shown.length ? (
                    <p className="py-12 text-center text-sm text-muted-foreground">{employees.length ? "Nobody matches the filters." : "No work was logged in this period."}</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {shown.map((e) => {
                            const on = selected.has(e.employeeId);
                            return (
                                <div key={e.employeeId} className={`relative rounded-xl transition-shadow ${on ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}>
                                    <EmployeePerformanceCard employee={{ _id: e.employeeId, name: e.name, initial: e.initials, color: e.color }} stats={e} />
                                    {selectMode && (
                                        // Overlay so clicks select instead of opening the details dialog.
                                        <button type="button" onClick={() => toggle(e.employeeId)} aria-pressed={on} aria-label={`${on ? "Unselect" : "Select"} ${e.name}`}
                                            className="absolute inset-0 rounded-xl bg-transparent hover:bg-primary/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                                            <span className={`absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-md border-2 ${on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40 bg-background"}`}>
                                                {on && <Check className="h-4 w-4" />}
                                            </span>
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </CardContent>

            {exporting && (
                <ExportDialog
                    kind={exporting.kind} format={exporting.format} people={chosen} from={from} to={to} user={user} report={report}
                    onClose={() => setExporting(null)}
                />
            )}
        </Card>
    );
}

function ExportMenu({ disabled, count, onPick }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm" disabled={disabled}><Download className="h-4 w-4 mr-1.5" /> Export{count ? ` (${count})` : ""}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="text-xs text-muted-foreground">Quality data</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => onPick("report", "pdf")}><FileText className="h-4 w-4 mr-2" /> Quality report (PDF)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onPick("report", "excel")}><FileSpreadsheet className="h-4 w-4 mr-2" /> Quality data (Excel)</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs text-muted-foreground">With comparison</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => onPick("compare", "pdf")}><GitCompare className="h-4 w-4 mr-2" /> Compare (PDF)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onPick("compare", "excel")}><GitCompare className="h-4 w-4 mr-2" /> Compare (Excel)</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** Options + generation. Compare = side by side (2+), vs team, vs previous period. */
function ExportDialog({ kind, format: initialFormat, people, from, to, user, report, onClose }) {
    const compare = kind === "compare";
    const [format, setFormat] = useState(initialFormat);
    const [vsTeam, setVsTeam] = useState(true);
    const [vsPrev, setVsPrev] = useState(compare);
    const [details, setDetails] = useState(true);
    const [busy, setBusy] = useState(false);
    const name = (people.length === 1 ? people[0].name : `${people.length}_employees`).replace(/[^\w\- ]+/g, "").replace(/\s+/g, "_");
    const base = `Quality_${compare ? "Comparison_" : ""}${name}_${from}_${to}`;
    const body = { from, to, employeeIds: people.map((p) => p.employeeId), compare: { team: vsTeam, previous: vsPrev }, details };

    const run = async () => {
        setBusy(true);
        try {
            if (format === "excel") {
                const ok = await report.download({ endpoint: "quality/employees/report/excel", method: "post", data: body, filename: `${base}.xlsx`, label: "Quality Excel" });
                if (ok) onClose();
                return;
            }
            const r = await PostCall("quality/employees/report", body, user.token, { suppressErrorToast: true });
            const { jsPDF } = await import("jspdf");
            const pdf = buildEmployeeQualityPdf(jsPDF, r.data, {
                compareTeam: vsTeam, comparePrevious: vsPrev, sideBySide: compare && people.length > 1, details,
                generatedBy: `${user?.firstName || ""} ${user?.lastName || ""}`.trim(),
            });
            pdf.save(`${base}.pdf`);
            toast.success("PDF ready", { description: `${pdf.getNumberOfPages()} pages — check your downloads.` });
            onClose();
        } catch (e) {
            toast.error(e?.response?.data?.message || e?.message || "Couldn't build the report");
        } finally { setBusy(false); }
    };

    return (
        <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">{compare ? <GitCompare className="h-5 w-5 text-primary" /> : <FileText className="h-5 w-5 text-primary" />} {compare ? "Comparison report" : "Quality report"}</DialogTitle>
                    <DialogDescription>{people.length} employee(s) · work logged {fmt(from)} - {fmt(to)}</DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {people.map((p) => <span key={p.employeeId} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-foreground">{p.name}</span>)}
                </div>
                <div className="grid grid-cols-2 gap-2">
                    {[["pdf", "PDF report", FileText], ["excel", "Excel workbook", FileSpreadsheet]].map(([k, l, Icon]) => (
                        <button key={k} type="button" onClick={() => setFormat(k)} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${format === k ? "border-primary bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted"}`}>
                            <Icon className="h-4 w-4" /> {l}
                        </button>
                    ))}
                </div>
                <div className="space-y-2">
                    <Opt label="Compare with the team average" sub="+/- vs everyone with work in the period" checked={vsTeam} onChange={setVsTeam} />
                    <Opt label="Compare with the previous period" sub="Sep -> Aug for a month; same number of days otherwise" checked={vsPrev} onChange={setVsPrev} />
                    <Opt label="Include task and error detail" sub={format === "pdf" ? "Task list and error types on each person's page" : "Tasks and Errors sheets"} checked={details} onChange={setDetails} />
                </div>
                {compare && people.length > 1 && <p className="text-xs text-muted-foreground flex items-start gap-1.5"><Info className="h-3.5 w-3.5 mt-0.5 shrink-0" /> Includes a side-by-side ranking, charts per metric and best-in-group, then one page per person.</p>}
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
                    <Button onClick={run} disabled={busy || !people.length}>
                        {busy ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> {format === "pdf" ? "Building PDF…" : "Preparing…"}</> : <><Download className="h-4 w-4 mr-1.5" /> Download {format === "pdf" ? "PDF" : "Excel"}</>}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function Opt({ label, sub, checked, onChange }) {
    return (
        <label className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 cursor-pointer">
            <span><span className="block text-sm text-foreground">{label}</span><span className="block text-[11px] text-muted-foreground">{sub}</span></span>
            <Switch checked={checked} onCheckedChange={onChange} />
        </label>
    );
}
