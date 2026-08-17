"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";
import { Spinner, Select, SelectItem, Input, Tooltip } from "@heroui/react";
import { cn } from "@/lib/utils";

/**
 * 🙋 My Attendance Page
 * Available to ALL roles — shows personal attendance with:
 * - Month quick-select dropdown (last 6 months)
 * - Custom date range picker
 * - All Punches column showing each punch as a chip
 * - Summary cards
 */

const StatusBadge = ({ status }) => {
    const colors = {
        present: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        late: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
        half_day: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
        absent: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
        on_leave: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
        regularised: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
        weekend: "bg-gray-100 text-gray-600 dark:bg-gray-700/30 dark:text-gray-400",
        holiday: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400",
    };
    return (
        <span className={cn("px-2.5 py-1 rounded-full text-xs font-semibold capitalize", colors[status] || colors.absent)}>
            {status?.replace(/_/g, " ") || "Unknown"}
        </span>
    );
};

// Generate last N months for dropdown
const getMonthOptions = (count = 6) => {
    const months = [];
    const now = new Date();
    for (let i = 0; i < count; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
        const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        months.push({ label, value, start: d });
    }
    return months;
};

export default function MyAttendancePage() {
    const user = useSelector((state) => state.user.user);

    const monthOptions = getMonthOptions(6);
    const [selectedMonth, setSelectedMonth] = useState(monthOptions[0].value);
    const [customStart, setCustomStart] = useState("");
    const [customEnd, setCustomEnd] = useState("");
    const [useCustomRange, setUseCustomRange] = useState(false);

    const [attendance, setAttendance] = useState([]);
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);

    // Compute date range from selection
    const getDateRange = useCallback(() => {
        if (useCustomRange && customStart && customEnd) {
            return { start: new Date(customStart), end: new Date(customEnd) };
        }
        const [y, m] = selectedMonth.split("-").map(Number);
        const start = new Date(y, m - 1, 1);
        const end = new Date(y, m, 0, 23, 59, 59); // last day of month
        const now = new Date();
        return { start, end: end > now ? now : end };
    }, [selectedMonth, customStart, customEnd, useCustomRange]);

    const fetchData = useCallback(async () => {
        if (!user?.token) return;
        setLoading(true);
        try {
            const { start, end } = getDateRange();
            const startStr = start.toISOString();
            const endStr = end.toISOString();

            const [attRes, sumRes] = await Promise.all([
                GetCall(`attendance/my?startDate=${startStr}&endDate=${endStr}`, null, user.token),
                GetCall(`attendance/my/summary?startDate=${startStr}&endDate=${endStr}`, null, user.token),
            ]);

            if (attRes?.data?.success) setAttendance(attRes.data.records || []);
            if (sumRes?.data?.success) setSummary(sumRes.data.summary || null);
        } catch (err) {
            console.error("Attendance fetch error:", err);
        }
        setLoading(false);
    }, [user?.token, getDateRange]);

    useEffect(() => { fetchData(); }, [fetchData]);

    const currentMonthLabel = monthOptions.find(m => m.value === selectedMonth)?.label || "";

    return (
        <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
            {/* Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">🙋 My Attendance</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">View your punch history and attendance records</p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    {/* Month Quick Select */}
                    <select
                        value={selectedMonth}
                        onChange={(e) => { setSelectedMonth(e.target.value); setUseCustomRange(false); }}
                        className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-300 min-w-[180px]"
                    >
                        {monthOptions.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>

                    {/* Custom Date Range */}
                    <div className="flex items-center gap-2">
                        <input
                            type="date"
                            value={customStart}
                            onChange={(e) => { setCustomStart(e.target.value); setUseCustomRange(true); }}
                            className="px-2 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs text-gray-700 dark:text-gray-300"
                        />
                        <span className="text-xs text-gray-400">to</span>
                        <input
                            type="date"
                            value={customEnd}
                            onChange={(e) => { setCustomEnd(e.target.value); setUseCustomRange(true); }}
                            className="px-2 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs text-gray-700 dark:text-gray-300"
                        />
                    </div>
                </div>
            </div>

            {/* Summary Cards */}
            {summary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    {[
                        { label: "Present", value: summary.presentDays, color: "text-green-600" },
                        { label: "Absent", value: summary.absentDays, color: "text-red-500" },
                        { label: "Late", value: summary.lateDays, color: "text-amber-500" },
                        { label: "Half Days", value: summary.halfDays, color: "text-orange-500" },
                        { label: "Avg Hours", value: summary.avgWorkedDisplay, color: "text-blue-500" },
                        { label: "Attendance", value: `${summary.attendancePercentage}%`, color: "text-indigo-500" },
                        { label: "Total Hours", value: `${summary.totalWorkedHours}h`, color: "text-gray-700 dark:text-gray-300" },
                    ].map((s) => (
                        <div key={s.label} className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/60 p-4 text-center">
                            <p className="text-xs text-gray-400 mb-1">{s.label}</p>
                            <p className={cn("text-xl font-bold", s.color)}>{s.value}</p>
                        </div>
                    ))}
                </div>
            )}

            {/* Attendance Table */}
            {loading ? (
                <div className="flex items-center justify-center py-20">
                    <Spinner size="lg" label="Loading attendance..." />
                </div>
            ) : (
                <div className="rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-gray-50 dark:bg-gray-800/80">
                                    <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Date</th>
                                    <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Day</th>
                                    <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">First Punch</th>
                                    <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Last Punch</th>
                                    <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">All Punches</th>
                                    <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Worked</th>
                                    <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Status</th>
                                    <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Late By</th>
                                </tr>
                            </thead>
                            <tbody>
                                {attendance.map((record) => (
                                    <tr key={record._id} className="border-t border-gray-100 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors">
                                        <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-200">
                                            {new Date(record.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                                        </td>
                                        <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                                            {new Date(record.date).toLocaleDateString("en-US", { weekday: "short" })}
                                        </td>
                                        <td className="px-4 py-3 text-center font-mono text-green-600 dark:text-green-400">
                                            {record.firstPunch ? new Date(record.firstPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}
                                        </td>
                                        <td className="px-4 py-3 text-center font-mono text-red-500 dark:text-red-400">
                                            {record.lastPunch ? new Date(record.lastPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <div className="flex flex-wrap gap-1 justify-center">
                                                {(record.punchLog || []).length > 0 ? (
                                                    (record.punchLog || []).map((punch, idx) => (
                                                        <span key={idx} className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-700">
                                                            {new Date(punch.time || punch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                                                        </span>
                                                    ))
                                                ) : (
                                                    <span className="text-gray-400 text-xs">{record.totalPunches || 0} punches</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-center font-semibold">{record.workedDisplay || "0h 0m"}</td>
                                        <td className="px-4 py-3 text-center"><StatusBadge status={record.status} /></td>
                                        <td className="px-4 py-3 text-center text-gray-500">{record.isLate ? `${record.lateByMinutes}m` : "-"}</td>
                                    </tr>
                                ))}
                                {attendance.length === 0 && (
                                    <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">No attendance records found for {useCustomRange ? "selected range" : currentMonthLabel}.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
