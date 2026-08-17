"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall, PutCall } from "@/app/assets/apicall";
import { Button, Spinner, Chip, Tooltip, Input, Select, SelectItem, Tabs, Tab, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Textarea, useDisclosure, Checkbox } from "@heroui/react";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/lib/utils";

/**
 * 📊 Attendance Dashboard
 * Main page for the Attendance module showing:
 * - Today's attendance overview (team view for admins)
 * - Personal attendance for employees
 * - Quick stats cards
 * - Employee attendance table with filters
 * - Regularisation requests panel
 */

// ========== STATUS BADGE COMPONENT ==========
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

// ========== STAT CARD COMPONENT ==========
const StatCard = ({ label, value, icon, color, subtext }) => (
    <div className={cn("rounded-2xl p-5 border transition-all hover:shadow-md", "bg-white dark:bg-gray-800/60 border-gray-200 dark:border-gray-700")}>
        <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</span>
            <span className={cn("text-2xl", color)}>{icon}</span>
        </div>
        <div className="text-3xl font-bold text-gray-900 dark:text-white">{value}</div>
        {subtext && <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{subtext}</p>}
    </div>
);

export default function AttendanceDashboard() {
    const user = useSelector((state) => state.user.user);
    const { theme } = useTheme();

    // State
    const [activeTab, setActiveTab] = useState("team");
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
    const [teamData, setTeamData] = useState({ records: [], summary: {} });
    const [myAttendance, setMyAttendance] = useState([]);
    const [mySummary, setMySummary] = useState(null);
    const [pendingApprovals, setPendingApprovals] = useState([]);
    const [isApprover, setIsApprover] = useState(false);
    const [loading, setLoading] = useState(true);
    const [syncLoading, setSyncLoading] = useState(false);
    const [forceRecalculate, setForceRecalculate] = useState(false);

    // Regularisation Tab state
    const [regFilter, setRegFilter] = useState("pending");
    const filteredRegularisations = useMemo(() => {
        if (regFilter === "all") return pendingApprovals;
        return pendingApprovals.filter(req => req.status === regFilter);
    }, [regFilter, pendingApprovals]);

    const sortedTeamRecords = useMemo(() => {
        if (!teamData.records) return [];
        return [...teamData.records].sort((a, b) => {
            const nameA = `${a.employeeId?.firstName || ""} ${a.employeeId?.lastName || ""}`.toLowerCase();
            const nameB = `${b.employeeId?.firstName || ""} ${b.employeeId?.lastName || ""}`.toLowerCase();
            return nameA.localeCompare(nameB);
        });
    }, [teamData.records]);

    // Regularisation modal
    const { isOpen: isRegOpen, onOpen: onRegOpen, onClose: onRegClose } = useDisclosure();
    const [regForm, setRegForm] = useState({ date: "", reason: "", type: "missing_punch", requestedCheckIn: "", requestedCheckOut: "" });
    const [regLoading, setRegLoading] = useState(false);
    const [myRegularisations, setMyRegularisations] = useState([]);

    // Approval/Rejection action state
    const { isOpen: isRejectOpen, onOpen: onRejectOpen, onClose: onRejectClose } = useDisclosure();
    const [rejectData, setRejectData] = useState({ id: null, reason: "" });
    const [actionLoading, setActionLoading] = useState(false);

    const isSuperAdmin = user?.userRole === "Super" || user?.userRole === "Super Developer";
    const isAdmin = isSuperAdmin || user?.userRole === "admin";

    // ========== DATA FETCHING ==========

    const fetchTeamData = useCallback(async () => {
        if (!user?.token || !isAdmin) return;
        try {
            const res = await GetCall(`attendance/team?date=${selectedDate}`, null, user.token);
            if (res?.data?.success) setTeamData(res.data);
        } catch (err) { console.error("Team attendance error:", err); }
    }, [user?.token, selectedDate, isAdmin]);

    const fetchMyAttendance = useCallback(async () => {
        if (!user?.token) return;
        try {
            const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
            const res = await GetCall(`attendance/my?startDate=${startOfMonth}`, null, user.token);
            if (res?.data?.success) setMyAttendance(res.data.records);
        } catch (err) { console.error("My attendance error:", err); }
    }, [user?.token]);

    const fetchMySummary = useCallback(async () => {
        if (!user?.token) return;
        try {
            const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
            const res = await GetCall(`attendance/my/summary?startDate=${startOfMonth}`, null, user.token);
            if (res?.data?.success) setMySummary(res.data.summary);
        } catch (err) { console.error("My summary error:", err); }
    }, [user?.token]);

    const fetchApproverStatus = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("attendance/check-approver", null, user.token);
            if (res?.data?.success) setIsApprover(res.data.isApprover);
        } catch (err) { console.error("Approver check error:", err); }
    }, [user?.token]);

    const fetchPendingApprovals = useCallback(async () => {
        if (!user?.token || !isApprover) return;
        try {
            const res = await GetCall("attendance/regularisation/pending", null, user.token);
            if (res?.data?.success) setPendingApprovals(res.data.requests);
        } catch (err) { console.error("Pending approvals error:", err); }
    }, [user?.token, isApprover]);

    const fetchMyRegularisations = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("attendance/regularisation/my", null, user.token);
            if (res?.data?.success) setMyRegularisations(res.data.requests);
        } catch (err) { console.error("My regularisations error:", err); }
    }, [user?.token]);

    // Initial load
    useEffect(() => {
        const loadAll = async () => {
            setLoading(true);
            await Promise.all([
                fetchTeamData(),
                fetchMyAttendance(),
                fetchMySummary(),
                fetchApproverStatus(),
                fetchMyRegularisations(),
            ]);
            setLoading(false);
        };
        if (user?.token) loadAll();
    }, [user?.token]);

    // Reload team data when date changes
    useEffect(() => { fetchTeamData(); }, [selectedDate]);

    // Reload pending approvals when approver status is known
    useEffect(() => { if (isApprover) fetchPendingApprovals(); }, [isApprover]);

    // ========== ACTIONS ==========

    const handleManualSync = async () => {
        if (!user?.token) return;
        setSyncLoading(true);
        try {
            await PostCall("biometric/sync-all", { forceRecalculate }, user.token);
            await fetchTeamData();
            await fetchMyAttendance();
            await fetchMySummary();
        } catch (err) { console.error("Sync error:", err); }
        setSyncLoading(false);
    };

    const [suggestion, setSuggestion] = useState(null);
    useEffect(() => {
        const fetchDateInfo = async () => {
            if (!regForm.date || !user?.token) return;
            try {
                const dateIso = new Date(regForm.date).toISOString();
                const res = await GetCall(`attendance/my?startDate=${dateIso}&endDate=${dateIso}`, null, user.token);
                if (res?.data?.success && res.data.records?.length > 0) {
                    const record = res.data.records[0];
                    if (record.firstPunch && (!record.lastPunch || record.firstPunch === record.lastPunch)) {
                        const checkIn = new Date(record.firstPunch);
                        const suggestedOut = new Date(checkIn.getTime() + 9 * 60 * 60 * 1000);
                        setSuggestion({
                            type: "forgot_punch",
                            missing: "Out",
                            checkIn: checkIn.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }),
                            suggestedCheckOut: suggestedOut.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })
                        });
                    } else {
                        setSuggestion(null);
                    }
                } else {
                    setSuggestion(null);
                }
            } catch (err) {
                console.error("Suggestion fetch err:", err);
            }
        };
        fetchDateInfo();
    }, [regForm.date, user?.token]);

    const handleApplySuggestion = () => {
        if (!suggestion) return;
        setRegForm({
            ...regForm,
            type: suggestion.type,
            requestedCheckOut: suggestion.suggestedCheckOut,
            reason: "Forgot to punch out. Regularizing based on shift completion."
        });
    };

    const handleRaiseRegularisation = async () => {
        if (!regForm.date || !regForm.reason) return;
        setRegLoading(true);
        try {
            const payload = {
                date: new Date(regForm.date),
                reason: regForm.reason,
                type: regForm.type,
                ...(regForm.requestedCheckIn && { requestedCheckIn: new Date(`${regForm.date}T${regForm.requestedCheckIn}`) }),
                ...(regForm.requestedCheckOut && { requestedCheckOut: new Date(`${regForm.date}T${regForm.requestedCheckOut}`) }),
            };
            const res = await PostCall("attendance/regularisation", payload, user.token);
            if (res?.data?.success) {
                onRegClose();
                setRegForm({ date: "", reason: "", type: "missing_punch", requestedCheckIn: "", requestedCheckOut: "" });
                fetchMyRegularisations();
                setSuggestion(null);
            }
        } catch (err) { console.error("Regularisation error:", err); }
        setRegLoading(false);
    };

    const handleApproval = async (requestId, action) => {
        if (action === "reject") {
            setRejectData({ id: requestId, reason: "" });
            onRejectOpen();
            return;
        }

        setActionLoading(true);
        try {
            await PutCall(`attendance/regularisation/${requestId}/approve`, {}, user.token);
            fetchPendingApprovals();
        } catch (err) { console.error("Approval action error:", err); }
        setActionLoading(false);
    };

    const submitRejection = async () => {
        if (!rejectData.id || !rejectData.reason) return;
        setActionLoading(true);
        try {
            await PutCall(`attendance/regularisation/${rejectData.id}/reject`, { reason: rejectData.reason }, user.token);
            onRejectClose();
            fetchPendingApprovals();
        } catch (err) { console.error("Rejection error:", err); }
        setActionLoading(false);
    };

    // ========== RENDER ==========

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Spinner size="lg" label="Loading attendance data..." />
            </div>
        );
    }

    const summary = teamData.summary || {};

    return (
        <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
            {/* Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">📊 Attendance Dashboard</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Biometric attendance tracking & management</p>
                </div>
                <div className="flex items-center gap-3">
                    <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-300"
                    />
                    {isAdmin && (
                        <div className="flex items-center gap-2">
                            <Checkbox 
                                size="sm" 
                                color="primary" 
                                classNames={{ label: "text-xs text-gray-600 dark:text-gray-400" }}
                                isSelected={forceRecalculate} 
                                onValueChange={setForceRecalculate}
                            >
                                Recalculate All
                            </Checkbox>
                            <Button
                                size="sm"
                                color="primary"
                                variant="flat"
                                isLoading={syncLoading}
                                onPress={handleManualSync}
                            >
                                🔄 Sync Now
                            </Button>
                        </div>
                    )}
                    <Button size="sm" color="secondary" variant="flat" onPress={onRegOpen}>
                        ✋ Raise Regularisation
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            {isAdmin && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                    <StatCard label="Present" value={summary.present || 0} icon="✅" color="text-green-500" />
                    <StatCard label="Late" value={summary.late || 0} icon="⏰" color="text-amber-500" />
                    <StatCard label="Half Day" value={summary.halfDay || 0} icon="½" color="text-orange-500" />
                    <StatCard label="Absent" value={summary.absent || 0} icon="❌" color="text-red-500" />
                    <StatCard label="On Leave" value={summary.onLeave || 0} icon="🏖️" color="text-blue-500" />
                    <StatCard label="Regularised" value={summary.regularised || 0} icon="📝" color="text-purple-500" />
                </div>
            )}

            {/* My Summary */}
            {mySummary && (
                <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/60 p-5">
                    <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-300 mb-3">📅 My Monthly Summary</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
                        <div><span className="text-xs text-gray-400">Present</span><p className="text-lg font-bold text-green-600">{mySummary.presentDays}</p></div>
                        <div><span className="text-xs text-gray-400">Absent</span><p className="text-lg font-bold text-red-500">{mySummary.absentDays}</p></div>
                        <div><span className="text-xs text-gray-400">Late</span><p className="text-lg font-bold text-amber-500">{mySummary.lateDays}</p></div>
                        <div><span className="text-xs text-gray-400">Half Days</span><p className="text-lg font-bold text-orange-500">{mySummary.halfDays}</p></div>
                        <div><span className="text-xs text-gray-400">Avg Hours</span><p className="text-lg font-bold text-blue-500">{mySummary.avgWorkedDisplay}</p></div>
                        <div><span className="text-xs text-gray-400">Attendance %</span><p className="text-lg font-bold text-indigo-500">{mySummary.attendancePercentage}%</p></div>
                        <div><span className="text-xs text-gray-400">Total Hours</span><p className="text-lg font-bold text-gray-700 dark:text-gray-300">{mySummary.totalWorkedHours}h</p></div>
                    </div>
                </div>
            )}

            {/* Tabs */}
            <Tabs
                selectedKey={activeTab}
                onSelectionChange={setActiveTab}
                variant="underlined"
                classNames={{ tabList: "gap-4", tab: "text-sm font-medium" }}
            >
                {/* Team Attendance Tab */}
                {isAdmin && (
                    <Tab key="team" title={`👥 Team (${teamData.records?.length || 0})`}>
                        <div className="mt-4 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="bg-gray-50 dark:bg-gray-800/80">
                                            <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Employee</th>
                                            <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Department</th>
                                            <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">First Punch</th>
                                            <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Last Punch</th>
                                            <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Worked</th>
                                            <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Status</th>
                                            <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Punches</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sortedTeamRecords.map((record) => {
                                            const emp = record.employeeId || {};
                                            return (
                                                <tr key={record._id} className="border-t border-gray-100 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors">
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: emp.color || "#6366f1" }}>
                                                                {emp.initials || "?"}
                                                            </div>
                                                            <div>
                                                                <p className="font-medium text-gray-800 dark:text-gray-200">{emp.firstName} {emp.lastName}</p>
                                                                <p className="text-xs text-gray-400">{emp.designation}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{emp.department}</td>
                                                    <td className="px-4 py-3 text-center font-mono text-gray-700 dark:text-gray-300">
                                                        {record.firstPunch ? new Date(record.firstPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}
                                                    </td>
                                                    <td className="px-4 py-3 text-center font-mono text-gray-700 dark:text-gray-300">
                                                        {record.lastPunch ? new Date(record.lastPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}
                                                    </td>
                                                    <td className="px-4 py-3 text-center font-semibold text-gray-800 dark:text-gray-200">{record.workedDisplay || "0h 0m"}</td>
                                                    <td className="px-4 py-3 text-center"><StatusBadge status={record.status} /></td>
                                                    <td className="px-4 py-3 text-center text-gray-500">{record.totalPunches || 0}</td>
                                                </tr>
                                            );
                                        })}
                                        {(!teamData.records || teamData.records.length === 0) && (
                                            <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-400">No attendance records found for this date. Sync devices to fetch data.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </Tab>
                )}

                {/* My Attendance Tab */}
                <Tab key="my" title="🙋 My Attendance">
                    <div className="mt-4 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-gray-50 dark:bg-gray-800/80">
                                        <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Date</th>
                                        <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Day</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">First Punch</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Last Punch</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Worked</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Status</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Late By</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {myAttendance.map((record) => (
                                        <tr key={record._id} className="border-t border-gray-100 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                                            <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-200">
                                                {new Date(record.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                                            </td>
                                            <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                                                {new Date(record.date).toLocaleDateString("en-US", { weekday: "short" })}
                                            </td>
                                            <td className="px-4 py-3 text-center font-mono">
                                                {record.firstPunch ? new Date(record.firstPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}
                                            </td>
                                            <td className="px-4 py-3 text-center font-mono">
                                                {record.lastPunch ? new Date(record.lastPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}
                                            </td>
                                            <td className="px-4 py-3 text-center font-semibold">{record.workedDisplay || "0h 0m"}</td>
                                            <td className="px-4 py-3 text-center"><StatusBadge status={record.status} /></td>
                                            <td className="px-4 py-3 text-center text-gray-500">{record.isLate ? `${record.lateByMinutes}m` : "-"}</td>
                                        </tr>
                                    ))}
                                    {myAttendance.length === 0 && (
                                        <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-400">No attendance records found this month.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </Tab>

                {/* Regularisations Tab - Enhanced for Approvers */}
                {isApprover && (
                    <Tab key="regularisations" title={`📝 Regularisations (${pendingApprovals.length} pending)`}>
                        <div className="mt-4 space-y-4">
                            {/* Status Filter */}
                            <div className="flex items-center gap-2 flex-wrap">
                                {["all", "pending", "approved", "rejected"].map((filter) => (
                                    <button
                                        key={filter}
                                        onClick={() => setRegFilter(filter)}
                                        className={cn(
                                            "px-3 py-1.5 rounded-full text-xs font-semibold capitalize transition-all",
                                            regFilter === filter
                                                ? "bg-blue-500 text-white shadow-sm"
                                                : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                                        )}
                                    >
                                        {filter === "all" ? "All Requests" : filter}
                                        {filter === "pending" && pendingApprovals.length > 0 && (
                                            <span className="ml-1 bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">{pendingApprovals.length}</span>
                                        )}
                                    </button>
                                ))}
                            </div>

                            {/* Request Cards */}
                            {filteredRegularisations.length === 0 && (
                                <div className="text-center py-16 text-gray-400 rounded-2xl border border-dashed border-gray-300 dark:border-gray-600">
                                    <p className="text-4xl mb-2">📭</p>
                                    <p>No {regFilter !== "all" ? regFilter : ""} regularisation requests</p>
                                </div>
                            )}
                            {filteredRegularisations.map((req) => {
                                const emp = req.employeeId || {};
                                return (
                                    <div key={req._id} className="rounded-xl border border-gray-200 dark:border-gray-700 p-5 bg-white dark:bg-gray-800/60 hover:shadow-md transition-shadow">
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="flex items-start gap-3 flex-1">
                                                <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0" style={{ backgroundColor: emp.color || "#6366f1" }}>
                                                    {emp.initials || "?"}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <p className="font-semibold text-gray-800 dark:text-gray-200">{emp.firstName} {emp.lastName}</p>
                                                        <span className="text-xs text-gray-400 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700">
                                                            {req.type?.replace(/_/g, " ")}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-gray-400 mt-0.5">{emp.department} · {emp.designation}</p>
                                                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">{req.reason}</p>

                                                    {/* Requested Times */}
                                                    <div className="flex items-center gap-4 mt-3">
                                                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                                                            📅 {new Date(req.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                                                        </span>
                                                        {req.requestedCheckIn && (
                                                            <span className="text-xs font-mono text-green-600 dark:text-green-400">
                                                                ↗ In: {new Date(req.requestedCheckIn).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                                                            </span>
                                                        )}
                                                        {req.requestedCheckOut && (
                                                            <span className="text-xs font-mono text-red-500 dark:text-red-400">
                                                                ↘ Out: {new Date(req.requestedCheckOut).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Audit Info */}
                                                    <div className="mt-2 text-[11px] text-gray-400">
                                                        Raised: {new Date(req.createdAt).toLocaleString("en-IN")}
                                                        {req.approvedAt && ` · Approved: ${new Date(req.approvedAt).toLocaleString("en-IN")}`}
                                                        {req.rejectedAt && ` · Rejected: ${new Date(req.rejectedAt).toLocaleString("en-IN")}`}
                                                    </div>
                                                    {req.rejectionReason && (
                                                        <p className="text-xs text-red-500 mt-1">❌ {req.rejectionReason}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-2 flex-shrink-0">
                                                <StatusBadge status={req.status} />
                                                {req.status === "pending" && (
                                                    <div className="flex gap-2 mt-1">
                                                        <Button size="sm" color="success" variant="flat" isLoading={actionLoading} onPress={() => handleApproval(req._id, "approve")}>✓ Approve</Button>
                                                        <Button size="sm" color="danger" variant="flat" onPress={() => handleApproval(req._id, "reject")}>✗ Reject</Button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Tab>
                )}
            </Tabs>

            {/* Regularisation Request Modal */}
            <Modal isOpen={isRegOpen} onClose={onRegClose} size="lg">
                <ModalContent>
                    <ModalHeader>Raise Regularisation Request</ModalHeader>
                    <ModalBody className="space-y-4">
                        <Input
                            type="date"
                            label="Date"
                            value={regForm.date}
                            onChange={(e) => setRegForm({ ...regForm, date: e.target.value })}
                            isRequired
                        />
                        
                        {suggestion && (
                            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-blue-800 dark:text-blue-300 font-medium">💡 Auto-Suggestion</p>
                                    <p className="text-xs text-blue-600 dark:text-blue-400">Missing punch-out detected. Suggest checking out at {suggestion.suggestedCheckOut} based on your {suggestion.checkIn} check-in.</p>
                                </div>
                                <Button size="sm" color="primary" variant="flat" onPress={handleApplySuggestion}>Apply</Button>
                            </div>
                        )}

                        <Select
                            label="Type"
                            selectedKeys={[regForm.type]}
                            onChange={(e) => setRegForm({ ...regForm, type: e.target.value })}
                        >
                            <SelectItem key="missing_punch">Missing Punch</SelectItem>
                            <SelectItem key="wrong_time">Wrong Time</SelectItem>
                            <SelectItem key="forgot_punch">Forgot to Punch</SelectItem>
                            <SelectItem key="device_error">Device Error</SelectItem>
                            <SelectItem key="work_from_home">Work From Home</SelectItem>
                            <SelectItem key="other">Other</SelectItem>
                        </Select>
                        <div className="grid grid-cols-2 gap-4">
                            <Input
                                type="time"
                                label="Check-in Time"
                                value={regForm.requestedCheckIn}
                                onChange={(e) => setRegForm({ ...regForm, requestedCheckIn: e.target.value })}
                            />
                            <Input
                                type="time"
                                label="Check-out Time"
                                value={regForm.requestedCheckOut}
                                onChange={(e) => setRegForm({ ...regForm, requestedCheckOut: e.target.value })}
                            />
                        </div>
                        <Textarea
                            label="Reason"
                            value={regForm.reason}
                            onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })}
                            isRequired
                            minRows={3}
                            placeholder="Explain why you need attendance regularisation..."
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onRegClose}>Cancel</Button>
                        <Button color="primary" isLoading={regLoading} onPress={handleRaiseRegularisation}>Submit Request</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Rejection Reason Modal */}
            <Modal isOpen={isRejectOpen} onClose={onRejectClose}>
                <ModalContent>
                    <ModalHeader>Reject Request</ModalHeader>
                    <ModalBody>
                        <p className="text-sm text-gray-600 mb-2">Please provide a reason for rejecting this attendance regularisation request:</p>
                        <Textarea
                            autoFocus
                            placeholder="e.g., Please provide valid proof of client meeting..."
                            value={rejectData.reason}
                            onChange={(e) => setRejectData({ ...rejectData, reason: e.target.value })}
                            minRows={3}
                            isRequired
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onRejectClose}>Cancel</Button>
                        <Button color="danger" isLoading={actionLoading} onPress={submitRejection} isDisabled={!rejectData.reason.trim()}>Reject Request</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
