"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CalendarCheck, AlarmClock, Timer, Hourglass, Package, Gauge } from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { CountUp } from "./ui";

const PRESENT = ["present", "late", "half_day", "short_leave", "wo_work", "holiday_work"];

/**
 * At-a-glance tiles: this month's attendance, tenure, assets, completion.
 * Each tile jumps to the tab that has the detail.
 */
export default function StatsStrip({ employeeId, viewer, showAttendance, emp, assets, completion, accent, onTab }) {
    const [records, setRecords] = useState(null);

    useEffect(() => {
        if (!showAttendance || !viewer?.token || !employeeId) return;
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        GetCall(`attendance/employee/${employeeId}`, { startDate: start.toISOString(), endDate: now.toISOString() }, viewer.token, { suppressErrorToast: true, silent: true })
            .then((r) => setRecords(r?.data?.records || []))
            .catch(() => setRecords(null));
    }, [showAttendance, viewer?.token, employeeId]);

    const att = useMemo(() => {
        if (!records) return null;
        let present = 0, late = 0, minutes = 0, worked = 0;
        for (const r of records) {
            if (PRESENT.includes(r.status)) { present++; if (r.workedMinutes) { minutes += r.workedMinutes; worked++; } }
            if (r.isLate || r.status === "late") late++;
        }
        return { present, late, avg: worked ? Math.round(minutes / worked) : 0 };
    }, [records]);

    const months = emp?.dateOfJoining ? Math.max(0, Math.floor((Date.now() - new Date(emp.dateOfJoining).getTime()) / (30.4375 * 864e5))) : null;
    const monthLabel = new Date().toLocaleDateString("en-IN", { month: "short" });

    const tiles = [
        att && { key: "present", icon: CalendarCheck, label: `Present · ${monthLabel}`, value: att.present, tab: "attendance" },
        att && { key: "late", icon: AlarmClock, label: `Late · ${monthLabel}`, value: att.late, tab: "attendance", warn: att.late > 3 },
        att && { key: "avg", icon: Timer, label: "Avg hours", value: att.avg, format: (v) => (v ? `${Math.floor(v / 60)}h ${v % 60}m` : "—"), tab: "attendance" },
        months !== null && { key: "tenure", icon: Hourglass, label: "Tenure", value: months, format: (v) => (v >= 12 ? `${Math.floor(v / 12)}y ${v % 12}m` : `${v} mo`), tab: "job" },
        assets && { key: "assets", icon: Package, label: "Assets held", value: (assets.assets?.length || 0) + (assets.licenses?.length || 0), tab: "assets" },
        typeof completion === "number" && { key: "completion", icon: Gauge, label: "Profile complete", value: completion, format: (v) => `${v}%`, tab: "personal" },
    ].filter(Boolean);

    if (!tiles.length) return null;

    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {tiles.map((t) => (
                <button
                    key={t.key}
                    type="button"
                    onClick={() => onTab?.(t.tab)}
                    className="group text-left rounded-2xl border border-border bg-card p-4 transition-all hover:shadow-md hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2"
                    style={{ "--tw-ring-color": accent }}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{t.label}</span>
                        <span className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: `color-mix(in srgb, ${t.warn ? "#f59e0b" : accent} 14%, transparent)`, color: t.warn ? "#f59e0b" : accent }}>
                            <t.icon className="h-4 w-4" />
                        </span>
                    </div>
                    <p className="mt-2 text-2xl font-bold text-foreground tabular-nums">
                        <CountUp value={t.value} format={t.format} />
                    </p>
                </button>
            ))}
        </div>
    );
}
