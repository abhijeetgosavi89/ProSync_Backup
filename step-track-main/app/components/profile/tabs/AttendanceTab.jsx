"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card, Empty, DAYS } from "../ui";

const STATUS_STYLE = {
    present: { label: "Present", cls: "bg-emerald-500" },
    late: { label: "Late", cls: "bg-amber-500" },
    half_day: { label: "Half day", cls: "bg-orange-500" },
    short_leave: { label: "Short leave", cls: "bg-orange-400" },
    absent: { label: "Absent", cls: "bg-red-500" },
    leave: { label: "Leave", cls: "bg-sky-500" },
    on_leave: { label: "On leave", cls: "bg-sky-500" },
    regularised: { label: "Regularised", cls: "bg-purple-500" },
    holiday_work: { label: "Worked on holiday", cls: "bg-teal-600" },
    holiday: { label: "Holiday", cls: "bg-violet-500" },
    weekend: { label: "Weekly off", cls: "bg-muted-foreground/30" },
    wo_work: { label: "Worked on off", cls: "bg-teal-500" },
};

export function AttendanceTab({ employeeId, viewer }) {
    const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
    const [records, setRecords] = useState(null);
    const [denied, setDenied] = useState(false);

    useEffect(() => {
        if (!viewer?.token) return;
        const start = new Date(month);
        const end = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59);
        setRecords(null);
        GetCall(`attendance/employee/${employeeId}`, { startDate: start.toISOString(), endDate: end.toISOString() }, viewer.token, { suppressErrorToast: true, silent: true })
            .then((r) => setRecords(r?.data?.records || []))
            .catch(() => { setDenied(true); setRecords([]); });
    }, [employeeId, viewer?.token, month]);

    const byDay = useMemo(() => {
        const m = new Map();
        (records || []).forEach((r) => m.set(new Date(r.date).getDate(), r));
        return m;
    }, [records]);
    const stats = useMemo(() => {
        const s = { present: 0, late: 0, absent: 0, leave: 0, halfDay: 0, minutes: 0, worked: 0 };
        (records || []).forEach((r) => {
            if (["present", "late", "half_day", "short_leave", "wo_work"].includes(r.status)) { s.present++; if (r.workedMinutes) { s.minutes += r.workedMinutes; s.worked++; } }
            if (r.isLate || r.status === "late") s.late++;
            if (r.status === "absent") s.absent++;
            if (r.status === "leave" || r.status === "on_leave") s.leave++;
            if (r.status === "half_day") s.halfDay++;
        });
        return s;
    }, [records]);

    if (denied) return <Card><Empty>You don&apos;t have access to this person&apos;s attendance.</Empty></Card>;

    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const lead = new Date(month).getDay();
    const avg = stats.worked ? stats.minutes / stats.worked : 0;

    return (
        <div className="grid gap-5 lg:grid-cols-3 2xl:grid-cols-4">
            <Card
                title={month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                icon={Calendar}
                className="lg:col-span-2 2xl:col-span-3"
                action={
                    <div className="flex gap-1">
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8" disabled={month.getMonth() === new Date().getMonth() && month.getFullYear() === new Date().getFullYear()} onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button>
                    </div>
                }
            >
                {records === null ? <Skeleton className="h-64 w-full" /> : (
                    <>
                        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-muted-foreground mb-1.5">{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
                        <div className="grid grid-cols-7 gap-1.5">
                            {Array.from({ length: lead }).map((_, i) => <span key={`l${i}`} />)}
                            {Array.from({ length: daysInMonth }).map((_, i) => {
                                const day = i + 1;
                                const r = byDay.get(day);
                                const st = r ? STATUS_STYLE[r.isLate && r.status === "present" ? "late" : r.status] : null;
                                return (
                                    <div key={day} title={r ? `${r.holidayInfo?.holidayName ? `${r.holidayInfo.holidayName} · ` : ""}${st?.label || r.status}${r.workedDisplay && r.workedMinutes ? ` · ${r.workedDisplay}` : ""}` : "No record"} className="aspect-square rounded-lg border border-border flex flex-col items-center justify-center relative overflow-hidden">
                                        {st && <span className={`absolute inset-0 opacity-80 ${st.cls}`} />}
                                        <span className={`relative text-xs font-semibold ${st ? "text-white" : "text-muted-foreground"}`}>{day}</span>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="flex flex-wrap gap-3 mt-4">
                            {Object.entries(STATUS_STYLE).map(([k, v]) => <span key={k} className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><span className={`h-2.5 w-2.5 rounded ${v.cls}`} />{v.label}</span>)}
                        </div>
                    </>
                )}
            </Card>
            <div className="grid grid-cols-2 gap-3 content-start">
                {[
                    ["Present days", stats.present], ["Late", stats.late], ["Absent", stats.absent], ["Leave", stats.leave],
                    ["Half days", stats.halfDay], ["Avg hours", avg ? `${Math.floor(avg / 60)}h ${Math.round(avg % 60)}m` : "—"],
                ].map(([l, v]) => (
                    <div key={l} className="rounded-2xl border border-border bg-card p-4">
                        <p className="text-xs text-muted-foreground">{l}</p>
                        <p className="text-2xl font-bold text-foreground mt-1">{v}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}
