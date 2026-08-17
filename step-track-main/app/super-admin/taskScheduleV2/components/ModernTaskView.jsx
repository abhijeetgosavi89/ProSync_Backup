"use client";
import React, { useState, useMemo } from "react";
import { Button } from "@heroui/button";
import { LayoutList, CalendarClock, TrendingUp, AlertCircle, CheckCircle2, ListTodo } from "lucide-react";
import TaskDataTable from "./TaskDataTable";
import TaskGanttView from "./TaskGanttView";

const StatCard = ({ title, value, icon: Icon, color, trend }) => (
    <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-100 dark:border-gray-700 shadow-sm flex items-center justify-between min-w-[150px] flex-1">
        <div className="flex flex-col">
            <span className="text-xs text-gray-500 font-medium uppercase tracking-wider">{title}</span>
            <div className="flex items-center gap-2 mt-1">
                <span className={`text-xl font-bold ${color}`}>{value}</span>
                {trend && <span className="text-[10px] text-green-500 bg-green-50 px-1 py-0.5 rounded flex items-center">+{trend}%</span>}
            </div>
        </div>
        <div className={`p-2 rounded-full ${color.replace("text-", "bg-").replace("600", "100")}`}>
            <Icon size={18} className={color} />
        </div>
    </div>
);

const ModernTaskView = ({
    tasks = [],
    loading,
    reLoad,
    realTimeUserData,
    setRealTimeUserData,
    onEdit,
    onDelete,
    onComplete,
    currentUser,
    permissions
}) => {
    const [viewMode, setViewMode] = useState("list"); // "list" or "timeline"

    // Calculate stats
    const stats = useMemo(() => {
        const total = tasks.length;
        let completed = 0;
        let urgent = 0;

        // Flatten if necessary (though it seems `tasks` passed here is often the specific array)
        // The previous code handled grouped data, let's cater for both just in case, 
        // but typically `tasks` prompt in Task.jsx logic: isModernView uses `task` which is grouped by department in Live view?
        // Let's check Task.jsx again.
        // Yes, 'task' state in Task.jsx is grouped. `getTask` calls API.

        const flatTasks = Array.isArray(tasks) ? tasks.flatMap(t => t.tasks ? t.tasks : t) : [];

        flatTasks.forEach(t => {
            if (t.draftingStatus === "Completed") completed++;
            if (t.priority === "High" || t.priority === "Urgent") urgent++;
        });

        const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

        return { total: flatTasks.length, completed, urgent, completionRate };
    }, [tasks]);

    return (
        <div className="flex flex-col gap-4 animate-in fade-in duration-500">
            {/* 1. Insights / Stats Row */}
            <div className="flex gap-4 overflow-x-auto pb-1">
                <StatCard
                    title="Total Tasks"
                    value={stats.total}
                    icon={ListTodo}
                    color="text-blue-600"
                />
                <StatCard
                    title="Urgent Needs"
                    value={stats.urgent}
                    icon={AlertCircle}
                    color="text-red-600"
                />
                <StatCard
                    title="Completion Rate"
                    value={`${stats.completionRate}%`}
                    icon={TrendingUp}
                    color="text-purple-600"
                />
                <StatCard
                    title="Completed"
                    value={stats.completed}
                    icon={CheckCircle2}
                    color="text-green-600"
                />
            </div>

            {/* 2. Toolbar & View Switcher */}
            <div className="flex justify-between items-center bg-white dark:bg-gray-800 p-2 px-4 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="flex gap-1 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                    <button
                        onClick={() => setViewMode("list")}
                        className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-md transition-all duration-300 ${viewMode === "list"
                                ? "bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-400 shadow-sm"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 hover:bg-gray-200"
                            }`}
                    >
                        <LayoutList size={14} />
                        List View
                    </button>
                    <button
                        onClick={() => setViewMode("timeline")}
                        className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-md transition-all duration-300 ${viewMode === "timeline"
                                ? "bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-400 shadow-sm"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 hover:bg-gray-200"
                            }`}
                    >
                        <CalendarClock size={14} />
                        Timeline View
                    </button>
                </div>
            </div>

            {/* 3. Content Area */}
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm min-h-[600px] border border-gray-200 dark:border-gray-700 relative overflow-hidden">
                {viewMode === "list" ? (
                    <TaskDataTable
                        data={tasks}
                        reLoad={reLoad}
                        realTimeUserData={realTimeUserData}
                        setRealTimeUserData={setRealTimeUserData}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onComplete={onComplete}
                        currentUser={currentUser}
                        permissions={permissions}
                    />
                ) : (
                    <TaskGanttView tasks={tasks} />
                )}
            </div>
        </div>
    );
};

export default ModernTaskView;
