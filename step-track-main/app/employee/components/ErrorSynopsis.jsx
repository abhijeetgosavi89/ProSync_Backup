"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardBody,
    CardHeader,
    Button,
    Chip,
    Spinner,
    Progress,
    Select,
    SelectItem,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
} from "@heroui/react";
import {
    AlertTriangle,
    TrendingDown,
    TrendingUp,
    Clock,
    BarChart3,
    PieChart,
    Activity,
    AlertCircle,
    CheckCircle,
    Calendar,
    RefreshCw,
    Target,
    Shield,
    Eye,
    X,
} from "lucide-react";
import { GetCall } from "@/app/assets/apicall";
import { formatDistanceToNow, format } from "date-fns";

/**
 * ErrorSynopsis - Employee Error Analytics Dashboard
 * Features:
 * - Compact period selector (dropdown) on top right, defaults to month
 * - Summary stats cards with QC hours tracking
 * - QC Coverage chart with daily breakdown modal
 * - Error trend, category breakdown, frequent errors, recent errors
 */
const ErrorSynopsis = () => {
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [period, setPeriod] = useState("month");
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [showQcModal, setShowQcModal] = useState(false);

    const periodOptions = [
        { key: "day", label: "Today" },
        { key: "week", label: "This Week" },
        { key: "month", label: "This Month" },
        { key: "quarter", label: "This Quarter" },
        { key: "year", label: "This Year" },
    ];

    const fetchSynopsis = useCallback(async (selectedPeriod) => {
        if (!user?.token) return;

        try {
            setError(null);
            const res = await GetCall(
                `employee/error-synopsis?period=${selectedPeriod}`,
                {},
                user.token
            );

            if (res.data) {
                setData(res.data);
            } else {
                setError(res.message || "Failed to fetch error synopsis");
            }
        } catch (err) {
            console.error("Error fetching synopsis:", err);
            setError("Failed to load error data");
        }
    }, [user?.token]);

    useEffect(() => {
        const loadData = async () => {
            setLoading(true);
            await fetchSynopsis(period);
            setLoading(false);
        };
        loadData();
    }, [fetchSynopsis, period]);

    const handleRefresh = async () => {
        setRefreshing(true);
        await fetchSynopsis(period);
        setRefreshing(false);
    };

    // Get improvement color
    const getImprovementColor = (percent) => {
        if (percent > 0) return "text-green-500";
        if (percent < 0) return "text-red-500";
        return "text-gray-500";
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-96">
                <div className="text-center">
                    <Spinner size="lg" color="primary" />
                    <p className="mt-4 text-default-500">Loading your error analytics...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-96 text-center">
                <AlertCircle className="w-16 h-16 text-danger mb-4" />
                <h3 className="text-lg font-semibold mb-2">Unable to Load Data</h3>
                <p className="text-default-500 mb-4">{error}</p>
                <Button color="primary" onPress={handleRefresh}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Try Again
                </Button>
            </div>
        );
    }

    const summary = data?.summary || {};
    const categoryBreakdown = data?.categoryBreakdown || [];
    const frequentErrors = data?.frequentErrors || [];
    const trendData = data?.trendData || [];
    const qcHoursTrend = data?.qcHoursTrend || [];
    const qcHoursDaily = data?.qcHoursDaily || [];
    const recentErrors = data?.recentErrors || [];
    const maxTrendValue = Math.max(...trendData.map(t => t.count), 1);
    const maxTotalValue = Math.max(...qcHoursTrend.map(t => (t.regularHours || 0) + (t.qcHours || 0)), 1);

    return (
        <div className="space-y-6 p-4 lg:p-6 max-w-7xl mx-auto">
            {/* Header with compact period selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold flex items-center gap-3">
                        <div className="p-2 bg-gradient-to-br from-orange-500 to-red-600 rounded-xl text-white">
                            <BarChart3 className="w-6 h-6" />
                        </div>
                        Error Synopsis
                    </h1>
                    <p className="text-default-500 mt-1 text-sm">
                        Your error analytics and QC performance
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <Select
                        size="sm"
                        selectedKeys={[period]}
                        onSelectionChange={(keys) => setPeriod(Array.from(keys)[0])}
                        className="w-36"
                        aria-label="Select period"
                        classNames={{
                            trigger: "bg-content2 border-none shadow-sm",
                        }}
                    >
                        {periodOptions.map((opt) => (
                            <SelectItem key={opt.key}>{opt.label}</SelectItem>
                        ))}
                    </Select>
                    <Button
                        size="sm"
                        variant="flat"
                        isIconOnly
                        onPress={handleRefresh}
                        isLoading={refreshing}
                    >
                        {!refreshing && <RefreshCw className="w-4 h-4" />}
                    </Button>
                </div>
            </div>

            {/* Summary Stats - 5 Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {/* Total Errors */}
                <Card className="bg-gradient-to-br from-orange-500/10 to-red-500/10 border border-orange-500/20">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-default-500 uppercase tracking-wider">Total Errors</p>
                                <p className="text-3xl font-bold text-orange-600 mt-1">{summary.totalErrors || 0}</p>
                            </div>
                            <div className="p-3 bg-orange-500/20 rounded-xl">
                                <AlertTriangle className="w-6 h-6 text-orange-600" />
                            </div>
                        </div>
                        <div className={`flex items-center mt-2 text-xs ${getImprovementColor(summary.improvementPercent)}`}>
                            {summary.improvementPercent > 0 ? (
                                <TrendingDown className="w-3 h-3 mr-1" />
                            ) : summary.improvementPercent < 0 ? (
                                <TrendingUp className="w-3 h-3 mr-1" />
                            ) : null}
                            <span>
                                {summary.improvementPercent > 0 ? `${summary.improvementPercent}% less` :
                                    summary.improvementPercent < 0 ? `${Math.abs(summary.improvementPercent)}% more` :
                                        "Same"} vs prev
                            </span>
                        </div>
                    </CardBody>
                </Card>

                {/* Error Rate */}
                <Card className="bg-gradient-to-br from-blue-500/10 to-indigo-500/10 border border-blue-500/20">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-default-500 uppercase tracking-wider">Error Rate</p>
                                <p className="text-3xl font-bold text-blue-600 mt-1">{summary.errorRate || 0}</p>
                                <p className="text-xs text-default-400">per hour</p>
                            </div>
                            <div className="p-3 bg-blue-500/20 rounded-xl">
                                <Activity className="w-6 h-6 text-blue-600" />
                            </div>
                        </div>
                    </CardBody>
                </Card>

                {/* Drafting Hours */}
                <Card className="bg-gradient-to-br from-sky-500/10 to-blue-500/10 border border-sky-500/20">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-default-500 uppercase tracking-wider">Drafting Hours</p>
                                <p className="text-3xl font-bold text-sky-600 mt-1">{summary.totalHoursWorked || 0}h</p>
                                <p className="text-xs text-default-400">regular hours</p>
                            </div>
                            <div className="p-3 bg-sky-500/20 rounded-xl">
                                <Clock className="w-6 h-6 text-sky-600" />
                            </div>
                        </div>
                    </CardBody>
                </Card>

                {/* QC Hours - Clickable */}
                <Card
                    className="bg-gradient-to-br from-green-500/10 to-emerald-500/10 border border-green-500/20 cursor-pointer hover:shadow-lg transition-shadow"
                    isPressable
                    onPress={() => setShowQcModal(true)}
                >
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-default-500 uppercase tracking-wider">QC Hours</p>
                                <p className="text-3xl font-bold text-green-600 mt-1">{summary.totalQcHours || 0}</p>
                                <p className="text-xs text-default-400 flex items-center gap-1">
                                    <Eye className="w-3 h-3" /> Click for details
                                </p>
                            </div>
                            <div className="p-3 bg-green-500/20 rounded-xl">
                                <Shield className="w-6 h-6 text-green-600" />
                            </div>
                        </div>
                    </CardBody>
                </Card>

                {/* QC Coverage */}
                <Card className="bg-gradient-to-br from-purple-500/10 to-violet-500/10 border border-purple-500/20">
                    <CardBody className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-default-500 uppercase tracking-wider">QC Coverage</p>
                                <p className="text-3xl font-bold text-purple-600 mt-1">{summary.qcCoverage || 0}%</p>
                                <p className="text-xs text-default-400">of work hours</p>
                            </div>
                            <div className="p-3 bg-purple-500/20 rounded-xl">
                                <CheckCircle className="w-6 h-6 text-purple-600" />
                            </div>
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Error Trend */}
                <Card className="bg-content1 shadow-sm">
                    <CardHeader className="pb-2">
                        <h3 className="font-semibold flex items-center gap-2 text-sm">
                            <AlertTriangle className="w-4 h-4 text-orange-500" />
                            Error Trend
                        </h3>
                    </CardHeader>
                    <CardBody className="pt-0">
                        {trendData.length > 0 ? (
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                {trendData.map((item, idx) => (
                                    <div key={idx} className="flex items-center gap-2">
                                        <span className="text-xs text-default-500 w-12 shrink-0">{item.label}</span>
                                        <div className="flex-1 h-5 bg-default-100 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-gradient-to-r from-orange-500 to-red-500 rounded-full transition-all duration-500"
                                                style={{ width: `${(item.count / maxTrendValue) * 100}%` }}
                                            />
                                        </div>
                                        <span className="text-xs font-medium w-6 text-right">{item.count}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-6 text-default-400">
                                <BarChart3 className="w-10 h-10 mx-auto mb-2 opacity-30" />
                                <p className="text-sm">No error data</p>
                            </div>
                        )}
                    </CardBody>
                </Card>

                {/* Hours Trend */}
                <Card className="bg-content1 shadow-sm">
                    <CardHeader className="pb-2">
                        <div className="flex items-center justify-between w-full">
                            <h3 className="font-semibold flex items-center gap-2 text-sm">
                                <Clock className="w-4 h-4 text-green-500" />
                                Hours Trend
                            </h3>
                            <div className="flex items-center gap-3 text-[10px] text-default-500 font-medium">
                                <span className="flex items-center gap-1">
                                    <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                                    Drafting
                                </span>
                                <span className="flex items-center gap-1">
                                    <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                                    QC
                                </span>
                            </div>
                        </div>
                    </CardHeader>
                    <CardBody className="pt-0">
                        {qcHoursTrend.length > 0 ? (
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                {qcHoursTrend.map((item, idx) => {
                                    const drafting = item.regularHours || 0;
                                    const qc = item.qcHours || 0;
                                    const total = drafting + qc;
                                    const draftingPercent = (drafting / maxTotalValue) * 100;
                                    const qcPercent = (qc / maxTotalValue) * 100;

                                    return (
                                        <div key={idx} className="flex items-center gap-2">
                                            <span className="text-xs text-default-500 w-16 shrink-0">{item.label}</span>
                                            <div className="flex-1 h-5 bg-default-100 rounded-full overflow-hidden flex">
                                                {drafting > 0 && (
                                                    <div
                                                        className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-500"
                                                        style={{ width: `${draftingPercent}%` }}
                                                        title={`Drafting: ${drafting}h`}
                                                    />
                                                )}
                                                {qc > 0 && (
                                                    <div
                                                        className="h-full bg-gradient-to-r from-green-500 to-emerald-500 transition-all duration-500"
                                                        style={{ width: `${qcPercent}%` }}
                                                        title={`QC: ${qc}h`}
                                                    />
                                                )}
                                            </div>
                                            <span className="text-xs font-semibold text-right shrink-0">
                                                {drafting}h + {qc}h = {total}h
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="text-center py-6 text-default-400">
                                <Clock className="w-10 h-10 mx-auto mb-2 opacity-30" />
                                <p className="text-sm">No hours data</p>
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>

            {/* Category Breakdown & Frequent Errors */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Category Breakdown */}
                <Card className="bg-content1 shadow-sm">
                    <CardHeader className="pb-2">
                        <h3 className="font-semibold flex items-center gap-2 text-sm">
                            <PieChart className="w-4 h-4" />
                            Error Categories
                        </h3>
                    </CardHeader>
                    <CardBody className="pt-0">
                        {categoryBreakdown.length > 0 ? (
                            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                                {categoryBreakdown.map((cat, idx) => (
                                    <div key={idx} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <div className="flex items-center gap-2">
                                                <div
                                                    className="w-2.5 h-2.5 rounded-full"
                                                    style={{ backgroundColor: cat.color }}
                                                />
                                                <span className="font-medium truncate max-w-[220px]">{cat.errorTypeId}</span>
                                            </div>
                                            <span className="text-default-400">
                                                {cat.count} ({cat.percentage}%)
                                            </span>
                                        </div>
                                        <Progress
                                            value={cat.percentage}
                                            size="sm"
                                            classNames={{
                                                indicator: "bg-gradient-to-r",
                                            }}
                                            style={{
                                                "--tw-gradient-from": cat.color,
                                                "--tw-gradient-to": cat.color + "80",
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-6 text-default-400">
                                <CheckCircle className="w-10 h-10 mx-auto mb-2 opacity-30 text-green-500" />
                                <p className="text-sm text-green-600">No errors! 🎉</p>
                            </div>
                        )}
                    </CardBody>
                </Card>

                {/* Most Frequent Errors */}
                <Card className="bg-content1 shadow-sm">
                    <CardHeader className="pb-2">
                        <h3 className="font-semibold flex items-center gap-2 text-sm">
                            <Target className="w-4 h-4" />
                            Top Errors
                            <Chip size="sm" variant="flat" color="warning">Top 5</Chip>
                        </h3>
                    </CardHeader>
                    <CardBody className="pt-0">
                        {frequentErrors.length > 0 ? (
                            <div className="space-y-2">
                                {frequentErrors.map((err, idx) => (
                                    <div
                                        key={idx}
                                        className="flex items-center gap-2 p-2 bg-default-50 rounded-lg border border-default-100"
                                    >
                                        <div className="flex items-center justify-center w-6 h-6 rounded-full bg-orange-100 dark:bg-orange-900/30 text-orange-600 font-bold text-xs">
                                            {idx + 1}
                                        </div>
                                        <span
                                            className="px-1.5 py-0.5 rounded text-[10px] font-medium text-white"
                                            style={{ backgroundColor: err.color }}
                                        >
                                            {err.errorTypeId}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs text-default-500 truncate">{err.name}</p>
                                        </div>
                                        <span className="text-sm font-bold text-orange-600">{err.count}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-6 text-default-400">
                                <CheckCircle className="w-10 h-10 mx-auto mb-2 opacity-30 text-green-500" />
                                <p className="text-sm text-green-600">No errors! 🎉</p>
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>

            {/* Recent Errors */}
            <Card className="bg-content1 shadow-sm">
                <CardHeader className="pb-2">
                    <h3 className="font-semibold flex items-center gap-2 text-sm">
                        <Clock className="w-4 h-4" />
                        Recent Errors
                    </h3>
                </CardHeader>
                <CardBody className="pt-0">
                    {recentErrors.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                            {recentErrors.map((err, idx) => (
                                <div
                                    key={idx}
                                    className={`p-2 rounded-lg border text-xs ${err.rectified
                                            ? "bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800"
                                            : "bg-default-50 border-default-100"
                                        }`}
                                >
                                    <div className="flex items-center gap-2 mb-1">
                                        <span
                                            className="px-1.5 py-0.5 rounded text-[10px] font-medium text-white"
                                            style={{ backgroundColor: err.errorColor }}
                                        >
                                            {err.errorTypeId}
                                        </span>
                                        {err.rectified && (
                                            <Chip size="sm" color="success" variant="flat" className="h-4 text-[10px]">
                                                Fixed
                                            </Chip>
                                        )}
                                        <span className="text-default-400 ml-auto text-[10px]">
                                            {err.addedAt
                                                ? formatDistanceToNow(new Date(err.addedAt), { addSuffix: true })
                                                : "—"
                                            }
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 mt-1">
                                        <p className="text-default-700 font-medium truncate flex-1">{err.projectName}</p>
                                        {err.projectNumber && (
                                            <span className="text-[10px] bg-default-100 dark:bg-default-200/50 dark:text-default-600 text-default-500 px-1.5 py-0.5 rounded font-mono shrink-0">
                                                {err.projectNumber}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-6 text-default-400">
                            <CheckCircle className="w-10 h-10 mx-auto mb-2 opacity-30 text-green-500" />
                            <p className="text-sm text-green-600">No recent errors! 🎉</p>
                        </div>
                    )}
                </CardBody>
            </Card>

            {/* Insight Panel */}
            {summary.totalErrors === 0 && (
                <Card className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20">
                    <CardBody className="p-4 text-center">
                        <p className="text-lg">🎉 ✨ 🏆</p>
                        <h3 className="text-lg font-bold text-green-600">Perfect Record!</h3>
                        <p className="text-sm text-default-600">No errors this period. Keep it up!</p>
                    </CardBody>
                </Card>
            )}

            {/* QC Hours Daily Modal */}
            <Modal isOpen={showQcModal} onClose={() => setShowQcModal(false)} size="2xl">
                <ModalContent>
                    <ModalHeader className="flex items-center gap-2">
                        <Shield className="w-5 h-5 text-green-600" />
                        QC Hours Daily Breakdown
                    </ModalHeader>
                    <ModalBody className="pb-6">
                        {qcHoursDaily.length > 0 ? (
                            <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                                <div className="grid grid-cols-3 text-xs font-medium text-default-500 pb-2 border-b">
                                    <span>Date</span>
                                    <span className="text-center">Regular Hours</span>
                                    <span className="text-right">QC Hours</span>
                                </div>
                                {qcHoursDaily.slice().reverse().map((day, idx) => (
                                    <div key={idx} className="grid grid-cols-3 items-center py-2 border-b border-default-50">
                                        <span className="text-sm font-medium">
                                            {format(new Date(day.date), "MMM d, yyyy")}
                                        </span>
                                        <div className="flex justify-center">
                                            <Chip size="sm" variant="flat" color="primary">
                                                {day.regularHours}h
                                            </Chip>
                                        </div>
                                        <div className="flex justify-end">
                                            <Chip size="sm" variant="flat" color="success">
                                                {day.qcHours}h QC
                                            </Chip>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 text-default-400">
                                <Shield className="w-12 h-12 mx-auto mb-2 opacity-30" />
                                <p>No QC hours logged for this period</p>
                            </div>
                        )}

                        {/* Summary */}
                        {qcHoursDaily.length > 0 && (
                            <div className="mt-4 p-4 bg-default-50 rounded-lg">
                                <div className="grid grid-cols-3 gap-4 text-center">
                                    <div>
                                        <p className="text-2xl font-bold text-primary">{summary.totalHoursWorked || 0}h</p>
                                        <p className="text-xs text-default-500">Total Hours</p>
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold text-green-600">{summary.totalQcHours || 0}h</p>
                                        <p className="text-xs text-default-500">QC Hours</p>
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold text-purple-600">{summary.qcCoverage || 0}%</p>
                                        <p className="text-xs text-default-500">Coverage</p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </ModalBody>
                </ModalContent>
            </Modal>
        </div>
    );
};

export default ErrorSynopsis;
