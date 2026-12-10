"use client";
import React, { useState, useMemo, useCallback } from "react";
import {
    Card,
    CardBody,
    Chip,
    Avatar,
    Button,
    Tooltip,
    Progress,
    Dropdown,
    DropdownTrigger,
    DropdownMenu,
    DropdownItem,
    Input,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    ScrollShadow,
    Badge,
} from "@heroui/react";
import {
    Clock,
    AlertTriangle,
    CheckCircle2,
    MoreVertical,
    Edit3,
    Trash2,
    Eye,
    Users,
    Calendar,
    Loader2,
    Search,
    Filter,
    Play,
    FileCheck,
    Shield,
    Upload,
    Send,
    Hourglass,
    ArrowRight,
} from "lucide-react";
import moment from "moment";
import { useSelector } from "react-redux";
import { useTheme } from "@/app/components/ThemeProvider";
import { useLinkedProjects } from "@/app/hooks/useLinkedProjects";
import TaskCardSkeleton from "./TaskCardSkeleton";
import { useVirtualizer } from '@tanstack/react-virtual';

const formatTaskCompletedDate = (task) => {
    const rawDate = task?.completedAt || task?.taskDeliveryDate || task?.updatedAt || task?.modifiedAt || task?.createdAt;
    if (!rawDate) return "N/A";
    const formattedDate = moment(rawDate);
    return formattedDate.isValid() ? formattedDate.format("MMM DD, YYYY") : "N/A";
};

// ═══════════════════════════════════════════════════════════════
// 7 Lifecycle Stages — matching the backend task lifecycle
// ═══════════════════════════════════════════════════════════════
const LIFECYCLE_COLUMNS = [
    {
        stage: 1, id: "assigned", title: "Assigned",
        label: "Awaiting Acknowledgment", percentage: 0,
        icon: <Hourglass className="w-4 h-4" />,
        color: "bg-slate-500", chipColor: "default",
        gradient: "from-slate-500/20 to-slate-600/10",
    },
    {
        stage: 2, id: "in-progress", title: "In Progress",
        label: "Task Leader Working", percentage: 15,
        icon: <Play className="w-4 h-4" />,
        color: "bg-blue-500", chipColor: "primary",
        gradient: "from-blue-500/20 to-blue-600/10",
    },
    {
        stage: 3, id: "review-1", title: "Review 1",
        label: "Initial QC by Task Leader", percentage: 40,
        icon: <FileCheck className="w-4 h-4" />,
        color: "bg-amber-500", chipColor: "warning",
        gradient: "from-amber-500/20 to-amber-600/10",
    },
    {
        stage: 4, id: "qc-review", title: "QC Review",
        label: "QC Member Notified", percentage: 60,
        icon: <Shield className="w-4 h-4" />,
        color: "bg-purple-500", chipColor: "secondary",
        gradient: "from-purple-500/20 to-purple-600/10",
    },
    {
        stage: 5, id: "qc-complete", title: "QC Complete",
        label: "Comments Updated", percentage: 75,
        icon: <CheckCircle2 className="w-4 h-4" />,
        color: "bg-teal-500", chipColor: "success",
        gradient: "from-teal-500/20 to-teal-600/10",
    },
    {
        stage: 6, id: "final-review", title: "Final Review",
        label: "Awaiting Upload/Summary", percentage: 95,
        icon: <Upload className="w-4 h-4" />,
        color: "bg-orange-500", chipColor: "warning",
        gradient: "from-orange-500/20 to-orange-600/10",
    },
    {
        stage: 7, id: "delivered", title: "Delivered",
        label: "Sent to Client", percentage: 100,
        icon: <Send className="w-4 h-4" />,
        color: "bg-green-500", chipColor: "success",
        gradient: "from-green-500/20 to-green-600/10",
    },
];

const PRIORITY_COLORS = {
    "High": "danger",
    "Medium": "warning",
    "Low": "success",
    "Urgent": "danger"
};

