"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Button, Spinner, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Textarea, Input, Select, SelectItem, useDisclosure } from "@heroui/react";
import { cn } from "@/lib/utils";

/**
 * 📝 My Requests Page
 * Available to ALL roles — manage regularisation requests:
 * - View submitted requests with status
 * - Raise new regularisation requests
 */

const StatusBadge = ({ status }) => {
    const colors = {
        pending: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
        approved: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        rejected: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
        present: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        regularised: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
    };
    return (
        <span className={cn("px-2.5 py-1 rounded-full text-xs font-semibold capitalize", colors[status] || "bg-gray-100 text-gray-600")}>
            {status?.replace(/_/g, " ") || "—"}
        </span>
    );
};

export default function MyRequestsPage() {
    const user = useSelector((state) => state.user.user);

    const [regularisations, setRegularisations] = useState([]);
    const [loading, setLoading] = useState(true);

    // Modal
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [regForm, setRegForm] = useState({ date: "", reason: "", type: "missing_punch", requestedCheckIn: "", requestedCheckOut: "" });
    const [regLoading, setRegLoading] = useState(false);

    const fetchRequests = useCallback(async () => {
        if (!user?.token) return;
        setLoading(true);
        try {
            const res = await GetCall("attendance/regularisation/my", null, user.token);
            if (res?.data?.success) setRegularisations(res.data.requests || []);
        } catch (err) { console.error("Requests fetch error:", err); }
        setLoading(false);
    }, [user?.token]);

    useEffect(() => { if (user?.token) fetchRequests(); }, [user?.token]);

    const handleSubmit = async () => {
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
                fetchRequests();
            }
        } catch (err) { console.error("Submit error:", err); }
        setRegLoading(false);
    };

    // Auto-Suggestion logic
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
                        // Suggest check-out based on 9h shift (naive pattern check)
                        const checkIn = new Date(record.firstPunch);
                        const suggestedOut = new Date(checkIn.getTime() + 9 * 60 * 60 * 1000); // +9 hours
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

    if (loading) {
        return <div className="min-h-screen flex items-center justify-center"><Spinner size="lg" label="Loading requests..." /></div>;
    }

    const pendingCount = regularisations.filter(r => r.status === "pending").length;
    const approvedCount = regularisations.filter(r => r.status === "approved").length;
    const rejectedCount = regularisations.filter(r => r.status === "rejected").length;

    return (
        <div className="p-6 space-y-6 max-w-[1200px] mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">📝 My Requests</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage your attendance regularisation requests</p>
                </div>
                <Button color="primary" variant="flat" onPress={onOpen}>✋ Raise Request</Button>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-3 gap-3 max-w-md">
                <div className="rounded-xl border border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-900/20 p-3 text-center">
                    <p className="text-xs text-yellow-600 dark:text-yellow-400">Pending</p>
                    <p className="text-2xl font-bold text-yellow-700 dark:text-yellow-300">{pendingCount}</p>
                </div>
                <div className="rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-3 text-center">
                    <p className="text-xs text-green-600 dark:text-green-400">Approved</p>
                    <p className="text-2xl font-bold text-green-700 dark:text-green-300">{approvedCount}</p>
                </div>
                <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-3 text-center">
                    <p className="text-xs text-red-600 dark:text-red-400">Rejected</p>
                    <p className="text-2xl font-bold text-red-700 dark:text-red-300">{rejectedCount}</p>
                </div>
            </div>

            {/* Request List */}
            <div className="space-y-3">
                {regularisations.length === 0 && (
                    <div className="text-center py-16 text-gray-400 rounded-2xl border border-dashed border-gray-300 dark:border-gray-600">
                        <p className="text-4xl mb-2">📭</p>
                        <p>No regularisation requests raised yet</p>
                        <Button size="sm" color="primary" variant="flat" className="mt-3" onPress={onOpen}>Raise your first request</Button>
                    </div>
                )}
                {regularisations.map((req) => (
                    <div key={req._id} className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 bg-white dark:bg-gray-800/60 hover:shadow-sm transition-shadow">
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                    <p className="font-semibold text-gray-800 dark:text-gray-200">
                                        {new Date(req.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                                    </p>
                                    <span className="text-xs text-gray-400 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700">
                                        {req.type?.replace(/_/g, " ")}
                                    </span>
                                </div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">{req.reason}</p>
                                {req.requestedCheckIn || req.requestedCheckOut ? (
                                    <p className="text-xs font-mono text-gray-500 mt-1">
                                        [ {req.requestedCheckIn ? `In: ${new Date(req.requestedCheckIn).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}
                                        {req.requestedCheckIn && req.requestedCheckOut ? " | " : ""}
                                        {req.requestedCheckOut ? `Out: ${new Date(req.requestedCheckOut).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""} ]
                                    </p>
                                ) : null}
                                {req.rejectionReason && (
                                    <p className="text-xs text-red-500 mt-1">❌ Rejection: {req.rejectionReason}</p>
                                )}
                                <p className="text-xs text-gray-400 mt-2">
                                    Approver: {req.approverId?.firstName} {req.approverId?.lastName}
                                    {req.approvedAt && ` · ${new Date(req.approvedAt).toLocaleDateString("en-IN")}`}
                                </p>
                            </div>
                            <StatusBadge status={req.status} />
                        </div>
                    </div>
                ))}
            </div>

            {/* Modal */}
            <Modal isOpen={isOpen} onClose={onClose} size="lg">
                <ModalContent>
                    <ModalHeader>Raise Regularisation Request</ModalHeader>
                    <ModalBody className="space-y-4">
                        <Input type="date" label="Date" value={regForm.date} onChange={(e) => setRegForm({ ...regForm, date: e.target.value })} isRequired />
                        
                        {suggestion && (
                            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-blue-800 dark:text-blue-300 font-medium">💡 Auto-Suggestion</p>
                                    <p className="text-xs text-blue-600 dark:text-blue-400">Missing punch-out detected. Suggest checking out at {suggestion.suggestedCheckOut} based on your {suggestion.checkIn} check-in.</p>
                                </div>
                                <Button size="sm" color="primary" variant="flat" onPress={handleApplySuggestion}>Apply</Button>
                            </div>
                        )}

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
                        <Button color="primary" isLoading={regLoading} onPress={handleSubmit}>Submit</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
