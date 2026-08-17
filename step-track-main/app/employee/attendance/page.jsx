"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Button, Spinner, Tabs, Tab, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Textarea, Input, Select, SelectItem, useDisclosure } from "@heroui/react";
import { cn } from "@/lib/utils";

/**
 * 🙋 Employee Attendance Page
 * Self-service attendance view for employees:
 * - Monthly attendance with first/last punch, worked hours
 * - Summary stats (present, absent, late, attendance %)
 * - Raise regularisation requests
 * - Track request status
 */

const StatusBadge = ({ status }) => {
    const colors = {
        present: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        late: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
        half_day: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
        absent: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
        regularised: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
        weekend: "bg-gray-100 text-gray-600 dark:bg-gray-700/30 dark:text-gray-400",
        pending: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
        approved: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        rejected: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
    };
    return (
        <span className={cn("px-2.5 py-1 rounded-full text-xs font-semibold capitalize", colors[status] || "bg-gray-100 text-gray-600")}>
            {status?.replace(/_/g, " ") || "—"}
        </span>
    );
};

export default function EmployeeAttendance() {
    const user = useSelector((state) => state.user.user);

    const [attendance, setAttendance] = useState([]);
    const [summary, setSummary] = useState(null);
    const [regularisations, setRegularisations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("monthly");

    // Reg modal
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [regForm, setRegForm] = useState({ date: "", reason: "", type: "missing_punch", requestedCheckIn: "", requestedCheckOut: "" });
    const [regLoading, setRegLoading] = useState(false);

    const fetchAttendance = useCallback(async () => {
        if (!user?.token) return;
        try {
            const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
            const [attRes, sumRes, regRes] = await Promise.all([
                GetCall(`attendance/my?startDate=${startOfMonth}`, null, user.token),
                GetCall(`attendance/my/summary?startDate=${startOfMonth}`, null, user.token),
                GetCall("attendance/regularisation/my", null, user.token),
            ]);
            if (attRes?.data?.success) setAttendance(attRes.data.records);
            if (sumRes?.data?.success) setSummary(sumRes.data.summary);
            if (regRes?.data?.success) setRegularisations(regRes.data.requests);
        } catch (err) { console.error("Fetch error:", err); }
    }, [user?.token]);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            await fetchAttendance();
            setLoading(false);
        };
        if (user?.token) load();
    }, [user?.token]);

    const handleRaiseRequest = async () => {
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
                onClose();
                setRegForm({ date: "", reason: "", type: "missing_punch", requestedCheckIn: "", requestedCheckOut: "" });
                fetchAttendance();
            }
        } catch (err) { console.error("Reg error:", err); }
        setRegLoading(false);
    };

    if (loading) {
        return <div className="min-h-screen flex items-center justify-center"><Spinner size="lg" label="Loading..." /></div>;
    }

    return (
        <div className="p-6 space-y-6 max-w-[1200px] mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">🙋 My Attendance</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">View your attendance and punch history</p>
                </div>
                <Button color="secondary" variant="flat" onPress={onOpen}>✋ Raise Regularisation</Button>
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

            {/* Tabs */}
            <Tabs selectedKey={activeTab} onSelectionChange={setActiveTab} variant="underlined" classNames={{ tabList: "gap-4" }}>
                <Tab key="monthly" title="📅 Monthly View">
                    <div className="mt-4 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-gray-50 dark:bg-gray-800/80">
                                        <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Date</th>
                                        <th className="text-left px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Day</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">In</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Out</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Worked</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Status</th>
                                        <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Punches</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {attendance.map((r) => (
                                        <tr key={r._id} className="border-t border-gray-100 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                                            <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-200">{new Date(r.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</td>
                                            <td className="px-4 py-3 text-gray-500">{new Date(r.date).toLocaleDateString("en-US", { weekday: "short" })}</td>
                                            <td className="px-4 py-3 text-center font-mono">{r.firstPunch ? new Date(r.firstPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}</td>
                                            <td className="px-4 py-3 text-center font-mono">{r.lastPunch ? new Date(r.lastPunch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}</td>
                                            <td className="px-4 py-3 text-center font-semibold">{r.workedDisplay || "0h 0m"}</td>
                                            <td className="px-4 py-3 text-center"><StatusBadge status={r.status} /></td>
                                            <td className="px-4 py-3 text-center text-gray-500">{r.totalPunches || 0}</td>
                                        </tr>
                                    ))}
                                    {attendance.length === 0 && (
                                        <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-400">No attendance records this month</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </Tab>

                <Tab key="requests" title={`📝 My Requests (${regularisations.length})`}>
                    <div className="mt-4 space-y-3">
                        {regularisations.length === 0 && <div className="text-center py-12 text-gray-400">No regularisation requests</div>}
                        {regularisations.map((req) => (
                            <div key={req._id} className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 bg-white dark:bg-gray-800/60">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="font-medium text-gray-800 dark:text-gray-200">
                                            {new Date(req.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                                            <span className="text-xs text-gray-400 ml-2">{req.type?.replace(/_/g, " ")}</span>
                                        </p>
                                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{req.reason}</p>
                                        {req.rejectionReason && <p className="text-xs text-red-500 mt-1">Rejection: {req.rejectionReason}</p>}
                                        <p className="text-xs text-gray-400 mt-2">Approver: {req.approverId?.firstName} {req.approverId?.lastName}</p>
                                    </div>
                                    <StatusBadge status={req.status} />
                                </div>
                            </div>
                        ))}
                    </div>
                </Tab>
            </Tabs>

            {/* Modal */}
            <Modal isOpen={isOpen} onClose={onClose} size="lg">
                <ModalContent>
                    <ModalHeader>Raise Regularisation Request</ModalHeader>
                    <ModalBody className="space-y-4">
                        <Input type="date" label="Date" value={regForm.date} onChange={(e) => setRegForm({ ...regForm, date: e.target.value })} isRequired />
                        <Select label="Type" selectedKeys={[regForm.type]} onChange={(e) => setRegForm({ ...regForm, type: e.target.value })}>
                            <SelectItem key="missing_punch">Missing Punch</SelectItem>
                            <SelectItem key="wrong_time">Wrong Time</SelectItem>
                            <SelectItem key="forgot_punch">Forgot to Punch</SelectItem>
                            <SelectItem key="device_error">Device Error</SelectItem>
                            <SelectItem key="work_from_home">Work From Home</SelectItem>
                            <SelectItem key="other">Other</SelectItem>
                        </Select>
                        <div className="grid grid-cols-2 gap-4">
                            <Input type="time" label="Check-in" value={regForm.requestedCheckIn} onChange={(e) => setRegForm({ ...regForm, requestedCheckIn: e.target.value })} />
                            <Input type="time" label="Check-out" value={regForm.requestedCheckOut} onChange={(e) => setRegForm({ ...regForm, requestedCheckOut: e.target.value })} />
                        </div>
                        <Textarea label="Reason" value={regForm.reason} onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })} isRequired minRows={3} />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="flat" onPress={onClose}>Cancel</Button>
                        <Button color="primary" isLoading={regLoading} onPress={handleRaiseRequest}>Submit</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
