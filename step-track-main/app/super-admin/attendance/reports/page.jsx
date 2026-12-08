"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Button, Spinner, Input, Select, SelectItem } from "@heroui/react";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/lib/utils";
import MonthlyBiometricReport from "./MonthlyBiometricReport";

/**
 * 📋 Attendance Reports & Export Page
 * - Date range filtering
 * - Employee filter
 * - Data table preview
 * - CSV export
 */

const StatusBadge = ({ status }) => {
    const colors = {
        present: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        late: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
        half_day: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
        absent: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
        regularised: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
    };
    return (
        <span className={cn("px-2 py-0.5 rounded-full text-xs font-semibold capitalize", colors[status] || "bg-gray-100 text-gray-600")}>
            {status?.replace(/_/g, " ") || "—"}
        </span>
    );
};

export default function AttendanceReports() {
    const user = useSelector((state) => state.user.user);

    const [startDate, setStartDate] = useState(() => {
        const d = new Date(); d.setDate(1);
        return d.toISOString().split("T")[0];
    });
    const [endDate, setEndDate] = useState(new Date().toISOString().split("T")[0]);
    const [selectedEmployee, setSelectedEmployee] = useState("");
    const [reportData, setReportData] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(false);

    const fetchEmployees = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await PostCall("user/get-all-user-v2", { limit: 1000 }, user.token);
            if (res?.data) {
                const fetchedEmployees = res.data.users || res.data.data || res.data || [];
                const sorted = [...fetchedEmployees].sort((a, b) => {
                    const nameA = `${a.firstName || ""} ${a.lastName || ""}`.toLowerCase();
                    const nameB = `${b.firstName || ""} ${b.lastName || ""}`.toLowerCase();
                    return nameA.localeCompare(nameB);
                });
                setEmployees(sorted);
            }
        } catch (err) { console.error(err); }
    }, [user?.token]);

    useEffect(() => { fetchEmployees(); }, [fetchEmployees]);

    const fetchReport = async () => {
        if (!user?.token || !startDate || !endDate) return;
        setLoading(true);
        try {
            let url = `attendance/export?startDate=${startDate}&endDate=${endDate}`;
            if (selectedEmployee) url += `&employeeIds=${selectedEmployee}`;
            const res = await GetCall(url, null, user.token);
            if (res?.data?.success) {
                const sortedReport = [...res.data.data].sort((a, b) => {
                    const nameA = (a["Employee Name"] || "").toLowerCase();
                    const nameB = (b["Employee Name"] || "").toLowerCase();
                    return nameA.localeCompare(nameB);
                });
                setReportData(sortedReport);
            }
        } catch (err) { console.error("Report error:", err); }
        setLoading(false);
    };

    const handleExportCSV = () => {
        if (reportData.length === 0) return;
        const headers = Object.keys(reportData[0]);
        const csvRows = [
            headers.join(","),
            ...reportData.map(row => headers.map(h => `"${String(row[h] || '').replace(/"/g, '""')}"`).join(","))
        ];
        const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `attendance_report_${startDate}_${endDate}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">📋 Attendance Reports</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Generate and export attendance data</p>
                </div>
                <MonthlyBiometricReport token={user?.token}
                    departments={[...new Set(employees.filter((e) => !e.isDeleted && e.department).map((e) => e.department))].sort()} />
            </div>

            {/* Filters */}
            <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/60 p-5">
                <div className="flex flex-wrap items-end gap-4">
                    <div>
                        <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Start Date</label>
                        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-300" />
                    </div>
                    <div>
                        <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">End Date</label>
                        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-300" />
                    </div>
                    <div className="w-64">
                        <Select label="Employee (optional)" size="sm" selectedKeys={selectedEmployee ? [selectedEmployee] : []} onChange={(e) => setSelectedEmployee(e.target.value)}>
                            <SelectItem key="" value="">All Employees</SelectItem>
                            {employees.filter(e => !e.isDeleted).map(emp => (
                                <SelectItem key={emp._id} value={emp._id}>{emp.firstName} {emp.lastName}</SelectItem>
                            ))}
                        </Select>
                    </div>
                    <Button color="primary" onPress={fetchReport} isLoading={loading}>Generate Report</Button>
                    {reportData.length > 0 && <Button color="success" variant="flat" onPress={handleExportCSV}>📥 Export CSV</Button>}
                </div>
            </div>

            {/* Results Summary */}
            {reportData.length > 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400">{reportData.length} records found</p>
            )}

            {/* Report Table */}
            {reportData.length > 0 && (
                <div className="rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                    <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 z-10">
                                <tr className="bg-gray-50 dark:bg-gray-800/80">
                                    <th className="text-left px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Employee</th>
                                    <th className="text-left px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Dept</th>
                                    <th className="text-left px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Date</th>
                                    <th className="text-left px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Day</th>
                                    <th className="text-center px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">In</th>
                                    <th className="text-center px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Out</th>
                                    <th className="text-center px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Worked</th>
                                    <th className="text-center px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Status</th>
                                    <th className="text-center px-3 py-3 font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">Late</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reportData.map((row, idx) => (
                                    <tr key={idx} className="border-t border-gray-100 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                                        <td className="px-3 py-2.5 font-medium text-gray-800 dark:text-gray-200 whitespace-nowrap">{row["Employee Name"]}</td>
                                        <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">{row["Department"]}</td>
                                        <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400 whitespace-nowrap">{row["Date"]}</td>
                                        <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">{row["Day"]}</td>
                                        <td className="px-3 py-2.5 text-center font-mono text-gray-700 dark:text-gray-300">{row["First Punch"]}</td>
                                        <td className="px-3 py-2.5 text-center font-mono text-gray-700 dark:text-gray-300">{row["Last Punch"]}</td>
                                        <td className="px-3 py-2.5 text-center font-semibold">{row["Worked Hours"]}</td>
                                        <td className="px-3 py-2.5 text-center"><StatusBadge status={row["Status"]?.toLowerCase()} /></td>
                                        <td className="px-3 py-2.5 text-center text-gray-500">{row["Late"] === "Yes" ? `${row["Late By (min)"]}m` : "-"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {!loading && reportData.length === 0 && (
                <div className="text-center py-20 text-gray-400 dark:text-gray-500">
                    <p className="text-4xl mb-3">📊</p>
                    <p className="text-lg font-medium">Select a date range and click "Generate Report"</p>
                    <p className="text-sm mt-1">You can also filter by specific employees</p>
                </div>
            )}
        </div>
    );
}
