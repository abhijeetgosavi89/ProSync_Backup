"use client";

import { useState, useMemo } from "react";
import { useSelector } from "react-redux";
import {
    Card,
    CardContent,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
    BarChart3,
    Target,
    Users,
    Folder,
    AlertTriangle,
    Download,
    RefreshCw,
    Activity,
} from "lucide-react";

// Import dashboard components
import QualityDashboard from "./QualityDashboard";
import EmployeePerformanceCard from "./EmployeePerformanceCard";
import ProjectInsightsDashboard from "./ProjectInsightsDashboard";
import ErrorTrendAnalysis from "./ErrorTrendAnalysis";
import HoursEfficiencyDashboard from "./HoursEfficiencyDashboard";

/**
 * 📊 ReportsDashboard - Unified reporting hub
 * Migrated to shadcn/ui
 */
export default function ReportsDashboard({
    tasks = [],
    completedTasks = [],
    employees = [],
    onRefresh,
    loading = false,
}) {
    // const darkMode = useSelector((state) => state.user.darkMode); // Unused in this file directly now
    const [activeTab, setActiveTab] = useState("quality");

    // Get unique employees from tasks
    const uniqueEmployees = useMemo(() => {
        const flatTasks = Array.isArray(tasks) ? tasks.flatMap((t) => t.tasks || [t]) : [];
        const empMap = new Map();

        flatTasks.forEach((task) => {
            if (task.employee && Array.isArray(task.employee)) {
                task.employee.forEach((emp) => {
                    const empId = emp._id || emp.initial;
                    if (!empMap.has(empId)) {
                        empMap.set(empId, emp);
                    }
                });
            }
        });

        return Array.from(empMap.values());
    }, [tasks]);

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-lg">
                        <BarChart3 size={28} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                            Advanced Reports & Analytics
                        </h1>
                        <p className="text-sm text-muted-foreground">Comprehensive insights and performance metrics</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        variant="secondary"
                        disabled={loading}
                        onClick={onRefresh}
                        className="gap-2"
                    >
                        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                        Refresh
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                            // TODO: Export report functionality
                            alert("Export report feature coming soon!");
                        }}
                        className="gap-2"
                    >
                        <Download size={14} />
                        Export
                    </Button>
                </div>
            </div>

            {/* Tab Navigation & Content */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <div className="mb-6">
                    <TabsList className="w-full justify-start h-auto p-1 bg-transparent border-b rounded-none">
                        <TabsTrigger
                            value="quality"
                            className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4 py-2"
                        >
                            <div className="flex items-center gap-2">
                                <Target size={16} className="text-purple-600" />
                                <span>Quality Dashboard</span>
                            </div>
                        </TabsTrigger>
                        <TabsTrigger
                            value="employees"
                            className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4 py-2"
                        >
                            <div className="flex items-center gap-2">
                                <Users size={16} className="text-blue-600" />
                                <span>Employee Performance</span>
                            </div>
                        </TabsTrigger>
                        <TabsTrigger
                            value="projects"
                            className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4 py-2"
                        >
                            <div className="flex items-center gap-2">
                                <Folder size={16} className="text-cyan-600" />
                                <span>Project Insights</span>
                            </div>
                        </TabsTrigger>
                        <TabsTrigger
                            value="errors"
                            className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4 py-2"
                        >
                            <div className="flex items-center gap-2">
                                <AlertTriangle size={16} className="text-red-600" />
                                <span>Error Analysis</span>
                            </div>
                        </TabsTrigger>
                        <TabsTrigger
                            value="efficiency"
                            className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4 py-2"
                        >
                            <div className="flex items-center gap-2">
                                <Activity size={16} className="text-amber-600" />
                                <span>Hours Efficiency</span>
                            </div>
                        </TabsTrigger>
                    </TabsList>
                </div>

                <div className="min-h-[600px]">
                    <TabsContent value="quality" className="mt-0">
                        <QualityDashboard
                            tasks={tasks}
                            completedTasks={completedTasks}
                            employees={uniqueEmployees}
                        />
                    </TabsContent>

                    <TabsContent value="employees" className="mt-0">
                        <div>
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                                    <Users size={20} className="text-blue-600" />
                                    Team Performance Overview
                                </h2>
                                <p className="text-sm text-muted-foreground">{uniqueEmployees.length} team members</p>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {uniqueEmployees.map((employee) => (
                                    <EmployeePerformanceCard
                                        key={employee._id || employee.initial}
                                        employee={employee}
                                        tasks={tasks}
                                    />
                                ))}
                                {uniqueEmployees.length === 0 && (
                                    <div className="col-span-full text-center py-12 text-muted-foreground">
                                        <Users size={48} className="mx-auto mb-3 opacity-50" />
                                        <p>No employee data available</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="projects" className="mt-0">
                        <ProjectInsightsDashboard
                            tasks={tasks}
                            completedTasks={completedTasks}
                        />
                    </TabsContent>

                    <TabsContent value="errors" className="mt-0">
                        <ErrorTrendAnalysis
                            tasks={tasks}
                            completedTasks={completedTasks}
                        />
                    </TabsContent>

                    <TabsContent value="efficiency" className="mt-0">
                        <HoursEfficiencyDashboard />
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}
