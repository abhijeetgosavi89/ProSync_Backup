"use client";
import React, { useState, useMemo, useCallback } from "react";
import {
    Card,
    CardBody,
    Chip,
    Avatar,
    Button,
    Tooltip,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Dropdown,
    DropdownTrigger,
    DropdownMenu,
    DropdownItem
} from "@heroui/react";
import {
    ChevronLeft,
    ChevronRight,
    Calendar as CalendarIcon,
    Clock,
    AlertCircle,
    CheckCircle2,
    Building2,
    User,
    Filter,
    LayoutGrid,
    List
} from "lucide-react";
import moment from "moment";
import { useTheme } from "@/app/components/ThemeProvider";

const STATUS_COLORS = {
    "Not Started": "bg-gray-400",
    "In Progress": "bg-blue-500",
    "On Hold": "bg-amber-500",
    "Completed": "bg-green-500"
};

const PRIORITY_COLORS = {
    "Urgent": "bg-red-600",
    "High": "bg-red-500",
    "Medium": "bg-amber-500",
    "Low": "bg-green-500"
};

export default function TaskCalendarView({
    tasks = [],
    loading = false,
    reLoad,
    onEdit,
    permissions = {}
}) {
    const { currentColors } = useTheme();
    const [currentDate, setCurrentDate] = useState(moment());
    const [selectedDate, setSelectedDate] = useState(null);
    const [viewType, setViewType] = useState("month");
    const [statusFilter, setStatusFilter] = useState("all");
    const [selectedTask, setSelectedTask] = useState(null);
    const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

    const flattenedTasks = useMemo(() => {
        if (!Array.isArray(tasks)) return [];
        return tasks.flatMap(group => group.tasks || [group]);
    }, [tasks]);

    const filteredTasks = useMemo(() => {
        return flattenedTasks.filter(task => {
            if (statusFilter === "all") return true;
            return task.draftingStatus === statusFilter;
        });
    }, [flattenedTasks, statusFilter]);

    const tasksByDate = useMemo(() => {
        const grouped = {};
        filteredTasks.forEach(task => {
            const dueDate = (task.revisedDueDate || task.dueDateByClient) ? moment((task.revisedDueDate || task.dueDateByClient)).format("YYYY-MM-DD") : null;
            if (dueDate) {
                if (!grouped[dueDate]) {
                    grouped[dueDate] = [];
                }
                grouped[dueDate].push(task);
            }
        });
        return grouped;
    }, [filteredTasks]);

    const calendarDays = useMemo(() => {
        if (viewType === "month") {
            const startOfMonth = moment(currentDate).startOf("month");
            const endOfMonth = moment(currentDate).endOf("month");
            const startOfCalendar = moment(startOfMonth).startOf("week");
            const endOfCalendar = moment(endOfMonth).endOf("week");

            const days = [];
            let current = moment(startOfCalendar);

            while (current.isSameOrBefore(endOfCalendar)) {
                days.push(moment(current));
                current.add(1, "day");
            }

            return days;
        } else {
            const startOfWeek = moment(currentDate).startOf("week");
            const days = [];
            for (let i = 0; i < 7; i++) {
                days.push(moment(startOfWeek).add(i, "days"));
            }
            return days;
        }
    }, [currentDate, viewType]);

    const goToPrevious = () => {
        setCurrentDate(prev => moment(prev).subtract(1, viewType === "month" ? "month" : "week"));
    };

    const goToNext = () => {
        setCurrentDate(prev => moment(prev).add(1, viewType === "month" ? "month" : "week"));
    };

    const goToToday = () => {
        setCurrentDate(moment());
    };

    const handleTaskClick = useCallback((task) => {
        setSelectedTask(task);
        setIsTaskModalOpen(true);
    }, []);

    const getTasksForDay = useCallback((day) => {
        const dateKey = day.format("YYYY-MM-DD");
        return tasksByDate[dateKey] || [];
    }, [tasksByDate]);

    const isToday = (day) => day.isSame(moment(), "day");
    const isCurrentMonth = (day) => day.isSame(currentDate, "month");

    return (
        <div className="flex flex-col h-full p-4">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                    <Button
                        isIconOnly
                        variant="flat"
                        size="sm"
                        onPress={goToPrevious}
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </Button>

                    <h2 className="text-xl font-bold min-w-[180px] text-center">
                        {viewType === "month"
                            ? currentDate.format("MMMM YYYY")
                            : `Week of ${moment(currentDate).startOf("week").format("MMM D")}`
                        }
                    </h2>

                    <Button
                        isIconOnly
                        variant="flat"
                        size="sm"
                        onPress={goToNext}
                    >
                        <ChevronRight className="w-4 h-4" />
                    </Button>

                    <Button
                        variant="flat"
                        size="sm"
                        onPress={goToToday}
                    >
                        Today
                    </Button>
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex bg-gray-100 dark:bg-gray-700 rounded-lg p-1">
                        <button
                            onClick={() => setViewType("month")}
                            className={`px-3 py-1 text-xs rounded-md transition-all ${viewType === "month"
                                    ? "bg-white dark:bg-gray-600 shadow-sm"
                                    : "text-gray-500"
                                }`}
                        >
                            <LayoutGrid className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => setViewType("week")}
                            className={`px-3 py-1 text-xs rounded-md transition-all ${viewType === "week"
                                    ? "bg-white dark:bg-gray-600 shadow-sm"
                                    : "text-gray-500"
                                }`}
                        >
                            <List className="w-4 h-4" />
                        </button>
                    </div>

                    <Dropdown>
                        <DropdownTrigger>
                            <Button
                                variant="flat"
                                size="sm"
                                startContent={<Filter className="w-4 h-4" />}
                            >
                                {statusFilter === "all" ? "All Status" : statusFilter}
                            </Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            aria-label="Status filter"
                            selectionMode="single"
                            selectedKeys={new Set([statusFilter])}
                            onSelectionChange={(keys) => setStatusFilter(Array.from(keys)[0])}
                        >
                            <DropdownItem key="all">All Status</DropdownItem>
                            <DropdownItem key="Not Started">Not Started</DropdownItem>
                            <DropdownItem key="In Progress">In Progress</DropdownItem>
                            <DropdownItem key="On Hold">On Hold</DropdownItem>
                            <DropdownItem key="Completed">Completed</DropdownItem>
                        </DropdownMenu>
                    </Dropdown>
                </div>
            </div>

            <div className="flex-1 overflow-auto">
                <div className="grid grid-cols-7 gap-1 mb-2">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
                        <div
                            key={day}
                            className="text-center text-xs font-semibold text-gray-500 py-2"
                        >
                            {day}
                        </div>
                    ))}
                </div>

                <div className={`grid grid-cols-7 gap-1 ${viewType === "week" ? "h-[500px]" : ""}`}>
                    {calendarDays.map((day, index) => {
                        const dayTasks = getTasksForDay(day);
                        const isCurrentDay = isToday(day);
                        const inMonth = isCurrentMonth(day);

                        return (
                            <div
                                key={index}
                                className={`${viewType === "month" ? "min-h-[100px]" : "min-h-[400px]"} 
                                    p-1 rounded-lg border transition-all hover:border-primary/50 cursor-pointer glassmorphism-card
                                    ${isCurrentDay
                                        ? "bg-primary/10 border-primary"
                                        : inMonth
                                            ? "border-gray-200/50 dark:border-gray-700/50"
                                            : "border-gray-100/50 dark:border-gray-800/50"
                                    }`}
                                onClick={() => setSelectedDate(day)}
                            >
                                <div className="flex items-center justify-between mb-1">
                                    <span className={`text-sm font-medium ${isCurrentDay
                                            ? "text-primary font-bold"
                                            : inMonth
                                                ? "text-gray-700 dark:text-gray-300"
                                                : "text-gray-400"
                                        }`}>
                                        {day.format("D")}
                                    </span>
                                    {dayTasks.length > 0 && (
                                        <Chip size="sm" variant="flat" className="h-5 min-w-5">
                                            {dayTasks.length}
                                        </Chip>
                                    )}
                                </div>

                                <div className="space-y-1 overflow-hidden">
                                    {dayTasks.slice(0, viewType === "month" ? 3 : 10).map((task, taskIndex) => (
                                        <Tooltip
                                            key={task._id || taskIndex}
                                            placement="right"
                                            showArrow
                                            delay={200}
                                            classNames={{ content: "z-50 max-w-xs" }}
                                            content={
                                                <div className="p-2 space-y-1.5">
                                                    <div className="font-semibold text-sm border-b border-gray-200 dark:border-gray-700 pb-1 mb-1">
                                                        {task.project?.projectNumber}
                                                    </div>
                                                    <p className="text-xs">{task.project?.projectName}</p>
                                                    <div className="flex items-center gap-2 text-xs">
                                                        <Building2 className="w-3 h-3" />
                                                        <span>{task.project?.clientName || "N/A"}</span>
                                                    </div>
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="flex items-center gap-1">
                                                            <span className={`w-2 h-2 rounded-full ${STATUS_COLORS[task.draftingStatus]}`}></span>
                                                            {task.draftingStatus}
                                                        </span>
                                                        <span className={`px-1.5 py-0.5 rounded text-[10px] ${PRIORITY_COLORS[task.priority]} text-white`}>
                                                            {task.priority}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-3 text-xs text-gray-400">
                                                        <span><Clock className="w-3 h-3 inline mr-1" />{task.draftingHours || 0}h</span>
                                                        <span>{task.qcHours || 0}h QC</span>
                                                    </div>
                                                    {task.employee?.length > 0 && (
                                                        <div className="flex items-center gap-1 text-xs">
                                                            <User className="w-3 h-3" />
                                                            <span>{task.employee.length} assigned</span>
                                                        </div>
                                                    )}
                                                </div>
                                            }
                                        >
                                            <div
                                                onClick={(e) => { e.stopPropagation(); handleTaskClick(task); }}
                                                className={`px-2 py-0.5 rounded text-xs truncate cursor-pointer hover:opacity-80 transition-opacity flex items-center gap-1
                                                    ${STATUS_COLORS[task.draftingStatus] || "bg-gray-400"} text-white
                                                `}
                                            >
                                                <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_COLORS[task.priority]} border border-white/30`}></span>
                                                <span className="truncate">{task.project?.projectNumber}</span>
                                            </div>
                                        </Tooltip>
                                    ))}
                                    {dayTasks.length > (viewType === "month" ? 3 : 10) && (
                                        <button className="text-xs text-primary hover:underline w-full text-left pl-1">
                                            +{dayTasks.length - (viewType === "month" ? 3 : 10)} more
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {selectedTask && (
                <TaskDetailModal
                    isOpen={isTaskModalOpen}
                    onClose={() => setIsTaskModalOpen(false)}
                    task={selectedTask}
                    onEdit={onEdit}
                />
            )}
        </div>
    );
}

function TaskDetailModal({ isOpen, onClose, task, onEdit }) {
    if (!task) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="lg" className="glassmorphism-card">
            <ModalContent>
                <ModalHeader className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                        <Chip
                            size="sm"
                            className={`${STATUS_COLORS[task.draftingStatus]} text-white`}
                        >
                            {task.draftingStatus}
                        </Chip>
                        <span className="font-bold">{task.project?.projectNumber}</span>
                    </div>
                    <span className="text-sm font-normal text-gray-500">
                        {task.project?.projectName}
                    </span>
                </ModalHeader>

                <ModalBody>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-3">
                            <DetailItem icon={Building2} label="Client" value={task.project?.clientName} />
                            <DetailItem icon={CalendarIcon} label="Due Date" value={(task.revisedDueDate || task.dueDateByClient) ? moment((task.revisedDueDate || task.dueDateByClient)).format("MMM DD, YYYY") : "Not set"} />
                        </div>
                        <div className="space-y-3">
                            <DetailItem icon={Clock} label="Drafting Hours" value={`${task.draftingHours || 0} hours`} />
                            <DetailItem icon={CheckCircle2} label="QC Status" value={task.qCStatus || "Pending"} />
                        </div>
                    </div>
                </ModalBody>

                <ModalFooter>
                    <Button variant="light" onPress={onClose}>Close</Button>
                    <Button color="primary" onPress={() => { onEdit?.(task); onClose(); }}>
                        Edit Task
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

function DetailItem({ icon: Icon, label, value }) {
    return (
        <div className="flex items-center gap-2">
            {Icon && <Icon className="w-4 h-4 text-gray-400" />}
            <div>
                <p className="text-xs text-gray-500">{label}</p>
                <p className="font-medium">{value || "N/A"}</p>
            </div>
        </div>
    );
}

