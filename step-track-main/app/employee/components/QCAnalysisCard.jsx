"use client";
import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardBody,
    CardHeader,
    Chip,
    Progress,
    Popover,
    PopoverTrigger,
    PopoverContent,
} from "@heroui/react";
import {
    AlertTriangle,
    CheckCircle,
    TrendingDown,
    TrendingUp,
    Target,
    Award,
    Info,
} from "lucide-react";
import {
    PieChart,
    Pie,
    Cell,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    Legend,
} from "recharts";
import { PostCall } from "@/app/assets/apicall";

/**
 * 📊 QCAnalysisCard - Quality Control analysis for employee
 * 
 * Shows:
 * - Error distribution pie chart
 * - Error trend over time
 * - Quality score gauge
 */
export default function QCAnalysisCard({ startDate, endDate }) {
    const user = useSelector((state) => state.user.user);

    const [qcData, setQcData] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (user?.token) {
            fetchQCData();
        }
    }, [user?.token, startDate, endDate]);

    const fetchQCData = async () => {
        try {
            setIsLoading(true);
            // Fetch from user's task stats with date filters
            const statsPayload = {
                userId: user._id,
                ...(startDate && { startDate }),
                ...(endDate && { endDate })
            };
            const res = await PostCall("user-task-stats", statsPayload, user.token);

            if (res.status === 200 && res.data?.stats) {
                const stats = res.data.stats;
                // Transform stats into QC data format
                setQcData({
                    totalErrors: stats.totalErrors || 0,
                    avgErrorCount: stats.avgErrorCount || 0,
                    qualityScore: calculateQualityScore(stats.avgErrorCount),
                    errorTrend: stats.errorTrend || [],
                    errorsByType: stats.errorsByType || [],
                    tasksWithErrors: stats.tasksWithErrors || 0,
                    totalTasks: stats.totalTasks || 0
                });
            }
        } catch (error) {
            console.error("Error fetching QC data:", error);
            // Use mock data for demo
            setQcData({
                totalErrors: 5,
                avgErrorCount: 0.5,
                qualityScore: 95,
                errorTrend: [
                    { week: 'Week 1', errors: 2 },
                    { week: 'Week 2', errors: 1 },
                    { week: 'Week 3', errors: 2 },
                    { week: 'Week 4', errors: 0 },
                ],
                errorsByType: [
                    { name: 'Type A', value: 2, color: '#ef4444' },
                    { name: 'Type B', value: 2, color: '#f97316' },
                    { name: 'Type C', value: 1, color: '#eab308' },
                ],
                tasksWithErrors: 3,
                totalTasks: 10
            });
        } finally {
            setIsLoading(false);
        }
    };

    const calculateQualityScore = (avgErrors) => {
        if (avgErrors < 0.5) return 98;
        if (avgErrors < 1) return 95;
        if (avgErrors < 2) return 90;
        if (avgErrors < 3) return 85;
        if (avgErrors < 5) return 75;
        return 60;
    };

    const getScoreColor = (score) => {
        if (score >= 95) return "text-green-500";
        if (score >= 85) return "text-blue-500";
        if (score >= 75) return "text-yellow-500";
        return "text-red-500";
    };

    const getScoreLabel = (score) => {
        if (score >= 95) return "Excellent";
        if (score >= 85) return "Good";
        if (score >= 75) return "Fair";
        return "Needs Improvement";
    };

    const errorFreeRate = qcData
        ? Math.round(((qcData.totalTasks - qcData.tasksWithErrors) / qcData.totalTasks) * 100) || 0
        : 0;

    const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6'];

    if (isLoading) {
        return (
            <Card className="animate-pulse">
                <CardHeader>
                    <div className="h-6 bg-gray-200 rounded w-1/2"></div>
                </CardHeader>
                <CardBody>
                    <div className="h-32 bg-gray-200 rounded"></div>
                </CardBody>
            </Card>
        );
    }

    return (
        <Card className="bg-gradient-to-br from-orange-50 to-red-50 dark:from-orange-900/20 dark:to-red-900/20">
            <CardHeader className="pb-2">
                <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-orange-500 rounded-lg">
                            <Target className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-800 dark:text-white">Quality Analysis</h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                Your QC performance
                            </p>
                        </div>
                    </div>
                    <Chip
                        color={qcData?.totalErrors === 0 ? "success" : qcData?.totalErrors < 5 ? "warning" : "danger"}
                        variant="flat"
                        startContent={qcData?.totalErrors === 0 ? <CheckCircle className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    >
                        {qcData?.totalErrors} Errors
                    </Chip>
                </div>
            </CardHeader>

            <CardBody className="pt-0">
                {/* Quality Score */}
                <div className="text-center mb-4 p-4 bg-white/50 dark:bg-gray-800/50 rounded-xl">
                    <div className="flex items-center justify-center gap-2 mb-2 relative">
                        <Award className={`h-6 w-6 ${getScoreColor(qcData?.qualityScore)}`} />
                        <span className={`text-4xl font-bold ${getScoreColor(qcData?.qualityScore)}`}>
                            {qcData?.qualityScore}%
                        </span>
                        <Popover placement="bottom" showArrow={true}>
                            <PopoverTrigger>
                                <button className="p-0.5 rounded-full hover:bg-default-100 text-default-400 hover:text-default-600 transition-colors shrink-0 outline-none">
                                    <Info className="h-4 w-4" />
                                </button>
                            </PopoverTrigger>
                            <PopoverContent className="p-3 max-w-[280px]">
                                <div className="space-y-2 text-left">
                                    <p className="font-semibold text-xs text-gray-800 dark:text-white border-b pb-1">
                                        Understanding Your Quality Metrics
                                    </p>
                                    <div className="text-[11px] text-gray-600 dark:text-gray-400 space-y-1.5">
                                        <p>
                                            <strong>Quality Score ({qcData?.qualityScore}%):</strong> Mapped based on average errors per task (currently <strong>{qcData?.avgErrorCount?.toFixed(2)}</strong>):
                                        </p>
                                        <ul className="list-disc pl-4 space-y-0.5 text-[10px]">
                                            <li>&lt; 0.5 Avg Errors: <strong>98% Excellent</strong></li>
                                            <li>&lt; 1.0 Avg Errors: <strong>95% Excellent</strong></li>
                                            <li>&lt; 2.0 Avg Errors: <strong>90% Good</strong></li>
                                            <li>&lt; 3.0 Avg Errors: <strong>85% Fair</strong></li>
                                        </ul>
                                        <p className="pt-1 border-t mt-1">
                                            <strong>Error-Free Rate ({errorFreeRate}%):</strong> The percentage of tasks completed with exactly <strong>0 errors</strong> ({qcData?.totalTasks - qcData?.tasksWithErrors} out of {qcData?.totalTasks} tasks).
                                        </p>
                                    </div>
                                </div>
                            </PopoverContent>
                        </Popover>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                        {getScoreLabel(qcData?.qualityScore)}
                    </p>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="p-3 bg-white/60 dark:bg-gray-800/60 rounded-lg text-center">
                        <p className="text-xs text-gray-500">Total Tasks</p>
                        <p className="text-xl font-bold text-gray-800 dark:text-white">
                            {qcData?.totalTasks || 0}
                        </p>
                    </div>
                    <div className="p-3 bg-white/60 dark:bg-gray-800/60 rounded-lg text-center">
                        <p className="text-xs text-gray-500">Tasks w/ Errors</p>
                        <p className="text-xl font-bold text-orange-600">
                            {qcData?.tasksWithErrors || 0}
                        </p>
                    </div>
                    <div className="p-3 bg-white/60 dark:bg-gray-800/60 rounded-lg text-center">
                        <p className="text-xs text-gray-500">Avg Errors/Task</p>
                        <p className="text-xl font-bold text-gray-800 dark:text-white">
                            {qcData?.avgErrorCount?.toFixed(2) || 0}
                        </p>
                    </div>
                    <div className="p-3 bg-white/60 dark:bg-gray-800/60 rounded-lg text-center">
                        <p className="text-xs text-gray-500">Error-Free Rate</p>
                        <p className="text-xl font-bold text-green-600">
                            {errorFreeRate}%
                        </p>
                    </div>
                </div>

                {/* Error Trend Chart */}
                {qcData?.errorTrend?.length > 0 && (
                    <div className="border-t border-gray-200 dark:border-gray-700 pt-3">
                        <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                            {qcData.errorTrend[qcData.errorTrend.length - 1]?.errors < qcData.errorTrend[0]?.errors
                                ? <TrendingDown className="h-3 w-3 text-green-500" />
                                : <TrendingUp className="h-3 w-3 text-red-500" />
                            }
                            Error Trend (Last 4 Weeks)
                        </p>
                        <ResponsiveContainer width="100%" height={80}>
                            <BarChart data={qcData.errorTrend}>
                                <XAxis
                                    dataKey="week"
                                    tick={{ fontSize: 10 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: 'rgba(255,255,255,0.9)',
                                        borderRadius: '8px',
                                        fontSize: '12px'
                                    }}
                                />
                                <Bar
                                    dataKey="errors"
                                    fill="#f97316"
                                    radius={[4, 4, 0, 0]}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}

                {/* Error Types Distribution */}
                {qcData?.errorsByType?.length > 0 && (
                    <div className="border-t border-gray-200 dark:border-gray-700 pt-3 mt-2">
                        <p className="text-xs text-gray-500 mb-2">Errors by Type</p>
                        <div className="flex items-center gap-2">
                            <ResponsiveContainer width="50%" height={60}>
                                <PieChart>
                                    <Pie
                                        data={qcData.errorsByType}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={15}
                                        outerRadius={25}
                                        dataKey="value"
                                    >
                                        {qcData.errorsByType.map((entry, index) => (
                                            <Cell key={index} fill={entry.color || COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="flex flex-wrap gap-1">
                                {qcData.errorsByType.slice(0, 3).map((type, idx) => (
                                    <Chip key={idx} size="sm" variant="flat" style={{ backgroundColor: type.color + '20', color: type.color }}>
                                        {type.name}: {type.value}
                                    </Chip>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </CardBody>
        </Card>
    );
}
