"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardBody,
    CardHeader,
    Button,
    Chip,
    Progress,
    Tooltip,
} from "@heroui/react";
import {
    Clock,
    Play,
    Pause,
    Coffee,
    LogIn,
    LogOut,
    Timer,
    TrendingUp,
    AlertCircle,
} from "lucide-react";
import moment from "moment";
import { GetCall, PostCall } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";

/**
 * ⏰ ClockInSection - Office hours tracking (separate from task hours)
 * 
 * Features:
 * - Clock in/out buttons
 * - Real-time elapsed time display
 * - Today's total hours
 * - Weekly summary mini-chart
 */
export default function ClockInSection() {
    const user = useSelector((state) => state.user.user);

    const [clockStatus, setClockStatus] = useState({
        isClockedIn: false,
        clockInTime: null,
        todayTotalMinutes: 0,
        formattedHours: "0h 0m"
    });
    const [weeklySummary, setWeeklySummary] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);

    // Fetch clock status on mount
    useEffect(() => {
        if (user?.token) {
            fetchClockStatus();
            fetchWeeklySummary();
        }
    }, [user?.token]);

    // Timer for elapsed time when clocked in
    useEffect(() => {
        let interval;
        if (clockStatus.isClockedIn && clockStatus.clockInTime) {
            const clockInDate = new Date(clockStatus.clockInTime);
            interval = setInterval(() => {
                const now = new Date();
                const diffSeconds = Math.floor((now.getTime() - clockInDate.getTime()) / 1000);
                setElapsedSeconds(diffSeconds);
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [clockStatus.isClockedIn, clockStatus.clockInTime]);

    const fetchClockStatus = async () => {
        try {
            const res = await GetCall("timesheet/status", {}, user.token);
            if (res.status === 200 && res.data?.data) {
                setClockStatus(res.data.data);
            }
        } catch (error) {
            console.error("Error fetching clock status:", error);
        }
    };

    const fetchWeeklySummary = async () => {
        try {
            const res = await GetCall("timesheet/weekly-summary", {}, user.token);
            if (res.status === 200 && res.data?.data) {
                setWeeklySummary(res.data.data);
            }
        } catch (error) {
            console.error("Error fetching weekly summary:", error);
        }
    };

    const handleClockIn = async () => {
        try {
            setIsLoading(true);
            const res = await PostCall("timesheet/clock-in", {}, user.token);
            if (res.status === 200) {
                addToast({
                    title: "Clocked In! 🎉",
                    description: "Your office hours are now being tracked.",
                    color: "success"
                });
                fetchClockStatus();
            }
        } catch (error) {
            addToast({
                title: "Clock In Failed",
                description: error.response?.data?.message || "Please try again.",
                color: "danger"
            });
        } finally {
            setIsLoading(false);
        }
    };

    const handleClockOut = async () => {
        try {
            setIsLoading(true);
            const res = await PostCall("timesheet/clock-out", {}, user.token);
            if (res.status === 200) {
                addToast({
                    title: "Clocked Out! 👋",
                    description: `Session completed. Total today: ${clockStatus.formattedHours}`,
                    color: "success"
                });
                fetchClockStatus();
                fetchWeeklySummary();
            }
        } catch (error) {
            addToast({
                title: "Clock Out Failed",
                description: error.response?.data?.message || "Please try again.",
                color: "danger"
            });
        } finally {
            setIsLoading(false);
        }
    };

    // Format elapsed seconds to HH:MM:SS
    const formatElapsedTime = (seconds) => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    // Calculate progress towards 8 hours (480 minutes)
    const dailyProgress = Math.min(100, (clockStatus.todayTotalMinutes / 480) * 100);

    return (
        <Card className="bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 shadow-lg">
            <CardHeader className="pb-2">
                <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-indigo-500 rounded-lg">
                            <Clock className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-800 dark:text-white">Office Hours</h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {moment().format('dddd, MMMM Do')}
                            </p>
                        </div>
                    </div>
                    <Chip
                        color={clockStatus.isClockedIn ? "success" : "default"}
                        variant="flat"
                        startContent={clockStatus.isClockedIn ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    >
                        {clockStatus.isClockedIn ? "Active" : "Inactive"}
                    </Chip>
                </div>
            </CardHeader>

            <CardBody className="pt-0">
                {/* Timer Display */}
                {clockStatus.isClockedIn && (
                    <div className="text-center mb-4 p-4 bg-white/50 dark:bg-gray-800/50 rounded-xl">
                        <p className="text-xs text-gray-500 mb-1">Current Session</p>
                        <div className="text-4xl font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {formatElapsedTime(elapsedSeconds)}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                            Started at {moment(clockStatus.clockInTime).format('h:mm A')}
                        </p>
                    </div>
                )}

                {/* Clock In/Out Button */}
                <div className="flex justify-center mb-4">
                    {!clockStatus.isClockedIn ? (
                        <Button
                            size="lg"
                            color="success"
                            variant="shadow"
                            className="w-full max-w-xs font-bold"
                            startContent={<LogIn className="h-5 w-5" />}
                            isLoading={isLoading}
                            onPress={handleClockIn}
                        >
                            Clock In
                        </Button>
                    ) : (
                        <Button
                            size="lg"
                            color="danger"
                            variant="shadow"
                            className="w-full max-w-xs font-bold"
                            startContent={<LogOut className="h-5 w-5" />}
                            isLoading={isLoading}
                            onPress={handleClockOut}
                        >
                            Clock Out
                        </Button>
                    )}
                </div>

                {/* Today's Progress */}
                <div className="space-y-2 mb-4">
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">Today's Hours</span>
                        <span className="font-semibold">{clockStatus.formattedHours} / 8h</span>
                    </div>
                    <Progress
                        value={dailyProgress}
                        color={dailyProgress >= 100 ? "success" : dailyProgress >= 75 ? "primary" : "warning"}
                        size="sm"
                        aria-label="Today's work hours progress"
                    />
                </div>

                {/* Weekly Mini Summary */}
                {weeklySummary && (
                    <div className="border-t border-gray-200 dark:border-gray-700 pt-3">
                        <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                            <Timer className="h-3 w-3" />
                            This Week
                        </p>
                        <div className="flex justify-between items-end h-12 gap-1">
                            {weeklySummary.days?.filter(d => d.dayName !== 'Saturday' && d.dayName !== 'Sunday').map((day, idx) => {
                                const height = Math.max(4, (day.totalMinutes / 480) * 100);
                                const isToday = moment(day.date).isSame(moment(), 'day');
                                return (
                                    <Tooltip key={idx} content={`${day.dayName}: ${day.formattedHours}`}>
                                        <div className="flex flex-col items-center flex-1">
                                            <div
                                                className={`w-full rounded-t transition-all ${isToday
                                                    ? 'bg-indigo-500'
                                                    : day.status === 'Present'
                                                        ? 'bg-green-400'
                                                        : day.status === 'Absent'
                                                            ? 'bg-red-300'
                                                            : 'bg-gray-300'
                                                    }`}
                                                style={{ height: `${height}%` }}
                                            />
                                            <span className={`text-[10px] mt-1 ${isToday ? 'font-bold' : ''}`}>
                                                {day.dayName.substring(0, 1)}
                                            </span>
                                        </div>
                                    </Tooltip>
                                );
                            })}
                        </div>
                        <div className="flex justify-between text-xs mt-2 text-gray-500">
                            <span>{weeklySummary.formattedTotal}</span>
                            <span>Target: 40h</span>
                        </div>
                    </div>
                )}
            </CardBody>
        </Card>
    );
}
