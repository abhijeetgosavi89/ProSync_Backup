"use client";
import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { PostCall, GetCall } from "@/app/assets/apicall";
import { useEmployees } from "@/app/hooks/useEmployees";
import * as XLSX from "xlsx";
import { generateAdvancedExcelReport } from "@/app/utils/excelExporter";
import { generateAdvancedPdfReport } from "@/app/utils/pdfExporter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    format,
    startOfDay,
    endOfDay,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    startOfQuarter,
    endOfQuarter,
    startOfYear,
    endOfYear,
    addDays,
    addWeeks,
    addMonths,
    addQuarters,
    addYears,
    subDays,
    subWeeks,
    subMonths,
    subQuarters,
    subYears,
    eachDayOfInterval,
    isSameDay,
    isWeekend,
    getDate
} from "date-fns";
import {
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Calendar as CalendarIcon,
    Clock,
    Download,
    TrendingUp,
    FileSpreadsheet,
    Sparkles,
    FileDown
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { addToast } from "@heroui/toast";

const ADVANCED_EXCEL_EXPORT_TIMEOUT_MS = 280_000;

export default function EmployeeLogSheetTab() {
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(false);
    const ROLES = ["Designer", "Record Owner", "Task Leader", "QC Member", "QC+Task Leader", "QC+Record Owner", "Record Owner+Task Leader"];

    // Filters
    const [viewType, setViewType] = useState("week"); // day, week, month, quarter, year
    const [currentDate, setCurrentDate] = useState(new Date());
    const { data: employees = [], isLoading: employeesLoading } = useEmployees({ includeArchived: true });
    const [logData, setLogData] = useState([]);
    const [backendStats, setBackendStats] = useState(null);
    const [compareWithBiometrics, setCompareWithBiometrics] = useState(false);

    // --- Date Logic ---
    const { start, end, label, days } = useMemo(() => {
        let s, e, lbl, d = [];
        const curr = currentDate;

        switch (viewType) {
            case "day":
                s = startOfDay(curr);
                e = endOfDay(curr);
                lbl = format(curr, "MMMM do, yyyy");
                d = [curr];
                break;
            case "week":
                s = startOfWeek(curr, { weekStartsOn: 1 }); // Monday start
                e = endOfWeek(curr, { weekStartsOn: 1 });
                lbl = `${format(s, "MMM d")} - ${format(e, "MMM d, yyyy")}`;
                d = eachDayOfInterval({ start: s, end: e });
                break;
            case "month":
                s = startOfMonth(curr);
                e = endOfMonth(curr);
                lbl = format(curr, "MMMM yyyy");
                d = eachDayOfInterval({ start: s, end: e });
                break;
            case "quarter":
                s = startOfQuarter(curr);
                e = endOfQuarter(curr);
                lbl = `Q${Math.floor(curr.getMonth() / 3) + 1} ${format(curr, "yyyy")}`;
                d = eachDayOfInterval({ start: s, end: e });
                break;
            case "year":
                s = startOfYear(curr);
                e = endOfYear(curr);
                lbl = format(curr, "yyyy");
                d = eachDayOfInterval({ start: s, end: e });
                break;
            default:
                s = startOfDay(curr);
                e = endOfDay(curr);
                d = [curr];
        }
        return { start: s, end: e, label: lbl, days: d };
    }, [viewType, currentDate]);

    // --- Navigation ---
    const handleNavigate = (direction) => {
        const factor = direction === "next" ? 1 : -1;
        switch (viewType) {
            case "day": setCurrentDate(addDays(currentDate, factor)); break;
            case "week": setCurrentDate(addWeeks(currentDate, factor)); break;
            case "month": setCurrentDate(addMonths(currentDate, factor)); break;
            case "quarter": setCurrentDate(addQuarters(currentDate, factor)); break;
            case "year": setCurrentDate(addYears(currentDate, factor)); break;
        }
    };

    // --- Fetch Data ---
    // forceRefresh=true: busts server-side cache (used by the manual Refresh button)
    // forceRefresh=false: uses server cache for normal navigation & live updates
    const fetchData = async (abortSignal, forceRefresh = false) => {
        setLoading(true);
        try {
            const payload = {
                userId: "all", // Fetch all to build roster
                startDate: format(start, "yyyy-MM-dd"),
                endDate: format(end, "yyyy-MM-dd"),
                forceRefresh,
            };

            const logOptions = abortSignal
                ? { signal: abortSignal, silent: true }
                : { silent: true };
            const logRes = await PostCall("user/log-sheet", payload, user?.token, logOptions);
            if (abortSignal?.aborted) return;
            if (logRes?.status === 200) {
                const resData = logRes.data;
                if (resData && typeof resData === 'object' && !Array.isArray(resData)) {
                    setLogData(Array.isArray(resData.logs) ? resData.logs : []);
                    setBackendStats(resData);
                } else {
                    setLogData(Array.isArray(resData) ? resData : []);
                    setBackendStats(null);
                }
            } else {
                setLogData([]);
                setBackendStats(null);
            }

        } catch (error) {
            if (error?.code === "ERR_CANCELED" || error?.name === "CanceledError" || abortSignal?.aborted) {
                return;
            }
            console.error("Error fetching data:", error);
        } finally {
            if (!abortSignal?.aborted) {
                setLoading(false);
            }
        }
    };

    useEffect(() => {
        const ac = new AbortController();
        fetchData(ac.signal);

        // Listen for live task updates with debounce
        let fetchTimeout;
        const handleLiveUpdate = (e) => {
            if (fetchTimeout) clearTimeout(fetchTimeout);
            // Wait 500ms to batch rapid successive websocket broadcasts
            fetchTimeout = setTimeout(() => {
                fetchData(ac.signal);
            }, 500);
        };

        window.addEventListener('task-live-update', handleLiveUpdate);

        return () => {
            ac.abort();
            window.removeEventListener('task-live-update', handleLiveUpdate);
            if (fetchTimeout) clearTimeout(fetchTimeout);
        };
    }, [start, end]); // Re-fetch when date range changes

    const activeEmployees = useMemo(() => {
        return employees.filter((employee) => employee.status !== "inactive");
    }, [employees]);

    const inactiveEmployeesWithRangeActivity = useMemo(() => {
        const employeesWithLogs = new Set(
            (logData || []).map((entry) => String(entry.employeeId))
        );

        return employees.filter((employee) => (
            employee.status === "inactive"
            && employeesWithLogs.has(String(employee._id))
        ));
    }, [employees, logData]);

    // Show active employees always; show inactive employees only if they
    // have activity in the selected date window.
    const visibleEmployees = useMemo(() => {
        return [...activeEmployees, ...inactiveEmployeesWithRangeActivity];
    }, [activeEmployees, inactiveEmployeesWithRangeActivity]);

    // Sort employees alphabetically by first name
    const sortedEmployees = useMemo(() => {
        return [...visibleEmployees].sort((a, b) => {
            const nameA = `${a.firstName || ''} ${a.lastName || ''}`.toLowerCase();
            const nameB = `${b.firstName || ''} ${b.lastName || ''}`.toLowerCase();
            return nameA.localeCompare(nameB);
        });
    }, [visibleEmployees]);

    // --- Helper to get stats for a cell ---
    const getCellData = (empId, date) => {
        const empLog = logData.find(e => e.employeeId === empId);
        if (!empLog || !empLog.logs) return null;

        // Find log for specific date string YYYY-MM-DD
        const dateStr = format(date, "yyyy-MM-dd");
        return empLog.logs.find(l => l.date === dateStr);
    };

    // --- Helper to fetch role details for reports ---
    const getRoleStatsAndLogs = async () => {
        try {
            const payload = {
                startDate: format(start, "yyyy-MM-dd"),
                endDate: format(end, "yyyy-MM-dd"),
                page: 1,
                limit: 1000
            };

            const res = await GetCall("task", null, user?.token);
            const allTasks = res?.status === 200 ? res.data?.tasks || res.data || [] : [];

            // Filter tasks by date range
            const tasks = allTasks.filter(task => {
                const taskDate = new Date(task.assignedDate || task.createdAt);
                return taskDate >= start && taskDate <= end;
            });

            const roleStatsByEmployee = {};
            const rawTaskLogs = [];
            const totalRoleStats = ROLES.reduce((acc, r) => ({ ...acc, [r]: 0 }), {});

            tasks.forEach(task => {
                (task.employee || []).forEach(emp => {
                    const empId = emp._id || emp.id;
                    const role = emp.workType || "Designer";
                    const empName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.name;

                    if (!roleStatsByEmployee[empId]) {
                        roleStatsByEmployee[empId] = ROLES.reduce((acc, r) => ({ ...acc, [r]: 0 }), {});
                    }

                    (emp.workLogs || []).forEach(log => {
                        const logDate = new Date(log.date);
                        if (logDate >= startOfDay(start) && logDate <= endOfDay(end)) {
                            const hrs = parseFloat(log.hours) || 0;
                            if (hrs > 0) {
                                roleStatsByEmployee[empId][role] = (roleStatsByEmployee[empId][role] || 0) + hrs;
                                totalRoleStats[role] = (totalRoleStats[role] || 0) + hrs;
                                rawTaskLogs.push({
                                    date: format(logDate, "yyyy-MM-dd"),
                                    projectName: task.project?.projectName || "N/A",
                                    empName,
                                    role,
                                    hours: hrs
                                });
                            }
                        }
                    });
                });
            });

            return { roleStatsByEmployee, rawTaskLogs, totalRoleStats };
        } catch (error) {
            console.error("Error calculating role stats:", error);
            return { roleStatsByEmployee: {}, rawTaskLogs: [], totalRoleStats: {} };
        }
    };

    // --- Export as CSV ---
    const handleExport = async () => {
        if (!logData.length || !employees.length) return;
        setLoading(true);
        const { roleStatsByEmployee, rawTaskLogs } = await getRoleStatsAndLogs();

        // 1. Headers - Include hour categories
        const dateHeaders = days.map(d => format(d, "yyyy-MM-dd"));
        const headers = [
            "Employee Name",
            "Department",
            ...dateHeaders.map(d => format(new Date(d), "MMM d")),
            "Total Worked",
            "Total Assigned",
            "Net Diff",
            "Task Hours",
            "Quality Hours",
            ...ROLES.map(r => `${r} (Role)`),
            "Leave Hours",
            "Management Hours",
            "Training Hours",
            "IT Task Hours"
        ];

        // 2. Rows with hour categories
        const rows = sortedEmployees.map(emp => {
            const empLog = logData.find(l => l.employeeId === emp._id) || {};
            const name = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
            const hoursCat = empLog.hoursByCategory || {};

            // Date Columns
            const dateCols = dateHeaders.map(dateStr => {
                const logEntry = empLog.logs ? empLog.logs.find(l => l.date === dateStr) : null;
                if (!logEntry) return "-";

                // Return format: "Worked (Assigned)" or just Worked if assigned is 0
                const w = logEntry.worked || 0;
                const a = logEntry.assigned || 0;

                if (logEntry.status === 'Leave') return 'Leave';
                if (logEntry.status === 'Absent' && a === 0) return 'Absent';

                if (w > 0) return w.toFixed(1);
                if (a > 0) return `(${a.toFixed(1)})`; // Show assigned in brackets if present but not worked
                return "-";
            });

            const empRoleStats = roleStatsByEmployee[emp._id] || {};

            return [
                name,
                emp.department || "N/A",
                ...dateCols,
                (empLog.totalWorked || 0).toFixed(1),
                (empLog.totalAssigned || 0).toFixed(1),
                (empLog.netDifference || 0).toFixed(1),
                (hoursCat.taskHours || 0).toFixed(1),
                (hoursCat.qcHours || 0).toFixed(1),
                ...ROLES.map(r => (empRoleStats[r] || 0).toFixed(1)),
                (hoursCat.leaveHours || 0).toFixed(1),
                (hoursCat.managementHours || 0).toFixed(1),
                (hoursCat.trainingHours || 0).toFixed(1),
                (hoursCat.itHours || 0).toFixed(1)
            ];
        });

        // 3. Calculate summary totals
        let totalTaskHours = 0, totalQcHours = 0, totalLeaveHours = 0, totalMgmtHours = 0, totalTrainHours = 0, totalITHours = 0;
        let totalWorked = 0, totalAssigned = 0;

        logData.forEach(emp => {
            totalWorked += emp.totalWorked || 0;
            totalAssigned += emp.totalAssigned || 0;
            if (emp.hoursByCategory) {
                totalTaskHours += emp.hoursByCategory.taskHours || 0;
                totalQcHours += emp.hoursByCategory.qcHours || 0;
                totalLeaveHours += emp.hoursByCategory.leaveHours || 0;
                totalMgmtHours += emp.hoursByCategory.managementHours || 0;
                totalTrainHours += emp.hoursByCategory.trainingHours || 0;
                totalITHours += emp.hoursByCategory.itHours || 0;
            }
        });

        // 4. Add summary rows
        const emptyDateCols = dateHeaders.map(() => "");
        const summaryRows = [
            [], // Empty row for separation
            ["=== HOUR DISTRIBUTION SUMMARY ===", "", ...emptyDateCols, "", "", "", "", "", "", "", "", "", ""],
            ["Total Task Hours", "", ...emptyDateCols, "", "", "", totalTaskHours.toFixed(1), "", "", "", "", "", ""],
            ["Total Quality Hours", "", ...emptyDateCols, "", "", "", "", totalQcHours.toFixed(1), "", "", "", "", ""],
            ["Total Leave Hours", "", ...emptyDateCols, "", "", "", "", "", totalLeaveHours.toFixed(1), "", "", "", ""],
            ["Total Management Hours", "", ...emptyDateCols, "", "", "", "", "", "", totalMgmtHours.toFixed(1), "", "", ""],
            ["Total Training Hours", "", ...emptyDateCols, "", "", "", "", "", "", "", totalTrainHours.toFixed(1), "", ""],
            ["Total IT Task Hours", "", ...emptyDateCols, "", "", "", "", "", "", "", "", totalITHours.toFixed(1), ""],
            [],
            ["GRAND TOTAL (Worked)", "", ...emptyDateCols, totalWorked.toFixed(1), totalAssigned.toFixed(1), "", (totalTaskHours + totalQcHours + totalMgmtHours + totalTrainHours + totalITHours).toFixed(1), "", "", "", "", "", ""]
        ];

        // 5. Convert to CSV
        const csvContent = [headers, ...rows, ...summaryRows]
            .map(e => e.map(item => `"${String(item).replace(/"/g, '""')}"`).join(","))
            .join("\n");

        // 6. Download
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `ProSync_LogSheet_${format(start, "yyyy-MM-dd")}_to_${format(end, "yyyy-MM-dd")}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };


    // ✅ Advanced Excel Report from Backend (Multi-sheet with Matrix)
    const handleAdvancedExcelExport = async () => {
        setLoading(true);
        try {
            const payload = {
                startDate: format(start, "yyyy-MM-dd"),
                endDate: format(end, "yyyy-MM-dd"),
                compareWithBiometrics
            };

            const response = await PostCall("report/download-advanced-tasks", payload, user?.token, {
                responseType: "blob",
                timeout: ADVANCED_EXCEL_EXPORT_TIMEOUT_MS,
            });

            if (response?.status === 200) {
                const contentType = response.headers?.["content-type"] || "";
                if (contentType.includes("application/json")) {
                    const text = await new Blob([response.data]).text();
                    let detail = "Server returned an error instead of a file.";
                    try {
                        const parsed = JSON.parse(text);
                        detail = parsed.details || parsed.message || detail;
                    } catch {
                        /* use default */
                    }
                    addToast({ title: "Export failed", description: detail, color: "danger" });
                    return;
                }

                const blob = new Blob([response.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.setAttribute("download", `ProSync_Professional_Report_${format(start, "yyyy-MM-dd")}_to_${format(end, "yyyy-MM-dd")}.xlsx`);
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.URL.revokeObjectURL(url);
                addToast({ title: "Download started", description: "Your Excel export is saving.", color: "success" });
            }
        } catch (error) {
            const status = error?.response?.status;
            let description = error?.response?.data?.message || error.message || "Could not generate the report.";
            if (error?.response?.data instanceof Blob) {
                try {
                    const text = await error.response.data.text();
                    const parsed = JSON.parse(text);
                    description = parsed.details || parsed.message || description;
                } catch {
                    /* keep description */
                }
            }
            if (status === 413) {
                description = description || "Date range is too large for this export. Try a shorter range.";
            }
            if (status === 504) {
                description =
                    description ||
                    "Export timed out at the proxy. Try again or use a shorter date range.";
            }
            console.error("Error generating Excel report:", error);
            addToast({ title: "Export failed", description, color: "danger" });
        } finally {
            setLoading(false);
        }
    };

    // ✅ Advanced PDF Report with Professional Styling
    const handleAdvancedPdfExport = async () => {
        if (!logData.length || !employees.length) return;
        setLoading(true);

        try {
            const { roleStatsByEmployee, totalRoleStats } = await getRoleStatsAndLogs();
            await generateAdvancedPdfReport({
                logData,
                employees,
                days,
                label,
                start,
                end,
                getCellData,
                isWeekend,
                roleStatsByEmployee,
                totalRoleStats
            });
        } catch (error) {
            console.error("Error generating PDF report:", error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-4 pt-2 h-full flex flex-col">
            {/* --- Controls Bar --- */}
            <div className="flex flex-col md:flex-row justify-between items-center bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 gap-4">

                {/* View Switcher */}
                <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                    {["day", "week", "month", "quarter", "year"].map((v) => (
                        <button
                            key={v}
                            onClick={() => setViewType(v)}
                            className={cn(
                                "px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-all",
                                viewType === v
                                    ? "bg-white dark:bg-gray-600 shadow-sm text-gray-900 dark:text-white"
                                    : "text-gray-500 dark:text-gray-400 hover:text-gray-900"
                            )}
                        >
                            {v}
                        </button>
                    ))}
                </div>

                {/* Date Navigator */}
                <div className="flex items-center gap-4">
                    <Button variant="outline" size="icon" onClick={() => handleNavigate("prev")} className="h-8 w-8">
                        <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <div className="min-w-[150px] text-center font-bold text-gray-700 dark:text-gray-200">
                        {label}
                    </div>
                    <Button variant="outline" size="icon" onClick={() => handleNavigate("next")} className="h-8 w-8">
                        <ChevronRight className="w-4 h-4" />
                    </Button>

                    <div className="flex items-center space-x-2 bg-emerald-50 dark:bg-emerald-900/20 px-3 py-1.5 rounded-lg border border-emerald-100 dark:border-emerald-800 ml-2">
                        <Switch
                            id="emp-bio-toggle"
                            checked={compareWithBiometrics}
                            onCheckedChange={setCompareWithBiometrics}
                            className="scale-75 data-[state=checked]:bg-emerald-600"
                        />
                        <Label htmlFor="emp-bio-toggle" className="cursor-pointer text-[11px] font-bold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                            Biometric Contrast
                        </Label>
                    </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2">
                    <Button variant="default" size="sm" onClick={() => fetchData(null, true)} disabled={loading} className="gap-2">
                        <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                        Refresh
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleExport} disabled={loading || logData.length === 0} className="gap-2">
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                    </Button>
                    {/* Excel Report: hidden for Admin role (view-only access on Log Sheet) */}
                    {user?.userRole !== 'Admin' && user?.userRole !== 'admin' && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleAdvancedExcelExport}
                            disabled={loading || logData.length === 0}
                            className="gap-2 bg-gradient-to-r from-green-500/10 to-emerald-500/10 border-green-300 dark:border-green-700 hover:from-green-500/20 hover:to-emerald-500/20"
                        >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-green-600" />
                            Excel Report
                        </Button>
                    )}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleAdvancedPdfExport}
                        disabled={loading || logData.length === 0}
                        className="gap-2 bg-gradient-to-r from-red-500/10 to-rose-500/10 border-red-300 dark:border-red-700 hover:from-red-500/20 hover:to-rose-500/20"
                    >
                        <FileDown className="w-3.5 h-3.5 text-red-600" />
                        PDF Report
                    </Button>
                </div>
            </div>

            {/* ✅ Hour Distribution Summary - Using 100% accurate backend stats if available */}
            {logData.length > 0 && (
                <div className="p-4 bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl border border-slate-700 shadow-lg relative overflow-hidden">
                    {/* Background decoration */}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -mr-16 -mt-16" />
                    
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <TrendingUp className="w-4 h-4 text-blue-400" />
                            {label} - Hour Distribution Summary
                        </h3>
                        {backendStats?.isScoped && (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30 text-[10px]">
                                Client Scoped
                            </Badge>
                        )}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-7 gap-3 mb-6">
                        {(() => {
                            const stats = {
                                taskHours: backendStats?.taskHours || 0,
                                qcHours: backendStats?.qcHours || 0,
                                leaveHours: backendStats?.leaveHours || 0,
                                managementHours: backendStats?.managementHours || 0,
                                trainingHours: backendStats?.trainingHours || 0,
                                itHours: backendStats?.itHours || 0,
                                totalHours: backendStats?.totalHours || 0
                            };

                            // Fallback if backend didn't provide top-level stats (though it should now)
                            if (stats.totalHours === 0 && logData.length > 0) {
                                logData.forEach(emp => {
                                    if (emp.hoursByCategory) {
                                        stats.taskHours += emp.hoursByCategory.taskHours || 0;
                                        stats.qcHours += emp.hoursByCategory.qcHours || 0;
                                        stats.leaveHours += emp.hoursByCategory.leaveHours || 0;
                                        stats.managementHours += emp.hoursByCategory.managementHours || 0;
                                        stats.trainingHours += emp.hoursByCategory.trainingHours || 0;
                                        stats.itHours += emp.hoursByCategory.itHours || 0;
                                    }
                                });
                                stats.totalHours = stats.taskHours + stats.qcHours + stats.leaveHours + stats.managementHours + stats.trainingHours + stats.itHours;
                            }

                            const categories = [
                                { label: "Task Hours", value: stats.taskHours, color: "bg-blue-500", bgColor: "bg-blue-500/20 border border-blue-500/30" },
                                { label: "Quality Hours", value: stats.qcHours, color: "bg-purple-500", bgColor: "bg-purple-500/20 border border-purple-500/30" },
                                { label: "Leave Hours", value: stats.leaveHours, color: "bg-amber-500", bgColor: "bg-amber-500/20 border border-amber-500/30" },
                                { label: "Management Hours", value: stats.managementHours, color: "bg-green-500", bgColor: "bg-green-500/20 border border-green-500/30" },
                                { label: "Training Hours", value: stats.trainingHours, color: "bg-cyan-500", bgColor: "bg-cyan-500/20 border border-cyan-500/30" },
                                { label: "IT Task Hours", value: stats.itHours, color: "bg-red-500", bgColor: "bg-red-500/20 border border-red-500/30" },
                                { label: "Total Hours", value: stats.totalHours, color: "bg-white", bgColor: "bg-gradient-to-br from-blue-600 to-indigo-600 border-2 border-blue-400", isTotal: true },
                            ];

                            return categories.map((cat, idx) => (
                                <div key={idx} className={cn(
                                    "p-3 rounded-lg text-center transition-all hover:scale-[1.02]",
                                    cat.bgColor,
                                    cat.isTotal && "shadow-[0_0_15px_rgba(37,99,235,0.4)]"
                                )}>
                                    <div className="flex items-center justify-center gap-1.5 mb-1">
                                        <div className={cn("w-2 h-2 rounded-full", cat.color)} />
                                        <span className={cn(
                                            "text-[10px] font-bold uppercase tracking-wider",
                                            cat.isTotal ? "text-white" : "text-gray-400"
                                        )}>
                                            {cat.label}
                                        </span>
                                    </div>
                                    <p className="text-2xl font-bold text-white">
                                        {cat.value.toFixed(1)}h
                                    </p>
                                </div>
                            ));
                        })()}
                    </div>
                </div>
            )}

            {/* --- Roster Grid --- */}
            <Card className="flex-1 overflow-hidden border-none shadow-none bg-transparent">
                <CardContent className="p-0 h-full">
                    <div className="max-h-[calc(100vh-420px)] overflow-auto custom-scrollbar border rounded-xl bg-white dark:bg-gray-800 shadow-sm relative">
                        {/* Table */}
                        <table className="w-full border-collapse">
                            {/* Header */}
                            <thead className="sticky top-0 z-20 bg-gray-50 dark:bg-gray-900/90 backdrop-blur-sm shadow-sm">
                                <tr>
                                    <th className="sticky left-0 z-30 bg-gray-50 dark:bg-gray-900 p-3 text-left font-semibold text-sm border-b min-w-[200px] border-r">
                                        Employee
                                    </th>
                                    {days.map((day) => (
                                        <th key={day.toString()} className={cn(
                                            "p-2 text-center text-xs font-medium border-b min-w-[40px] max-w-[40px]",
                                            isWeekend(day) && "bg-gray-100/50 dark:bg-gray-800/50 text-gray-500",
                                            isSameDay(day, new Date()) && "bg-blue-50 dark:bg-blue-900/20 text-blue-600"
                                        )}>
                                            <div className="flex flex-col items-center">
                                                <span className="text-[10px] opacity-70">{format(day, "EEE")}</span>
                                                <span>{getDate(day)}</span>
                                            </div>
                                        </th>
                                    ))}
                                    <th className="p-3 text-center text-sm font-semibold border-b bg-gray-50 dark:bg-gray-900 min-w-[100px] border-l sticky right-0 z-30">
                                        Total
                                    </th>
                                </tr>
                            </thead>

                            {/* Body */}
                            <tbody>
                                {sortedEmployees.map((emp) => {
                                    const empStats = logData.find(d => d.employeeId === emp._id) || {};
                                    return (
                                        <tr key={emp._id} className="border-b last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                            {/* Employee Name */}
                                            <td className="sticky left-0 z-10 bg-white dark:bg-gray-800 p-3 border-r max-w-[200px] truncate">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-xs font-bold text-blue-700 dark:text-blue-300">
                                                        {emp.firstName?.[0]}{emp.lastName?.[0]}
                                                    </div>
                                                    <div className="flex flex-col truncate">
                                                        <span className="font-medium text-sm truncate">
                                                            {emp.firstName} {emp.lastName}
                                                        </span>
                                                        <span className="text-[10px] text-muted-foreground truncate flex items-center gap-1.5">
                                                            <span>{emp.department}</span>
                                                            {emp.status === "inactive" && (
                                                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 text-[9px] font-semibold">
                                                                    Inactive
                                                                </span>
                                                            )}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Days Cells */}
                                            {days.map((day) => {
                                                const cellData = getCellData(emp._id, day);
                                                const isWknd = isWeekend(day);

                                                // Style Logic
                                                let bgClass = "";
                                                let textClass = "";
                                                let content = "-";

                                                if (cellData) {
                                                    const status = cellData.status || "";

                                                    if (status.includes("Half Day + Present")) {
                                                        bgClass = "bg-indigo-100 dark:bg-indigo-900/40";
                                                        textClass = "text-indigo-700 dark:text-indigo-300 font-bold";
                                                        content = "HD+W";
                                                    } else if (status.includes("Short Leave + Present")) {
                                                        bgClass = "bg-purple-100 dark:bg-purple-900/40";
                                                        textClass = "text-purple-700 dark:text-purple-300 font-bold";
                                                        content = "SL+W";
                                                    } else if (status === "Leave" || status === "Half Day" || status === "Short Leave") {
                                                        bgClass = "bg-amber-100 dark:bg-amber-900/30";
                                                        textClass = "text-amber-700 dark:text-amber-400";
                                                        content = status === "Half Day" ? "HD" : status === "Short Leave" ? "SL" : "L";
                                                    } else if (status === "Absent") {
                                                        bgClass = "bg-red-50 dark:bg-red-900/20";
                                                        textClass = "text-red-600 dark:text-red-400";
                                                        content = "A";
                                                    } else if (status === "Holiday") {
                                                        if ((cellData.worked || 0) > 0) {
                                                            bgClass = "bg-teal-100 dark:bg-teal-900/40";
                                                            textClass = "text-teal-700 dark:text-teal-300 font-bold";
                                                            content = "H+W";
                                                        } else {
                                                            bgClass = "bg-teal-50 dark:bg-teal-900/20";
                                                            textClass = "text-teal-600 dark:text-teal-400";
                                                            content = "H";
                                                        }
                                                    } else if (status === "Weekend") {
                                                        bgClass = "bg-gray-50 dark:bg-gray-800/50";
                                                        textClass = "text-gray-400";
                                                        content = "";
                                                    } else if ((cellData.worked || 0) > 0) {
                                                        // Present (Standard)
                                                        const diff = cellData.difference || 0;
                                                        const w = cellData.worked || 0;

                                                        if (w > 9) {
                                                            // Overtime (> 9h)
                                                            bgClass = "bg-purple-100 dark:bg-purple-900/40";
                                                            textClass = "text-purple-700 dark:text-purple-300 font-bold";
                                                        } else if (diff >= 0) {
                                                            bgClass = "bg-green-50 dark:bg-green-900/20";
                                                            textClass = "text-green-700 dark:text-green-400";
                                                        } else if (diff > -2) {
                                                            bgClass = "bg-yellow-50 dark:bg-yellow-900/10";
                                                            textClass = "text-yellow-700 dark:text-yellow-400";
                                                        } else {
                                                            bgClass = "bg-red-50 dark:bg-red-900/10";
                                                            textClass = "text-red-600";
                                                        }
                                                        content = cellData.worked?.toFixed(1);
                                                    } else if ((cellData.assigned || 0) > 0) {
                                                        // Scheduled / Assigned Tasks (Future or Not Logged)
                                                        bgClass = "bg-blue-50 dark:bg-blue-900/10 border border-dashed border-blue-200";
                                                        textClass = "text-blue-600 dark:text-blue-400";
                                                        content = cellData.assigned?.toFixed(1);
                                                    }
                                                } else if (isWknd) {
                                                    bgClass = "bg-gray-50 dark:bg-gray-800/50";
                                                }

                                                return (
                                                    <td key={day.toISOString()} className={cn("p-1 border-b border-r border-gray-100 dark:border-gray-800 h-[40px] w-[40px] px-0", bgClass)}>
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <div className={cn("w-full h-full flex items-center justify-center text-xs font-medium cursor-default", textClass)}>
                                                                        {content}
                                                                    </div>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="top">
                                                                    <div className="text-xs">
                                                                        <p className="font-bold">{format(day, "MMM d")}</p>
                                                                        <p>Status: {cellData?.status || (isWknd ? "Weekend" : "NA")}</p>
                                                                        {cellData && (
                                                                            <>
                                                                                <p>Worked: {(cellData.worked || 0).toFixed(1)}h</p>
                                                                                <p>Assigned: {(cellData.assigned || 0).toFixed(1)}h</p>
                                                                                <p>Expected: {cellData.expected}h</p>
                                                                                <p>Diff: {cellData.difference?.toFixed(1)}h</p>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    </td>
                                                );
                                            })}

                                            {/* Total Column */}
                                            <td className="sticky right-0 z-10 bg-gray-50 dark:bg-gray-900 p-2 border-b border-l text-center min-w-[80px]">
                                                {empStats && (
                                                    <div className="flex flex-col items-center">
                                                        {/* Show Worked if > 0, else show Assigned if > 0 (as projected) */}
                                                        {(empStats.totalWorked || 0) > 0 ? (
                                                            <span className="text-sm font-bold text-gray-800 dark:text-white">
                                                                {empStats.totalWorked?.toFixed(1)}h
                                                            </span>
                                                        ) : (empStats.totalAssigned || 0) > 0 ? (
                                                            <span className="text-sm font-bold text-blue-600 dark:text-blue-400 border-b border-dashed border-blue-300">
                                                                {empStats.totalAssigned?.toFixed(1)}h
                                                            </span>
                                                        ) : (
                                                            <span className="text-sm font-bold text-gray-400">0.0h</span>
                                                        )}


                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="sticky bottom-0 z-20 bg-gray-50 dark:bg-gray-900 shadow-[0_-2px_10px_rgba(0,0,0,0.1)] font-bold text-xs border-t-2 border-gray-200 dark:border-gray-700">
                                <tr>
                                    <td className="p-3 border-r text-gray-700 dark:text-gray-300">Total</td>
                                    {days.map(day => {
                                        // Calculate Column Total
                                        let dayTotalWorked = 0;
                                        let dayTotalAssigned = 0;

                                        sortedEmployees.forEach(emp => {
                                            const cellData = getCellData(emp._id, day);
                                            if (cellData) {
                                                dayTotalWorked += (cellData.worked || 0);
                                                dayTotalAssigned += (cellData.assigned || 0);
                                            }
                                        });

                                        return (
                                            <td key={`total-${day.toISOString()}`} className="p-2 text-center border-r min-w-[40px]">
                                                <div className="flex flex-col items-center gap-0.5">
                                                    {dayTotalWorked > 0 ? (
                                                        <span className="text-gray-800 dark:text-white">{dayTotalWorked.toFixed(1)}</span>
                                                    ) : (
                                                        <span className="text-gray-300 dark:text-gray-600">-</span>
                                                    )}
                                                    {dayTotalAssigned > 0 && dayTotalWorked === 0 && (
                                                        <span className="text-[9px] text-blue-500">({dayTotalAssigned.toFixed(1)})</span>
                                                    )}
                                                </div>
                                            </td>
                                        );
                                    })}
                                    <td className="p-2 text-center border-l bg-gray-100 dark:bg-gray-800">
                                        {/* Grand Total for current view could go here if needed, but per row totals are already there. Leave blank or sum of sums. */}
                                        -
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </CardContent>
            </Card>

            {/* Legend / Info */}
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground px-2">
                <div className="flex items-center gap-1"><span className="w-3 h-3 bg-purple-100 rounded-sm"></span> Overtime (&gt;9h)</div>
                <div className="flex items-center gap-1"><span className="w-3 h-3 bg-green-100 rounded-sm"></span> Present (Good)</div>
                <div className="flex items-center gap-1"><span className="w-3 h-3 bg-red-100 rounded-sm"></span> Deficit / Absent</div>
                <div className="flex items-center gap-1"><span className="w-3 h-3 bg-blue-50 border border-dashed border-blue-200 rounded-sm"></span> Assigned / Scheduled</div>
                <div className="flex items-center gap-1"><span className="w-3 h-3 bg-amber-100 rounded-sm"></span> Leave</div>
                <div className="flex items-center gap-1"><span className="w-3 h-3 bg-gray-100 rounded-sm"></span> Weekend</div>
            </div>
        </div>
    );
}
