"use client";

import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { FileSpreadsheet, Loader2, Download, CalendarCheck2 } from "lucide-react";
import { addToast } from "@heroui/toast";
import { GetCall, resolveApiUrl, toastApiError } from "@/app/assets/apicall";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const monthRange = (offset = 0) => {
    const [y, m] = ymd(new Date()).split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1 + offset, 1));
    const last = new Date(Date.UTC(y, m + offset, 0));
    return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
};
const fmtDay = (s) => new Date(`${s}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

/** Reads the JSON error out of a blob response. */
async function blobError(e) {
    try {
        const text = await e?.response?.data?.text?.();
        const msg = text && JSON.parse(text)?.message;
        if (msg) return new Error(msg);
    } catch { /* not JSON */ }
    return e;
}

/**
 * "Monthly biometric report" — HR's Excel template (Design Team - <Month>.xlsx) filled from ProSync:
 * average in / out, working hours, late marks, % late and leaves, all as live Excel formulas.
 */
export default function MonthlyBiometricReport({ token, departments = [] }) {
    const [open, setOpen] = useState(false);
    const [range, setRange] = useState(() => monthRange(-1));
    const [depts, setDepts] = useState([]);
    const [plan, setPlan] = useState(null);
    const [picked, setPicked] = useState(new Set());
    const [loading, setLoading] = useState(false);
    const [downloading, setDownloading] = useState(false);

    useEffect(() => {
        if (!open || !token || !range[0] || !range[1] || range[1] < range[0]) return;
        let alive = true;
        setLoading(true);
        GetCall("attendance/monthly-report/days", { from: range[0], to: range[1], departments: depts.join(",") || undefined }, token, { suppressErrorToast: true })
            .then((res) => {
                if (!alive) return;
                const data = res?.data?.data;
                setPlan(data || null);
                setPicked(new Set((data?.days || []).filter((d) => d.selected).map((d) => d.date)));
            })
            .catch((e) => { if (alive) { setPlan(null); toastApiError(e, "Couldn't load the days"); } })
            .finally(() => alive && setLoading(false));
        return () => { alive = false; };
    }, [open, token, range, depts]);

    const toggle = (d) => setPicked((s) => { const n = new Set(s); n.has(d) ? n.delete(d) : n.add(d); return n; });
    const toggleDept = (d) => setDepts((s) => (s.includes(d) ? s.filter((x) => x !== d) : [...s, d]));
    const days = useMemo(() => plan?.days || [], [plan]);

    const download = async () => {
        setDownloading(true);
        try {
            const res = await axios.post(resolveApiUrl("attendance/monthly-report"),
                { from: range[0], to: range[1], departments: depts, days: [...picked].sort() },
                { responseType: "blob", timeout: 120000, headers: { Authorization: `Bearer ${token}` } });
            const disposition = res.headers?.["content-disposition"] || "";
            const star = /filename\*=UTF-8''([^;]+)/.exec(disposition)?.[1];
            const name = star ? decodeURIComponent(star) : /filename="?([^";]+)"?/.exec(disposition)?.[1] || "Attendance.xlsx";
            const url = URL.createObjectURL(res.data);
            const a = document.createElement("a");
            a.href = url; a.download = name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            addToast({ title: "Report downloaded", description: `${name} · ${res.headers?.["x-report-people"] || "?"} people · ${picked.size} days`, color: "success" });
        } catch (e) {
            toastApiError(await blobError(e), "Couldn't create the report");
        } finally { setDownloading(false); }
    };

    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)} className="gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Monthly biometric report
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-emerald-600" /> Monthly biometric report (Excel)</DialogTitle>
                        <p className="text-xs text-muted-foreground">
                            Same layout as HR&apos;s template: average in / out time, average working hours, late marks (in after the shift start), % late and leaves
                            (full day 1, half day 0.5). Punch columns are hidden but kept, so the formulas recalculate if you correct a time.
                        </p>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="flex flex-wrap items-end gap-3">
                            <label className="space-y-1">
                                <span className="block text-xs font-medium text-muted-foreground">From</span>
                                <input type="date" value={range[0]} onChange={(e) => setRange([e.target.value, range[1]])} className="h-9 rounded-lg border border-border bg-background px-2 text-sm" />
                            </label>
                            <label className="space-y-1">
                                <span className="block text-xs font-medium text-muted-foreground">To</span>
                                <input type="date" value={range[1]} onChange={(e) => setRange([range[0], e.target.value])} className="h-9 rounded-lg border border-border bg-background px-2 text-sm" />
                            </label>
                            <div className="flex gap-1.5 pb-0.5">
                                <Chip active={range.join() === monthRange(-1).join()} onClick={() => setRange(monthRange(-1))}>Last month</Chip>
                                <Chip active={range.join() === monthRange(0).join()} onClick={() => setRange(monthRange(0))}>This month</Chip>
                            </div>
                        </div>

                        {departments.length > 0 && (
                            <div className="space-y-1.5">
                                <span className="block text-xs font-medium text-muted-foreground">Team</span>
                                <div className="flex flex-wrap gap-1.5">
                                    <Chip active={!depts.length} onClick={() => setDepts([])}>All teams</Chip>
                                    {departments.map((d) => <Chip key={d} active={depts.includes(d)} onClick={() => toggleDept(d)}>{d}</Chip>)}
                                </div>
                            </div>
                        )}

                        <div className="rounded-xl border border-border">
                            <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                    <CalendarCheck2 className="h-4 w-4 text-muted-foreground" /> Days in the report
                                    <span className="font-normal text-muted-foreground">· {picked.size} selected{plan ? ` · ${plan.headcount} people` : ""}</span>
                                </p>
                                <span className="text-[11px] text-muted-foreground">Pre-selected: days the office worked. Click to change.</span>
                            </div>
                            {loading ? (
                                <p className="flex items-center gap-2 px-3 py-6 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Checking punches…</p>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2 max-h-80 overflow-y-auto">
                                    {days.map((d) => {
                                        const on = picked.has(d.date);
                                        return (
                                            <button key={d.date} type="button" onClick={() => toggle(d.date)} disabled={d.future} title={d.reason}
                                                className={`flex items-start gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${on ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" : "border-border hover:bg-muted/60"} ${d.future ? "opacity-40 cursor-not-allowed" : ""}`}>
                                                <input type="checkbox" readOnly checked={on} className="mt-0.5 accent-emerald-600 pointer-events-none" tabIndex={-1} />
                                                <span className="min-w-0">
                                                    <span className="block text-xs font-semibold text-foreground">{d.weekday} {fmtDay(d.date)}</span>
                                                    <span className={`block truncate text-[10px] ${d.holiday ? "text-violet-600" : d.off ? "text-muted-foreground" : !d.selected && !d.future ? "text-amber-600" : "text-muted-foreground"}`}>{d.reason}</span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                        {days.some((d) => !d.off && !d.future && !d.selected) && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-400">
                                Amber days are working days with almost no punches in ProSync (office closed, or the device data was never synced). If you tick them, they appear as blank (yellow) cells.
                            </p>
                        )}
                    </div>

                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
                        <Button onClick={download} disabled={downloading || loading || !picked.size} className="gap-2">
                            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download Excel
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function Chip({ active, onClick, children }) {
    return (
        <button type="button" onClick={onClick}
            className={`h-8 rounded-full border px-3 text-xs transition-colors ${active ? "border-primary bg-primary/10 text-primary font-semibold" : "bg-background hover:bg-muted"}`}>
            {children}
        </button>
    );
}
