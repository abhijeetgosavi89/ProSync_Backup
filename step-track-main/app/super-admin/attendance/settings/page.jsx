"use client";
import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { GetCall, PutCall, PostCall, DeleteCall } from "@/app/assets/apicall";
import { Button, Spinner, Input, Select, SelectItem, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Switch, useDisclosure } from "@heroui/react";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/lib/utils";

/**
 * ⚙️ Attendance Settings Page
 * - Shift timing configuration
 * - Sync settings
 * - Approver management
 * - Device management
 * - Calculation rules
 * Super Admin only.
 */

export default function AttendanceSettings() {
    const user = useSelector((state) => state.user.user);
    const { theme } = useTheme();

    const [settings, setSettings] = useState(null);
    const [devices, setDevices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [employees, setEmployees] = useState([]);

    // Shift form
    const [shiftForm, setShiftForm] = useState({ startTime: "08:45", endTime: "18:15", graceMinutes: 0 });
    const [latePolicy, setLatePolicy] = useState({ enabled: true, thresholdTime: "08:55", limitToDeduct: 3 });
    const [autoTriggers, setAutoTriggers] = useState({ enabled: true, punchInAfter: "11:00", punchOutBefore: "17:00" });

    // Device modal
    const { isOpen: isDeviceOpen, onOpen: onDeviceOpen, onClose: onDeviceClose } = useDisclosure();
    const [deviceForm, setDeviceForm] = useState({ name: "", ip: "", port: 4370, model: "X2008", location: "" });
    const [deviceLoading, setDeviceLoading] = useState(false);
    const [testResult, setTestResult] = useState(null);

    // Approver modal
    const { isOpen: isApproverOpen, onOpen: onApproverOpen, onClose: onApproverClose } = useDisclosure();
    const [selectedApprover, setSelectedApprover] = useState("");

    // Link employee modal
    const { isOpen: isLinkOpen, onOpen: onLinkOpen, onClose: onLinkClose } = useDisclosure();
    const [linkForm, setLinkForm] = useState({ employeeId: "", biometricId: "" });
    const [deviceUsers, setDeviceUsers] = useState([]);
    const [unmappedLogs, setUnmappedLogs] = useState([]);
    const [employeeMappings, setEmployeeMappings] = useState([]);

    const isSuperAdmin = user?.userRole === "Super" || user?.userRole === "Super Developer";

    // ========== DATA FETCHING ==========

    const fetchSettings = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("attendance/settings", null, user.token);
            if (res?.data?.success) {
                setSettings(res.data.settings);
                setShiftForm({
                    startTime: res.data.settings.shift?.startTime || "08:45",
                    endTime: res.data.settings.shift?.endTime || "18:15",
                    graceMinutes: res.data.settings.shift?.graceMinutes || 0,
                });
                setLatePolicy({
                    enabled: res.data.settings.rules?.lateComingPolicy?.enabled ?? true,
                    thresholdTime: res.data.settings.rules?.lateComingPolicy?.thresholdTime || "08:55",
                    limitToDeduct: res.data.settings.rules?.lateComingPolicy?.limitToDeduct || 3
                });
                setAutoTriggers({
                    enabled: res.data.settings.rules?.autoHalfDayTriggers?.enabled ?? true,
                    punchInAfter: res.data.settings.rules?.autoHalfDayTriggers?.punchInAfter || "11:00",
                    punchOutBefore: res.data.settings.rules?.autoHalfDayTriggers?.punchOutBefore || "17:00"
                });
            }
        } catch (err) { console.error("Settings error:", err); }
    }, [user?.token]);

    const fetchDevices = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("biometric/devices", null, user.token);
            if (res?.data?.success) setDevices(res.data.devices);
        } catch (err) { console.error("Devices error:", err); }
    }, [user?.token]);

    const fetchEmployees = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await PostCall("user/get-all-user-v2", { limit: 1000 }, user.token);
            if (res?.data) {
                // The v2 endpoint usually returns { users: [...] } or { data: [...] }
                setEmployees(res.data.users || res.data.data || res.data || []);
            }
        } catch (err) { console.error("Employees error:", err); }
    }, [user?.token]);

    const fetchUnmapped = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("biometric/unmapped-logs", null, user.token);
            if (res?.data?.success) setUnmappedLogs(res.data.unmapped);
        } catch (err) { console.error("Unmapped error:", err); }
    }, [user?.token]);

    const fetchMappings = useCallback(async () => {
        if (!user?.token) return;
        try {
            const res = await GetCall("biometric/employee-mappings", null, user.token);
            if (res?.data?.success) setEmployeeMappings(res.data.mappings);
        } catch (err) { console.error("Mappings error:", err); }
    }, [user?.token]);

    useEffect(() => {
        const loadAll = async () => {
            setLoading(true);
            await Promise.all([fetchSettings(), fetchDevices(), fetchEmployees(), fetchUnmapped(), fetchMappings()]);
            setLoading(false);
        };
        if (user?.token) loadAll();
    }, [user?.token]);

    // ========== ACTIONS ==========

    const handleSaveShift = async () => {
        setSaving(true);
        try {
            await PutCall("attendance/settings/shift", shiftForm, user.token);
            await fetchSettings();
            toast.success("Shift settings updated");
        } catch (err) { console.error("Save shift error:", err); }
        setSaving(false);
    };

    const handleSaveRules = async () => {
        setSaving(true);
        try {
            await PutCall("attendance/settings/rules", {
                lateComingPolicy: latePolicy,
                autoHalfDayTriggers: autoTriggers
            }, user.token);
            await fetchSettings();
            toast.success("Attendance rules updated");
        } catch (err) { console.error("Save rules error:", err); }
        setSaving(false);
    };

    const handleTestConnection = async () => {
        setDeviceLoading(true);
        setTestResult(null);
        try {
            const res = await PostCall("biometric/test-connection", { ip: deviceForm.ip, port: deviceForm.port }, user.token);
            setTestResult(res?.data);
        } catch (err) { setTestResult({ success: false, message: err.message }); }
        setDeviceLoading(false);
    };

    const handleAddDevice = async () => {
        setDeviceLoading(true);
        try {
            const res = await PostCall("biometric/devices", deviceForm, user.token);
            if (res?.data?.success) {
                onDeviceClose();
                setDeviceForm({ name: "", ip: "", port: 4370, model: "X2008", location: "" });
                fetchDevices();
            }
        } catch (err) { console.error("Add device error:", err); }
        setDeviceLoading(false);
    };

    const handleAddApprover = async () => {
        if (!selectedApprover) return;
        try {
            await PostCall("attendance/settings/approvers", { employeeId: selectedApprover }, user.token);
            setSelectedApprover("");
            onApproverClose();
            fetchSettings();
        } catch (err) { console.error("Add approver error:", err); }
    };

    const handleRemoveApprover = async (employeeId) => {
        try {
            await DeleteCall(`attendance/settings/approvers/${employeeId}`, {}, user.token);
            fetchSettings();
        } catch (err) { console.error("Remove approver error:", err); }
    };

    const handleLinkEmployee = async () => {
        if (!linkForm.employeeId || !linkForm.biometricId) return;
        try {
            const res = await PostCall("biometric/link-employee", linkForm, user.token);
            if (res?.data?.success) {
                onLinkClose();
                setLinkForm({ employeeId: "", biometricId: "" });
                fetchUnmapped();
                fetchMappings();
            }
        } catch (err) { console.error("Link error:", err); }
    };

    const handleUnlinkEmployee = async (employeeId) => {
        try {
            const res = await PostCall("biometric/unlink-employee", { employeeId }, user.token);
            if (res?.data?.success) {
                fetchMappings();
                fetchUnmapped();
            }
        } catch (err) { console.error("Unlink error:", err); }
    };

    const handleSyncDevice = async (deviceId) => {
        try {
            await PostCall(`biometric/sync/${deviceId}`, {}, user.token);
            fetchDevices();
            fetchUnmapped();
        } catch (err) { console.error("Manual sync error:", err); }
    };

    const handleFetchDeviceUsers = async (deviceId) => {
        try {
            const res = await GetCall(`biometric/device-users/${deviceId}`, null, user.token);
            if (res?.data?.success) setDeviceUsers(res.data.users);
        } catch (err) { console.error("Device users error:", err); }
    };

    // ========== RENDER ==========

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Spinner size="lg" label="Loading settings..." />
            </div>
        );
    }

    if (!isSuperAdmin) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <p className="text-red-500 text-lg font-semibold">⚠️ Access Denied — Super Admin only</p>
            </div>
        );
    }

    const SectionCard = ({ title, icon, children }) => (
        <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/60 p-6">
            <h3 className="text-lg font-bold text-gray-800 dark:text-gray-200 mb-4 flex items-center gap-2">{icon} {title}</h3>
            {children}
        </div>
    );

    return (
        <div className="p-6 space-y-6 max-w-[1200px] mx-auto">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">⚙️ Attendance Settings</h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Configure shift timings, devices, approvers, and rules</p>
            </div>

            {/* Shift Configuration */}
            <SectionCard title="Shift Configuration" icon="🕐">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Input label="Shift Start" type="time" value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })} />
                    <Input label="Shift End" type="time" value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })} />
                    <Input label="Grace Minutes" type="number" min={0} max={60} value={String(shiftForm.graceMinutes)} onChange={(e) => setShiftForm({ ...shiftForm, graceMinutes: parseInt(e.target.value) || 0 })} />
                </div>
                <Button color="primary" className="mt-4" isLoading={saving} onPress={handleSaveShift}>Save Shift Settings</Button>
            </SectionCard>

            {/* Calculation Rules */}
            <SectionCard title="Attendance Calculation Rules" icon="⚖️">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4 p-4 rounded-xl bg-gray-50 dark:bg-gray-700/20 border border-gray-100 dark:border-gray-700">
                        <div className="flex justify-between items-center mb-2">
                             <p className="font-bold text-sm text-gray-700 dark:text-gray-300">Late Coming Policy</p>
                             <Switch size="sm" isSelected={latePolicy.enabled} onValueChange={(v) => setLatePolicy({...latePolicy, enabled: v})} />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Late Threshold" type="time" isDisabled={!latePolicy.enabled} value={latePolicy.thresholdTime} onChange={(e) => setLatePolicy({ ...latePolicy, thresholdTime: e.target.value })} />
                            <Input label="Monthly Limit" type="number" isDisabled={!latePolicy.enabled} value={String(latePolicy.limitToDeduct)} onChange={(e) => setLatePolicy({ ...latePolicy, limitToDeduct: parseInt(e.target.value) || 3 })} />
                        </div>
                        <p className="text-[10px] text-gray-500">Employees hitting this limit for arriving after threshold (before 10:00 AM) lose a half-day.</p>
                    </div>
                    <div className="space-y-4 p-4 rounded-xl bg-gray-50 dark:bg-gray-700/20 border border-gray-100 dark:border-gray-700">
                        <div className="flex justify-between items-center mb-2">
                             <p className="font-bold text-sm text-gray-700 dark:text-gray-300">Auto Half-Day Triggers</p>
                             <Switch size="sm" isSelected={autoTriggers.enabled} onValueChange={(v) => setAutoTriggers({...autoTriggers, enabled: v})} />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Punch-In After" type="time" isDisabled={!autoTriggers.enabled} value={autoTriggers.punchInAfter} onChange={(e) => setAutoTriggers({ ...autoTriggers, punchInAfter: e.target.value })} />
                            <Input label="Punch-Out Before" type="time" isDisabled={!autoTriggers.enabled} value={autoTriggers.punchOutBefore} onChange={(e) => setAutoTriggers({ ...autoTriggers, punchOutBefore: e.target.value })} />
                        </div>
                        <p className="text-[10px] text-gray-500">Any single punch violating these limits results in an automatic half-day deduction.</p>
                    </div>
                </div>
                <Button color="primary" className="mt-4" isLoading={saving} onPress={handleSaveRules}>Save Rules</Button>
            </SectionCard>

            {/* Device Management */}
            <SectionCard title="Biometric Devices" icon="🔌">
                <div className="space-y-3">
                    {devices.map((d) => (
                        <div key={d._id} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700">
                            <div>
                                <p className="font-semibold text-gray-800 dark:text-gray-200">{d.name}</p>
                                <p className="text-xs text-gray-400">{d.ip}:{d.port} · {d.model} · {d.location || "No location"}</p>
                                <p className="text-xs text-gray-400">
                                    Last sync: {d.lastSyncAt ? new Date(d.lastSyncAt).toLocaleString("en-IN") : "Never"}
                                    {d.lastSyncStatus && ` · ${d.lastSyncStatus}`}
                                    {d.totalSyncedRecords > 0 && ` · ${d.totalSyncedRecords} total records`}
                                </p>
                            </div>
                            <div className="flex gap-2">
                                <Button size="sm" variant="flat" color="primary" onPress={() => handleSyncDevice(d._id)}>Sync</Button>
                                <Button size="sm" variant="flat" onPress={() => handleFetchDeviceUsers(d._id)}>Users</Button>
                            </div>
                        </div>
                    ))}
                    {devices.length === 0 && <p className="text-gray-400 text-sm">No devices configured yet</p>}
                </div>
                <Button color="primary" variant="flat" className="mt-4" onPress={onDeviceOpen}>+ Add Device</Button>
            </SectionCard>

            {/* Employee-Device Linking */}
            <SectionCard title="Employee-Device Linking" icon="🔗">
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                    Link employees to their biometric device user IDs so punch records are mapped correctly.
                </p>
                {unmappedLogs.length > 0 && (
                    <div className="mb-4">
                        <p className="text-sm font-medium text-amber-600 dark:text-amber-400 mb-2">⚠️ Unmapped Device Users ({unmappedLogs.length})</p>
                        <div className="space-y-2">
                            {unmappedLogs.map((u) => (
                                <div key={u._id} className="flex items-center justify-between p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                                    <div>
                                        <span className="font-mono text-sm text-amber-800 dark:text-amber-300">Device User ID: {u._id}</span>
                                        <span className="text-xs text-amber-600 ml-2">({u.count} punches, last: {new Date(u.lastSeen).toLocaleDateString("en-IN")})</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                <Button color="primary" variant="flat" onPress={onLinkOpen}>🔗 Link Employee</Button>
            </SectionCard>

            {/* Approver Management */}
            <SectionCard title="Regularisation Approvers" icon="✅">
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                    Only these designated persons can approve/reject regularisation requests. Admins do NOT have approval rights.
                </p>
                <div className="space-y-2">
                    {settings?.approvers?.map((a) => (
                        <div key={a.employeeId} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700">
                            <div>
                                <p className="font-semibold text-gray-800 dark:text-gray-200">{a.name}</p>
                                <p className="text-xs text-gray-400">{a.email} · Scope: {a.scope}</p>
                            </div>
                            <Button size="sm" color="danger" variant="flat" onPress={() => handleRemoveApprover(a.employeeId)}>Remove</Button>
                        </div>
                    ))}
                    {(!settings?.approvers || settings.approvers.length === 0) && <p className="text-gray-400 text-sm">No approvers configured</p>}
                </div>
                <Button color="primary" variant="flat" className="mt-4" onPress={onApproverOpen}>+ Add Approver</Button>
            </SectionCard>

            {/* Device Users Display */}
            {deviceUsers.length > 0 && (
                <SectionCard title="Device Users" icon="👤">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                        {deviceUsers.map((u, idx) => {
                            const uid = String(u.uid || u.userId || u.id || idx);
                            const mappedEmp = employeeMappings.find(emp => String(emp.biometricId) === uid);
                            return (
                                <div key={idx} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/30 text-sm border border-gray-100 dark:border-gray-700">
                                    <p className="font-mono font-bold text-gray-800 dark:text-gray-200">ID: {uid} <span className="font-normal text-xs text-gray-500">({u.name || "No device name"})</span></p>
                                    
                                    {mappedEmp ? (
                                        <div className="mt-2 text-xs">
                                            <p className="text-green-600 dark:text-green-400 font-medium">✓ Linked: {mappedEmp.firstName} {mappedEmp.lastName}</p>
                                            <div className="flex gap-2 mt-2">
                                                <Button size="sm" variant="flat" color="warning" onPress={() => { setLinkForm({ employeeId: mappedEmp._id, biometricId: uid }); onLinkOpen(); }}>Relink</Button>
                                                <Button size="sm" variant="flat" color="danger" onPress={() => handleUnlinkEmployee(mappedEmp._id)}>Unlink</Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="mt-2 text-xs">
                                            <p className="text-amber-600 dark:text-amber-400 font-medium">⚠ Unmapped</p>
                                            <Button size="sm" variant="flat" color="primary" className="mt-2" onPress={() => { setLinkForm({ employeeId: "", biometricId: uid }); onLinkOpen(); }}>Link to Employee</Button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </SectionCard>
            )}

            {/* Add Device Modal */}
            <Modal isOpen={isDeviceOpen} onClose={onDeviceClose} size="lg">
                <ModalContent>
                    <ModalHeader>Add Biometric Device</ModalHeader>
                    <ModalBody className="space-y-4">
                        <Input label="Device Name" value={deviceForm.name} onChange={(e) => setDeviceForm({ ...deviceForm, name: e.target.value })} isRequired placeholder="e.g., Main Entrance" />
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="IP Address" value={deviceForm.ip} onChange={(e) => setDeviceForm({ ...deviceForm, ip: e.target.value })} isRequired placeholder="192.168.10.4" />
                            <Input label="Port" type="number" value={String(deviceForm.port)} onChange={(e) => setDeviceForm({ ...deviceForm, port: parseInt(e.target.value) || 4370 })} />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Model" value={deviceForm.model} onChange={(e) => setDeviceForm({ ...deviceForm, model: e.target.value })} />
                            <Input label="Location" value={deviceForm.location} onChange={(e) => setDeviceForm({ ...deviceForm, location: e.target.value })} />
                        </div>
                        {testResult && (
                            <div className={cn("p-3 rounded-xl text-sm", testResult.success ? "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400" : "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400")}>
                                {testResult.success ? "✅ " : "❌ "}{testResult.message}
                                {testResult.info && <p className="text-xs mt-1">Users: {testResult.info.userCount}, Records: {testResult.info.attendanceCount}</p>}
                            </div>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onDeviceClose}>Cancel</Button>
                        <Button color="warning" variant="flat" isLoading={deviceLoading} onPress={handleTestConnection}>Test Connection</Button>
                        <Button color="primary" isLoading={deviceLoading} onPress={handleAddDevice}>Add Device</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Add Approver Modal */}
            <Modal isOpen={isApproverOpen} onClose={onApproverClose}>
                <ModalContent>
                    <ModalHeader>Add Approver</ModalHeader>
                    <ModalBody>
                        <Select label="Select Employee" selectedKeys={selectedApprover ? [selectedApprover] : []} onChange={(e) => setSelectedApprover(e.target.value)}>
                            {employees.filter(e => !e.isDeleted).sort((a, b) => {
                                const nameA = `${a.firstName || ""} ${a.lastName || ""}`.toLowerCase();
                                const nameB = `${b.firstName || ""} ${b.lastName || ""}`.toLowerCase();
                                return nameA.localeCompare(nameB);
                            }).map((emp) => (
                                <SelectItem key={emp._id} value={emp._id}>{emp.firstName} {emp.lastName} ({emp.email})</SelectItem>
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
                        <Select label="Select Employee" selectedKeys={linkForm.employeeId ? [linkForm.employeeId] : []} onChange={(e) => setLinkForm({ ...linkForm, employeeId: e.target.value })}>
                            {employees.filter(e => !e.isDeleted).sort((a, b) => {
                                const nameA = `${a.firstName || ""} ${a.lastName || ""}`.toLowerCase();
                                const nameB = `${b.firstName || ""} ${b.lastName || ""}`.toLowerCase();
                                return nameA.localeCompare(nameB);
                            }).map((emp) => (
                                <SelectItem key={emp._id} value={emp._id}>{emp.firstName} {emp.lastName} ({emp.email})</SelectItem>
                            ))}
                        </Select>
                        <Input label="Biometric Device User ID" value={linkForm.biometricId} onChange={(e) => setLinkForm({ ...linkForm, biometricId: e.target.value })} isRequired placeholder="Enter the user ID from the biometric device" />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onLinkClose}>Cancel</Button>
                        <Button color="primary" onPress={handleLinkEmployee}>Link</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
