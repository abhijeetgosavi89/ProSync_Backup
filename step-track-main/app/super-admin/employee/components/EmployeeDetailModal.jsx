"use client";
import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { StatCard, StatusBadge, ProgressBar } from "@/components/ui/stat-components";
import EmployeeOrderTypeStats from "../components/widgets/EmployeeOrderTypeStats";
import {
    User,
    Mail,
    Phone,
    Briefcase,
    Calendar,
    Clock,
    CheckCircle2,
    AlertTriangle,
    TrendingUp,
    FileText,
    Tag,
} from "lucide-react";
import { format, parseISO } from "date-fns";

/**
 * EmployeeDetailModal - Comprehensive employee profile with stats
 */
export default function EmployeeDetailModal({
    isOpen,
    onClose,
    employeeId,
    employeeData: initialData,
}) {
    const user = useSelector((state) => state.user.user);
    const [loading, setLoading] = useState(false);
    const [employee, setEmployee] = useState(initialData || null);
    const [tasks, setTasks] = useState([]);
    const [stats, setStats] = useState({
        totalTasks: 0,
        completedTasks: 0,
        totalHours: 0,
        errorCount: 0,
        avgHoursPerTask: 0,
    });

    // Fetch employee data if not provided
    useEffect(() => {
        if (isOpen && employeeId && !initialData) {
            fetchEmployeeData();
        }
        if (initialData) {
            setEmployee(initialData);
        }
    }, [isOpen, employeeId, initialData]);

    // Fetch employee tasks for stats
    useEffect(() => {
        if (isOpen && (employeeId || employee?._id)) {
            fetchEmployeeTasks();
        }
    }, [isOpen, employeeId, employee]);

    const fetchEmployeeData = async () => {
        setLoading(true);
        try {
            const res = await GetCall(`employee/${employeeId}`, {}, user?.token);
            if (res.status === 200 && res.data) {
                setEmployee(res.data);
            }
        } catch (error) {
            console.error("Failed to fetch employee:", error);
        } finally {
            setLoading(false);
        }
    };

    const fetchEmployeeTasks = async () => {
        try {
            const empId = employeeId || employee?._id;
            const res = await GetCall(`task/employee/${empId}`, {}, user?.token);
            if (res.status === 200 && res.data?.tasks) {
                setTasks(res.data.tasks);
                calculateStats(res.data.tasks);
            }
        } catch (error) {
            console.log("Using fallback task data");
            // Fallback - no tasks
        }
    };

    const calculateStats = (taskList) => {
        let totalHours = 0;
        let errorCount = 0;
        let completedCount = 0;
        const empId = employeeId || employee?._id;

        taskList.forEach((task) => {
            const empData = task.employee?.find(
                (e) => e.employeeId?._id === empId || e.employeeId === empId
            );

            if (empData) {
                if (empData.workLogs) {
                    empData.workLogs.forEach((log) => {
                        totalHours += parseFloat(log.hours) || 0;
                    });
                }
                errorCount += empData.employeeErrors?.length || 0;
            }

            if (task.draftingStatus === "Completed") {
                completedCount++;
            }
        });

        setStats({
            totalTasks: taskList.length,
            completedTasks: completedCount,
            totalHours: totalHours.toFixed(1),
            errorCount,
            avgHoursPerTask: taskList.length > 0 ? (totalHours / taskList.length).toFixed(1) : 0,
        });
    };

    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold">
                            {employee?.name?.charAt(0)?.toUpperCase() || "E"}
                        </div>
                        <div>
                            <span className="text-lg">{employee?.name || "Loading..."}</span>
                            {employee?.designation && (
                                <p className="text-sm font-normal text-gray-500">{employee.designation}</p>
                            )}
                        </div>
                    </DialogTitle>
                </DialogHeader>

                <ScrollArea className="max-h-[calc(90vh-100px)]">
                    {loading ? (
                        <div className="space-y-4 p-4">
                            <Skeleton className="h-20 w-full" />
                            <Skeleton className="h-40 w-full" />
                        </div>
                    ) : (
                        <Tabs defaultValue="overview" className="w-full">
                            <TabsList className="grid w-full grid-cols-3">
                                <TabsTrigger value="overview">Overview</TabsTrigger>
                                <TabsTrigger value="performance">Performance</TabsTrigger>
                                <TabsTrigger value="order-types">Order Types</TabsTrigger>
                            </TabsList>

                            {/* Overview Tab */}
                            <TabsContent value="overview" className="space-y-4 mt-4">
                                {/* Quick Stats */}
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                    <StatCard
                                        title="Total Tasks"
                                        value={stats.totalTasks}
                                        icon={FileText}
                                        color="blue"
                                    />
                                    <StatCard
                                        title="Completed"
                                        value={stats.completedTasks}
                                        icon={CheckCircle2}
                                        color="green"
                                    />
                                    <StatCard
                                        title="Total Hours"
                                        value={stats.totalHours}
                                        icon={Clock}
                                        color="purple"
                                    />
                                    <StatCard
                                        title="Errors"
                                        value={stats.errorCount}
                                        icon={AlertTriangle}
                                        color={stats.errorCount > 0 ? "red" : "green"}
                                    />
                                </div>

                                {/* Employee Info */}
                                <Card>
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-base flex items-center gap-2">
                                            <User className="w-4 h-4" />
                                            Contact Information
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="grid grid-cols-2 gap-4 text-sm">
                                        <div className="flex items-center gap-2">
                                            <Mail className="w-4 h-4 text-gray-400" />
                                            <span>{employee?.email || "N/A"}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Phone className="w-4 h-4 text-gray-400" />
                                            <span>{employee?.phone || "N/A"}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Briefcase className="w-4 h-4 text-gray-400" />
                                            <span>{employee?.department || "N/A"}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Calendar className="w-4 h-4 text-gray-400" />
                                            <span>
                                                Joined: {employee?.dateOfJoining || employee?.joiningDate
                                                    ? format(parseISO(employee.dateOfJoining || employee.joiningDate), "MMM dd, yyyy")
                                                    : "N/A"}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm">🎂</span>
                                            <span>
                                                Birthday: {employee?.dateOfBirth
                                                    ? format(parseISO(employee.dateOfBirth), "MMMM dd")
                                                    : "Not set"}
                                            </span>
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Status & Role */}
                                <div className="flex gap-2 flex-wrap">
                                    <StatusBadge status={employee?.isActive ? "Active" : "Inactive"} />
                                    <Badge variant="outline">{employee?.userRole || "Employee"}</Badge>
                                    {employee?.employeeId && (
                                        <Badge variant="secondary">ID: {employee.employeeId}</Badge>
                                    )}
                                </div>
                            </TabsContent>

                            {/* Performance Tab */}
                            <TabsContent value="performance" className="space-y-4 mt-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <Card>
                                        <CardHeader className="pb-2">
                                            <CardTitle className="text-sm">Completion Rate</CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <ProgressBar
                                                value={stats.completedTasks}
                                                max={stats.totalTasks || 1}
                                                color="green"
                                            />
                                        </CardContent>
                                    </Card>

                                    <Card>
                                        <CardHeader className="pb-2">
                                            <CardTitle className="text-sm">Avg Hours/Task</CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <p className="text-3xl font-bold text-blue-600">
                                                {stats.avgHoursPerTask}
                                                <span className="text-sm font-normal text-gray-400 ml-1">hrs</span>
                                            </p>
                                        </CardContent>
                                    </Card>
                                </div>

                                <Card>
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-sm flex items-center gap-2">
                                            <TrendingUp className="w-4 h-4" />
                                            Performance Summary
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-2 text-sm">
                                        <div className="flex justify-between">
                                            <span className="text-gray-500">Tasks Assigned</span>
                                            <span className="font-medium">{stats.totalTasks}</span>
                                        </div>
                                        <Separator />
                                        <div className="flex justify-between">
                                            <span className="text-gray-500">Tasks Completed</span>
                                            <span className="font-medium text-green-600">{stats.completedTasks}</span>
                                        </div>
                                        <Separator />
                                        <div className="flex justify-between">
                                            <span className="text-gray-500">Total Hours Logged</span>
                                            <span className="font-medium">{stats.totalHours} hrs</span>
                                        </div>
                                        <Separator />
                                        <div className="flex justify-between">
                                            <span className="text-gray-500">Errors/QC Issues</span>
                                            <span className={`font-medium ${stats.errorCount > 0 ? "text-red-500" : "text-green-500"}`}>
                                                {stats.errorCount}
                                            </span>
                                        </div>
                                    </CardContent>
                                </Card>
                            </TabsContent>

                            {/* Order Types Tab */}
                            <TabsContent value="order-types" className="mt-4">
                                <EmployeeOrderTypeStats
                                    tasks={tasks}
                                    employeeId={employeeId || employee?._id}
                                    employeeName={employee?.name}
                                    isLoading={loading}
                                />
                            </TabsContent>
                        </Tabs>
                    )}
                </ScrollArea>

                <div className="flex justify-end gap-2 mt-4 pt-4 border-t">
                    <Button variant="outline" onClick={onClose}>
                        Close
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
