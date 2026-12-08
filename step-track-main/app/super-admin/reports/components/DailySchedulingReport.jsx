"use client";
import React, { useState, useEffect, useMemo } from "react";
import { scopeReportEndpoint } from "@/app/assets/apicall";
import { Card, CardBody, Button, DateRangePicker, Table, TableHeader, TableColumn, TableBody, TableRow, TableCell, Chip, Select, SelectItem } from "@heroui/react";
import { Download, Printer, BarChart3, PieChart as PieIcon, Calendar, RefreshCw, FileSpreadsheet, Layers, Info, Users } from "lucide-react";

import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import moment from "moment";
import { useSelector } from "react-redux";
import { PostCall } from "../../../assets/apicall";
import { today, getLocalTimeZone, parseDate } from "@internationalized/date";

const CATEGORY_COLORS = {
    CH: "#2563EB",       // Blue
    PM: "#7C3AED",       // Purple
    TRAIN: "#F59E0B",    // Amber
    DEV: "#10B981",      // Emerald
    SHATSA: "#EC4899",   // Pink
    IDEAL: "#64748B",    // Slate
    PLANNED: "#06B6D4",  // Cyan
    UNPLANNED: "#EF4444" // Red
};

const CATEGORY_LABELS = {
    CH: "Total Task Hrs for the day (CH)",
    PM: "PM Hrs (CH)",
    TRAIN: "Training Hrs (NCH)",
    DEV: "Development Hrs (NCH)",
    SHATSA: "SHA / TSA / Others (NCH)",
    IDEAL: "Ideal / Meeting (NCH)",
    PLANNED: "Planned Leaves (NCH)",
    UNPLANNED: "Unplanned Leaves (NCH)"
};

