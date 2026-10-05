"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { Spinner } from "@heroui/react";
import { cn } from "@/lib/utils";
import { addToast } from "@heroui/toast";
import { fmtIstTime, istDateKey, IST_TZ } from "../components/istTime";

/**
 * 🙋 My Attendance Page
 * Available to ALL roles — shows personal attendance with:
 * - Web Clock-In with GPS/IP/Browser fingerprint
 * - Month quick-select dropdown (last 6 months)
 * - Custom date range picker
 * - All Punches column showing each punch as a chip
 * - Summary cards
 * - Admin audit trail for web punches
 */

const StatusBadge = ({ status }) => {
    const colors = {
        present: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        late: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
        half_day: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
        absent: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
        on_leave: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
        short_leave: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400",
        regularised: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
        weekend: "bg-gray-100 text-gray-600 dark:bg-gray-700/30 dark:text-gray-400",
        holiday: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400",
        holiday_work: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400",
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

// Detect device type
const getDeviceInfo = () => {
    const ua = navigator.userAgent;
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isTablet = /iPad|Android(?!.*Mobile)/i.test(ua);
    
    let deviceType = 'Desktop';
    if (isTablet) deviceType = 'Tablet';
    else if (isMobile) deviceType = 'Mobile';

    // Browser
    let browser = 'Unknown';
    if (ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Chrome';
    else if (ua.includes('Firefox')) browser = 'Firefox';
    else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
    else if (ua.includes('Edg')) browser = 'Edge';

    // OS
    let os = 'Unknown';
    if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Mac')) os = 'macOS';
    else if (ua.includes('Linux')) os = 'Linux';
    else if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

    return { deviceType, browser, os, userAgent: ua };
};

// Try to get IP address via public API
const getPublicIP = async () => {
    try {
        const res = await fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(3000) });
        const data = await res.json();
        return data.ip || 'unknown';
    } catch {
        return 'unknown';
    }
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
    const [clockInLoading, setClockInLoading] = useState(false);
    const [clockInStatus, setClockInStatus] = useState(null); // { type: 'success'|'error', message }
    const [lastPunchInfo, setLastPunchInfo] = useState(null);

    // Computes date range
    const getDateRange = useCallback(() => {
        if (useCustomRange && customStart && customEnd) {
            return { start: new Date(customStart), end: new Date(customEnd) };
        }
        const [y, m] = selectedMonth.split("-").map(Number);
        const start = new Date(y, m - 1, 1);
        const end = new Date(y, m, 0, 23, 59, 59);
        const now = new Date();
        return { start, end: end > now ? now : end };
    }, [selectedMonth, customStart, customEnd, useCustomRange]);

    const role = String(user?.userRole || "").toLowerCase();
    const canResync = ["admin", "super", "super developer"].includes(role) || !!user?.isHrAccess;
    const [resyncing, setResyncing] = useState(null);
    const resyncDay = async (record) => {
        if (!user?.token) return;
        setResyncing(record._id);
        try {
            const res = await PostCall("biometric/resync-day", { employeeId: user._id, date: istDateKey(record.date) }, user.token, { suppressErrorToast: true, timeout: 120000 });
            addToast({ title: res?.data?.message || "Day resynced", color: res?.data?.cloud?.success === false ? "warning" : "success" });
            await fetchData();
        } catch (err) {
            addToast({ title: "Resync failed", description: err?.response?.data?.message || err?.message, color: "danger" });
        } finally {
            setResyncing(null);
        }
    };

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

    // ─────────────────────────────────────────
    // 🕐 WEB CLOCK-IN (Enhanced)
    // ─────────────────────────────────────────
    const handleWebClockIn = async () => {
        if (!navigator.geolocation) {
            setClockInStatus({ type: 'error', message: "Geolocation is not supported by your browser." });
            return;
        }

        setClockInLoading(true);
        setClockInStatus({ type: 'info', message: '📍 Acquiring location...' });

        // Get device info and IP in parallel with geolocation
        const deviceInfo = getDeviceInfo();
        const publicIPPromise = getPublicIP();

        const isMobileDevice = deviceInfo.deviceType === 'Mobile' || deviceInfo.deviceType === 'Tablet';

        // Configure geolocation options based on device
        const geoOptions = {
            enableHighAccuracy: true,  // Always use high accuracy (GPS on mobile, best available on desktop)
            timeout: isMobileDevice ? 15000 : 10000,  // More time for mobile GPS lock
            maximumAge: 0,  // Always fresh position
        };

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                try {
                    const { latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed } = position.coords;
                    const publicIP = await publicIPPromise;

                    // Build comprehensive payload
                    const payload = {
                        latitude,
                        longitude,
                        accuracy: Math.round(accuracy),
                        altitude: altitude || null,
                        altitudeAccuracy: altitudeAccuracy || null,
                        heading: heading || null,
                        speed: speed || null,
                        address: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
                        deviceType: deviceInfo.deviceType,
                        browser: deviceInfo.browser,
                        os: deviceInfo.os,
                        publicIP,
                        screenResolution: `${window.screen.width}x${window.screen.height}`,
                        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                        timestamp: new Date().toISOString(),
                    };

                    setClockInStatus({ type: 'info', message: `📍 Location acquired (±${Math.round(accuracy)}m). Recording punch...` });

                    const res = await PostCall("biometric/web-punch", payload, user.token);
                    if (res?.status === 201 || res?.data?.success) {
                        const now = new Date();
                        setClockInStatus({
                            type: 'success',
                            message: `✅ Punch recorded at ${now.toLocaleTimeString('en-IN', { timeZone: IST_TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' })} (±${Math.round(accuracy)}m accuracy)`
                        });
                        setLastPunchInfo({
                            time: now,
                            accuracy: Math.round(accuracy),
                            deviceType: deviceInfo.deviceType,
                            ip: publicIP,
                        });
                        fetchData(); // Reload attendance data
                    } else {
                        setClockInStatus({
                            type: 'error',
                            message: res?.data?.message || "Failed to record punch. Please try again."
                        });
                    }
                } catch (error) {
                    console.error("Web punch error:", error);
                    setClockInStatus({
                        type: 'error',
                        message: `Error: ${error.message || 'Failed to contact server'}`
                    });
                } finally {
                    setClockInLoading(false);
                }
            },
            (error) => {
                let msg = "Unknown location error";
                if (error.code === 1) msg = "Location access denied. Please allow location permission in your browser settings to use Web Clock-In.";
                if (error.code === 2) msg = "Location unavailable. Please ensure GPS is enabled (on mobile) or try again.";
                if (error.code === 3) msg = "Location request timed out. Please try again.";
                setClockInStatus({ type: 'error', message: `📍 ${msg}` });
                setClockInLoading(false);
            },
            geoOptions
        );
    };

    // Auto-dismiss status after 8 seconds for success
    useEffect(() => {
        if (clockInStatus?.type === 'success') {
            const timer = setTimeout(() => setClockInStatus(null), 8000);
            return () => clearTimeout(timer);
        }
    }, [clockInStatus]);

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
                    {/* Web Clock In Button */}
                    <button
                        onClick={handleWebClockIn}
                        disabled={clockInLoading}
                        className={cn(
                            "px-5 py-2.5 rounded-xl shadow-lg text-sm font-semibold transition-all transform hover:scale-[1.02] active:scale-95 flex items-center gap-2 disabled:opacity-50 disabled:pointer-events-none",
                            clockInLoading
                                ? "bg-gray-400 text-white shadow-gray-300/30"
                                : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-blue-500/30"
                        )}
                    >
                        {clockInLoading ? (
                            <>
                                <svg className="animate-spin w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                Acquiring Location...
                            </>
                        ) : (
                            <>
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                                    <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zM12.75 6a.75.75 0 00-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 000-1.5h-3.75V6z" clipRule="evenodd" />
                                </svg>
                                Web Clock-In
                            </>
                        )}
                    </button>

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

            {/* Clock-In Status Banner */}
            {clockInStatus && (
                <div className={cn(
                    "px-4 py-3 rounded-xl border flex items-center gap-3 text-sm font-medium animate-in slide-in-from-top-2 transition-all",
                    clockInStatus.type === 'success' && "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-400",
                    clockInStatus.type === 'error' && "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400",
                    clockInStatus.type === 'info' && "bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400",
                )}>
                    <span className="flex-1">{clockInStatus.message}</span>
                    <button onClick={() => setClockInStatus(null)} className="text-current opacity-60 hover:opacity-100">✕</button>
                </div>
            )}

            {/* Last Punch Info */}
            {lastPunchInfo && (
                <div className="px-4 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-700 dark:text-indigo-400 flex items-center gap-4 flex-wrap">
                    <span>🕐 Last punch: <strong>{lastPunchInfo.time.toLocaleTimeString('en-IN', { timeZone: IST_TZ })}</strong></span>
                    <span>📍 Accuracy: ±{lastPunchInfo.accuracy}m</span>
                    <span>📱 Device: {lastPunchInfo.deviceType}</span>
                    {lastPunchInfo.ip !== 'unknown' && <span>🌐 IP: {lastPunchInfo.ip}</span>}
                </div>
            )}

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
                                    <th className="text-center px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">Source</th>
                                </tr>
                            </thead>
                            <tbody>
                                {attendance.map((record) => {
                                    // Detect if any punch was via web
                                    const hasWebPunch = (record.punchLog || []).some(p => p.source === 'web');
                                    return (
                                        <tr key={record._id} className="border-t border-gray-100 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors">
                                            <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-200">
                                                {new Date(record.date).toLocaleDateString("en-IN", { timeZone: IST_TZ, day: "2-digit", month: "short", year: "numeric" })}
                                            </td>
                                            <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                                                {new Date(record.date).toLocaleDateString("en-US", { timeZone: IST_TZ, weekday: "short" })}
                                            </td>
                                            <td className="px-4 py-3 text-center font-mono text-green-600 dark:text-green-400">
                                                {fmtIstTime(record.firstPunch)}
                                            </td>
                                            <td className="px-4 py-3 text-center font-mono text-red-500 dark:text-red-400">
                                                {fmtIstTime(record.lastPunch)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex flex-wrap gap-1 justify-center">
                                                    {(record.punchLog || []).length > 0 ? (
                                                        (record.punchLog || []).map((punch, idx) => (
                                                            <span
                                                                key={idx}
                                                                className={cn(
                                                                    "inline-block px-2 py-0.5 rounded-full text-[10px] font-mono border",
                                                                    punch.source === 'web'
                                                                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 border-indigo-200 dark:border-indigo-700"
                                                                        : "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-700"
                                                                )}
                                                                title={punch.source === 'web' ? `Web punch (±${punch.location?.accuracy || '?'}m)` : 'Device punch'}
                                                            >
                                                                {punch.source === 'web' && '🌐 '}
                                                                {fmtIstTime(punch.time || punch)}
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
                                            <td className="px-4 py-3 text-center">
                                                {hasWebPunch ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-[10px] font-medium">
                                                        🌐 Web
                                                    </span>
                                                ) : record.totalPunches > 0 ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700/30 text-gray-600 dark:text-gray-400 text-[10px] font-medium">
                                                        📟 Device
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-400 text-[10px]">-</span>
                                                )}
                                                {canResync && (
                                                    <button
                                                        type="button"
                                                        title="Re-fetch this day's punches from the device / eSSL Cloud and recalculate"
                                                        disabled={resyncing === record._id}
                                                        onClick={() => resyncDay(record)}
                                                        className="ml-1.5 align-middle text-gray-400 hover:text-blue-600 disabled:animate-spin"
                                                    >
                                                        ↻
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {attendance.length === 0 && (
                                    <tr><td colSpan={9} className="px-4 py-12 text-center text-gray-400">No attendance records found for {useCustomRange ? "selected range" : currentMonthLabel}.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
