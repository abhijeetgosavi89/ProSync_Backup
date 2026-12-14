"use client";
/**
 * Client SLA (Thermal): on-time %, turnaround, corrections rate and first-time-right for tasks linked to
 * QuickBase, by coordinator / branch / task type, with a weekly trend and the five latest deliveries.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import * as XLSX from "xlsx";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { GetCall } from "@/app/assets/apicall";
import { RangeBar, Stat, LinkNotice, Table, Tabs, defaultRange } from "./qbReportUi";

const GROUPS = [
    ["byCoordinator", "Coordinator"],
    ["byBranch", "Branch"],
    ["byTaskType", "Task type"],
];
const pct = (v) => (v === null || v === undefined ? "—" : `${v}%`);
const day = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }) : "—");
const tone = (v, good = 90, ok = 75) => (v === null || v === undefined ? "slate" : v >= good ? "green" : v >= ok ? "amber" : "red");

const groupColumns = (label) => [
    { key: "key", label },
    { key: "completed", label: "Done", align: "right" },
    { key: "onTimePct", label: "On time (client end date)", align: "right", render: (g) => pct(g.onTimePct) },
    { key: "onTimeRevisedPct", label: "On time (vs Due Date)", align: "right", render: (g) => pct(g.onTimeRevisedPct) },
    { key: "medianTurnaround", label: "Median days", align: "right", render: (g) => g.medianTurnaround ?? "—" },
    { key: "p90Turnaround", label: "P90 days", align: "right", render: (g) => g.p90Turnaround ?? "—" },
    { key: "correctionsRate", label: "Corrections / task", align: "right", render: (g) => g.correctionsRate ?? "—" },
    { key: "firstTimeRightPct", label: "First time right", align: "right", render: (g) => pct(g.firstTimeRightPct) },
];

export default function ClientSlaReport() {
    const token = useSelector((s) => s.user?.user?.token);
    const [range, setRange] = useState(defaultRange);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [group, setGroup] = useState("byCoordinator");

    const run = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        try {
            const r = await GetCall("report/qb/sla", range, token);
            if (r?.status === 200) setData(r.data);
        } finally {
            setLoading(false);
        }
    }, [token, range]);

    useEffect(() => { run(); /* first load */ // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    const weekly = useMemo(() => (data?.weekly || []).map((w) => ({
        week: w.key.slice(5),
        "On time %": w.onTimePct,
        "First time right %": w.firstTimeRightPct,
        Done: w.completed,
    })), [data]);

    const exportXlsx = () => {
        if (!data) return;
        const wb = XLSX.utils.book_new();
        const s = data.summary;
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{
            From: data.range.from, To: data.range.to, Completed: s.completed, Originals: s.originals, Revisions: s.revisions,
            "On time %": s.onTimePct, "On time (vs Due Date) %": s.onTimeRevisedPct, "Median turnaround days": s.medianTurnaround,
            "P90 turnaround days": s.p90Turnaround, "Corrections per task": s.correctionsRate, "First time right %": s.firstTimeRightPct,
        }]), "Summary");
        const g = (list, label) => (list || []).map((x) => ({
            [label]: x.key, Done: x.completed, "On time %": x.onTimePct, "On time (vs Due Date) %": x.onTimeRevisedPct,
            "Median days": x.medianTurnaround, "P90 days": x.p90Turnaround, "Corrections per task": x.correctionsRate, "First time right %": x.firstTimeRightPct,
        }));
        for (const [k, label] of GROUPS) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(g(data[k], label)), label);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(g(data.weekly, "Week (Mon)")), "Weekly");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet((data.rows || []).map((r) => ({
            "QB #": r.rid, Round: r.cycle, Revision: r.isRevision ? "Yes" : "", "Project no": r.projectNumber, Project: r.projectName,
            "QB task type": r.taskType, Coordinator: r.coordinator, Branch: r.branch,
            "QB created": r.qbCreated ? String(r.qbCreated).slice(0, 10) : "", Completed: r.completedAt ? String(r.completedAt).slice(0, 10) : "",
            "Client End Date": r.originalDue ? String(r.originalDue).slice(0, 10) : "", "Due Date": r.effectiveDue ? String(r.effectiveDue).slice(0, 10) : "",
            "On time": r.onTimeOriginal === null ? "" : r.onTimeOriginal ? "Yes" : "No",
            "On time (vs Due Date)": r.onTimeRevised === null ? "" : r.onTimeRevised ? "Yes" : "No",
            "Days late": r.lateDays ?? "", "Turnaround days": r.turnaroundDays ?? "",
        }))), "Tasks");
        XLSX.writeFile(wb, `Client_SLA_${data.range.from}_${data.range.to}.xlsx`);
    };

    const s = data?.summary;
    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-lg font-bold">Client SLA (Thermal)</h2>
                <p className="text-sm text-gray-500">
                    Completed tasks linked to QuickBase: delivered on or before the due date (Client End Date, and the Due Date where set), turnaround from
                    QuickBase request to completion, corrections per task and first-time-right. Days are IST calendar days.
                </p>
            </div>
            <RangeBar range={range} setRange={setRange} onRun={run} loading={loading} onExport={exportXlsx} canExport={!!data?.rows?.length} />
            <LinkNotice data={data} />

            {s && (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                    <Stat label="Completed" value={s.completed} sub={`${s.originals} new · ${s.revisions} revisions`} />
                    <Stat label="On time (client end date)" value={pct(s.onTimePct)} tone={tone(s.onTimePct)} sub={`${s.withDue} with a due date`} />
                    <Stat label="On time (vs Due Date)" value={pct(s.onTimeRevisedPct)} tone={tone(s.onTimeRevisedPct)} />
                    <Stat label="Turnaround" value={s.medianTurnaround !== null ? `${s.medianTurnaround} d` : "—"} sub={`90% within ${s.p90Turnaround ?? "—"} d`} tone="blue" />
                    <Stat label="Corrections per task" value={s.correctionsRate ?? "—"} tone={s.correctionsRate > 0.3 ? "red" : "green"} />
                    <Stat label="First time right" value={pct(s.firstTimeRightPct)} tone={tone(s.firstTimeRightPct, 85, 70)} />
                </div>
            )}

            {data && (
                <>
                    <div className="rounded-xl border bg-white dark:bg-gray-800 p-3 h-[280px]">
                        <p className="text-xs font-semibold mb-1">Weekly trend</p>
                        {weekly.length ? (
                            <ResponsiveContainer width="100%" height="90%">
                                <LineChart data={weekly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                    <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                                    <Tooltip />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                    <Line type="monotone" dataKey="On time %" stroke="#059669" strokeWidth={2} dot={false} connectNulls />
                                    <Line type="monotone" dataKey="First time right %" stroke="#2563EB" strokeWidth={2} dot={false} connectNulls />
                                </LineChart>
                            </ResponsiveContainer>
                        ) : <p className="text-sm text-gray-500 p-4">No completed linked tasks in this range.</p>}
                    </div>

                    <Tabs tabs={GROUPS} value={group} onChange={setGroup} />
                    <Table rows={data[group] || []} columns={groupColumns(GROUPS.find((g) => g[0] === group)?.[1])} maxHeight={360} />

                    <h3 className="text-sm font-bold">Latest deliveries (most days past the current due date)</h3>
                    <Table
                        rows={data.worstLate || []}
                        empty="Nothing delivered late in this range 🎉"
                        columns={[
                            { key: "rid", label: "QB #" },
                            { key: "projectNumber", label: "Project no" },
                            { key: "projectName", label: "Project", render: (r) => <span className="block max-w-[260px] truncate" title={r.projectName}>{r.projectName}</span> },
                            { key: "taskType", label: "QB type", render: (r) => `${r.taskType}${r.isRevision ? " · revision" : ""}` },
                            { key: "coordinator", label: "Coordinator" },
                            { key: "effectiveDue", label: "Due", render: (r) => day(r.effectiveDue) },
                            { key: "completedAt", label: "Completed", render: (r) => day(r.completedAt) },
                            { key: "lateDays", label: "Days late", align: "right", render: (r) => <span className="font-semibold text-red-600">{r.lateDays}</span> },
                        ]}
                    />
                </>
            )}
        </div>
    );
}
