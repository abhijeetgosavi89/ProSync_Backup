"use client";

import React, { useState, useEffect } from "react";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PostCall } from "@/app/assets/apicall";
import { addToast } from "@heroui/toast";
import {
    Activity,
    Clock,
    TrendingUp,
    Zap,
    Trophy,
    Calendar,
    Search,
    Loader2
} from "lucide-react";
import { Input } from "@/components/ui/input";
import moment from "moment";

export default function HoursEfficiencyDashboard() {
    const [loading, setLoading] = useState(false);
    const [reportData, setReportData] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [dateRange, setDateRange] = useState({
        startDate: moment().startOf('month').format('YYYY-MM-DD'),
        endDate: moment().endOf('month').format('YYYY-MM-DD'),
    });

    const fetchEfficiencyData = async () => {
        setLoading(true);
        try {
            const res = await PostCall("/api/reports/productivity", {
                startDate: dateRange.startDate,
                endDate: dateRange.endDate
            });
            if (res?.data?.success) {
                setReportData(res.data.data);
            } else {
                addToast({ title: "Failed to fetch report", type: "error" });
            }
        } catch (error) {
            console.error("Efficiency fetch error:", error);
            addToast({ title: "Error fetching data", type: "error" });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchEfficiencyData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dateRange]);

    const employees = reportData?.employees || [];
    const summary = reportData?.summary || {};

    const filteredEmployees = employees.filter(emp =>
        emp.employeeName.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
                <div>
                    <h2 className="text-lg font-bold flex items-center gap-2">
                        <Zap className="w-5 h-5 text-amber-500" />
                        Hours Efficiency Analysis
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        Track who finishes work faster and utilizes free time
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <Input
                            placeholder="Search employee..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-9 h-9 w-[200px]"
                        />
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-gray-800 rounded-xl border">
                    <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                    <p className="text-muted-foreground">Analyzing efficiency data...</p>
                </div>
            ) : !reportData ? (
                <div className="text-center py-20 bg-white dark:bg-gray-800 rounded-xl border text-muted-foreground">
                    No data available
                </div>
            ) : (
                <>
                    {/* Summary Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <Card>
                            <CardContent className="p-6">
                                <div className="flex items-center justify-between space-y-0 pb-2">
                                    <p className="tracking-tight text-sm font-medium">Avg Speed Score</p>
                                    <Activity className="h-4 w-4 text-blue-600" />
                                </div>
                                <div className="text-2xl font-bold">{summary.avgSpeedScore}%</div>
                                <p className="text-xs text-muted-foreground pt-1">
                                    Across {summary.totalEmployees} employees
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-6">
                                <div className="flex items-center justify-between space-y-0 pb-2">
                                    <p className="tracking-tight text-sm font-medium">Estimated vs Actual</p>
                                    <Clock className="h-4 w-4 text-purple-600" />
                                </div>
                                <div className="text-2xl font-bold">
                                    {summary.totalEstimatedHours}h / {summary.totalActualHours}h
                                </div>
                                <p className="text-xs text-muted-foreground pt-1">
                                    Total estimated vs actual hours
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-6">
                                <div className="flex items-center justify-between space-y-0 pb-2">
                                    <p className="tracking-tight text-sm font-medium">Total Extra Capacity</p>
                                    <TrendingUp className="h-4 w-4 text-green-600" />
                                </div>
                                <div className="text-2xl font-bold text-green-600">
                                    +{Math.max(0, summary.totalEstimatedHours - summary.totalActualHours)}h
                                </div>
                                <p className="text-xs text-muted-foreground pt-1">
                                    Hours saved (free time generated)
                                </p>
                            </CardContent>
                        </Card>
                        <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 border-amber-200 dark:border-amber-800/30">
                            <CardContent className="p-6">
                                <div className="flex items-center justify-between space-y-0 pb-2">
                                    <p className="tracking-tight text-sm font-medium text-amber-900 dark:text-amber-100">Top Performer</p>
                                    <Trophy className="h-4 w-4 text-amber-600" />
                                </div>
                                <div className="text-2xl font-bold text-amber-700 dark:text-amber-300 truncate">
                                    {employees[0]?.employeeName || "N/A"}
                                </div>
                                <p className="text-xs text-amber-600/80 dark:text-amber-400/80 pt-1">
                                    Speed score: {employees[0]?.avgSpeedScore || 0}%
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Employee Ranking Table */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Employee Efficiency Rankings</CardTitle>
                            <CardDescription>
                                Ranking based on speed score (Estimated Hours / Actual Hours * 100)
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="rounded-md border">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-gray-50/50 dark:bg-gray-800/50">
                                            <TableHead className="w-[80px] text-center">Rank</TableHead>
                                            <TableHead>Employee Name</TableHead>
                                            <TableHead className="text-center">Tasks Completed</TableHead>
                                            <TableHead className="text-center">Est. Hours</TableHead>
                                            <TableHead className="text-center">Actual Hours</TableHead>
                                            <TableHead className="text-center">Hours Saved</TableHead>
                                            <TableHead className="text-center w-[150px]">Speed Score</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredEmployees.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                                                    No employees found
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            filteredEmployees.map((emp, index) => {
                                                const hoursSaved = emp.totalEstimatedHours - emp.totalActualHours;
                                                const isFaster = hoursSaved > 0;

                                                return (
                                                    <TableRow key={emp.employeeId} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                                                        <TableCell className="text-center font-medium">
                                                            #{emp.rank}
                                                        </TableCell>
                                                        <TableCell>
                                                            <div className="font-medium">{emp.employeeName}</div>
                                                            <div className="text-[10px] text-muted-foreground">{emp.workType}</div>
                                                        </TableCell>
                                                        <TableCell className="text-center">{emp.taskCount}</TableCell>
                                                        <TableCell className="text-center text-gray-600 dark:text-gray-400">{emp.totalEstimatedHours}h</TableCell>
                                                        <TableCell className="text-center font-medium">{emp.totalActualHours}h</TableCell>
                                                        <TableCell className="text-center">
                                                            <Badge variant={isFaster ? "default" : "secondary"} className={isFaster ? "bg-green-100 text-green-700 hover:bg-green-200 border-green-200 dark:bg-green-900/30 dark:text-green-400" : ""}>
                                                                {isFaster ? '+' : ''}{hoursSaved}h
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell>
                                                            <div className="flex items-center gap-2">
                                                                <Progress
                                                                    value={Math.min(emp.avgSpeedScore, 100)}
                                                                    className="h-2"
                                                                    indicatorcolor={emp.avgSpeedScore >= 100 ? "bg-green-500" : emp.avgSpeedScore < 80 ? "bg-amber-500" : "bg-blue-500"}
                                                                />
                                                                <span className="text-xs font-bold w-10 text-right">{emp.avgSpeedScore}%</span>
                                                            </div>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </>
            )}
        </div>
    );
}
