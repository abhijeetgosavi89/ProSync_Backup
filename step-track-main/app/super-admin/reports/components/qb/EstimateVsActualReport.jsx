"use client";
/**
 * Estimate vs Actual (QuickBase): QuickBase "New Total Estimated Time" vs hours booked in ProSync
 * (drafting + QC) per linked task, grouped by task type, scope, order type, coordinator and employee.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import * as XLSX from "xlsx";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { GetCall } from "@/app/assets/apicall";
import { RangeBar, Stat, LinkNotice, Table, Tabs, defaultRange, fmtPct, fmtH } from "./qbReportUi";

const GROUPS = [
    ["byTaskType", "Task type"],
    ["byScope", "Scope"],
    ["byOrderType", "Order type"],
    ["byCoordinator", "Coordinator"],
    ["byEmployee", "Employee"],
];

const varTone = (v) => (v === null || v === undefined ? "" : v > 25 ? "text-red-600 font-semibold" : v < -25 ? "text-blue-600" : "text-emerald-700");

export default function EstimateVsActualReport() {
    const token = useSelector((s) => s.user?.user?.token);
    const [range, setRange] = useState(defaultRange);
    const [scope, setScope] = useState("completed");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [group, setGroup] = useState("byTaskType");
    const [onlyOver, setOnlyOver] = useState(false);

    const run = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        try {
            const r = await GetCall("report/qb/estimate-vs-actual", { ...range, scope }, token);
            if (r?.status === 200) setData(r.data);
        } finally {
            setLoading(false);
        }
    }, [token, range, scope]);

    useEffect(() => { run(); /* first load */ // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    const groups = data?.[group] || [];
    const chart = useMemo(() => groups.filter((g) => g.withEstimate > 0).slice(0, 12).map((g) => ({ name: g.key, Estimate: g.est, Actual: g.actual })), [groups]);
    const rows = useMemo(() => (data?.rows || []).filter((r) => !onlyOver || r.over25), [data, onlyOver]);

    const exportXlsx = () => {
        if (!data) return;
        const wb = XLSX.utils.book_new();
        const s = data.summary;
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{
            From: data.range.from, To: data.range.to, Tasks: s.tasks, "With estimate": s.withEstimate,
            "Estimated h": s.est, "Actual h": s.actual, "Variance h": s.varianceH, "Variance %": s.variancePct, "Over 25%": s.over25,
        }]), "Summary");
        for (const [k, label] of GROUPS) {
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet((data[k] || []).map((g) => ({
                [label]: g.key, Tasks: g.tasks, "With estimate": g.withEstimate, "Estimated h": g.est, "Actual h": g.actual,
                "Variance h": g.varianceH, "Variance %": g.variancePct, "Over 25%": g.over25,
            }))), label.slice(0, 31));
        }
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet((data.rows || []).map((r) => ({
            "QB #": r.rid, Round: r.cycle, "Project no": r.projectNumber, Project: r.projectName, "QB task type": r.taskType,
            Scope: r.scope, "Order type": r.orderType, Coordinator: r.coordinator, Branch: r.branch, Status: r.status,
            Completed: r.completedAt ? String(r.completedAt).slice(0, 10) : "", "Estimated h": r.est || "", "Actual h": r.actual,
            "Variance h": r.varianceH ?? "", "Variance %": r.variancePct ?? "", "Over 25%": r.over25 ? "Yes" : "",
            People: (r.people || []).map((p) => `${p.name} ${p.hours}h`).join(", "),
        }))), "Tasks");
        XLSX.writeFile(wb, `Estimate_vs_Actual_${data.range.from}_${data.range.to}.xlsx`);
    };

    const s = data?.summary;
    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-lg font-bold">Estimate vs Actual (QuickBase)</h2>
                <p className="text-sm text-gray-500">QuickBase estimated hours vs hours booked in ProSync (drafting + QC) for tasks linked to QuickBase. Tasks more than 25% over the estimate are flagged.</p>
            </div>
            <RangeBar range={range} setRange={setRange} onRun={run} loading={loading} onExport={exportXlsx} canExport={!!data?.rows?.length}>
                <label className="text-xs">
                    <span className="block text-gray-500 mb-0.5">Tasks</span>
                    <select value={scope} onChange={(e) => setScope(e.target.value)} className="h-9 rounded-md border px-2 text-sm bg-background">
                        <option value="completed">Completed in range</option>
                        <option value="all">Completed or started in range</option>
                    </select>
                </label>
            </RangeBar>
            <LinkNotice data={data} />

            {s && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    <Stat label="Linked tasks" value={s.tasks} sub={`${s.withEstimate} with a QuickBase estimate`} />
                    <Stat label="Estimated" value={`${s.est} h`} />
                    <Stat label="Actual" value={`${s.actual} h`} tone="blue" />
                    <Stat label="Variance" value={fmtPct(s.variancePct)} sub={fmtH(s.varianceH)} tone={s.variancePct > 0 ? "red" : "green"} />
                    <Stat label="Over 25%" value={s.over25} tone={s.over25 ? "red" : "green"} sub="tasks" />
                </div>
            )}

            {data && (
                <>
                    <Tabs tabs={GROUPS} value={group} onChange={setGroup} />
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        <div className="rounded-xl border bg-white dark:bg-gray-800 p-3 h-[320px]">
                            {chart.length ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 40 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" />
                                        <YAxis tick={{ fontSize: 10 }} />
                                        <Tooltip />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Bar dataKey="Estimate" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                                        <Bar dataKey="Actual" fill="#2563EB" radius={[3, 3, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            ) : <p className="text-sm text-gray-500 p-4">No tasks with a QuickBase estimate in this range.</p>}
                        </div>
                        <Table
                            maxHeight={320}
                            rows={groups}
                            columns={[
                                { key: "key", label: GROUPS.find((g) => g[0] === group)?.[1] },
                                { key: "tasks", label: "Tasks", align: "right" },
                                { key: "est", label: "Est. h", align: "right" },
                                { key: "actual", label: "Actual h", align: "right" },
                                { key: "varianceH", label: "Var. h", align: "right", render: (g) => fmtH(g.varianceH) },
                                { key: "variancePct", label: "Var. %", align: "right", render: (g) => <span className={varTone(g.variancePct)}>{fmtPct(g.variancePct)}</span> },
                                { key: "over25", label: ">25%", align: "right" },
                            ]}
                        />
                    </div>

                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold">Tasks ({rows.length})</h3>
                        <label className="flex items-center gap-1.5 text-xs">
                            <input type="checkbox" checked={onlyOver} onChange={(e) => setOnlyOver(e.target.checked)} /> Only over 25%
                        </label>
                    </div>
                    <Table
                        rows={rows}
                        rowClass={(r) => (r.over25 ? "bg-red-50 dark:bg-red-950/20" : "")}
                        columns={[
                            { key: "rid", label: "QB #" },
                            { key: "projectNumber", label: "Project no" },
                            { key: "projectName", label: "Project", render: (r) => <span className="block max-w-[220px] truncate" title={r.projectName}>{r.projectName}</span> },
                            { key: "taskType", label: "QB type", render: (r) => `${r.taskType}${r.cycle ? ` · R${r.cycle}` : ""}` },
                            { key: "scopeKey", label: "Scope", render: (r) => <span title={r.scope}>{r.scopeKey}</span> },
                            { key: "orderType", label: "Order type" },
                            { key: "coordinator", label: "Coordinator" },
                            { key: "est", label: "Est. h", align: "right", render: (r) => (r.est ? r.est : "—") },
                            { key: "actual", label: "Actual h", align: "right" },
                            { key: "variancePct", label: "Var. %", align: "right", render: (r) => <span className={varTone(r.variancePct)}>{fmtPct(r.variancePct)}</span> },
                            { key: "people", label: "People", render: (r) => <span className="block max-w-[220px] truncate" title={(r.people || []).map((p) => `${p.name} ${p.hours}h`).join(", ")}>{(r.people || []).map((p) => p.name).join(", ") || "—"}</span> },
                        ]}
                    />
                </>
            )}
        </div>
    );
}
