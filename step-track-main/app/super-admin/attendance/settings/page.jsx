"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { istDateKey } from "../components/istTime";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { GetCall, PutCall, PostCall, DeleteCall } from "@/app/assets/apicall";
import {
    Button,
    Spinner,
    Input,
    Select,
    SelectItem,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Switch,
    Tabs,
    Tab,
    Card,
    CardBody,
    Chip,
    useDisclosure
} from "@heroui/react";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/lib/utils";

/**
 * ⚙️ Enterprise Attendance & Biometric Control Center
 * Super Admin only.
 */

export default function AttendanceSettings() {
    const user = useSelector((state) => state.user.user);
    const { theme } = useTheme();

    const [selectedTab, setSelectedTab] = useState("cloud-devices");
    const [settings, setSettings] = useState(null);
    const [devices, setDevices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [employees, setEmployees] = useState([]);

    // eSSL Cloud Form State
    const [cloudForm, setCloudForm] = useState({
        apiUrl: "http://esslcloud.com/Stepron/WebAPIService.asmx",
        username: "",
        password: "",
        serialNumber: "",
        enabled: true,
        autoSyncEnabled: true,
        syncIntervalMinutes: 15,
        catchUpDays: 3
    });
    const [manualSyncRange, setManualSyncRange] = useState({
        fromDate: istDateKey(),
        toDate: istDateKey()
    });
    const [showRangeSync, setShowRangeSync] = useState(false);
    const [cloudTesting, setCloudTesting] = useState(false);
    const [cloudTestResult, setCloudTestResult] = useState(null);
    const [cloudSyncing, setCloudSyncing] = useState(false);

    // Direct TCP Test State
    const [tcpTesting, setTcpTesting] = useState(false);
    const [tcpTestResult, setTcpTestResult] = useState(null);

    // Shift Form State
    const [shiftForm, setShiftForm] = useState({
        startTime: "08:45",
        endTime: "18:15",
        graceMinutes: 0,
        halfDayThresholdMinutes: 270,
        fullDayThresholdMinutes: 480,
        lunchDeductionMinutes: 0
    });

    // HR Rules State
    const [latePolicy, setLatePolicy] = useState({ enabled: true, thresholdTime: "08:55", limitToDeduct: 3 });
    const [autoTriggers, setAutoTriggers] = useState({ enabled: true, punchInAfter: "11:00", punchOutBefore: "17:00" });
    const [singlePunchPolicy, setSinglePunchPolicy] = useState("half_day");
    const [overtimePolicy, setOvertimePolicy] = useState({ enabled: false, overtimeStartAfterMinutes: 570 });

    // Leave Integration Rules State
    const [leaveRules, setLeaveRules] = useState({
        autoAdjustShortLeave: true,
        autoRecalculateOnLeaveAction: true,
        fullDayLeaveWithPunches: "prefer_punches",
        halfDayLeaveCalculation: "combine_hours"
    });

    // Device modal
    const { isOpen: isDeviceOpen, onOpen: onDeviceOpen, onClose: onDeviceClose } = useDisclosure();
    const [deviceForm, setDeviceForm] = useState({ name: "", ip: "192.168.10.4", port: 4370, model: "X2008", location: "Main Entrance" });
    const [deviceLoading, setDeviceLoading] = useState(false);

    // Approver modal
    const { isOpen: isApproverOpen, onOpen: onApproverOpen, onClose: onApproverClose } = useDisclosure();
    const [selectedApprover, setSelectedApprover] = useState("");

    // Link employee modal
    const { isOpen: isLinkOpen, onOpen: onLinkOpen, onClose: onLinkClose } = useDisclosure();
    const [linkForm, setLinkForm] = useState({ employeeId: "", biometricId: "" });
    const [unmappedLogs, setUnmappedLogs] = useState([]);
    const [employeeMappings, setEmployeeMappings] = useState([]);

    // Recalculation Tool State
    const [recalcDates, setRecalcDates] = useState({
        fromDate: "2025-12-01",
        toDate: new Date().toISOString().split("T")[0]
    });
    const [recalcMode, setRecalcMode] = useState("all"); // "all" | "single"
    const [recalcEmployeeId, setRecalcEmployeeId] = useState("");
    const [recalculating, setRecalculating] = useState(false);

    const applyDatePreset = (preset) => {
        const today = new Date();
        const y = today.getFullYear();
        const m = today.getMonth();
        const pad = (n) => String(n).padStart(2, "0");
        const todayStr = `${y}-${pad(m + 1)}-${pad(today.getDate())}`;

        if (preset === "today") {
            setRecalcDates({ fromDate: todayStr, toDate: todayStr });
        } else if (preset === "thisMonth") {
            setRecalcDates({ fromDate: `${y}-${pad(m + 1)}-01`, toDate: todayStr });
        } else if (preset === "lastMonth") {
            const lastM = m === 0 ? 11 : m - 1;
            const lastY = m === 0 ? y - 1 : y;
            const lastDay = new Date(lastY, lastM + 1, 0).getDate();
            setRecalcDates({ fromDate: `${lastY}-${pad(lastM + 1)}-01`, toDate: `${lastY}-${pad(lastM + 1)}-${pad(lastDay)}` });
        } else if (preset === "fullYear") {
            setRecalcDates({ fromDate: "2025-12-01", toDate: todayStr });
        }
    };

    // Search and filter in mappings
    const [mappingSearch, setMappingSearch] = useState("");

    const isSuperAdmin = user?.userRole === "Super" || user?.userRole === "Super Developer";

    // ========== DATA FETCHING ==========

    const fetchSettings = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("attendance/settings", null, user.token);
            if (res?.data?.success && res.data.settings) {
                const s = res.data.settings;
                setSettings(s);
                if (s.esslCloud) {
                    setCloudForm({
                        apiUrl: s.esslCloud.apiUrl || "http://esslcloud.com/Stepron/WebAPIService.asmx",
                        username: s.esslCloud.username || "",
                        // The API returns a mask; saving it unchanged keeps the stored password.
                        password: s.esslCloud.password || "",
                        serialNumber: s.esslCloud.serialNumber || "",
                        enabled: s.esslCloud.enabled ?? true,
                        autoSyncEnabled: s.esslCloud.autoSyncEnabled ?? true,
                        syncIntervalMinutes: s.esslCloud.syncIntervalMinutes || 15,
                        catchUpDays: s.esslCloud.catchUpDays || 3
                    });
                }
                setShiftForm({
                    startTime: s.shift?.startTime || "08:45",
                    endTime: s.shift?.endTime || "18:15",
                    graceMinutes: s.shift?.graceMinutes || 0,
                    halfDayThresholdMinutes: s.shift?.halfDayThresholdMinutes || 270,
                    fullDayThresholdMinutes: s.shift?.fullDayThresholdMinutes || 480,
                    lunchDeductionMinutes: s.rules?.lunchDeductionMinutes || 0
                });
                setLatePolicy({
                    enabled: s.rules?.lateComingPolicy?.enabled ?? true,
                    thresholdTime: s.rules?.lateComingPolicy?.thresholdTime || "08:55",
                    limitToDeduct: s.rules?.lateComingPolicy?.limitToDeduct || 3
                });
                setAutoTriggers({
                    enabled: s.rules?.autoHalfDayTriggers?.enabled ?? true,
                    punchInAfter: s.rules?.autoHalfDayTriggers?.punchInAfter || "11:00",
                    punchOutBefore: s.rules?.autoHalfDayTriggers?.punchOutBefore || "17:00"
                });
                setSinglePunchPolicy(s.rules?.singlePunchPolicy || "half_day");
                setOvertimePolicy({
                    enabled: s.rules?.enableOvertime ?? false,
                    overtimeStartAfterMinutes: s.rules?.overtimeStartAfterMinutes || 570
                });
                if (s.rules?.leaveRules) {
                    setLeaveRules({
                        autoAdjustShortLeave: s.rules.leaveRules.autoAdjustShortLeave ?? true,
                        autoRecalculateOnLeaveAction: s.rules.leaveRules.autoRecalculateOnLeaveAction ?? true,
                        fullDayLeaveWithPunches: s.rules.leaveRules.fullDayLeaveWithPunches || "prefer_punches",
                        halfDayLeaveCalculation: s.rules.leaveRules.halfDayLeaveCalculation || "combine_hours"
                    });
                }
            }
        } catch (err) {
            console.error("Settings error:", err);
        }
    }, [user?.token]);

    const fetchDevices = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("biometric/devices", null, user.token);
            if (res?.data?.success) setDevices(res.data.devices);
        } catch (err) {
            console.error("Devices error:", err);
        }
    }, [user?.token]);

    const fetchEmployees = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await PostCall("user/get-all-user-v2", { limit: 1000 }, user.token);
            if (res?.data) {
                setEmployees(res.data.users || res.data.data || res.data || []);
            }
        } catch (err) {
            console.error("Employees error:", err);
        }
    }, [user?.token]);

    const fetchUnmapped = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("biometric/unmapped-logs", null, user.token);
            if (res?.data?.success) setUnmappedLogs(res.data.unmapped || []);
        } catch (err) {
            console.error("Unmapped error:", err);
        }
    }, [user?.token]);

    const fetchMappings = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("biometric/employee-mappings", null, user.token);
            if (res?.data?.success) setEmployeeMappings(res.data.mappings || []);
        } catch (err) {
            console.error("Mappings error:", err);
        }
    }, [user?.token]);

    useEffect(() => {
        const loadAll = async () => {
            setLoading(true);
            await Promise.all([fetchSettings(), fetchDevices(), fetchEmployees(), fetchUnmapped(), fetchMappings()]);
            setLoading(false);
        };
        if (user?.token) loadAll();
    }, [user?.token, fetchSettings, fetchDevices, fetchEmployees, fetchUnmapped, fetchMappings]);

    // ========== ESSL CLOUD ACTIONS ==========

    const handleTestCloudConnection = async () => {
        setCloudTesting(true);
        setCloudTestResult(null);
        try {
            const res = await PostCall("biometric/test-cloud", cloudForm, user.token);
            if (res?.data) {
                setCloudTestResult(res.data);
                if (res.data.success) {
                    toast.success(res.data.message || "eSSL Cloud connection verified!");
                } else {
                    toast.error(res.data.message || "eSSL Cloud connection rejected.");
                }
            }
        } catch (err) {
            const msg = err.response?.data?.message || err.message;
            setCloudTestResult({ success: false, message: msg });
            toast.error(`eSSL Error: ${msg}`);
        }
        setCloudTesting(false);
    };

    const handleSaveCloudSettings = async () => {
        setSaving(true);
        try {
            await PutCall("attendance/settings/essl-cloud", cloudForm, user.token);
            await fetchSettings();
            toast.success("eSSL Cloud credentials saved!");
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to save cloud credentials");
        }
        setSaving(false);
    };

    const handleSyncCloudNow = async (useCustomRange = false) => {
        setCloudSyncing(true);
        try {
            const payload = {
                ...cloudForm,
                ...(useCustomRange && manualSyncRange ? {
                    fromDate: `${manualSyncRange.fromDate} 00:00`,
                    toDate: `${manualSyncRange.toDate} 23:59`
                } : {})
            };
            const res = await PostCall("biometric/sync-cloud", payload, user.token);
            if (res?.data?.success) {
                toast.success(res.data.message || `Synced ${res.data.totalFetched} logs from eSSL Cloud!`);
                await fetchSettings();
                await fetchUnmapped();
            } else {
                toast.error(res.data?.message || "Sync completed with warnings");
            }
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to sync eSSL Cloud");
        }
        setCloudSyncing(false);
    };

    // ========== DIRECT TCP ACTIONS ==========

    const handleTestDirectTcp = async (ip = "192.168.10.4", port = 4370) => {
        setTcpTesting(true);
        setTcpTestResult(null);
        try {
            const res = await PostCall("biometric/test-direct", { ip, port }, user.token);
            if (res?.data) {
                setTcpTestResult(res.data);
                if (res.data.success) {
                    toast.success(`Device reachable! Latency: ${res.data.latencyMs}ms`);
                } else {
                    toast.error(res.data.message || "Direct connection failed");
                }
            }
        } catch (err) {
            const msg = err.response?.data?.message || err.message;
            setTcpTestResult({ success: false, message: msg });
            toast.error(`TCP Error: ${msg}`);
        }
        setTcpTesting(false);
    };

    // ========== SHIFTS & RULES ACTIONS ==========

    const handleSaveShift = async () => {
        setSaving(true);
        try {
            await PutCall("attendance/settings/shift", shiftForm, user.token);
            await fetchSettings();
            toast.success("Shift timings and thresholds updated!");
        } catch (err) {
            toast.error("Failed to save shift settings");
        }
        setSaving(false);
    };

    const handleSaveRules = async () => {
        setSaving(true);
        try {
            await PutCall("attendance/settings/rules", {
                lateComingPolicy: latePolicy,
                autoHalfDayTriggers: autoTriggers,
                singlePunchPolicy,
                enableOvertime: overtimePolicy.enabled,
                overtimeStartAfterMinutes: overtimePolicy.overtimeStartAfterMinutes,
                lunchDeductionMinutes: shiftForm.lunchDeductionMinutes,
                leaveRules
            }, user.token);
            await fetchSettings();
            toast.success("Attendance policies and leave rules saved!");
        } catch (err) {
            toast.error("Failed to save rules");
        }
        setSaving(false);
    };

    // ========== RECALCULATION ACTION ==========

    const handleRunRecalculate = async (specificEmpId) => {
        if (!recalcDates.fromDate || !recalcDates.toDate) {
            toast.error("Please select both From and To dates.");
            return;
        }
        const targetEmpId = specificEmpId || (recalcMode === "single" ? recalcEmployeeId : undefined);
        if (!specificEmpId && recalcMode === "single" && !recalcEmployeeId) {
            toast.error("Please select an employee for targeted recalculation.");
            return;
        }

        setRecalculating(true);
        try {
            const payload = {
                fromDate: recalcDates.fromDate,
                toDate: recalcDates.toDate
            };
            if (targetEmpId) {
                payload.employeeId = targetEmpId;
            }
            const res = await PostCall("biometric/recalculate-range", payload, user.token, { timeout: 300000 });
            if (res?.data?.success) {
                toast.success(res.data.message || "Recalculation finished!");
                await fetchSettings();
                await fetchMappings();
            } else {
                toast.error(res?.data?.message || "Recalculation failed.");
            }
        } catch (err) {
            toast.error(err.response?.data?.message || "Error running recalculation.");
        }
        setRecalculating(false);
    };

    // ========== LINK / UNLINK ACTIONS ==========

    const handleLinkEmployee = async () => {
        if (!linkForm.employeeId || !linkForm.biometricId) {
            toast.error("Please select an employee and enter a Biometric User ID.");
            return;
        }
        try {
            const res = await PostCall("biometric/link-employee", linkForm, user.token);
            if (res?.data?.success) {
                toast.success("Employee successfully linked to Biometric ID!");
                onLinkClose();
                setLinkForm({ employeeId: "", biometricId: "" });
                await fetchUnmapped();
                await fetchMappings();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to link employee");
        }
    };

    const handleUnlinkEmployee = async (employeeId) => {
        try {
            const res = await PostCall("biometric/unlink-employee", { employeeId }, user.token);
            if (res?.data?.success) {
                toast.success("Biometric mapping removed.");
                await fetchMappings();
                await fetchUnmapped();
            }
        } catch (err) {
            toast.error("Failed to unlink employee");
        }
    };

    const handleAddApprover = async () => {
        if (!selectedApprover) return;
        try {
            await PostCall("attendance/settings/approvers", { employeeId: selectedApprover }, user.token);
            setSelectedApprover("");
            onApproverClose();
            await fetchSettings();
            toast.success("Approver added successfully");
        } catch (err) {
            toast.error("Failed to add approver");
        }
    };

    const handleRemoveApprover = async (employeeId) => {
        try {
            await DeleteCall(`attendance/settings/approvers/${employeeId}`, {}, user.token);
            await fetchSettings();
            toast.success("Approver removed");
        } catch (err) {
            toast.error("Failed to remove approver");
        }
    };

    // ========== VISUAL 24H TIMELINE CALCULATION ==========

    const timelineData = useMemo(() => {
        const parseMinutes = (timeStr) => {
            const [h, m] = (timeStr || "00:00").split(":").map(Number);
            return (h || 0) * 60 + (m || 0);
        };
        const startMin = parseMinutes(shiftForm.startTime);
        const endMin = parseMinutes(shiftForm.endTime);
        const graceMin = Number(shiftForm.graceMinutes) || 0;
        const totalDayMin = 1440; // 24 hours

        const startPct = ((startMin / totalDayMin) * 100).toFixed(1);
        const gracePct = (((startMin + graceMin) / totalDayMin) * 100).toFixed(1);
        const endPct = ((endMin / totalDayMin) * 100).toFixed(1);
        const durationHours = ((endMin - startMin) / 60).toFixed(1);

        return { startMin, endMin, graceMin, startPct, gracePct, endPct, durationHours };
    }, [shiftForm.startTime, shiftForm.endTime, shiftForm.graceMinutes]);

    // Filtered Employee List
    const filteredMappings = useMemo(() => {
        if (!mappingSearch) return employeeMappings;
        const q = mappingSearch.toLowerCase();
        return employeeMappings.filter((emp) =>
            `${emp.firstName || ""} ${emp.lastName || ""}`.toLowerCase().includes(q) ||
            (emp.email || "").toLowerCase().includes(q) ||
            String(emp.biometricId || "").toLowerCase().includes(q) ||
            (emp.department || "").toLowerCase().includes(q)
        );
    }, [employeeMappings, mappingSearch]);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Spinner size="lg" label="Loading attendance control center..." />
            </div>
        );
    }

    if (!isSuperAdmin) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <p className="text-red-500 text-lg font-semibold">⚠️ Access Denied — Super Admin privileges required.</p>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6 max-w-[1300px] mx-auto">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-gray-200 dark:border-gray-800">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        ⚙️ Attendance & Ingestion Control Center
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        Configure eSSL Cloud SOAP Sync, Hardware LAN Drivers, Visual Shifts, and Leave Reconciliation
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Button
                        size="sm"
                        color="primary"
                        variant="flat"
                        isLoading={cloudSyncing}
                        onPress={handleSyncCloudNow}
                    >
                        🔄 Sync Cloud Now
                    </Button>
                    <Button
                        size="sm"
                        color="secondary"
                        variant="solid"
                        isLoading={recalculating}
                        onPress={() => setSelectedTab("recalculate")}
                    >
                        ⚡ Batch Recalculate
                    </Button>
                </div>
            </div>

            {/* Navigation Tabs */}
            <Tabs
                selectedKey={selectedTab}
                onSelectionChange={setSelectedTab}
                color="primary"
                variant="underlined"
                classNames={{
                    tabList: "gap-6 w-full relative rounded-none p-0 border-b border-divider",
                    cursor: "w-full bg-primary",
                    tab: "max-w-fit px-2 h-12 font-medium text-sm"
                }}
            >
                <Tab key="cloud-devices" title="🔌 Cloud & Hardware" />
                <Tab key="shifts" title="🕐 Shifts & Timeline" />
                <Tab key="rules" title="⚖️ HR & Deductions" />
                <Tab key="leaves" title="🏖️ Leave Integration" />
                <Tab key="mapping" title={`👥 Staff Mapping (${employeeMappings.filter(e => e.biometricId).length}/${employeeMappings.length})`} />
                <Tab key="recalculate" title="⚡ Recalculate & Audit" />
            </Tabs>

            {/* TAB 1: CLOUD & HARDWARE INGESTION */}
            {selectedTab === "cloud-devices" && (
                <div className="space-y-6">
                    {/* eSSL Cloud Card */}
                    <Card className="border border-blue-200 dark:border-blue-900/50 bg-gradient-to-br from-blue-50/40 via-white to-transparent dark:from-blue-950/20 dark:via-gray-900 shadow-sm">
                        <CardBody className="p-6 space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">🌐 eSSL Cloud Web API Ingestion</h3>
                                        <Chip size="sm" color={settings?.esslCloud?.enabled ? "success" : "default"} variant="flat">
                                            {settings?.esslCloud?.enabled ? "Active" : "Disabled"}
                                        </Chip>
                                    </div>
                                    <p className="text-xs text-gray-500 mt-1">
                                        Pulls punch logs directly from eTimeTrackLite WebAPIService via SOAP (Operation: GetTransactionsLog).
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Switch
                                        size="sm"
                                        isSelected={cloudForm.autoSyncEnabled}
                                        onValueChange={(v) => setCloudForm({ ...cloudForm, autoSyncEnabled: v })}
                                    >
                                        <span className="text-xs font-semibold">15-Min Auto-Sync</span>
                                    </Switch>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <Input
                                    label="Web API Service URL"
                                    value={cloudForm.apiUrl}
                                    onChange={(e) => setCloudForm({ ...cloudForm, apiUrl: e.target.value })}
                                    placeholder="http://esslcloud.com/Stepron/WebAPIService.asmx"
                                />
                                <Input
                                    label="API Username / ID"
                                    value={cloudForm.username}
                                    onChange={(e) => setCloudForm({ ...cloudForm, username: e.target.value })}
                                />
                                <Input
                                    label="API Password"
                                    type="password"
                                    value={cloudForm.password}
                                    onChange={(e) => setCloudForm({ ...cloudForm, password: e.target.value })}
                                    placeholder="••••••••"
                                />
                                <Input
                                    label="Device Serial Number"
                                    value={cloudForm.serialNumber}
                                    onChange={(e) => setCloudForm({ ...cloudForm, serialNumber: e.target.value })}
                                    placeholder="NES1260500418"
                                />
                                <Input
                                    label="Catch-up days"
                                    type="number"
                                    min={1}
                                    max={31}
                                    value={String(cloudForm.catchUpDays ?? 3)}
                                    onChange={(e) => setCloudForm({ ...cloudForm, catchUpDays: Number(e.target.value) || 3 })}
                                    description="Re-fetched at 23:55 and 06:00 to pick up punches the device uploaded late"
                                />
                            </div>

                            {/* Cloud Test Diagnostics Output */}
                            {cloudTestResult && (
                                <div className={cn(
                                    "p-3 rounded-xl text-sm border flex items-center justify-between",
                                    cloudTestResult.success
                                        ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300"
                                        : "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                                )}>
                                    <p className="flex items-center gap-2">
                                        {cloudTestResult.success ? "✅" : "❌"} {cloudTestResult.message}
                                    </p>
                                    <span className="text-xs font-mono">{cloudTestResult.latencyMs}ms latency</span>
                                </div>
                            )}

                            {/* Metrics Banner */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 text-xs">
                                <div>
                                    <span className="text-gray-400">Last Sync Time:</span>
                                    <p className="font-semibold text-gray-800 dark:text-gray-200 mt-0.5">
                                        {settings?.esslCloud?.lastSyncTime ? new Date(settings.esslCloud.lastSyncTime).toLocaleString("en-IN") : "Never"}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-gray-400">Last Status:</span>
                                    <p className={cn("font-semibold mt-0.5 capitalize", settings?.esslCloud?.lastSyncStatus === "success" ? "text-green-600" : "text-amber-500")}>
                                        {settings?.esslCloud?.lastSyncStatus || "Idle"}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-gray-400">Records Synced:</span>
                                    <p className="font-semibold text-gray-800 dark:text-gray-200 mt-0.5">
                                        {settings?.esslCloud?.lastRecordCount ?? 0} punches
                                    </p>
                                </div>
                                <div>
                                    <span className="text-gray-400">Cron Poller:</span>
                                    <p className="font-semibold text-green-600 mt-0.5">Every 15m Active</p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-gray-800">
                                <div className="flex flex-wrap items-center gap-3">
                                    <Button
                                        color="warning"
                                        variant="flat"
                                        isLoading={cloudTesting}
                                        onPress={handleTestCloudConnection}
                                    >
                                        🔌 Test Cloud Connection
                                    </Button>
                                    <Button
                                        color="primary"
                                        isLoading={saving}
                                        onPress={handleSaveCloudSettings}
                                    >
                                        💾 Save Credentials
                                    </Button>
                                    <Button
                                        color="success"
                                        variant="solid"
                                        isLoading={cloudSyncing}
                                        onPress={() => handleSyncCloudNow(false)}
                                    >
                                        ⚡ Sync Today's Punches
                                    </Button>
                                    <Button
                                        color="secondary"
                                        variant="flat"
                                        onPress={() => setShowRangeSync(!showRangeSync)}
                                    >
                                        📅 {showRangeSync ? "Hide Range Sync" : "Sync Date Range"}
                                    </Button>
                                </div>
                            </div>

                            {showRangeSync && (
                                <div className="p-4 rounded-xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/40 space-y-3">
                                    <p className="text-xs font-semibold text-purple-900 dark:text-purple-300">
                                        📅 Manual Date Range Sync from eSSL Cloud
                                    </p>
                                    <div className="flex flex-wrap items-end gap-3">
                                        <Input
                                            type="date"
                                            label="From Date"
                                            size="sm"
                                            className="w-44"
                                            value={manualSyncRange.fromDate}
                                            onChange={(e) => setManualSyncRange({ ...manualSyncRange, fromDate: e.target.value })}
                                        />
                                        <Input
                                            type="date"
                                            label="To Date"
                                            size="sm"
                                            className="w-44"
                                            value={manualSyncRange.toDate}
                                            onChange={(e) => setManualSyncRange({ ...manualSyncRange, toDate: e.target.value })}
                                        />
                                        <Button
                                            color="secondary"
                                            variant="solid"
                                            size="md"
                                            isLoading={cloudSyncing}
                                            onPress={() => handleSyncCloudNow(true)}
                                        >
                                            🚀 Ingest Range Punches
                                        </Button>
                                    </div>
                                    <p className="text-[11px] text-gray-500">
                                        Fetches all punch records between the selected dates, maps them to employees by Biometric ID, and recalculates daily work hours and status.
                                    </p>
                                </div>
                            )}
                        </CardBody>
                    </Card>

                    {/* Local Physical Machine & ADMS Card */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Hardware LAN Socket Card */}
                        <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
                            <CardBody className="p-6 space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        📟 Local Biometric Terminal (LAN)
                                    </h3>
                                    <Chip size="sm" color="success" variant="flat">Port 4370 Open</Chip>
                                </div>
                                <p className="text-xs text-gray-500">
                                    Direct TCP Socket communication with office biometric device at Pride House.
                                </p>

                                {devices.map((d) => (
                                    <div key={d._id} className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="font-bold text-gray-800 dark:text-gray-200">{d.name}</p>
                                                <p className="text-xs font-mono text-gray-500">{d.ip}:{d.port} · Model: {d.model}</p>
                                            </div>
                                            <Button
                                                size="sm"
                                                color="primary"
                                                variant="flat"
                                                isLoading={tcpTesting}
                                                onPress={() => handleTestDirectTcp(d.ip, d.port)}
                                            >
                                                ⚡ Test Direct TCP
                                            </Button>
                                        </div>
                                        {tcpTestResult && (
                                            <div className={cn(
                                                "p-2.5 rounded-lg text-xs mt-2 font-mono",
                                                tcpTestResult.success ? "bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-300" : "bg-red-50 text-red-700"
                                            )}>
                                                {tcpTestResult.success ? "✅ " : "❌ "}{tcpTestResult.message}
                                            </div>
                                        )}
                                    </div>
                                ))}

                                <Button size="sm" variant="flat" color="primary" onPress={onDeviceOpen}>
                                    + Add New Device
                                </Button>
                            </CardBody>
                        </Card>

                        {/* ADMS Push Listener Configuration */}
                        <Card className="border border-purple-200 dark:border-purple-900/40 bg-gradient-to-br from-purple-50/30 via-white to-transparent dark:from-purple-950/20 dark:via-gray-900 shadow-sm">
                            <CardBody className="p-6 space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        📡 Device ADMS Cloud Server Setup
                                    </h3>
                                    <Chip size="sm" color="secondary" variant="flat">Real-time Push</Chip>
                                </div>
                                <p className="text-xs text-gray-500">
                                    Configure the physical terminal menu to push punches immediately to ProSync on finger scan.
                                </p>

                                <div className="space-y-2 text-xs font-mono">
                                    <div className="flex justify-between p-2 rounded-lg bg-gray-100 dark:bg-gray-800">
                                        <span className="text-gray-500">Cloud Server IP:</span>
                                        <span className="font-bold text-gray-800 dark:text-gray-200">192.168.10.248</span>
                                    </div>
                                    <div className="flex justify-between p-2 rounded-lg bg-gray-100 dark:bg-gray-800">
                                        <span className="text-gray-500">Cloud Server Port:</span>
                                        <span className="font-bold text-gray-800 dark:text-gray-200">8080</span>
                                    </div>
                                    <div className="flex justify-between p-2 rounded-lg bg-gray-100 dark:bg-gray-800">
                                        <span className="text-gray-500">Push Endpoint:</span>
                                        <span className="font-bold text-gray-800 dark:text-gray-200">/iclock/cdata</span>
                                    </div>
                                </div>
                                <p className="text-[11px] text-gray-400">
                                    On device menu: Go to Comm. → Cloud Server Setting → Enable Domain Name: OFF → Enter Server IP & Port above.
                                </p>
                            </CardBody>
                        </Card>
                    </div>
                </div>
            )}

            {/* TAB 2: SHIFTS & VISUAL TIMELINE */}
            {selectedTab === "shifts" && (
                <div className="space-y-6">
                    {/* Visual 24h Timeline Card */}
                    <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
                        <CardBody className="p-6 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        📊 24-Hour Visual Shift Timeline Preview
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Total duration: {timelineData.durationHours} hours | Core work requirement: {(shiftForm.fullDayThresholdMinutes / 60).toFixed(1)} hours
                                    </p>
                                </div>
                                <div className="flex items-center gap-3 text-xs">
                                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-blue-500 inline-block" /> Shift Start</span>
                                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-amber-400 inline-block" /> Grace Window</span>
                                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Shift End</span>
                                </div>
                            </div>

                            {/* The 24-hour visual progress bar */}
                            <div className="relative pt-6 pb-2">
                                <div className="h-6 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden relative border border-gray-200 dark:border-gray-700">
                                    {/* Active Shift Window */}
                                    <div
                                        className="h-full bg-blue-500/20 dark:bg-blue-600/30 absolute"
                                        style={{ left: `${timelineData.startPct}%`, width: `${timelineData.endPct - timelineData.startPct}%` }}
                                    />
                                    {/* Grace Window */}
                                    {timelineData.graceMin > 0 && (
                                        <div
                                            className="h-full bg-amber-400/40 absolute"
                                            style={{ left: `${timelineData.startPct}%`, width: `${timelineData.gracePct - timelineData.startPct}%` }}
                                        />
                                    )}
                                </div>

                                {/* Tick Labels */}
                                <div className="flex justify-between text-[11px] font-mono text-gray-400 mt-2 px-1">
                                    <span>00:00</span>
                                    <span>06:00</span>
                                    <span>12:00</span>
                                    <span>18:00</span>
                                    <span>23:59</span>
                                </div>
                            </div>
                        </CardBody>
                    </Card>

                    {/* Shift Config Inputs */}
                    <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
                        <CardBody className="p-6 space-y-6">
                            <h3 className="font-bold text-gray-900 dark:text-white">🕐 Shift Timings & Working Hours Thresholds</h3>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                                <Input
                                    label="Shift Start Time"
                                    type="time"
                                    value={shiftForm.startTime}
                                    onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })}
                                />
                                <Input
                                    label="Shift End Time"
                                    type="time"
                                    value={shiftForm.endTime}
                                    onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })}
                                />
                                <Input
                                    label="Arrival Grace Period (Minutes)"
                                    type="number"
                                    min={0}
                                    max={60}
                                    value={String(shiftForm.graceMinutes)}
                                    onChange={(e) => setShiftForm({ ...shiftForm, graceMinutes: parseInt(e.target.value) || 0 })}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                                <Input
                                    label="Full Day Requirement (Minutes)"
                                    type="number"
                                    value={String(shiftForm.fullDayThresholdMinutes)}
                                    description="480m = 8.0 hours productive work"
                                    onChange={(e) => setShiftForm({ ...shiftForm, fullDayThresholdMinutes: parseInt(e.target.value) || 480 })}
                                />
                                <Input
                                    label="Half Day Threshold (Minutes)"
                                    type="number"
                                    value={String(shiftForm.halfDayThresholdMinutes)}
                                    description="270m = 4.5 hours required"
                                    onChange={(e) => setShiftForm({ ...shiftForm, halfDayThresholdMinutes: parseInt(e.target.value) || 270 })}
                                />
                                <Select
                                    label="Auto Lunch Break Deduction"
                                    selectedKeys={[String(shiftForm.lunchDeductionMinutes)]}
                                    onChange={(e) => setShiftForm({ ...shiftForm, lunchDeductionMinutes: parseInt(e.target.value) || 0 })}
                                    description="Deducted if worked > 5 hours"
                                >
                                    <SelectItem key="0" value="0">No auto deduction</SelectItem>
                                    <SelectItem key="30" value="30">30 Minutes Deduction</SelectItem>
                                    <SelectItem key="45" value="45">45 Minutes Deduction (Standard)</SelectItem>
                                    <SelectItem key="60" value="60">60 Minutes Deduction</SelectItem>
                                </Select>
                            </div>

                            <Button color="primary" isLoading={saving} onPress={handleSaveShift}>
                                Save Shift Configuration
                            </Button>
                        </CardBody>
                    </Card>
                </div>
            )}

            {/* TAB 3: HR POLICIES & DEDUCTIONS */}
            {selectedTab === "rules" && (
                <div className="space-y-6">
                    <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
                        <CardBody className="p-6 space-y-6">
                            <h3 className="font-bold text-gray-900 dark:text-white">⚖️ Attendance Calculation & HR Deduction Policies</h3>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Late Coming Policy Card */}
                                <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/60 space-y-4">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <p className="font-bold text-gray-800 dark:text-gray-200">Late Coming Policy</p>
                                            <p className="text-xs text-gray-500">Penalizes recurring late arrivals per month</p>
                                        </div>
                                        <Switch size="sm" isSelected={latePolicy.enabled} onValueChange={(v) => setLatePolicy({ ...latePolicy, enabled: v })} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <Input
                                            label="Late Threshold Time"
                                            type="time"
                                            isDisabled={!latePolicy.enabled}
                                            value={latePolicy.thresholdTime}
                                            onChange={(e) => setLatePolicy({ ...latePolicy, thresholdTime: e.target.value })}
                                        />
                                        <Input
                                            label="Monthly Grace Count"
                                            type="number"
                                            isDisabled={!latePolicy.enabled}
                                            value={String(latePolicy.limitToDeduct)}
                                            onChange={(e) => setLatePolicy({ ...latePolicy, limitToDeduct: parseInt(e.target.value) || 3 })}
                                        />
                                    </div>
                                    <p className="text-xs text-amber-600 dark:text-amber-400">
                                        Rule: Employees who arrive after {latePolicy.thresholdTime} three times in a month have the 3rd, 6th, etc., occurrence automatically marked as Half-Day.
                                    </p>
                                </div>

                                {/* Auto Half-Day Triggers */}
                                <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/60 space-y-4">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <p className="font-bold text-gray-800 dark:text-gray-200">Auto Half-Day Boundary Triggers</p>
                                            <p className="text-xs text-gray-500">Strict arrival and departure cutoffs</p>
                                        </div>
                                        <Switch size="sm" isSelected={autoTriggers.enabled} onValueChange={(v) => setAutoTriggers({ ...autoTriggers, enabled: v })} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <Input
                                            label="Punch-In After"
                                            type="time"
                                            isDisabled={!autoTriggers.enabled}
                                            value={autoTriggers.punchInAfter}
                                            onChange={(e) => setAutoTriggers({ ...autoTriggers, punchInAfter: e.target.value })}
                                        />
                                        <Input
                                            label="Punch-Out Before"
                                            type="time"
                                            isDisabled={!autoTriggers.enabled}
                                            value={autoTriggers.punchOutBefore}
                                            onChange={(e) => setAutoTriggers({ ...autoTriggers, punchOutBefore: e.target.value })}
                                        />
                                    </div>
                                    <p className="text-xs text-gray-500">
                                        Punching in after {autoTriggers.punchInAfter} or leaving before {autoTriggers.punchOutBefore} automatically triggers a Half-Day status.
                                    </p>
                                </div>

                                {/* Single Punch Policy */}
                                <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/60 space-y-3">
                                    <p className="font-bold text-gray-800 dark:text-gray-200">Single Punch Policy</p>
                                    <p className="text-xs text-gray-500">When only one scan (in or out) exists for the day</p>
                                    <Select
                                        label="Single Punch Action"
                                        selectedKeys={[singlePunchPolicy]}
                                        onChange={(e) => setSinglePunchPolicy(e.target.value)}
                                    >
                                        <SelectItem key="half_day" value="half_day">Mark as Half-Day (Default)</SelectItem>
                                        <SelectItem key="absent" value="absent">Mark as Absent</SelectItem>
                                        <SelectItem key="mark_late" value="mark_late">Mark as Late</SelectItem>
                                    </Select>
                                </div>

                                {/* Overtime Policy */}
                                <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/60 space-y-3">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <p className="font-bold text-gray-800 dark:text-gray-200">Overtime Calculation</p>
                                            <p className="text-xs text-gray-500">Calculates excess minutes beyond shift</p>
                                        </div>
                                        <Switch size="sm" isSelected={overtimePolicy.enabled} onValueChange={(v) => setOvertimePolicy({ ...overtimePolicy, enabled: v })} />
                                    </div>
                                    <Input
                                        label="Overtime Trigger (Minutes)"
                                        type="number"
                                        isDisabled={!overtimePolicy.enabled}
                                        value={String(overtimePolicy.overtimeStartAfterMinutes)}
                                        onChange={(e) => setOvertimePolicy({ ...overtimePolicy, overtimeStartAfterMinutes: parseInt(e.target.value) || 570 })}
                                        description="570m = 9h 30m"
                                    />
                                </div>
                            </div>

                            <Button color="primary" isLoading={saving} onPress={handleSaveRules}>
                                Save HR Policies
                            </Button>
                        </CardBody>
                    </Card>
                </div>
            )}

            {/* TAB 4: LEAVE & HOLIDAY LINKING */}
            {selectedTab === "leaves" && (
                <div className="space-y-6">
                    <Card className="border border-emerald-200 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50/30 via-white to-transparent dark:from-emerald-950/20 dark:via-gray-900 shadow-sm">
                        <CardBody className="p-6 space-y-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        🏖️ Seamless Leave-to-Attendance Synchronization
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-1">
                                        Accurately links approved leaves to biometric punches without altering timesheets or task schedules.
                                    </p>
                                </div>
                                <Chip size="sm" color="success" variant="flat">Zero Side-Effects</Chip>
                            </div>

                            {/* 4 Cards explaining the exact math */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="p-4 rounded-xl bg-white dark:bg-gray-800 border border-emerald-100 dark:border-emerald-800/40 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-lg">🌴</span>
                                        <p className="font-bold text-sm text-gray-800 dark:text-gray-200">Full Day Approved Leave (9h)</p>
                                    </div>
                                    <p className="text-xs text-gray-600 dark:text-gray-400">
                                        • <strong>No punches:</strong> Day marked as <code className="text-blue-600">on_leave</code>. 100% paid leave credit.<br />
                                        • <strong>Punches exist (≥ 8h):</strong> System credits presence with leave conflict notification.
                                    </p>
                                </div>

                                <div className="p-4 rounded-xl bg-white dark:bg-gray-800 border border-emerald-100 dark:border-emerald-800/40 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-lg">🌗</span>
                                        <p className="font-bold text-sm text-gray-800 dark:text-gray-200">Half Day Approved Leave (4.5h)</p>
                                    </div>
                                    <p className="text-xs text-gray-600 dark:text-gray-400">
                                        • <strong>Worked ≥ 4.5h on premise:</strong> Status marked as <code className="text-emerald-600">present</code> (0.5 leave + 0.5 work = Full Day credit).<br />
                                        • <strong>Worked &lt; 4.5h:</strong> Marked as <code className="text-amber-600">half_day</code>.
                                    </p>
                                </div>

                                <div className="p-4 rounded-xl bg-white dark:bg-gray-800 border border-emerald-100 dark:border-emerald-800/40 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-lg">⏱️</span>
                                        <p className="font-bold text-sm text-gray-800 dark:text-gray-200">Short Leave (1–4 Hours)</p>
                                    </div>
                                    <p className="text-xs text-gray-600 dark:text-gray-400">
                                        • <strong>Auto-adjusted requirement:</strong> 9h shift - 2h short leave = 7h required.<br />
                                        • <strong>Worked ≥ 7h:</strong> Marked as <code className="text-blue-600">short_leave</code> (counted as full presence).
                                    </p>
                                </div>

                                <div className="p-4 rounded-xl bg-white dark:bg-gray-800 border border-emerald-100 dark:border-emerald-800/40 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-lg">🎉</span>
                                        <p className="font-bold text-sm text-gray-800 dark:text-gray-200">Special Holidays</p>
                                    </div>
                                    <p className="text-xs text-gray-600 dark:text-gray-400">
                                        • Automatically marked as <code className="text-purple-600">holiday</code>.<br />
                                        • If punches recorded, status becomes <code className="text-purple-700 font-bold">holiday_work</code> for compensatory off.
                                    </p>
                                </div>
                            </div>

                            {/* Toggles */}
                            <div className="space-y-4 pt-4 border-t border-gray-200 dark:border-gray-800">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="font-semibold text-sm text-gray-800 dark:text-gray-200">
                                            Instant Recalculation on Leave Action
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            When a leave is approved or cancelled in HRMS, attendance recalculates instantly for that date range.
                                        </p>
                                    </div>
                                    <Switch
                                        size="sm"
                                        isSelected={leaveRules.autoRecalculateOnLeaveAction}
                                        onValueChange={(v) => setLeaveRules({ ...leaveRules, autoRecalculateOnLeaveAction: v })}
                                    />
                                </div>

                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="font-semibold text-sm text-gray-800 dark:text-gray-200">
                                            Short Leave Hour Offsetting
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            Deducts approved short leave duration from the employee's expected daily shift minutes.
                                        </p>
                                    </div>
                                    <Switch
                                        size="sm"
                                        isSelected={leaveRules.autoAdjustShortLeave}
                                        onValueChange={(v) => setLeaveRules({ ...leaveRules, autoAdjustShortLeave: v })}
                                    />
                                </div>
                            </div>

                            <Button color="primary" isLoading={saving} onPress={handleSaveRules}>
                                Save Leave Linking Rules
                            </Button>
                        </CardBody>
                    </Card>

                    {/* Approvers Section */}
                    <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
                        <CardBody className="p-6 space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="font-bold text-gray-900 dark:text-white">✅ Regularisation Approvers</h3>
                                    <p className="text-xs text-gray-500">Designated staff who can approve attendance regularization</p>
                                </div>
                                <Button size="sm" color="primary" variant="flat" onPress={onApproverOpen}>
                                    + Add Approver
                                </Button>
                            </div>
                            <div className="space-y-2">
                                {settings?.approvers?.map((a) => (
                                    <div key={a.employeeId} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800">
                                        <div>
                                            <p className="font-semibold text-gray-800 dark:text-gray-200">{a.name}</p>
                                            <p className="text-xs text-gray-400">{a.email}</p>
                                        </div>
                                        <Button size="sm" color="danger" variant="flat" onPress={() => handleRemoveApprover(a.employeeId)}>
                                            Remove
                                        </Button>
                                    </div>
                                ))}
                                {(!settings?.approvers || settings.approvers.length === 0) && (
                                    <p className="text-gray-400 text-sm">No approvers configured</p>
                                )}
                            </div>
                        </CardBody>
                    </Card>
                </div>
            )}

            {/* TAB 5: STAFF BIOMETRIC MAPPING */}
            {selectedTab === "mapping" && (
                <div className="space-y-6">
                    {/* Unmapped Logs Alert */}
                    {unmappedLogs.length > 0 && (
                        <Card className="border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 shadow-sm">
                            <CardBody className="p-5 space-y-3">
                                <div className="flex items-center justify-between">
                                    <p className="font-bold text-amber-800 dark:text-amber-300 text-sm flex items-center gap-2">
                                        ⚠️ Unmapped Device User IDs ({unmappedLogs.length})
                                    </p>
                                    <span className="text-xs text-amber-600">Punches received but not linked to any employee</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                    {unmappedLogs.map((u) => (
                                        <div key={u._id} className="flex items-center justify-between p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-800/40 text-xs">
                                            <div>
                                                <span className="font-mono font-bold text-gray-800 dark:text-gray-200">ID: {u._id}</span>
                                                <span className="text-gray-400 ml-2">({u.count} punches)</span>
                                            </div>
                                            <Button
                                                size="sm"
                                                color="primary"
                                                variant="flat"
                                                onPress={() => {
                                                    setLinkForm({ employeeId: "", biometricId: String(u._id) });
                                                    onLinkOpen();
                                                }}
                                            >
                                                Assign
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </CardBody>
                        </Card>
                    )}

                    {/* Mapping Table */}
                    <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
                        <CardBody className="p-6 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <h3 className="font-bold text-gray-900 dark:text-white">👥 Employee Biometric ID Assignments</h3>
                                    <p className="text-xs text-gray-500">Maps biometric hardware user numbers to ProSync employee accounts</p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Input
                                        size="sm"
                                        placeholder="Search employee or ID..."
                                        value={mappingSearch}
                                        onChange={(e) => setMappingSearch(e.target.value)}
                                        className="w-64"
                                    />
                                    <Button size="sm" color="primary" onPress={onLinkOpen}>
                                        🔗 Link Employee
                                    </Button>
                                </div>
                            </div>

                            <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-50 dark:bg-gray-800/60 text-xs text-gray-500 uppercase">
                                        <tr>
                                            <th className="p-3">Employee Name</th>
                                            <th className="p-3">Department</th>
                                            <th className="p-3">Email</th>
                                            <th className="p-3">Biometric ID</th>
                                            <th className="p-3 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                        {filteredMappings.map((emp) => (
                                            <tr key={emp._id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                                                <td className="p-3 font-medium text-gray-800 dark:text-gray-200">
                                                    {emp.firstName} {emp.lastName}
                                                </td>
                                                <td className="p-3 text-xs text-gray-500">{emp.department || "General"}</td>
                                                <td className="p-3 text-xs text-gray-400">{emp.email}</td>
                                                <td className="p-3">
                                                    {emp.biometricId ? (
                                                        <Chip size="sm" color="success" variant="flat" className="font-mono">
                                                            ID: {emp.biometricId}
                                                        </Chip>
                                                    ) : (
                                                        <Chip size="sm" color="warning" variant="flat">
                                                            Unmapped
                                                        </Chip>
                                                    )}
                                                </td>
                                                <td className="p-3 text-right">
                                                    {emp.biometricId ? (
                                                        <div className="flex items-center justify-end gap-2">
                                                            <Button
                                                                size="sm"
                                                                variant="flat"
                                                                color="secondary"
                                                                isLoading={recalculating && recalcEmployeeId === emp._id}
                                                                onPress={() => {
                                                                    setRecalcEmployeeId(emp._id);
                                                                    handleRunRecalculate(emp._id);
                                                                }}
                                                                title="Recalculate attendance for this employee"
                                                            >
                                                                ⚡ Recalc
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="flat"
                                                                color="warning"
                                                                onPress={() => {
                                                                    setLinkForm({ employeeId: emp._id, biometricId: emp.biometricId });
                                                                    onLinkOpen();
                                                                }}
                                                            >
                                                                Edit
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="flat"
                                                                color="danger"
                                                                onPress={() => handleUnlinkEmployee(emp._id)}
                                                            >
                                                                Unlink
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <Button
                                                            size="sm"
                                                            color="primary"
                                                            variant="flat"
                                                            onPress={() => {
                                                                setLinkForm({ employeeId: emp._id, biometricId: "" });
                                                                onLinkOpen();
                                                            }}
                                                        >
                                                            + Link ID
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </CardBody>
                    </Card>
                </div>
            )}

            {/* TAB 6: RECALCULATE & AUDIT TRAIL */}
            {selectedTab === "recalculate" && (
                <div className="space-y-6">
                    {/* Batch Recalculate Card */}
                    <Card className="border border-purple-200 dark:border-purple-900/40 bg-gradient-to-br from-purple-50/20 via-white to-transparent dark:from-purple-950/20 dark:via-gray-900 shadow-sm">
                        <CardBody className="p-6 space-y-6">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                    ⚡ Attendance Recalculation Engine
                                </h3>
                                <p className="text-xs text-gray-500 mt-1">
                                    Re-evaluates attendance records against biometric punch logs, updated shift timings, and approved leaves. Safe and idempotent.
                                </p>
                            </div>

                            {/* Scope Selector: All vs Single */}
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">Recalculation Scope</label>
                                <div className="flex gap-2">
                                    <Button
                                        size="sm"
                                        variant={recalcMode === "all" ? "solid" : "flat"}
                                        color={recalcMode === "all" ? "secondary" : "default"}
                                        onPress={() => setRecalcMode("all")}
                                    >
                                        👥 All Mapped Staff ({employeeMappings.filter(e => e.biometricId).length})
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant={recalcMode === "single" ? "solid" : "flat"}
                                        color={recalcMode === "single" ? "secondary" : "default"}
                                        onPress={() => setRecalcMode("single")}
                                    >
                                        👤 Specific Employee
                                    </Button>
                                </div>
                            </div>

                            {/* Single Employee Picker */}
                            {recalcMode === "single" && (
                                <div className="max-w-md space-y-1">
                                    <Select
                                        label="Select Staff Member"
                                        placeholder="Pick an employee to recalculate"
                                        selectedKeys={recalcEmployeeId ? [recalcEmployeeId] : []}
                                        onChange={(e) => setRecalcEmployeeId(e.target.value)}
                                    >
                                        {employeeMappings.map((emp) => (
                                            <SelectItem key={emp._id} textValue={`${emp.firstName} ${emp.lastName}`}>
                                                {emp.firstName} {emp.lastName} {emp.biometricId ? `(Biometric ID: ${emp.biometricId})` : "(Unmapped)"}
                                            </SelectItem>
                                        ))}
                                    </Select>
                                    <p className="text-[11px] text-gray-400">
                                        Tip: Single employee recalculation completes in seconds!
                                    </p>
                                </div>
                            )}

                            {/* Quick Presets */}
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">Quick Date Presets</label>
                                <div className="flex flex-wrap gap-2">
                                    <Button size="sm" variant="flat" color="default" onPress={() => applyDatePreset("today")}>
                                        📅 Today
                                    </Button>
                                    <Button size="sm" variant="flat" color="default" onPress={() => applyDatePreset("thisMonth")}>
                                        📅 This Month
                                    </Button>
                                    <Button size="sm" variant="flat" color="default" onPress={() => applyDatePreset("lastMonth")}>
                                        📅 Last Month
                                    </Button>
                                    <Button size="sm" variant="flat" color="primary" onPress={() => applyDatePreset("fullYear")}>
                                        ✨ Full Year (Dec 2025 - Present)
                                    </Button>
                                </div>
                            </div>

                            {/* Date Inputs */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
                                <Input
                                    label="From Date"
                                    type="date"
                                    value={recalcDates.fromDate}
                                    onChange={(e) => setRecalcDates({ ...recalcDates, fromDate: e.target.value })}
                                />
                                <Input
                                    label="To Date"
                                    type="date"
                                    value={recalcDates.toDate}
                                    onChange={(e) => setRecalcDates({ ...recalcDates, toDate: e.target.value })}
                                />
                            </div>

                            {/* Action Button & Info */}
                            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2">
                                <Button
                                    color="secondary"
                                    variant="solid"
                                    isLoading={recalculating}
                                    onPress={() => handleRunRecalculate()}
                                >
                                    {recalcMode === "all"
                                        ? "🚀 Recalculate All Staff Attendance"
                                        : (recalcEmployeeId
                                            ? `🚀 Recalculate ${employeeMappings.find(e => e._id === recalcEmployeeId)?.firstName || "Employee"}`
                                            : "🚀 Select an Employee to Recalculate"
                                        )
                                    }
                                </Button>
                                <p className="text-xs text-gray-400">
                                    Automatically remaps punches for updated IDs and recalculates hours & status.
                                </p>
                            </div>
                        </CardBody>
                    </Card>

                    {/* Audit Trail Card */}
                    <Card className="border border-gray-200 dark:border-gray-800 shadow-sm">
                        <CardBody className="p-6 space-y-4">
                            <h3 className="font-bold text-gray-900 dark:text-white">📜 Settings Modification History</h3>
                            <p className="text-xs text-gray-500">Audit trail of who changed shifts, policies, or approvers</p>

                            <div className="space-y-3">
                                {settings?.modificationHistory?.slice(-10).reverse().map((h, idx) => (
                                    <div key={idx} className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 text-xs">
                                        <div className="flex justify-between items-center">
                                            <span className="font-semibold text-gray-800 dark:text-gray-200 capitalize">Section: {h.section}</span>
                                            <span className="text-gray-400">{new Date(h.modifiedAt).toLocaleString("en-IN")}</span>
                                        </div>
                                        <p className="text-gray-600 dark:text-gray-400 mt-1 font-mono text-[11px] truncate">{h.changes}</p>
                                    </div>
                                ))}
                                {(!settings?.modificationHistory || settings.modificationHistory.length === 0) && (
                                    <p className="text-gray-400 text-sm">No modification history recorded</p>
                                )}
                            </div>
                        </CardBody>
                    </Card>
                </div>
            )}

            {/* MODALS */}

            {/* Add Device Modal */}
            <Modal isOpen={isDeviceOpen} onClose={onDeviceClose} size="lg">
                <ModalContent>
                    <ModalHeader>Add Biometric Terminal</ModalHeader>
                    <ModalBody className="space-y-4">
                        <Input
                            label="Terminal Name"
                            value={deviceForm.name}
                            onChange={(e) => setDeviceForm({ ...deviceForm, name: e.target.value })}
                            placeholder="e.g. 2nd Floor Entrance"
                        />
                        <div className="grid grid-cols-2 gap-4">
                            <Input
                                label="Terminal IP"
                                value={deviceForm.ip}
                                onChange={(e) => setDeviceForm({ ...deviceForm, ip: e.target.value })}
                                placeholder="192.168.10.4"
                            />
                            <Input
                                label="Port"
                                type="number"
                                value={String(deviceForm.port)}
                                onChange={(e) => setDeviceForm({ ...deviceForm, port: parseInt(e.target.value) || 4370 })}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <Input
                                label="Model"
                                value={deviceForm.model}
                                onChange={(e) => setDeviceForm({ ...deviceForm, model: e.target.value })}
                            />
                            <Input
                                label="Physical Location"
                                value={deviceForm.location}
                                onChange={(e) => setDeviceForm({ ...deviceForm, location: e.target.value })}
                            />
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onDeviceClose}>Cancel</Button>
                        <Button color="primary" isLoading={deviceLoading} onPress={async () => {
                            setDeviceLoading(true);
                            try {
                                await PostCall("biometric/devices", deviceForm, user.token);
                                onDeviceClose();
                                fetchDevices();
                                toast.success("Device registered!");
                            } catch (e) {
                                toast.error("Failed to add device");
                            }
                            setDeviceLoading(false);
                        }}>
                            Save Device
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Add Approver Modal */}
            <Modal isOpen={isApproverOpen} onClose={onApproverClose}>
                <ModalContent>
                    <ModalHeader>Add Regularisation Approver</ModalHeader>
                    <ModalBody>
                        <Select
                            label="Select Staff Member"
                            selectedKeys={selectedApprover ? [selectedApprover] : []}
                            onChange={(e) => setSelectedApprover(e.target.value)}
                        >
                            {employees.filter(e => !e.isDeleted).map((emp) => (
                                <SelectItem key={emp._id} value={emp._id}>
                                    {emp.firstName} {emp.lastName} ({emp.email})
                                </SelectItem>
                            ))}
                        </Select>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onApproverClose}>Cancel</Button>
                        <Button color="primary" onPress={handleAddApprover}>Add Approver</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Link Employee Modal */}
            <Modal isOpen={isLinkOpen} onClose={onLinkClose}>
                <ModalContent>
                    <ModalHeader>Link Employee to Biometric ID</ModalHeader>
                    <ModalBody className="space-y-4">
                        <Select
                            label="Select Employee"
                            selectedKeys={linkForm.employeeId ? [linkForm.employeeId] : []}
                            onChange={(e) => setLinkForm({ ...linkForm, employeeId: e.target.value })}
                        >
                            {employees.filter(e => !e.isDeleted).map((emp) => (
                                <SelectItem key={emp._id} value={emp._id}>
                                    {emp.firstName} {emp.lastName} ({emp.email})
                                </SelectItem>
                            ))}
                        </Select>
                        <Input
                            label="Biometric Device User ID"
                            value={linkForm.biometricId}
                            onChange={(e) => setLinkForm({ ...linkForm, biometricId: e.target.value })}
                            placeholder="e.g. 101 or 12"
                            isRequired
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onLinkClose}>Cancel</Button>
                        <Button color="primary" onPress={handleLinkEmployee}>Save Mapping</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