// ═══════════════════════════════════════════════════════════════
// 🎯 TaskKanbanView — Lifecycle Stage Board
// ═══════════════════════════════════════════════════════════════
export default function TaskKanbanView({
    tasks = [],
    loading = false,
    reLoad,
    onEdit,
    onDelete,
    onComplete,
    permissions = {},
    canEditCompleted = false,
}) {
    const { currentColors } = useTheme();
    const isDark = currentColors?.isDark;
    const user = useSelector((state) => state.user?.user);
    const { getLinkedProjectNumbers } = useLinkedProjects();
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedTask, setSelectedTask] = useState(null);
    const [showDetailModal, setShowDetailModal] = useState(false);

    // Flatten all tasks from department groups
    const flatTasks = useMemo(() => {
        return tasks.flatMap(dept => (dept.tasks || []).map(t => ({
            ...t,
            departmentName: dept.departmentName,
            clientName: dept.clientName,
        })));
    }, [tasks]);

    // Group by lifecycle stage
    const groupedByStage = useMemo(() => {
        const groups = {};
        LIFECYCLE_COLUMNS.forEach(col => { groups[col.stage] = []; });

        flatTasks.forEach(task => {
            const stage = task.taskLifecycleStage?.stage || 1;
            const clampedStage = Math.min(Math.max(stage, 1), 7);
            if (groups[clampedStage]) {
                groups[clampedStage].push(task);
            } else {
                groups[1].push(task);
            }
        });

        // Filter by search
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            Object.keys(groups).forEach(key => {
                groups[key] = groups[key].filter(t => {
                    const projectNumber = t.project?.projectNumber || "";
                    const allLinkedNumbers = getLinkedProjectNumbers(projectNumber);
                    const matchesLinkedProject = allLinkedNumbers.some(num => num.toLowerCase().includes(term));

                    return (
                        (t.project?.projectName || "").toLowerCase().includes(term) ||
                        matchesLinkedProject ||
                        (t.clientName || "").toLowerCase().includes(term)
                    );
                });
            });
        }

        return groups;
    }, [flatTasks, searchTerm]);

    const totalTasks = flatTasks.length;

    const handleViewTask = (task) => {
        setSelectedTask(task);
        setShowDetailModal(true);
    };

    if (loading) {
        return (
            <div className="space-y-4">
                {/* Skeleton Search Bar */}
                <div className="flex items-center gap-3">
                    <div className="w-64 h-8 bg-default-200 rounded-md animate-pulse"></div>
                    <div className="w-32 h-4 bg-default-100 rounded-md animate-pulse"></div>
                </div>

                {/* Kanban Skeleton Columns */}
                <div className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: "60vh" }}>
                    {LIFECYCLE_COLUMNS.map((col) => (
                        <div key={col.id} className="flex-shrink-0 flex flex-col rounded-xl border border-default-200/50" style={{ width: "260px" }}>
                            {/* Column Header Skeleton */}
                            <div className={`p-3 rounded-t-xl bg-gradient-to-r ${col.gradient} border-b border-default-200/30`}>
                                <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 bg-default-200 rounded-md animate-pulse"></div>
                                    <div className="w-24 h-4 bg-default-200 rounded-md animate-pulse"></div>
                                </div>
                            </div>
                            {/* Cards Skeleton */}
                            <div className="flex-1 p-2 space-y-2 overflow-y-auto">
                                {[1, 2, 3].map(key => <TaskCardSkeleton key={key} />)}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-3">
                <Input
                    placeholder="Search tasks..."
                    value={searchTerm}
                    onValueChange={setSearchTerm}
                    startContent={<Search className="w-4 h-4 text-default-400" />}
                    size="sm"
                    className="max-w-xs"
                    isClearable
                    onClear={() => setSearchTerm("")}
                />
                <span className="text-xs text-default-400">
                    {totalTasks} tasks across {LIFECYCLE_COLUMNS.length} stages
                </span>
            </div>

            {/* Kanban Board */}
            <div className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: "60vh" }}>
                {LIFECYCLE_COLUMNS.map((col) => {
                    const columnTasks = groupedByStage[col.stage] || [];
                    const overdueCount = columnTasks.filter(t => {
                        if (!(t.revisedDueDate || t.dueDateByClient)) return false;
                        return new Date((t.revisedDueDate || t.dueDateByClient)) < new Date() && t.draftingStatus !== "Completed";
                    }).length;

                    return (
                        <KanbanColumn
                            key={col.id}
                            col={col}
                            columnTasks={columnTasks}
                            overdueCount={overdueCount}
                            isDark={isDark}
                            permissions={permissions}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            handleViewTask={handleViewTask}
                        />
                    );
                })}
            </div>

            {/* Task Detail Modal */}
            <TaskDetailModal
                isOpen={showDetailModal}
                onClose={() => setShowDetailModal(false)}
                task={selectedTask}
                onEdit={onEdit}
            />
        </div>
    );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 🗂️ Kanban Column (Virtualizable)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function KanbanColumn({ col, columnTasks, overdueCount, isDark, permissions, onEdit, onDelete, handleViewTask }) {
    const parentRef = React.useRef(null);

    const rowVirtualizer = useVirtualizer({
        count: columnTasks.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => 140, // rough height of a KanbanTaskCard
        overscan: 3,
    });

    return (
        <div
            className="flex-shrink-0 flex flex-col rounded-xl border border-default-200/50"
            style={{
                width: "260px",
                background: isDark
                    ? "rgba(30, 30, 40, 0.6)"
                    : "rgba(248, 250, 252, 0.8)",
                backdropFilter: "blur(8px)",
            }}
        >
            {/* Column Header */}
            <div className={`p-3 rounded-t-xl bg-gradient-to-r ${col.gradient} border-b border-default-200/30`}>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg ${col.color} text-white`}>
                            {col.icon}
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">{col.title}</h3>
                            <p className="text-[10px] text-default-400">{col.label}</p>
                        </div>
                    </div>
                    <Badge content={columnTasks.length} size="sm" color={col.chipColor} variant="flat">
                        <div className="w-1 h-1" />
                    </Badge>
                </div>
                {overdueCount > 0 && (
                    <div className="mt-2 flex items-center gap-1 text-[10px] text-danger font-medium">
                        <AlertTriangle className="w-3 h-3" />
                        {overdueCount} overdue
                    </div>
                )}
                {/* Stage progress indicator */}
                <div className="mt-2">
                    <Progress
                        value={col.percentage}
                        size="sm"
                        color={col.chipColor}
                        className="h-1"
                    />
                </div>
            </div>

            {/* Column Body — Task Cards (Virtualized) */}
            <div
                ref={parentRef}
                className="flex-1 p-2 overflow-y-auto"
                style={{ maxHeight: "calc(60vh - 100px)", minHeight: "200px" }}
            >
                {columnTasks.length === 0 ? (
                    <div className="text-center py-8 text-default-300">
                        <p className="text-xs">No tasks</p>
                    </div>
                ) : (
                    <div
                        style={{
                            height: `${rowVirtualizer.getTotalSize()}px`,
                            width: "100%",
                            position: "relative",
                        }}
                    >
                        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                            const task = columnTasks[virtualRow.index];
                            return (
                                <div
                                    key={task._id}
                                    ref={virtualRow.measureElement}
                                    data-index={virtualRow.index}
                                    style={{
                                        position: "absolute",
                                        top: 0,
                                        left: 0,
                                        width: "100%",
                                        transform: `translateY(${virtualRow.start}px)`,
                                        paddingBottom: "8px", // space between cards
                                    }}
                                >
                                    <KanbanTaskCard
                                        task={task}
                                        onView={() => handleViewTask(task)}
                                        onEdit={onEdit}
                                        onDelete={onDelete}
                                        permissions={permissions}
                                        canEditCompleted={canEditCompleted}
                                        isDark={isDark}
                                    />
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 🃏 Kanban Task Card
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function KanbanTaskCard({ task, onView, onEdit, onDelete, permissions, canEditCompleted = false, isDark }) {
    const isCompleted = task.draftingStatus === "Completed" || task.draftingStatus === "Delivered";
    const canActOnThis = !isCompleted || canEditCompleted;
    const isOverdue = (task.revisedDueDate || task.dueDateByClient) && new Date((task.revisedDueDate || task.dueDateByClient)) < new Date() && task.draftingStatus !== "Completed";
    const daysUntilDue = (task.revisedDueDate || task.dueDateByClient)
        ? Math.ceil((new Date((task.revisedDueDate || task.dueDateByClient)).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;

    const teamMembers = task.employee || [];
    const displayTeam = teamMembers.slice(0, 3);
    const extraCount = Math.max(0, teamMembers.length - 3);

    return (
        <Tooltip
            content={
                <div className="p-2 max-w-[280px] space-y-2 text-xs">
                    <div className="font-semibold text-sm">{task.project?.projectName || "Task"}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                        <div><span className="text-default-400">Stage:</span> {task.taskLifecycleStage?.stage || 1}/7</div>
                        <div><span className="text-default-400">Priority:</span> {task.priority || "Medium"}</div>
                        <div><span className="text-default-400">Status:</span> {task.draftingStatus || "Pending"}</div>
                        <div><span className="text-default-400">Team:</span> {teamMembers.length} members</div>
                        <div className="col-span-2">
                            <span className="text-default-400">Due:</span>{" "}
                            {(task.revisedDueDate || task.dueDateByClient) ? moment((task.revisedDueDate || task.dueDateByClient)).format("MMM DD, YYYY") : "N/A"}
                        </div>
                        {task.draftingHours > 0 && (
                            <div className="col-span-2">
                                <span className="text-default-400">Hours:</span> {task.draftingHours || 0}h drafting, {task.qcHours || 0}h QC
                            </div>
                        )}
                    </div>
                </div>
            }
            placement="right"
            delay={400}
            closeDelay={0}
        >
            <Card
                className={`cursor-pointer shadow-sm hover:shadow-md transition-all duration-200 border ${isOverdue
                    ? "border-danger/40 bg-danger/5"
                    : "border-default-200/40 hover:border-primary/30"
                    }`}
                onClick={onView}
            >
                <CardBody className="p-3 space-y-2">
                    {/* Header: Project name + priority */}
                    <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate text-foreground leading-tight">
                                {task.project?.projectName || "Task"}
                            </p>
                            <p className="text-[10px] text-default-400 truncate">
                                {task.project?.projectNumber}
                            </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                            <Chip
                                size="sm"
                                variant="flat"
                                color={PRIORITY_COLORS[task.priority] || "default"}
                                className="text-[9px] h-5"
                            >
                                {(task.priority || "Med")[0]}
                            </Chip>
                            {permissions?.canEdit && (
                                <div
                                    onClick={(e) => { e.stopPropagation(); }}
                                    onPointerDown={(e) => { e.stopPropagation(); }}
                                >
                                    <Dropdown>
                                        <DropdownTrigger>
                                            <Button isIconOnly size="sm" variant="light" className="h-5 w-5 min-w-5">
                                                <MoreVertical className="w-3 h-3 text-default-400" />
                                            </Button>
                                        </DropdownTrigger>
                                        <DropdownMenu aria-label="Task actions">
                                            <DropdownItem key="view" startContent={<Eye className="w-3.5 h-3.5" />} onPress={onView}>View</DropdownItem>
                                            {canActOnThis && (
                                                <DropdownItem key="edit" startContent={<Edit3 className="w-3.5 h-3.5" />} onPress={() => onEdit?.(task)}>Edit</DropdownItem>
                                            )}
                                            {permissions?.canDelete && canActOnThis && (
                                                <DropdownItem key="delete" className="text-danger" color="danger" startContent={<Trash2 className="w-3.5 h-3.5" />} onPress={() => onDelete?.(task)}>Delete</DropdownItem>
                                            )}
                                        </DropdownMenu>
                                    </Dropdown>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Client + Order Type */}
                    {(task.clientName || task.orderType) && (
                        <p className="text-[10px] text-default-400 truncate">
                            {task.clientName}{task.orderType ? ` • ${task.orderType}` : ""}
                        </p>
                    )}

                    {/* Due date + hours */}
                    <div className="flex items-center justify-between text-[10px]">
                        {(task.revisedDueDate || task.dueDateByClient) ? (
                            <span className={`flex items-center gap-0.5 ${isOverdue ? "text-danger font-medium" : "text-default-400"}`}>
                                <Calendar className="w-3 h-3" />
                                {isOverdue
                                    ? `${Math.abs(daysUntilDue)}d overdue`
                                    : daysUntilDue <= 3
                                        ? `${daysUntilDue}d left`
                                        : moment((task.revisedDueDate || task.dueDateByClient)).format("MMM DD")
                                }
                            </span>
                        ) : (
                            <span className="text-default-300 text-[10px]">N/A</span>
                        )}
                        <span className="flex items-center gap-0.5 text-default-400">
                            <Clock className="w-3 h-3" />
                            {(task.draftingHours || 0) + (task.qcHours || 0)}h
                        </span>
                    </div>
                    
                    {/* Completion Info */}
                    {(task.draftingStatus === "Completed" || task.draftingStatus === "Delivered") && (
                        <div className="flex items-center gap-1.5 text-[10px] text-green-600 dark:text-green-400 font-semibold bg-green-50 dark:bg-green-900/20 px-2 py-1 rounded-md">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Completed: {formatTaskCompletedDate(task)}</span>
                        </div>
                    )}

                    {/* Team avatars */}
                    {displayTeam.length > 0 && (
                        <div className="flex items-center gap-0.5 pt-0.5">
                            {displayTeam.map((emp, i) => (
                                <Tooltip key={i} content={emp.name || "Team member"} size="sm">
                                    <Avatar
                                        name={(emp.name || "?")[0]}
                                        size="sm"
                                        className="w-5 h-5 text-[9px]"
                                        classNames={{ base: "bg-primary/10 text-primary" }}
                                    />
                                </Tooltip>
                            ))}
                            {extraCount > 0 && (
                                <span className="text-[9px] text-default-400 ml-0.5">+{extraCount}</span>
                            )}
                        </div>
                    )}
                </CardBody>
            </Card>
        </Tooltip>
    );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 📋 Task Detail Modal
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function TaskDetailModal({ isOpen, onClose, task, onEdit }) {
    if (!task) return null;

    const stageInfo = LIFECYCLE_COLUMNS.find(c => c.stage === (task.taskLifecycleStage?.stage || 1)) || LIFECYCLE_COLUMNS[0];
    const teamMembers = task.employee || [];
    const isOverdue = (task.revisedDueDate || task.dueDateByClient) && new Date((task.revisedDueDate || task.dueDateByClient)) < new Date() && task.draftingStatus !== "Completed";

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="lg" scrollBehavior="inside">
            <ModalContent>
                <ModalHeader className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg ${stageInfo.color} text-white`}>
                            {stageInfo.icon}
                        </div>
                        <div>
                            <h3 className="text-base font-bold">{task.project?.projectName || "Task"}</h3>
                            <p className="text-xs text-default-400">{task.project?.projectNumber} • Stage {stageInfo.stage}: {stageInfo.title}</p>
                        </div>
                    </div>
                </ModalHeader>
                <ModalBody className="gap-4">
                    {/* Status chips */}
                    <div className="flex flex-wrap gap-2">
                        <Chip size="sm" color={stageInfo.chipColor} variant="flat">{stageInfo.title} ({stageInfo.percentage}%)</Chip>
                        <Chip size="sm" color={PRIORITY_COLORS[task.priority] || "default"} variant="flat">{task.priority} Priority</Chip>
                        {isOverdue && <Chip size="sm" color="danger" variant="flat">Overdue</Chip>}
                    </div>

                    {/* Progress */}
                    <div>
                        <div className="flex justify-between text-xs mb-1">
                            <span className="text-default-500">Lifecycle Progress</span>
                            <span className="font-medium">{stageInfo.percentage}%</span>
                        </div>
                        <Progress value={stageInfo.percentage} color={stageInfo.chipColor} size="md" />
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 gap-3 text-sm">
                        <DetailItem label="Client" value={task.clientName || "—"} />
                        <DetailItem label="Order Type" value={task.orderType || "—"} />
                        <DetailItem label="Status" value={task.draftingStatus || "Pending"} />
                        <DetailItem label="Due Date" value={(task.revisedDueDate || task.dueDateByClient) ? moment((task.revisedDueDate || task.dueDateByClient)).format("MMM DD, YYYY") : "N/A"} />
                        {(task.draftingStatus === "Completed" || task.draftingStatus === "Delivered") && (
                            <DetailItem 
                                label="Completion Date" 
                                value={formatTaskCompletedDate(task)} 
                                isHighlight
                            />
                        )}
                        <DetailItem label="Drafting Hours" value={`${task.draftingHours || 0}h`} />
                        <DetailItem label="QC Hours" value={`${task.qcHours || 0}h`} />
                    </div>

                    {/* Team */}
                    {teamMembers.length > 0 && (
                        <div>
                            <p className="text-xs font-medium text-default-500 mb-2">Team ({teamMembers.length})</p>
                            <div className="flex flex-wrap gap-2">
                                {teamMembers.map((emp, i) => (
                                    <Chip key={i} size="sm" variant="flat" avatar={<Avatar name={(emp.name || "?")[0]} size="sm" />}>
                                        {emp.name} {emp.workType ? `(${emp.workType})` : ""}
                                    </Chip>
                                ))}
                            </div>
                        </div>
                    )}
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" onPress={onClose}>Close</Button>
                    {onEdit && task.draftingStatus !== "Completed" && task.draftingStatus !== "Delivered" && (
                        <Button color="primary" onPress={() => { onEdit(task); onClose(); }}>Edit Task</Button>
                    )}
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

function DetailItem({ label, value, isHighlight = false }) {
    return (
        <div className={cn(
            "p-2.5 rounded-lg",
            isHighlight 
                ? "bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/30" 
                : "bg-default-50 dark:bg-default-100/5"
        )}>
            <p className={cn(
                "text-[10px] uppercase tracking-wider",
                isHighlight ? "text-green-600 dark:text-green-400" : "text-default-400"
            )}>{label}</p>
            <p className={cn(
                "text-sm font-medium mt-0.5",
                isHighlight ? "text-green-700 dark:text-green-300" : "text-foreground"
            )}>{value}</p>
        </div>
    );
}