export default function DailySchedulingReport() {
    const { user } = useSelector(state => state.user);
    const token = user?.token;

    const [loading, setLoading] = useState(false);
    const [clientsLoading, setClientsLoading] = useState(false);
    const [deptsLoading, setDeptsLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("dashboard"); // dashboard, table
    const [data, setData] = useState(null);
    const [clients, setClients] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [selectedClientIds, setSelectedClientIds] = useState(new Set(["all"]));
    const [selectedDeptId, setSelectedDeptId] = useState("all");
    const [dateRange, setDateRange] = useState({
        start: today(getLocalTimeZone()).subtract({ days: 7 }),
        end: today(getLocalTimeZone())
    });

    // Fetch Clients & Departments on mount
    useEffect(() => {
        const fetchData = async () => {
            if (!token) return;
            setClientsLoading(true);
            setDeptsLoading(true);
            try {
                const [clientRes, deptRes] = await Promise.all([
                    PostCall("client/get-all-clients-v2", { limit: 1000, page: 1 }, token),
                    PostCall("department/get-all", {}, token).catch(() => ({ data: { departments: [] } }))
                ]);
                if (clientRes.data?.clients) setClients(clientRes.data.clients);
                if (deptRes.data?.departments) setDepartments(deptRes.data.departments);
            } catch (err) {
                console.error("Failed to fetch filters:", err);
            } finally {
                setClientsLoading(false);
                setDeptsLoading(false);
            }
        };
        fetchData();
    }, [token]);

    const getDates = () => ({
        startDate: dateRange.start.toString(),
        endDate: dateRange.end.toString()
    });

    const fetchPreview = async () => {
        if (!token) return;
        setLoading(true);
        try {
            const { startDate, endDate } = getDates();
            const clientIdsArray = Array.from(selectedClientIds);
            const res = await PostCall("report/custom/daily-scheduling/preview", {
                startDate,
                endDate,
                clientIds: clientIdsArray.includes("all") ? [] : clientIdsArray,
                departmentId: selectedDeptId === "all" ? null : selectedDeptId
            }, token);
            if (res.data?.success) {
                setData(res.data.data);
            }
        } catch (err) {
            console.error("Preview failed:", err);
            setData(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPreview();
    }, [dateRange, selectedClientIds, selectedDeptId, token]);

    // Quick range selector helpers
    const selectQuickRange = (rangeType) => {
        const tz = getLocalTimeZone();
        const t = today(tz);
        let start, end = t;

        switch (rangeType) {
            case "today":
                start = t;
                break;
            case "week":
                start = t.subtract({ days: 7 });
                break;
            case "month":
                start = t.subtract({ months: 1 });
                break;
            case "year":
                start = t.subtract({ years: 1 });
                break;
            default:
                return;
        }
        setDateRange({ start, end });
    };

    const downloadExcel = async () => {
        if (!token) return;
        try {
            const { startDate, endDate } = getDates();
            const clientIdsArray = Array.from(selectedClientIds);
            const clientsQuery = clientIdsArray.includes("all") ? "" : `&clientIds=${clientIdsArray.join(",")}`;
            const deptQuery = selectedDeptId === "all" ? "" : `&departmentId=${selectedDeptId}`;
            
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}${scopeReportEndpoint(`/report/custom/daily-scheduling/download?startDate=${startDate}&endDate=${endDate}${clientsQuery}${deptQuery}`)}`, {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });
            
            if (!res.ok) {
                console.error("Failed to download Excel file:", res.statusText);
                return;
            }

            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `Daily_Scheduling_Report_${startDate}_to_${endDate}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error("Download failed:", err);
        }
    };

    const triggerPrint = () => {
        window.print();
    };

    // Calculate aggregated metrics for the Pie Chart
    const pieChartData = useMemo(() => {
        if (!data?.metrics || !data?.dateKeys) return [];
        const totals = { CH: 0, PM: 0, TRAIN: 0, DEV: 0, SHATSA: 0, IDEAL: 0, PLANNED: 0, UNPLANNED: 0 };
        
        data.dateKeys.forEach(date => {
            const m = data.metrics[date];
            if (m) {
                totals.CH += (m.totalCH || 0);
                totals.PM += (m.pmHrs || 0);
                totals.TRAIN += (m.trainingHrs || 0);
                totals.DEV += (m.developmentHrs || 0);
                totals.SHATSA += (m.shaTsaHrs || 0);
                totals.IDEAL += (m.idealHrs || 0);
                totals.PLANNED += (m.plannedLeaves || 0);
                totals.UNPLANNED += (m.unplannedLeaves || 0);
            }
        });

        return Object.entries(totals)
            .map(([key, value]) => ({
                name: CATEGORY_LABELS[key],
                value: +value.toFixed(1),
                color: CATEGORY_COLORS[key]
            }))
            .filter(item => item.value > 0);
    }, [data]);

    // Calculate stacked bar metrics for daily capacity trend
    const trendChartData = useMemo(() => {
        if (!data?.metrics || !data?.dateKeys) return [];
        return data.dateKeys.map(date => {
            const m = data.metrics[date];
            return {
                date: moment(date).format("DD-MMM"),
                "Total Task Hrs for the day": +(m.totalCH || 0).toFixed(1),
                "PM Hours": +(m.pmHrs || 0).toFixed(1),
                "Training": +(m.trainingHrs || 0).toFixed(1),
                "Development": +(m.developmentHrs || 0).toFixed(1),
                "SHA / TSA / Others": +(m.shaTsaHrs || 0).toFixed(1),
                "Ideal / Meeting": +(m.idealHrs || 0).toFixed(1),
                "Planned Leaves": +(m.plannedLeaves || 0).toFixed(1),
                "Unplanned Leaves": +(m.unplannedLeaves || 0).toFixed(1),
                "Total Capacity": +(m.totalHrs || 0).toFixed(1)
            };
        });
    }, [data]);

    const totalKPIs = useMemo(() => {
        if (!data?.metrics || !data?.dateKeys) return { totalHours: 0, avgActive: 0, leavePercent: 0 };
        let sumTotalHrs = 0;
        let sumLeaves = 0;
        let sumCH = 0;
        
        data.dateKeys.forEach(date => {
            const m = data.metrics[date];
            if (m) {
                sumTotalHrs += (m.totalHrs || 0);
                sumLeaves += ((m.plannedLeaves || 0) + (m.unplannedLeaves || 0));
                sumCH += (m.totalCH || 0);
            }
        });

        const numDays = data.dateKeys.length || 1;
        const avgActive = (sumTotalHrs / 9) / numDays;
        const leavePercent = sumTotalHrs > 0 ? (sumLeaves / sumTotalHrs) * 100 : 0;

        return {
            totalHours: +sumTotalHrs.toFixed(1),
            productiveHours: +sumCH.toFixed(1),
            avgActive: +avgActive.toFixed(2),
            leavePercent: +leavePercent.toFixed(1)
        };
    }, [data]);

    // Group tasks by Client for rendering the layout exactly like Excel
    const groupedTasks = useMemo(() => {
        if (!data?.tasks) return {};
        const groups = {};
        data.tasks.forEach(task => {
            const client = task.client || "Other Clients";
            if (!groups[client]) groups[client] = [];
            groups[client].push(task);
        });
        return groups;
    }, [data]);

    return (
        <div className="space-y-6 print:space-y-4 print:p-0">
            {/* Header Controls */}
            <div className="flex flex-col gap-6 bg-content1/50 backdrop-blur-md p-6 rounded-2xl border border-default-100 shadow-sm print:hidden">
                <div className="flex flex-col lg:flex-row gap-4 items-end">
                    <div className="flex-[1.5] w-full space-y-2">
                        <label className="text-xs font-bold text-default-500 uppercase tracking-wider flex items-center gap-2">
                            <Calendar size={14} /> Custom Date Range
                        </label>
                        <DateRangePicker
                            variant="flat"
                            value={dateRange}
                            onChange={setDateRange}
                            className="w-full"
                        />
                    </div>
                    
                    <div className="flex-1 w-full space-y-2">
                        <label className="text-xs font-bold text-default-500 uppercase tracking-wider flex items-center gap-2">
                            <Users size={14} /> Clients
                        </label>
                        <Select
                            selectionMode="multiple"
                            placeholder="All Clients"
                            selectedKeys={selectedClientIds}
                            onSelectionChange={setSelectedClientIds}
                            isLoading={clientsLoading}
                            variant="flat"
                            className="w-full"
                        >
                            <SelectItem key="all" textValue="All Clients">All Clients</SelectItem>
                            {clients.map(c => (
                                <SelectItem key={c._id} textValue={c.name}>{c.name}</SelectItem>
                            ))}
                        </Select>
                    </div>

                    <div className="flex-1 w-full space-y-2">
                        <label className="text-xs font-bold text-default-500 uppercase tracking-wider flex items-center gap-2">
                            <Layers size={14} /> Department
                        </label>
                        <Select
                            placeholder="All Departments"
                            selectedKeys={selectedDeptId ? [selectedDeptId] : []}
                            onChange={(e) => setSelectedDeptId(e.target.value)}
                            isLoading={deptsLoading}
                            variant="flat"
                            className="w-full"
                        >
                            <SelectItem key="all" textValue="All Departments">All Departments</SelectItem>
                            {departments.map(d => (
                                <SelectItem key={d._id} textValue={d.name}>{d.name}</SelectItem>
                            ))}
                        </Select>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 items-center justify-between border-t border-default-100 pt-4">
                    <div className="flex gap-1.5 flex-wrap w-full sm:w-auto">
                        <Button size="sm" variant="flat" onClick={() => selectQuickRange("today")}>Today</Button>
                        <Button size="sm" variant="flat" onClick={() => selectQuickRange("week")}>7 Days</Button>
                        <Button size="sm" variant="flat" onClick={() => selectQuickRange("month")}>Month</Button>
                        <Button size="sm" variant="flat" onClick={() => selectQuickRange("year")}>Year</Button>
                    </div>

                    <div className="flex gap-3 flex-wrap w-full sm:w-auto justify-end">
                        <Button
                            color="secondary"
                            variant="flat"
                            startContent={<Printer size={16} />}
                            onClick={triggerPrint}
                        >
                            Save PDF
                        </Button>
                        <Button
                            color="success"
                            variant="solid"
                            startContent={<FileSpreadsheet size={16} />}
                            onClick={downloadExcel}
                        >
                            Export Excel
                        </Button>
                        <Button
                            isIconOnly
                            variant="light"
                            onClick={fetchPreview}
                            isLoading={loading}
                        >
                            <RefreshCw size={16} />
                        </Button>
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
                <Card className="border border-default-100 shadow-none bg-gradient-to-br from-blue-50/30 to-transparent dark:from-blue-900/10">
                    <CardBody className="p-5 flex flex-row items-center justify-between">
                        <div className="space-y-1">
                            <span className="text-xs font-semibold text-default-500 uppercase tracking-wider">Total capacity logged</span>
                            <h3 className="text-2xl sm:text-3xl font-extrabold text-blue-600 dark:text-blue-400">{totalKPIs.totalHours} hrs</h3>
                        </div>
                        <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-xl text-blue-600 dark:text-blue-400">
                            <Layers size={22} />
                        </div>
                    </CardBody>
                </Card>

                <Card className="border border-default-100 shadow-none bg-gradient-to-br from-indigo-50/30 to-transparent dark:from-indigo-900/10">
                    <CardBody className="p-5 flex flex-row items-center justify-between">
                        <div className="space-y-1">
                            <span className="text-xs font-semibold text-default-500 uppercase tracking-wider">Productive task hrs</span>
                            <h3 className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">{totalKPIs.productiveHours} hrs</h3>
                        </div>
                        <div className="p-3 bg-indigo-100 dark:bg-indigo-900/30 rounded-xl text-indigo-600 dark:text-indigo-400">
                            <BarChart3 size={22} />
                        </div>
                    </CardBody>
                </Card>

                <Card className="border border-default-100 shadow-none bg-gradient-to-br from-amber-50/30 to-transparent dark:from-amber-900/10">
                    <CardBody className="p-5 flex flex-row items-center justify-between">
                        <div className="space-y-1">
                            <span className="text-xs font-semibold text-default-500 uppercase tracking-wider">Avg Active Headcount</span>
                            <h3 className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400">{totalKPIs.avgActive} FTE</h3>
                        </div>
                        <div className="p-3 bg-amber-100 dark:bg-amber-900/30 rounded-xl text-amber-600 dark:text-amber-400">
                            <Users size={22} />
                        </div>
                    </CardBody>
                </Card>

                <Card className="border border-default-100 shadow-none bg-gradient-to-br from-cyan-50/30 to-transparent dark:from-cyan-900/10">
                    <CardBody className="p-5 flex flex-row items-center justify-between">
                        <div className="space-y-1">
                            <span className="text-xs font-semibold text-default-500 uppercase tracking-wider">Leave Overhead Rate</span>
                            <h3 className="text-2xl sm:text-3xl font-extrabold text-cyan-600 dark:text-cyan-400">{totalKPIs.leavePercent}%</h3>
                        </div>
                        <div className="p-3 bg-cyan-100 dark:bg-cyan-900/30 rounded-xl text-cyan-600 dark:text-cyan-400">
                            <Info size={22} />
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* Print Only Header */}
            <div className="hidden print:block border-b border-default-200 pb-4 mb-4">
                <h1 className="text-2xl font-bold text-slate-800">Drafting - Daily Scheduling Report</h1>
                <p className="text-sm text-slate-500">Period: {moment(getDates().startDate).format("LL")} to {moment(getDates().endDate).format("LL")}</p>
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-2 border-b border-default-200 print:hidden">
                <Button 
                    variant={activeTab === "dashboard" ? "solid" : "light"}
                    color={activeTab === "dashboard" ? "primary" : "default"}
                    onClick={() => setActiveTab("dashboard")}
                    startContent={<PieIcon size={16} />}
                >
                    Dashboard Analytics
                </Button>
                <Button 
                    variant={activeTab === "table" ? "solid" : "light"}
                    color={activeTab === "table" ? "primary" : "default"}
                    onClick={() => setActiveTab("table")}
                    startContent={<FileSpreadsheet size={16} />}
                >
                    Scheduling Sheet Grid
                </Button>
            </div>

            {/* Dashboard Analytics View */}
            {activeTab === "dashboard" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:grid-cols-1">
                    {/* Pie Capacity Chart */}
                    <Card className="border border-default-100 shadow-sm print:shadow-none">
                        <CardBody className="p-6 space-y-4">
                            <h3 className="text-sm font-bold text-default-700 uppercase tracking-wider flex items-center gap-2">
                                <PieIcon size={16} className="text-blue-500" /> Capacity Distribution
                            </h3>
                            <div className="h-[340px] flex items-center justify-center">
                                {pieChartData.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={pieChartData}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={60}
                                                outerRadius={100}
                                                paddingAngle={2}
                                                dataKey="value"
                                            >
                                                {pieChartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                                ))}
                                            </Pie>
                                            <Tooltip formatter={(value) => `${value} hrs`} />
                                            <Legend layout="horizontal" verticalAlign="bottom" align="center" wrapperStyle={{ fontSize: 11 }} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <span className="text-default-400 text-sm">No logged capacity in range</span>
                                )}
                            </div>
                        </CardBody>
                    </Card>

                    {/* Trend Stacked Bar Chart */}
                    <Card className="border border-default-100 shadow-sm print:shadow-none">
                        <CardBody className="p-6 space-y-4">
                            <h3 className="text-sm font-bold text-default-700 uppercase tracking-wider flex items-center gap-2">
                                <BarChart3 size={16} className="text-indigo-500" /> Daily Capacity Trend
                            </h3>
                            <div className="h-[340px]">
                                {trendChartData.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={trendChartData}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                                            <XAxis dataKey="date" fontSize={11} tickLine={false} />
                                            <YAxis fontSize={11} tickLine={false} />
                                            <Tooltip />
                                            <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: 10 }} />
                                            <Bar dataKey="Total Task Hrs for the day" stackId="a" fill={CATEGORY_COLORS.CH} />
                                            <Bar dataKey="PM Hours" stackId="a" fill={CATEGORY_COLORS.PM} />
                                            <Bar dataKey="Training" stackId="a" fill={CATEGORY_COLORS.TRAIN} />
                                            <Bar dataKey="Development" stackId="a" fill={CATEGORY_COLORS.DEV} />
                                            <Bar dataKey="SHA / TSA / Others" stackId="a" fill={CATEGORY_COLORS.SHATSA} />
                                            <Bar dataKey="Ideal / Meeting" stackId="a" fill={CATEGORY_COLORS.IDEAL} />
                                            <Bar dataKey="Planned Leaves" stackId="a" fill={CATEGORY_COLORS.PLANNED} />
                                            <Bar dataKey="Unplanned Leaves" stackId="a" fill={CATEGORY_COLORS.UNPLANNED} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <span className="text-default-400 text-sm flex items-center justify-center h-full">No active scheduling metrics to trend</span>
                                )}
                            </div>
                        </CardBody>
                    </Card>
                </div>
            )}

            {/* Print Section (Active in both but hidden/shown accordingly) */}
            <div className={`${activeTab === "table" ? "block" : "hidden print:block"} space-y-8`}>
                <Card className="border border-default-100 shadow-sm print:border-none print:shadow-none">
                    <CardBody className="p-0 overflow-x-auto">
                        <table className="w-full border-collapse text-xs text-center border border-default-200">
                            <thead>
                                <tr className="bg-slate-800 text-white font-bold h-10 border border-slate-800">
                                    <th className="px-3 border border-slate-700">Sr. No.</th>
                                    <th className="px-3 border border-slate-700 min-w-[140px]">Coordinator</th>
                                    <th className="px-3 border border-slate-700 min-w-[180px] text-left">Project</th>
                                    <th className="px-3 border border-slate-700">Task Type</th>
                                    <th className="px-3 border border-slate-700">Date Assigned</th>
                                    <th className="px-3 border border-slate-700">Due Date</th>
                                    <th className="px-3 border border-slate-700">Delivery Date</th>
                                    <th className="px-3 border border-slate-700">Est. Hrs</th>
                                    <th className="px-3 border border-slate-700">Total Booked Hrs</th>
                                    <th className="px-3 border border-slate-700">Status</th>
                                    {data?.dateKeys.map(date => (
                                        <th key={date} className="px-2 border border-slate-700 font-bold min-w-[70px]">
                                            {moment(date).format("DD-MMM")}
                                        </th>
                                    ))}
                                    <th className="px-3 border border-slate-700 text-left min-w-[180px]">Remark</th>
                                </tr>
                            </thead>
                            <tbody>
                                {Object.keys(groupedTasks).length > 0 ? (
                                    Object.entries(groupedTasks).map(([client, tasks]) => (
                                        <React.Fragment key={client}>
                                            {/* Client Separator row */}
                                            <tr className="bg-slate-100 dark:bg-slate-800/40 text-slate-800 dark:text-slate-200 font-bold h-8 border border-default-200">
                                                <td colSpan={10 + (data?.dateKeys.length || 0) + 1} className="text-left px-3 font-extrabold uppercase tracking-wide">
                                                    {client}
                                                </td>
                                            </tr>
                                            {tasks.map((task) => {
                                                const isExtended = task.isExtended;
                                                const rowClass = isExtended 
                                                    ? "h-8 border border-default-100 bg-red-500/10 dark:bg-red-950/20 text-red-700 dark:text-red-300 font-medium border-l-4 border-l-danger hover:bg-red-500/20"
                                                    : "h-8 border border-default-100 hover:bg-default-50";

                                                return (
                                                    <tr key={task.id} className={rowClass}>
                                                        <td className="px-2 border border-default-100">{task.srNo}</td>
                                                        <td className="px-2 border border-default-100">{task.coordinator}</td>
                                                        <td className="px-3 border border-default-100 text-left font-medium">{task.project}</td>
                                                        <td className="px-2 border border-default-100">{task.taskType}</td>
                                                        <td className="px-2 border border-default-100 whitespace-nowrap">{task.assignedDate}</td>
                                                        <td className="px-2 border border-default-100 whitespace-nowrap">{task.dueDate}</td>
                                                        <td className="px-2 border border-default-100 whitespace-nowrap">{task.deliveryDate}</td>
                                                        <td className="px-2 border border-default-100 font-bold">{task.estimatedHours}</td>
                                                        <td className="px-2 border border-default-100 font-bold">{task.totalBookedHours}</td>
                                                        <td className="px-2 border border-default-100">
                                                            <Chip size="sm" variant="flat" color={
                                                                task.status === "Delivered" || task.status === "Completed" ? "success" : 
                                                                task.status === "QC Pending" ? "warning" : "primary"
                                                            }>
                                                                {task.status}
                                                            </Chip>
                                                        </td>
                                                        {data?.dateKeys.map(date => {
                                                            const hrs = task.hours[date];
                                                            return (
                                                                <td key={date} className={`px-2 border border-default-100 font-bold ${hrs > 0 ? "text-blue-600 dark:text-blue-400 bg-blue-50/20" : "text-default-400"}`}>
                                                                    {hrs > 0 ? hrs : "-"}
                                                                </td>
                                                            );
                                                        })}
                                                        <td className="px-3 border border-default-100 text-left text-default-500 whitespace-normal line-clamp-1 truncate" title={task.remark}>
                                                            {task.remark || "-"}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </React.Fragment>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={10 + (data?.dateKeys.length || 0) + 1} className="py-8 text-default-400 text-sm">
                                            No active scheduling tasks to preview
                                        </td>
                                    </tr>
                                )}

                                {/* Blank separations row */}
                                <tr className="h-4 border-none"><td colSpan={10 + (data?.dateKeys.length || 0) + 1} className="border-none"></td></tr>
                                <tr className="h-4 border-none"><td colSpan={10 + (data?.dateKeys.length || 0) + 1} className="border-none"></td></tr>

                                {/* Metrics Section Title */}
                                <tr className="bg-slate-700 text-white font-bold h-9 border border-slate-700">
                                    <td colSpan={10 + (data?.dateKeys.length || 0) + 1} className="text-left px-3 font-extrabold uppercase tracking-widest">
                                        METRICS & CAPACITY ANALYSIS
                                    </td>
                                </tr>

                                {/* Metrics rows mapping */}
                                {[
                                    { label: "Total Task Hrs for the day (CH)", key: "totalCH", dec: 1 },
                                    { label: "Planned Leaves Hrs (NCH)", key: "plannedLeaves", dec: 1 },
                                    { label: "Unplanned Leaves Hrs (NCH)", key: "unplannedLeaves", dec: 1 },
                                    { label: "PM Hrs (CH)", key: "pmHrs", dec: 1 },
                                    { label: "Training Hrs (NCH)", key: "trainingHrs", dec: 1 },
                                    { label: "Development Hrs (NCH)", key: "developmentHrs", dec: 1 },
                                    { label: "SHA / TSA / Others (NCH)", key: "shaTsaHrs", dec: 1 },
                                    { label: "Ideal / Meeting (NCH)", key: "idealHrs", dec: 1 },
                                    { label: "Total Hrs", key: "totalHrs", dec: 1, isBold: true, isDouble: true }
                                ].map((metric, idx) => (
                                    <tr key={idx} className={`h-8 border border-default-100 hover:bg-slate-50/40 ${metric.isBold ? "bg-slate-50 dark:bg-slate-800/40 font-extrabold text-slate-800 dark:text-slate-100" : ""}`}>
                                        <td colSpan={10} className="text-left px-3 font-bold border border-default-100">
                                            {metric.label}
                                        </td>
                                        {data?.dateKeys.map(date => {
                                            const m = data.metrics[date];
                                            const val = m ? (m[metric.key] || 0) : 0;
                                            return (
                                                <td key={date} className={`px-2 border border-default-100 font-bold text-center ${metric.isDouble ? "border-b-4 border-b-double border-b-slate-800" : ""}`}>
                                                    {val.toFixed(metric.dec)}
                                                </td>
                                            );
                                        })}
                                        <td className="border border-default-100"></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </CardBody>
                </Card>
            </div>
            
            {/* Custom Print Media Styles */}
            <style jsx global>{`
                @media print {
                    body {
                        background: white !important;
                        color: black !important;
                        font-size: 9px !important;
                    }
                    .print\\:hidden {
                        display: none !important;
                    }
                    .print\\:block {
                        display: block !important;
                    }
                    .print\\:p-0 {
                        padding: 0 !important;
                    }
                    .print\\:grid-cols-4 {
                        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
                    }
                    .print\\:grid-cols-1 {
                        grid-template-columns: repeat(1, minmax(0, 1fr)) !important;
                    }
                    .print\\:space-y-4 {
                        margin-top: 1rem !important;
                        margin-bottom: 1rem !important;
                    }
                    .print\\:shadow-none {
                        box-shadow: none !important;
                        border: none !important;
                    }
                    .print\\:border-none {
                        border: none !important;
                    }
                    table {
                        font-size: 8px !important;
                        page-break-inside: auto;
                    }
                    tr {
                        page-break-inside: avoid;
                        page-break-after: auto;
                    }
                    thead {
                        display: table-header-group;
                    }
                }
            `}</style>
        </div>
    );
}
